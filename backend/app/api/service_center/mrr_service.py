"""
MRR210 / MRR220 / MRR230 Report Services (AS/400 SERVSRC)
- MRR210: รายงานรับเงินศูนย์บริการประจำวัน (1=รับสดอะไหล่, 2=รับสดบริการ, 3=ขายเชื่ออะไหล่, 4=ขายเชื่อบริการ, ALL=ทั้งหมด)
- MRR220: รายงานเจ้าหนี้ศูนย์บริการประจำเดือน (1=เจ้าหนี้อะไหล่, 2=เจ้าหนี้บริการ, ALL=ทั้งหมด)
- MRR230: รายงานต้นทุนค่าบริการประจำเดือน (ASEAREPD + ASEAREPX, 1=เงินสด, 2=เงินเชื่อ, ALL=ทั้งหมด)
"""
from typing import Any, Callable, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    ebcdic_order_sql, f, fmt_ymd8, get_company_report_header,
    i, parse_date_to_ymd8, parse_mmyyyy, s,
)

REPORT_TYPE_LABELS = {"1": "ภาษาไทย", "2": "ภาษาอังกฤษ", "3": "ทั้งสองภาษา"}

MRR210_SECTION_TITLES = {
    "1": "รับเงินสด (อะไหล่)",
    "2": "รับเงินสด (บริการ)",
    "3": "ขายเชื่อ (อะไหล่)",
    "4": "ขายเชื่อ (บริการ)",
}

MRR220_SECTION_TITLES = {
    "1": "เจ้าหนี้อะไหล่",
    "2": "เจ้าหนี้บริการ",
}


def _norm_report_type(report_type: Optional[str]) -> str:
    rt = s(report_type)
    return rt if rt in ("1", "2", "3") else "1"


def _norm_select(select: Optional[str], valid: Tuple[str, ...]) -> str:
    sel = s(select).upper()
    if sel in ("", "ALL"):
        return "ALL"
    return sel if sel in valid else "ALL"


def _make_header_fetcher(db: Session) -> Tuple[Dict[str, Dict[str, str]], Callable[[str, str], Dict[str, str]]]:
    cache: Dict[str, Dict[str, str]] = {}

    def get_hdr(cmp_code: str, brn_code: str = "") -> Dict[str, str]:
        key = f"{s(cmp_code)}|{s(brn_code)}"
        if key not in cache:
            cache[key] = get_company_report_header(db, cmp_code, brn_code)
        return cache[key]

    return cache, get_hdr


def _sum_fields(rows: List[Dict[str, Any]], fields: Tuple[str, ...]) -> Dict[str, float]:
    return {k: round(sum(f(r.get(k)) for r in rows), 2) for k in fields}


def _build_subtotals(
    items: List[Dict[str, Any]],
    levels: List[Tuple[str, Callable[[Dict[str, Any]], Tuple[Any, ...]], Callable[[Dict[str, Any]], str]]],
    sum_fields: Tuple[str, ...],
) -> List[Dict[str, Any]]:
    """
    Build deterministic multi-level subtotal rows in order of appearance.
    `levels`: ordered from innermost break (e.g. date) to outermost break (e.g. company).
    """
    if not items:
        return []
    subtotals: List[Dict[str, Any]] = []
    buckets: List[List[Dict[str, Any]]] = [[] for _ in levels]
    prev_keys: List[Optional[Tuple[Any, ...]]] = [None for _ in levels]

    def flush_from(max_idx: int, after_idx: int, ref_row: Dict[str, Any]) -> None:
        for li in range(max_idx + 1):
            lvl_name, _, label_fn = levels[li]
            grp = buckets[li]
            if grp:
                subtotals.append({
                    "level": lvl_name,
                    "label": label_fn(ref_row),
                    "company_code": s(ref_row.get("company_code")),
                    "branch_code": s(ref_row.get("branch_code")),
                    "cust_code": s(ref_row.get("cust_code")),
                    "doc_date": s(ref_row.get("doc_date") or ref_row.get("rec_date") or ref_row.get("inv_date")),
                    "sale_type": s(ref_row.get("sale_type")),
                    "count": len(grp),
                    "after_index": after_idx,
                    "totals": _sum_fields(grp, sum_fields),
                })
                buckets[li] = []

    for idx, row in enumerate(items):
        cur_keys = [key_fn(row) for _, key_fn, _ in levels]
        if idx > 0:
            break_idx = -1
            for li in range(len(levels) - 1, -1, -1):
                if cur_keys[li] != prev_keys[li]:
                    break_idx = li
                    break
            if break_idx >= 0:
                flush_from(break_idx, idx - 1, items[idx - 1])
        for li in range(len(levels)):
            buckets[li].append(row)
        prev_keys = cur_keys

    flush_from(len(levels) - 1, len(items) - 1, items[-1])
    return subtotals


