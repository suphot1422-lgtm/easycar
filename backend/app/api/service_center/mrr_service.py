"""
MRR210 / MRR220 / MRR230 Report Services (AS/400 SERVSRC)
- MRR210: รายงานรับเงินศูนย์บริการประจำวัน (1=รับสดอะไหล่, 2=รับสดบริการ, 3=ขายเชื่ออะไหล่, 4=ขายเชื่อบริการ)
- MRR220: รายงานเจ้าหนี้ศูนย์บริการประจำเดือน (1=เจ้าหนี้อะไหล่, 2=เจ้าหนี้บริการ)
- MRR230: รายงานต้นทุนค่าบริการประจำเดือน (ASEAREPD + ASEAREPX)
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    f, fmt_ymd8, i, parse_date_to_ymd8, parse_mmyyyy, s,
)


def list_mrr210_daily_receipts(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select: str = "1",   # 1=รับสดอะไหล่, 2=รับสดบริการ, 3=ขายเชื่ออะไหล่, 4=ขายเชื่อบริการ
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code), s(branch_code)
    d1, d2 = parse_date_to_ymd8(date_from), parse_date_to_ymd8(date_to)
    satp = "24" if select in ("1", "2") else "25"
    is_parts = select in ("1", "3")
    items: List[Dict[str, Any]] = []

    if is_parts:
        where = ['TRIM(COALESCE(x."CJSTAT",\'\')) = \'A\'', 'TRIM(COALESCE(x."CJSATP",\'\')) = :satp']
        params: Dict[str, Any] = {"satp": satp, "limit": limit}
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

        cost_map = {
            (i(c[0]), s(c[1]), s(c[2]), s(c[3]), s(c[4])): round(f(c[5]), 2)
            for c in db.execute(
                text('SELECT "CDYEAR","CDDEPT","CDBRCD","CDDOCD","CDDNNO", SUM(COALESCE("CDTOTC",0)) FROM iszdta."LCPSDHMD" GROUP BY 1,2,3,4,5')
            ).fetchall()
        }
        obss_map = {
            s(m[0]): s(m[1])
            for m in db.execute(text('SELECT TRIM("TAXCMX"), TRIM("CNOCMX") FROM iszdta."BIKCMX" WHERE TRIM(COALESCE("TAXCMX",\'\'))<>\'\'')).fetchall()
        }
        rows = db.execute(
            text(f"""
                SELECT x."CJYEAR",x."CJDEPT",x."CJBRCD",x."CJDOCD",x."CJDNNO",x."CJDNDT",
                       x."CJCUST",x."CJCNAM",x."CJINVN",x."CJXAMT",x."CJVAMT",x."CJTOTN",x."CJTOTC"
                FROM iszdta."LCPSDHMX" x
                WHERE {' AND '.join(where)}
                ORDER BY x."CJDEPT", x."CJBRCD", x."CJDNDT", x."CJCUST", x."CJDNNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            ck = (i(r["CJYEAR"]), s(r["CJDEPT"]), s(r["CJBRCD"]), s(r["CJDOCD"]), s(r["CJDNNO"]))
            cst = cost_map.get(ck) or round(f(r["CJTOTC"]), 2)
            items.append({
                "company_code": s(r["CJDEPT"]), "branch_code": s(r["CJBRCD"]),
                "obss_cust": obss_map.get(s(r["CJCUST"]), ""),
                "cust_code": s(r["CJCUST"]), "cust_name": s(r["CJCNAM"]),
                "doc_no": s(r["CJDNNO"]), "doc_date": fmt_ymd8(r["CJDNDT"]),
                "ref_inv": s(r["CJINVN"]),
                "before_vat": round(f(r["CJXAMT"]), 2), "vat_amt": round(f(r["CJVAMT"]), 2),
                "total_amt": round(f(r["CJTOTN"]), 2), "cost_amt": cst,
                "parts_amt": 0.0, "acc_amt": 0.0,
            })
    else:
        where = ['TRIM(COALESCE(x."EASTAT",\'\')) = \'A\'', 'TRIM(COALESCE(x."EASATP",\'\')) = :satp']
        params = {"satp": satp, "limit": limit}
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

        obss_map = {
            s(m[0]): s(m[1])
            for m in db.execute(text('SELECT TRIM("PSCCMX"), TRIM("CNOCMX") FROM iszdta."BIKCMX" WHERE TRIM(COALESCE("PSCCMX",\'\'))<>\'\'')).fetchall()
        }
        rows = db.execute(
            text(f"""
                SELECT x."EADYCD",x."EAC8CD",x."EADNNO",x."EAAADT",x."EACUST",x."EACNAM",
                       x."EAINVN",x."EANCVA",x."EATUVA",x."EANAVA",x."EATOTP",x."EATOTA"
                FROM iszdta."ASEAREPX" x
                WHERE {' AND '.join(where)}
                ORDER BY x."EADYCD", x."EAC8CD", x."EAAADT", x."EACUST", x."EADNNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            items.append({
                "company_code": s(r["EADYCD"]), "branch_code": s(r["EAC8CD"]),
                "obss_cust": obss_map.get(s(r["EACUST"]), ""),
                "cust_code": s(r["EACUST"]), "cust_name": s(r["EACNAM"]),
                "doc_no": s(r["EADNNO"]), "doc_date": fmt_ymd8(r["EAAADT"]),
                "ref_inv": s(r["EAINVN"]),
                "before_vat": round(f(r["EANCVA"]), 2), "vat_amt": round(f(r["EATUVA"]), 2),
                "total_amt": round(f(r["EANAVA"]), 2), "cost_amt": 0.0,
                "parts_amt": round(f(r["EATOTP"]), 2), "acc_amt": round(f(r["EATOTA"]), 2),
            })

    q_low = s(search).lower()
    if q_low:
        items = [x for x in items if q_low in f"{x['doc_no']} {x['cust_code']} {x['cust_name']} {x['ref_inv']} {x['obss_cust']}".lower()]

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_before_vat": round(sum(x["before_vat"] for x in items), 2),
            "total_vat": round(sum(x["vat_amt"] for x in items), 2),
            "total_amount": round(sum(x["total_amt"] for x in items), 2),
            "total_cost": round(sum(x["cost_amt"] for x in items), 2),
            "total_parts": round(sum(x["parts_amt"] for x in items), 2),
            "total_acc": round(sum(x["acc_amt"] for x in items), 2),
        },
    }


def list_mrr220_ap_vouchers(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    select: str = "1",   # 1=เจ้าหนี้อะไหล่, 2=เจ้าหนี้บริการ
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code), s(branch_code)
    d1, d2 = parse_date_to_ymd8(date_from), parse_date_to_ymd8(date_to)
    typ_v = "P" if select == "1" else "S"
    vmap = {
        (s(v[0]), s(v[1])): s(v[2])
        for v in db.execute(text('SELECT TRIM("TYPVM5"), TRIM("VN1VM5"), TRIM("VN2VM5") FROM iszdta."BIKVM5"')).fetchall()
    }

    items: List[Dict[str, Any]] = []
    if select == "1":
        where = ['TRIM(COALESCE("B1STAT",\'\')) = \'A\'']
        params: Dict[str, Any] = {"limit": limit}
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
        rows = db.execute(
            text(f"""
                SELECT "B1DEPT","B1CB09","B1VEND","B1NAME","B1TXNO","B1INDT","B1INVN","B1RCDT",
                       "B1BAMT","B1VAMT","B1CGAB"
                FROM iszdta."LBPINACX"
                WHERE {' AND '.join(where)}
                ORDER BY "B1DEPT","B1CB09","B1VEND","B1RCDT","B1TXNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            vc = s(r["B1VEND"])
            items.append({
                "company_code": s(r["B1DEPT"]), "branch_code": s(r["B1CB09"]),
                "mirai_vendor": vc, "obss_vendor": vmap.get((typ_v, vc), ""),
                "vendor_name": s(r["B1NAME"]), "doc_no": s(r["B1TXNO"]),
                "inv_date": fmt_ymd8(r["B1INDT"]), "ref_no": s(r["B1INVN"]),
                "rec_date": fmt_ymd8(r["B1RCDT"]),
                "before_vat": round(f(r["B1BAMT"]), 2), "vat_amt": round(f(r["B1VAMT"]), 2),
                "total_amt": round(f(r["B1CGAB"]), 2),
            })
    else:
        where = ['TRIM(COALESCE("DGSTAT",\'\')) = \'A\'']
        params = {"limit": limit}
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
        rows = db.execute(
            text(f"""
                SELECT "DGDYCD","DGC8CD","DGVEND","DGNAME","DGDCNO","DGINDT","DGRPNO",
                       "DGHEVA","DGA3VA","DGA0VA"
                FROM iszdta."ASDGREPX"
                WHERE {' AND '.join(where)}
                ORDER BY "DGDYCD","DGC8CD","DGVEND","DGINDT","DGDCNO"
                LIMIT :limit
            """),
            params,
        ).mappings().all()
        for r in rows:
            vc = s(r["DGVEND"])
            items.append({
                "company_code": s(r["DGDYCD"]), "branch_code": s(r["DGC8CD"]),
                "mirai_vendor": vc, "obss_vendor": vmap.get((typ_v, vc), ""),
                "vendor_name": s(r["DGNAME"]), "doc_no": s(r["DGDCNO"]),
                "inv_date": fmt_ymd8(r["DGINDT"]), "ref_no": s(r["DGRPNO"]) or s(r["DGDCNO"]),
                "rec_date": fmt_ymd8(r["DGINDT"]),
                "before_vat": round(f(r["DGHEVA"]), 2), "vat_amt": round(f(r["DGA3VA"]), 2),
                "total_amt": round(f(r["DGA0VA"]), 2),
            })

    q_low = s(search).lower()
    if q_low:
        items = [x for x in items if q_low in f"{x['mirai_vendor']} {x['obss_vendor']} {x['vendor_name']} {x['doc_no']} {x['ref_no']}".lower()]

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_before_vat": round(sum(x["before_vat"] for x in items), 2),
            "total_vat": round(sum(x["vat_amt"] for x in items), 2),
            "total_amount": round(sum(x["total_amt"] for x in items), 2),
        },
    }


def list_mrr230_service_costing(
    db: Session,
    *,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = None,
    month_year: Optional[str] = None,
    select: str = "ALL",   # 1=เงินสด(24), 2=เงินเชื่อ(25), ALL=ทั้งหมด
    search: Optional[str] = None,
    limit: int = 2000,
) -> Dict[str, Any]:
    cmp_c, brn_c = s(company_code), s(branch_code)
    where = ['TRIM(COALESCE(d."EDSTAT",\'\')) = \'A\'', 'TRIM(COALESCE(d."EDSATP",\'\')) <> \'\'']
    params: Dict[str, Any] = {"limit": limit}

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
    if select == "1":
        where.append('TRIM(COALESCE(d."EDSATP",\'\')) = \'24\'')
    elif select == "2":
        where.append('TRIM(COALESCE(d."EDSATP",\'\')) = \'25\'')

    rows = db.execute(
        text(f"""
            SELECT d."EDDYCD",d."EDC8CD",d."EDSATP",d."EDINVN",d."EDAADT",
                   d."EDREPN",d."EDDNNO",d."EDTOTP",d."EDTOTA",
                   TRIM(COALESCE(x."EACNAM",'')) AS cust_name
            FROM iszdta."ASEAREPD" d
            LEFT JOIN iszdta."ASEAREPX" x
              ON COALESCE(x."EAYEAR",0) = COALESCE(d."EDYEAR",0)
             AND TRIM(COALESCE(x."EADYCD",'')) = TRIM(COALESCE(d."EDDYCD",''))
             AND TRIM(COALESCE(x."EAC8CD",'')) = TRIM(COALESCE(d."EDC8CD",''))
             AND TRIM(COALESCE(x."EADOCD",'')) = '171'
             AND TRIM(COALESCE(x."EADNNO",'')) = TRIM(COALESCE(d."EDDNNO",''))
             AND COALESCE(x."EADSEQ",0) = 1
            WHERE {' AND '.join(where)}
            ORDER BY d."EDDYCD", d."EDC8CD", d."EDSATP", d."EDAADT", d."EDINVN"
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    q_low = s(search).lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        satp = s(r["EDSATP"])
        p_cost, a_cost = round(f(r["EDTOTP"]), 2), round(f(r["EDTOTA"]), 2)
        item = {
            "company_code": s(r["EDDYCD"]), "branch_code": s(r["EDC8CD"]),
            "sale_type": satp,
            "sale_type_label": "เงินสด" if satp == "24" else "เงินเชื่อ",
            "invoice_no": s(r["EDINVN"]), "doc_date": fmt_ymd8(r["EDAADT"]),
            "customer_name": s(r["cust_name"]), "repair_no": s(r["EDREPN"]),
            "ref_doc_no": s(r["EDDNNO"]),
            "parts_cost": p_cost, "acc_cost": a_cost, "total_cost": round(p_cost + a_cost, 2),
        }
        if q_low and q_low not in f"{item['invoice_no']} {item['customer_name']} {item['repair_no']} {item['ref_doc_no']}".lower():
            continue
        items.append(item)

    return {
        "total": len(items),
        "items": items,
        "summary": {
            "total_records": len(items),
            "total_parts_cost": round(sum(x["parts_cost"] for x in items), 2),
            "total_acc_cost": round(sum(x["acc_cost"] for x in items), 2),
            "total_cost": round(sum(x["total_cost"] for x in items), 2),
        },
    }