def _collect_headers(items: List[Dict[str, Any]], get_hdr: Callable[[str, str], Dict[str, str]]) -> Dict[str, Dict[str, str]]:
    out: Dict[str, Dict[str, str]] = {}
    for it in items:
        c, b = s(it.get("company_code")), s(it.get("branch_code"))
        key = f"{c}|{b}"
        if key not in out:
            out[key] = get_hdr(c, b)
    return out


def _matches_search(row: Dict[str, Any], q_low: str, keys: Tuple[str, ...]) -> bool:
    if not q_low:
        return True
    blob = " ".join(s(row.get(k)) for k in keys).lower()
    return q_low in blob


def _run_mrr210_section(
    db: Session,
    *,
    code: str,
    cmp_c: str,
    brn_c: str,
    d1: Optional[int],
    d2: Optional[int],
    q_low: str,
    obss_tax_map: Dict[str, str],
    obss_psc_map: Dict[str, str],
    get_hdr: Callable[[str, str], Dict[str, str]],
) -> Dict[str, Any]:
    satp = "24" if code in ("1", "2") else "25"
    is_parts = code in ("1", "3")
    is_credit = code in ("3", "4")
    items: List[Dict[str, Any]] = []

    if is_parts:
        where = ['TRIM(COALESCE(x."CJSTAT",\'\')) = \'A\'', 'TRIM(COALESCE(x."CJSATP",\'\')) = :satp']
        params: Dict[str, Any] = {"satp": satp}
        if cmp_c and cmp_c.upper() != "ALL":
            where.append('TRIM(COALESCE(x."CJDEPT",\'\')) = :cmp')
            params["cmp"] = cmp_c
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE(x."CJBRCD",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE(x."CJDNDT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE(x."CJDNDT",0) <= :d2')
            params["d2"] = d2
        where_sql = " AND ".join(where)

        # Scope LCPSDHMD cost aggregation with exact WHERE filters (never load full table into RAM)
        cost_rows = db.execute(
            text(f"""
                SELECT d."CDYEAR", d."CDDEPT", d."CDBRCD", d."CDDOCD", d."CDDNNO",
                       SUM(COALESCE(d."CDTOTC", 0)) AS calc_cost
                FROM iszdta."LCPSDHMD" d
                WHERE EXISTS (
                    SELECT 1 FROM iszdta."LCPSDHMX" x
                    WHERE {where_sql}
                      AND COALESCE(x."CJYEAR",0) = COALESCE(d."CDYEAR",0)
                      AND TRIM(COALESCE(x."CJDEPT",'')) = TRIM(COALESCE(d."CDDEPT",''))
                      AND TRIM(COALESCE(x."CJBRCD",'')) = TRIM(COALESCE(d."CDBRCD",''))
                      AND TRIM(COALESCE(x."CJDOCD",'')) = TRIM(COALESCE(d."CDDOCD",''))
                      AND TRIM(COALESCE(x."CJDNNO",'')) = TRIM(COALESCE(d."CDDNNO",''))
                )
                GROUP BY 1, 2, 3, 4, 5
            """),
            params,
        ).fetchall()
        cost_map = {(i(c[0]), s(c[1]), s(c[2]), s(c[3]), s(c[4])): round(f(c[5]), 2) for c in cost_rows}

        if is_credit:
            # MRR212: L4=CMP, L3=BRN, L2=CUST, L1=DATE
            order_sql = ", ".join([
                ebcdic_order_sql('x."CJDEPT"'),
                ebcdic_order_sql('x."CJBRCD"'),
                ebcdic_order_sql('x."CJCUST"'),
                'COALESCE(x."CJDNDT",0) ASC',
                ebcdic_order_sql('x."CJDNNO"'),
            ])
        else:
            # MRR210: L3=CMP, L2=BRN, L1=DATE
            order_sql = ", ".join([
                ebcdic_order_sql('x."CJDEPT"'),
                ebcdic_order_sql('x."CJBRCD"'),
                'COALESCE(x."CJDNDT",0) ASC',
                ebcdic_order_sql('x."CJCUST"'),
                ebcdic_order_sql('x."CJDNNO"'),
            ])

        rows = db.execute(
            text(f"""
                SELECT x."CJYEAR",x."CJDEPT",x."CJBRCD",x."CJDOCD",x."CJDNNO",x."CJDNDT",
                       x."CJCUST",x."CJCNAM",x."CJINVN",x."CJXAMT",x."CJVAMT",x."CJTOTN",x."CJTOTC"
                FROM iszdta."LCPSDHMX" x
                WHERE {where_sql}
                ORDER BY {order_sql}
            """),
            params,
        ).mappings().all()
        for r in rows:
            ck = (i(r["CJYEAR"]), s(r["CJDEPT"]), s(r["CJBRCD"]), s(r["CJDOCD"]), s(r["CJDNNO"]))
            header_cost = round(f(r["CJTOTC"]), 2)
            cst = header_cost if header_cost != 0.0 else cost_map.get(ck, 0.0)
            row = {
                "section_code": code,
                "section_title": MRR210_SECTION_TITLES[code],
                "company_code": s(r["CJDEPT"]), "branch_code": s(r["CJBRCD"]),
                "obss_cust": obss_tax_map.get(s(r["CJCUST"]), ""),
                "cust_code": s(r["CJCUST"]), "cust_name": s(r["CJCNAM"]),
                "doc_no": s(r["CJDNNO"]), "doc_date": fmt_ymd8(r["CJDNDT"]),
                "ref_inv": s(r["CJINVN"]),
                "before_vat": round(f(r["CJXAMT"]), 2), "vat_amt": round(f(r["CJVAMT"]), 2),
                "total_amt": round(f(r["CJTOTN"]), 2), "cost_amt": cst,
                "parts_amt": 0.0, "acc_amt": 0.0,
            }
            if _matches_search(row, q_low, ("doc_no", "cust_code", "cust_name", "ref_inv", "obss_cust")):
                items.append(row)
    else:
        where = ['TRIM(COALESCE(x."EASTAT",\'\')) = \'A\'', 'TRIM(COALESCE(x."EASATP",\'\')) = :satp']
        params = {"satp": satp}
        if cmp_c and cmp_c.upper() != "ALL":
            where.append('TRIM(COALESCE(x."EADYCD",\'\')) = :cmp')
            params["cmp"] = cmp_c
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE(x."EAC8CD",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE(x."EAAADT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE(x."EAAADT",0) <= :d2')
            params["d2"] = d2

        if is_credit:
            # MRR213: L4=CMP, L3=BRN, L2=CUST, L1=DATE
            order_sql = ", ".join([
                ebcdic_order_sql('x."EADYCD"'),
                ebcdic_order_sql('x."EAC8CD"'),
                ebcdic_order_sql('x."EACUST"'),
                'COALESCE(x."EAAADT",0) ASC',
                ebcdic_order_sql('x."EADNNO"'),
            ])
        else:
            # MRR211: L3=CMP, L2=BRN, L1=DATE
            order_sql = ", ".join([
                ebcdic_order_sql('x."EADYCD"'),
                ebcdic_order_sql('x."EAC8CD"'),
                'COALESCE(x."EAAADT",0) ASC',
                ebcdic_order_sql('x."EACUST"'),
                ebcdic_order_sql('x."EADNNO"'),
            ])

        rows = db.execute(
            text(f"""
                SELECT x."EADYCD",x."EAC8CD",x."EADNNO",x."EAAADT",x."EACUST",x."EACNAM",
                       x."EAINVN",x."EANCVA",x."EATUVA",x."EANAVA",x."EATOTP",x."EATOTA"
                FROM iszdta."ASEAREPX" x
                WHERE {' AND '.join(where)}
                ORDER BY {order_sql}
            """),
            params,
        ).mappings().all()
        for r in rows:
            row = {
                "section_code": code,
                "section_title": MRR210_SECTION_TITLES[code],
                "company_code": s(r["EADYCD"]), "branch_code": s(r["EAC8CD"]),
                "obss_cust": obss_psc_map.get(s(r["EACUST"]), ""),
                "cust_code": s(r["EACUST"]), "cust_name": s(r["EACNAM"]),
                "doc_no": s(r["EADNNO"]), "doc_date": fmt_ymd8(r["EAAADT"]),
                "ref_inv": s(r["EAINVN"]),
                "before_vat": round(f(r["EANCVA"]), 2), "vat_amt": round(f(r["EATUVA"]), 2),
                "total_amt": round(f(r["EANAVA"]), 2), "cost_amt": 0.0,
                "parts_amt": round(f(r["EATOTP"]), 2), "acc_amt": round(f(r["EATOTA"]), 2),
            }
            if _matches_search(row, q_low, ("doc_no", "cust_code", "cust_name", "ref_inv", "obss_cust")):
                items.append(row)

    sum_fields = ("before_vat", "vat_amt", "total_amt", "cost_amt", "parts_amt", "acc_amt")
    if code in ("1", "2"):
        levels = [
            ("date", lambda r: (r["company_code"], r["branch_code"], r["doc_date"]), lambda r: f"รวมตามวันที่ {r['doc_date'] or '-'}"),
            ("branch", lambda r: (r["company_code"], r["branch_code"]), lambda r: f"รวมตามสาขา {r['branch_code'] or '-'}"),
            ("company", lambda r: (r["company_code"],), lambda r: f"รวมทั้งบริษัท {r['company_code'] or '-'}"),
        ]
    elif code == "3":
        levels = [
            ("date", lambda r: (r["company_code"], r["branch_code"], r["cust_code"], r["doc_date"]), lambda r: f"รวมตามวันที่ {r['doc_date'] or '-'}"),
            ("customer", lambda r: (r["company_code"], r["branch_code"], r["cust_code"]), lambda r: f"รวมตามลูกค้า {r['cust_code'] or '-'}"),
            ("branch", lambda r: (r["company_code"], r["branch_code"]), lambda r: f"รวมตามสาขา {r['branch_code'] or '-'}"),
            ("company", lambda r: (r["company_code"],), lambda r: f"รวมทั้งบริษัท {r['company_code'] or '-'}"),
        ]
    else:
        levels = [
            ("customer", lambda r: (r["company_code"], r["branch_code"], r["cust_code"]), lambda r: f"รวมตามลูกค้า {r['cust_code'] or '-'}"),
            ("branch", lambda r: (r["company_code"], r["branch_code"]), lambda r: f"รวมตามสาขา {r['branch_code'] or '-'}"),
            ("company", lambda r: (r["company_code"],), lambda r: f"รวมทั้งบริษัท {r['company_code'] or '-'}"),
        ]

    totals = _sum_fields(items, sum_fields)
    return {
        "code": code,
        "title": MRR210_SECTION_TITLES[code],
        "items": items,
        "subtotals": _build_subtotals(items, levels, sum_fields),
        "headers": _collect_headers(items, get_hdr),
        "summary": {
            "total_records": len(items),
            "total_before_vat": totals["before_vat"],
            "total_vat": totals["vat_amt"],
            "total_amount": totals["total_amt"],
            "total_cost": totals["cost_amt"],
            "total_parts": totals["parts_amt"],
            "total_acc": totals["acc_amt"],
        },
    }


def list_mrr210_daily_receipts(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select: str = "1",
    report_type: str = "1",
    search: Optional[str] = None,
    limit: Optional[int] = None,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code), s(branch_code)
    d1, d2 = parse_date_to_ymd8(date_from), parse_date_to_ymd8(date_to)
    sel = _norm_select(select, ("1", "2", "3", "4"))
    rt = _norm_report_type(report_type)
    q_low = s(search).lower()
    codes = ["1", "2", "3", "4"] if sel == "ALL" else [sel]

    header_cache, get_hdr = _make_header_fetcher(db)
    obss_tax_map: Dict[str, str] = {}
    obss_psc_map: Dict[str, str] = {}
    if any(c in ("1", "3") for c in codes):
        obss_tax_map = {
            s(m[0]): s(m[1])
            for m in db.execute(text('SELECT TRIM("TAXCMX"), TRIM("CNOCMX") FROM iszdta."BIKCMX" WHERE TRIM(COALESCE("TAXCMX",\'\'))<>\'\'')).fetchall()
        }
    if any(c in ("2", "4") for c in codes):
        obss_psc_map = {
            s(m[0]): s(m[1])
            for m in db.execute(text('SELECT TRIM("PSCCMX"), TRIM("CNOCMX") FROM iszdta."BIKCMX" WHERE TRIM(COALESCE("PSCCMX",\'\'))<>\'\'')).fetchall()
        }

    sections = [
        _run_mrr210_section(
            db, code=c, cmp_c=cmp_c, brn_c=brn_c, d1=d1, d2=d2, q_low=q_low,
            obss_tax_map=obss_tax_map, obss_psc_map=obss_psc_map, get_hdr=get_hdr,
        )
        for c in codes
    ]
    all_items: List[Dict[str, Any]] = [it for sec in sections for it in sec["items"]]
    if limit is not None and limit > 0:
        all_items = all_items[:limit]

    cmp_hdr = get_hdr("" if cmp_c.upper() == "ALL" else cmp_c, "" if brn_c.upper() == "ALL" else brn_c)
    sum_fields = ("before_vat", "vat_amt", "total_amt", "cost_amt", "parts_amt", "acc_amt")
    totals = _sum_fields(all_items, sum_fields)
    return {
        "select": sel,
        "report_type": rt,
        "report_type_label": REPORT_TYPE_LABELS[rt],
        "company_header": cmp_hdr,
        "headers": header_cache,
        "total": len(all_items),
        "items": all_items,
        "subtotals": sections[0]["subtotals"] if len(sections) == 1 else [],
        "sections": sections,
        "summary": {
            "total_records": len(all_items),
            "total_before_vat": totals["before_vat"],
            "total_vat": totals["vat_amt"],
            "total_amount": totals["total_amt"],
            "total_cost": totals["cost_amt"],
            "total_parts": totals["parts_amt"],
            "total_acc": totals["acc_amt"],
        },
    }


def _run_mrr220_section(
    db: Session,
    *,
    code: str,
    cmp_c: str,
    brn_c: str,
    d1: Optional[int],
    d2: Optional[int],
    q_low: str,
    vmap: Dict[Tuple[str, str], str],
    get_hdr: Callable[[str, str], Dict[str, str]],
) -> Dict[str, Any]:
    typ_v = "P" if code == "1" else "S"
    items: List[Dict[str, Any]] = []

    if code == "1":
        where = ['TRIM(COALESCE("B1STAT",\'\')) = \'A\'']
        params: Dict[str, Any] = {}
        if cmp_c and cmp_c.upper() != "ALL":
            where.append('TRIM(COALESCE("B1DEPT",\'\')) = :cmp')
            params["cmp"] = cmp_c
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE("B1CB09",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE("B1RCDT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE("B1RCDT",0) <= :d2')
            params["d2"] = d2
        order_sql = ", ".join([
            ebcdic_order_sql('"B1DEPT"'),
            ebcdic_order_sql('"B1CB09"'),
            ebcdic_order_sql('"B1VEND"'),
            'COALESCE("B1RCDT",0) ASC',
            ebcdic_order_sql('"B1TXNO"'),
        ])
        rows = db.execute(
            text(f"""
                SELECT "B1DEPT","B1CB09","B1VEND","B1NAME","B1TXNO","B1INDT","B1INVN","B1RCDT",
                       "B1BAMT","B1VAMT","B1CGAB"
                FROM iszdta."LBPINACX"
                WHERE {' AND '.join(where)}
                ORDER BY {order_sql}
            """),
            params,
        ).mappings().all()
        for r in rows:
            vc = s(r["B1VEND"])
            row = {
                "section_code": code,
                "section_title": MRR220_SECTION_TITLES[code],
                "company_code": s(r["B1DEPT"]), "branch_code": s(r["B1CB09"]),
                "mirai_vendor": vc, "obss_vendor": vmap.get((typ_v, vc), ""),
                "vendor_name": s(r["B1NAME"]), "doc_no": s(r["B1TXNO"]),
                "inv_date": fmt_ymd8(r["B1INDT"]), "ref_no": s(r["B1INVN"]),
                "rec_date": fmt_ymd8(r["B1RCDT"]),
                "before_vat": round(f(r["B1BAMT"]), 2), "vat_amt": round(f(r["B1VAMT"]), 2),
                "total_amt": round(f(r["B1CGAB"]), 2),
            }
            if _matches_search(row, q_low, ("mirai_vendor", "obss_vendor", "vendor_name", "doc_no", "ref_no")):
                items.append(row)
        levels = [
            ("date", lambda r: (r["company_code"], r["branch_code"], r["mirai_vendor"], r["rec_date"]), lambda r: f"รวมตามวันที่ {r['rec_date'] or '-'}"),
            ("company", lambda r: (r["company_code"],), lambda r: f"รวมทั้งบริษัท {r['company_code'] or '-'}"),
        ]
    else:
        where = ['TRIM(COALESCE("DGSTAT",\'\')) = \'A\'']
        params = {}
        if cmp_c and cmp_c.upper() != "ALL":
            where.append('TRIM(COALESCE("DGDYCD",\'\')) = :cmp')
            params["cmp"] = cmp_c
        if brn_c and brn_c.upper() != "ALL":
            where.append('TRIM(COALESCE("DGC8CD",\'\')) = :brn')
            params["brn"] = brn_c
        if d1 is not None:
            where.append('COALESCE("DGINDT",0) >= :d1')
            params["d1"] = d1
        if d2 is not None:
            where.append('COALESCE("DGINDT",0) <= :d2')
            params["d2"] = d2
        order_sql = ", ".join([
            ebcdic_order_sql('"DGDYCD"'),
            ebcdic_order_sql('"DGC8CD"'),
            ebcdic_order_sql('"DGVEND"'),
            'COALESCE("DGINDT",0) ASC',
            ebcdic_order_sql('"DGDCNO"'),
        ])
        rows = db.execute(
            text(f"""
                SELECT "DGDYCD","DGC8CD","DGVEND","DGNAME","DGDCNO","DGINDT","DGRPNO",
                       "DGHEVA","DGA3VA","DGA0VA"
                FROM iszdta."ASDGREPX"
                WHERE {' AND '.join(where)}
                ORDER BY {order_sql}
            """),
            params,
        ).mappings().all()
        for r in rows:
            vc = s(r["DGVEND"])
            # MRR221: return raw DGRPNO (do NOT fallback to DGDCNO)
            row = {
                "section_code": code,
                "section_title": MRR220_SECTION_TITLES[code],
                "company_code": s(r["DGDYCD"]), "branch_code": s(r["DGC8CD"]),
                "mirai_vendor": vc, "obss_vendor": vmap.get((typ_v, vc), ""),
                "vendor_name": s(r["DGNAME"]), "doc_no": s(r["DGDCNO"]),
                "inv_date": fmt_ymd8(r["DGINDT"]), "ref_no": s(r["DGRPNO"]),
                "rec_date": fmt_ymd8(r["DGINDT"]),
                "before_vat": round(f(r["DGHEVA"]), 2), "vat_amt": round(f(r["DGA3VA"]), 2),
                "total_amt": round(f(r["DGA0VA"]), 2),
            }
            if _matches_search(row, q_low, ("mirai_vendor", "obss_vendor", "vendor_name", "doc_no", "ref_no")):
                items.append(row)
        levels = [
            ("date", lambda r: (r["company_code"], r["branch_code"], r["mirai_vendor"], r["inv_date"]), lambda r: f"รวมตามวันที่ {r['inv_date'] or '-'}"),
            ("company", lambda r: (r["company_code"],), lambda r: f"รวมทั้งบริษัท {r['company_code'] or '-'}"),
        ]

    sum_fields = ("before_vat", "vat_amt", "total_amt")
    totals = _sum_fields(items, sum_fields)
    return {
        "code": code,
        "title": MRR220_SECTION_TITLES[code],
        "items": items,
        "subtotals": _build_subtotals(items, levels, sum_fields),
        "headers": _collect_headers(items, get_hdr),
        "summary": {
            "total_records": len(items),
            "total_before_vat": totals["before_vat"],
            "total_vat": totals["vat_amt"],
            "total_amount": totals["total_amt"],
        },
    }


def list_mrr220_ap_vouchers(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select: str = "1",
    report_type: str = "1",
    search: Optional[str] = None,
    limit: Optional[int] = None,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code), s(branch_code)
    d1, d2 = parse_date_to_ymd8(date_from), parse_date_to_ymd8(date_to)
    sel = _norm_select(select, ("1", "2"))
    rt = _norm_report_type(report_type)
    q_low = s(search).lower()
    codes = ["1", "2"] if sel == "ALL" else [sel]

    header_cache, get_hdr = _make_header_fetcher(db)
    # BIKVM5 has STSVM5 = NULL in live iszdta — never filter by STSVM5 = 'A'
    vmap = {
        (s(v[0]), s(v[1])): s(v[2])
        for v in db.execute(text('SELECT TRIM("TYPVM5"), TRIM("VN1VM5"), TRIM("VN2VM5") FROM iszdta."BIKVM5"')).fetchall()
    }

    sections = [
        _run_mrr220_section(
            db, code=c, cmp_c=cmp_c, brn_c=brn_c, d1=d1, d2=d2, q_low=q_low, vmap=vmap, get_hdr=get_hdr,
        )
        for c in codes
    ]
    all_items: List[Dict[str, Any]] = [it for sec in sections for it in sec["items"]]
    if limit is not None and limit > 0:
        all_items = all_items[:limit]

    cmp_hdr = get_hdr("" if cmp_c.upper() == "ALL" else cmp_c, "" if brn_c.upper() == "ALL" else brn_c)
    totals = _sum_fields(all_items, ("before_vat", "vat_amt", "total_amt"))
    return {
        "select": sel,
        "report_type": rt,
        "report_type_label": REPORT_TYPE_LABELS[rt],
        "company_header": cmp_hdr,
        "headers": header_cache,
        "total": len(all_items),
        "items": all_items,
        "subtotals": sections[0]["subtotals"] if len(sections) == 1 else [],
        "sections": sections,
        "summary": {
            "total_records": len(all_items),
            "total_before_vat": totals["before_vat"],
            "total_vat": totals["vat_amt"],
            "total_amount": totals["total_amt"],
        },
    }


def list_mrr230_service_costing(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    month_year: Optional[str] = None,
    select: str = "ALL",
    report_type: str = "1",
    search: Optional[str] = None,
    limit: Optional[int] = None,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code), s(branch_code)
    sel = _norm_select(select, ("1", "2"))
    rt = _norm_report_type(report_type)
    where = ['TRIM(COALESCE(d."EDSTAT",\'\')) = \'A\'', 'TRIM(COALESCE(d."EDSATP",\'\')) <> \'\'']
    params: Dict[str, Any] = {}

    if cmp_c and cmp_c.upper() != "ALL":
        where.append('TRIM(COALESCE(d."EDDYCD",\'\')) = :cmp')
        params["cmp"] = cmp_c
    if brn_c and brn_c.upper() != "ALL":
        where.append('TRIM(COALESCE(d."EDC8CD",\'\')) = :brn')
        params["brn"] = brn_c
    if month_year and s(month_year):
        ym = parse_mmyyyy(month_year)
        if not ym:
            raise HTTPException(status_code=400, detail="กรุณาระบุเดือน/ปี ให้ถูกต้อง (เช่น 01/2026)")
        where.append('COALESCE(d."EDYEAR",0) = :yar AND COALESCE(d."EDMONT",0) = :mon')
        params["yar"] = ym[0] % 100
        params["mon"] = ym[1]
    if sel == "1":
        where.append('TRIM(COALESCE(d."EDSATP",\'\')) = \'24\'')
    elif sel == "2":
        where.append('TRIM(COALESCE(d."EDSATP",\'\')) = \'25\'')

    order_sql = ", ".join([
        ebcdic_order_sql('d."EDDYCD"'),
        ebcdic_order_sql('d."EDC8CD"'),
        ebcdic_order_sql('d."EDSATP"'),
        'COALESCE(d."EDAADT",0) ASC',
        ebcdic_order_sql('d."EDINVN"'),
    ])

    # LEFT JOIN LATERAL ... LIMIT 1 mirrors AS/400 CHAIN to prevent row duplication / inflated costs
    rows = db.execute(
        text(f"""
            SELECT d."EDDYCD",d."EDC8CD",d."EDSATP",d."EDINVN",d."EDAADT",
                   d."EDREPN",d."EDDNNO",d."EDTOTP",d."EDTOTA",
                   COALESCE(x.cust_name, '') AS cust_name
            FROM iszdta."ASEAREPD" d
            LEFT JOIN LATERAL (
                SELECT TRIM(COALESCE(a."EACNAM",'')) AS cust_name
                FROM iszdta."ASEAREPX" a
                WHERE COALESCE(a."EAYEAR",0) = COALESCE(d."EDYEAR",0)
                  AND TRIM(COALESCE(a."EADYCD",'')) = TRIM(COALESCE(d."EDDYCD",''))
                  AND TRIM(COALESCE(a."EAC8CD",'')) = TRIM(COALESCE(d."EDC8CD",''))
                  AND TRIM(COALESCE(a."EADOCD",'')) = '171'
                  AND TRIM(COALESCE(a."EADNNO",'')) = TRIM(COALESCE(d."EDDNNO",''))
                  AND COALESCE(a."EADSEQ",0) = 1
                LIMIT 1
            ) x ON TRUE
            WHERE {' AND '.join(where)}
            ORDER BY {order_sql}
        """),
        params,
    ).mappings().all()

    q_low = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        satp = s(r["EDSATP"])
        p_cost, a_cost = round(f(r["EDTOTP"]), 2), round(f(r["EDTOTA"]), 2)
        item = {
            "section_code": "1" if satp == "24" else "2",
            "section_title": "เงินสด" if satp == "24" else "เงินเชื่อ",
            "company_code": s(r["EDDYCD"]), "branch_code": s(r["EDC8CD"]),
            "sale_type": satp,
            "sale_type_label": "เงินสด" if satp == "24" else "เงินเชื่อ",
            "invoice_no": s(r["EDINVN"]), "doc_date": fmt_ymd8(r["EDAADT"]),
            "customer_name": s(r["cust_name"]), "repair_no": s(r["EDREPN"]),
            "ref_doc_no": s(r["EDDNNO"]),
            "parts_cost": p_cost, "acc_cost": a_cost, "total_cost": round(p_cost + a_cost, 2),
        }
        if _matches_search(item, q_low, ("invoice_no", "customer_name", "repair_no", "ref_doc_no")):
            items.append(item)

    if limit is not None and limit > 0:
        items = items[:limit]

    header_cache, get_hdr = _make_header_fetcher(db)
    sum_fields = ("parts_cost", "acc_cost", "total_cost")
    levels = [
        ("rec_type", lambda r: (r["company_code"], r["branch_code"], r["sale_type"]), lambda r: f"รวมตามประเภท {r['sale_type_label']}"),
        ("branch", lambda r: (r["company_code"], r["branch_code"]), lambda r: f"รวมตามสาขา {r['branch_code'] or '-'}"),
        ("company", lambda r: (r["company_code"],), lambda r: f"รวมทั้งบริษัท {r['company_code'] or '-'}"),
    ]
    subtotals = _build_subtotals(items, levels, sum_fields)
    totals = _sum_fields(items, sum_fields)
    cmp_hdr = get_hdr("" if cmp_c.upper() == "ALL" else cmp_c, "" if brn_c.upper() == "ALL" else brn_c)
    section = {
        "code": sel,
        "title": "เงินสด" if sel == "1" else "เงินเชื่อ" if sel == "2" else "ทั้งหมด (เงินสด และ เงินเชื่อ)",
        "items": items,
        "subtotals": subtotals,
        "headers": _collect_headers(items, get_hdr),
        "summary": {
            "total_records": len(items),
            "total_parts_cost": totals["parts_cost"],
            "total_acc_cost": totals["acc_cost"],
            "total_cost": totals["total_cost"],
        },
    }
    return {
        "select": sel,
        "report_type": rt,
        "report_type_label": REPORT_TYPE_LABELS[rt],
        "company_header": cmp_hdr,
        "headers": header_cache,
        "total": len(items),
        "items": items,
        "subtotals": subtotals,
        "sections": [section],
        "summary": section["summary"],
    }
