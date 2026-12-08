"""
ARQ110C Service Engine — สอบถามข้อมูลระบบลูกหนี้การค้า (Inquiry A/R Information By Customer)
Blueprint: IBM AS/400 ISZLIB/ARSRC ARQ110C, ARQ110S (22 Formats), ARQ110 (61/61 Subroutines)
Database: PostgreSQL schema iszdta ONLY (READ-ONLY)
"""
import datetime
import re
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session


def _r2(val: Any) -> float:
    try:
        return round(float(val or 0.0), 2)
    except Exception:
        return 0.0


def _fmt_dmy(num_date: Any) -> str:
    if not num_date:
        return ""
    try:
        n = int(num_date)
    except Exception:
        return str(num_date)
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return s


def _fmt_cust_code(raw: str) -> str:
    s = (raw or "").strip()
    if len(s) >= 2 and s[0] in ("1", "2") and "-" not in s[:2]:
        return f"{s[0]}-{s[1:]}"
    return s


def _parse_dmy_to_ymd_and_date(d_str: Optional[str]) -> Tuple[int, Optional[datetime.date]]:
    if not d_str or not str(d_str).strip():
        return 0, None
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    if s.isdigit() and len(s) == 6:
        dd, mm, yyyy = int(s[0:2]), int(s[2:4]), 2000 + int(s[4:6])
    else:
        parts = s.split("/")
        if len(parts) != 3 or not all(p.isdigit() for p in parts):
            return 0, None
        if len(parts[0]) == 4:
            yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
        else:
            dd, mm = int(parts[0]), int(parts[1])
            yr = int(parts[2])
            yyyy = (2000 + yr) if len(parts[2]) == 2 else ((yr - 543) if yr >= 2400 else yr)
    try:
        dt = datetime.date(yyyy, mm, dd)
    except ValueError:
        return 0, None
    return int(f"{str(dt.year)[-2:]}{dt.month:02d}{dt.day:02d}"), dt


def _parse_ymd_to_date(ymd: Any) -> Optional[datetime.date]:
    try:
        n = int(ymd or 0)
    except Exception:
        return None
    if n <= 0:
        return None
    s = str(n).zfill(6)
    if len(s) == 8:
        yyyy, mm, dd = int(s[0:4]), int(s[4:6]), int(s[6:8])
    else:
        s = s[-6:]
        yy, mm, dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
        yyyy = (1957 + yy) if yy >= 55 else (2000 + yy)
    try:
        return datetime.date(yyyy, mm, dd)
    except ValueError:
        return None


_NAME_PREFIX_RE = re.compile(
    r"(?:นางสาว|น\.ส\.|นาย|นาง|บริษัท|หจก\.|บจก\.|ห้างหุ้นส่วน|ร้าน|คุณ|ด\.ช\.|ด\.ญ\.)\s*[^\n\r/()]{2,60}"
)
_GENERIC_SV1_KEYWORDS = (
    "ลูกหนี้การค้า",
    "ขาย-รถยนต์",
    "ขายรถยนต์",
    "คืนเงินมัดจำ",
    "รับเงินมัดจำ",
    "เงินสด",
)


def _extract_name_from_narration(nar: str) -> str:
    s = (nar or "").strip()
    if not s:
        return ""
    m = _NAME_PREFIX_RE.search(s)
    if m:
        return " ".join(m.group(0).split())[:60]
    return ""


def _build_customer_name_map(db: Session) -> Dict[str, Dict[str, Any]]:
    """รวบรวมชื่อและข้อมูลพื้นฐานลูกหนี้จาก BIKCM1 -> BIKCMX -> BIKSTY -> BIKRT4 -> BIKRT7 -> BIKSV1"""
    info: Dict[str, Dict[str, Any]] = {}

    for r in db.execute(
        text("""
            SELECT TRIM("CNOCM1") AS cno, TRIM(COALESCE("TNMCM1", '')) AS tnm,
                   TRIM(COALESCE("ENMCM1", '')) AS enm, TRIM(COALESCE("TA1CM1", '')) AS ta1,
                   TRIM(COALESCE("TA2CM1", '')) AS ta2, TRIM(COALESCE("CTPCM1", '')) AS ctp,
                   TRIM(COALESCE("DTLCM1", '')) AS dtl, TRIM(COALESCE("CPSCM1", '')) AS cps,
                   TRIM(COALESCE("REGCM1", '')) AS reg, TRIM(COALESCE("ARECM1", '')) AS are,
                   TRIM(COALESCE("SUBCM1", '')) AS sub, TRIM(COALESCE("AMPCM1", '')) AS amp,
                   TRIM(COALESCE("STSCM1", 'A')) AS sts, COALESCE("SDTCM1", 0) AS sdt
            FROM iszdta."BIKCM1"
            WHERE TRIM(COALESCE("CNOCM1", '')) != ''
        """)
    ).mappings().all():
        cno = r["cno"]
        info[cno] = {
            "customer_code": cno,
            "customer_name": r["tnm"] or r["enm"] or cno,
            "eng_name": r["enm"],
            "address1": r["ta1"],
            "address2": r["ta2"],
            "customer_type": r["ctp"],
            "detailer_code": r["dtl"],
            "contact_person": r["cps"],
            "region": r["reg"],
            "area": r["are"],
            "sub_area": r["sub"],
            "amphur": r["amp"],
            "status": r["sts"] or "A",
            "start_date": _fmt_dmy(r["sdt"]),
            "source": "BIKCM1",
        }

    # บุคคลธรรมดาจาก BIKMAS (1 + 6-digit EPNMAS)
    for r in db.execute(
        text("""
            SELECT
                TRIM(COALESCE(NULLIF(TRIM(m."ETYMAS"), ''), '1')) || LPAD(CAST(CAST(m."EPNMAS" AS BIGINT) AS TEXT), 6, '0') AS cno,
                TRIM(COALESCE(pe."TNMCDE", '')) AS prefix_th,
                TRIM(COALESCE(m."FNMMAS", '')) AS fnm,
                TRIM(COALESCE(m."LNMMAS", '')) AS lnm,
                TRIM(COALESCE(NULLIF(TRIM(m."AD1MAS"), ''), m."RA1MAS", '')) AS ta1,
                TRIM(COALESCE(NULLIF(TRIM(m."AD2MAS"), ''), m."RA2MAS", '')) AS ta2,
                TRIM(COALESCE(NULLIF(TRIM(m."PHNMAS"), ''), m."RTLMAS", '')) AS tel,
                COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') AS sts
            FROM iszdta."BIKMAS" m
            LEFT JOIN LATERAL (
                SELECT p."TNMCDE" FROM iszdta."BIKCDE" p
                WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
                LIMIT 1
            ) pe ON TRUE
            WHERE m."EPNMAS" IS NOT NULL
              AND COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') != 'I'
        """)
    ).mappings().all():
        cno = r["cno"]
        full_name = " ".join(p for p in (r["prefix_th"], r["fnm"], r["lnm"]) if p).strip() or cno
        if cno not in info:
            info[cno] = {
                "customer_code": cno, "customer_name": full_name, "eng_name": "",
                "address1": r["ta1"], "address2": r["ta2"], "customer_type": "01",
                "detailer_code": "", "contact_person": r["tel"], "region": "",
                "area": "", "sub_area": "", "amphur": "", "status": r["sts"] or "A",
                "start_date": "", "source": "BIKMAS",
            }

    for r in db.execute(
        text("""
            SELECT TRIM("CNOCMX") AS cno, TRIM(COALESCE("TNMCMX", '')) AS tnm,
                   TRIM(COALESCE("TA1CMX", '')) AS ta1, TRIM(COALESCE("TA2CMX", '')) AS ta2,
                   TRIM(COALESCE("TELCMX", '')) AS tel, TRIM(COALESCE("TAXCMX", '')) AS tax,
                   TRIM(COALESCE("STSCMX", 'A')) AS sts
            FROM iszdta."BIKCMX"
            WHERE TRIM(COALESCE("CNOCMX", '')) != ''
        """)
    ).mappings().all():
        cno = r["cno"]
        if cno not in info:
            info[cno] = {
                "customer_code": cno, "customer_name": r["tnm"] or cno, "eng_name": "",
                "address1": r["ta1"], "address2": r["ta2"], "customer_type": "",
                "detailer_code": "", "contact_person": r["tel"], "region": "",
                "area": "", "sub_area": "", "amphur": "", "status": r["sts"] or "A",
                "start_date": "", "source": "BIKCMX",
            }
        elif not info[cno]["customer_name"] or info[cno]["customer_name"] == cno:
            if r["tnm"]:
                info[cno]["customer_name"] = r["tnm"]

    for r in db.execute(
        text("""
            SELECT DISTINCT TRIM("CNOSTY") AS cno, TRIM(COALESCE("TCUSTY", "ECUSTY", '')) AS tnm
            FROM iszdta."BIKSTY"
            WHERE TRIM(COALESCE("CNOSTY", '')) != '' AND TRIM(COALESCE("TCUSTY", "ECUSTY", '')) != ''
        """)
    ).mappings().all():
        cno = r["cno"]
        if cno not in info:
            info[cno] = {
                "customer_code": cno, "customer_name": r["tnm"], "eng_name": "",
                "address1": "", "address2": "", "customer_type": "", "detailer_code": "",
                "contact_person": "", "region": "", "area": "", "sub_area": "",
                "amphur": "", "status": "A", "start_date": "", "source": "BIKSTY",
            }

    for tbl, col_c, col_n in (("BIKRT4", "CNORT4", "NARRT4"), ("BIKRT7", "CNORT7", "NARRT7")):
        for r in db.execute(
            text(f'SELECT TRIM("{col_c}") AS cno, TRIM(COALESCE("{col_n}", \'\')) AS nar FROM iszdta."{tbl}" WHERE TRIM(COALESCE("{col_c}", \'\')) != \'\' AND TRIM(COALESCE("{col_n}", \'\')) != \'\'')
        ).mappings().all():
            cno = r["cno"]
            if cno in info:
                continue
            extracted = _extract_name_from_narration(r["nar"])
            if extracted:
                info[cno] = {
                    "customer_code": cno, "customer_name": extracted, "eng_name": "",
                    "address1": "", "address2": "", "customer_type": "", "detailer_code": "",
                    "contact_person": "", "region": "", "area": "", "sub_area": "",
                    "amphur": "", "status": "A", "start_date": "", "source": tbl,
                }

    for r in db.execute(
        text("""
            SELECT TRIM("CNOSV1") AS cno, TRIM(COALESCE("TNMSV1", '')) AS tnm
            FROM iszdta."BIKSV1"
            WHERE TRIM(COALESCE("CNOSV1", '')) != '' AND TRIM(COALESCE("TNMSV1", '')) != ''
        """)
    ).mappings().all():
        cno = r["cno"]
        if cno in info:
            continue
        tnm = r["tnm"]
        extracted = _extract_name_from_narration(tnm)
        best = extracted if extracted else ("" if any(k in tnm for k in _GENERIC_SV1_KEYWORDS) else tnm)
        if best:
            info[cno] = {
                "customer_code": cno, "customer_name": best, "eng_name": "",
                "address1": "", "address2": "", "customer_type": "", "detailer_code": "",
                "contact_person": "", "region": "", "area": "", "sub_area": "",
                "amphur": "", "status": "A", "start_date": "", "source": "BIKSV1",
            }
    return info


def _get_cde_map(db: Session, cid: str) -> Dict[str, str]:
    rows = db.execute(
        text('SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", \'\')) AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = :cid AND COALESCE(TRIM("STSCDE"), \'A\') != \'I\''),
        {"cid": cid},
    ).mappings().all()
    return {r["code"]: r["name"] for r in rows if r["code"]}


def _get_doc_code_map(db: Session) -> Dict[str, Dict[str, str]]:
    rows = db.execute(
        text('SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("ABBCDE", \'\')) AS abb, TRIM(COALESCE("TNMCDE", "ENMCDE", \'\')) AS name FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DC\' AND COALESCE(TRIM("STSCDE"), \'A\') != \'I\'')
    ).mappings().all()
    return {r["code"]: {"abb": r["abb"] or r["code"], "name": r["name"] or r["code"]} for r in rows if r["code"]}


def get_arq110_metadata(db: Session, company_code: str = "99") -> Dict[str, Any]:
    def _opt(cid: str, extra: str = "", params: Optional[Dict[str, Any]] = None):
        rows = db.execute(
            text(f"""
                SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = :cid AND COALESCE(TRIM("STSCDE"), 'A') != 'I' {extra}
                ORDER BY (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
                         (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
            """),
            {"cid": cid, **(params or {})},
        ).mappings().all()
        return [{"code": r["code"], "name": r["name"]} for r in rows if r["code"]]

    companies = _opt("CM")
    branches_raw = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS full_code, TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN' AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY TRIM("CNOCDE") ASC
        """)
    ).mappings().all()
    branches = []
    seen_brn = set()
    for b in branches_raw:
        fc = (b["full_code"] or "").strip()
        if not fc:
            continue
        if len(fc) == 4:
            cc, bc = fc[:2], fc[2:]
        else:
            cc, bc = company_code, fc[-2:]
        if (cc, bc) not in seen_brn:
            seen_brn.add((cc, bc))
            branches.append({"code": bc, "company_code": cc, "name": b["name"] or ""})

    departments = _opt("DP")
    customer_types = _opt("CT")
    doc_codes_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("ABBCDE", '')) AS abb,
                   TRIM(COALESCE("TNMCDE", "ENMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'DC' AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
              AND TRIM("CNOCDE") IN ('101','111','112','113','115','125','131','133','151','153','154','171','175')
            ORDER BY TRIM("CNOCDE") ASC
        """)
    ).mappings().all()
    doc_codes = [{"code": r["code"], "abb": r["abb"], "name": r["name"]} for r in doc_codes_rows]

    frames = db.execute(
        text("""
            SELECT TRIM("SERSTY") AS frame_no, TRIM(COALESCE("SNOSTY", '')) AS style_desc,
                   TRIM(COALESCE("CNOSTY", '')) AS customer_code,
                   TRIM(COALESCE("TCUSTY", "ECUSTY", '')) AS customer_name
            FROM iszdta."BIKSTY"
            WHERE TRIM(COALESCE("SERSTY", '')) != '' AND COALESCE(TRIM("STSSTY"), 'A') != 'I'
            ORDER BY TRIM("SERSTY") ASC
            LIMIT 200
        """)
    ).mappings().all()

    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "customer_types": customer_types,
        "doc_codes": doc_codes,
        "frames": [dict(f) for f in frames],
    }


def query_arq110_customers(
    db: Session,
    search: Optional[str] = None,
    customer_type: Optional[str] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    limit: int = 500,
    customer_group: Optional[str] = "ALL",
) -> Dict[str, Any]:
    """F1 — ค้นหารายชื่อลูกหนี้ (SCRDA01) รวมลูกหนี้จาก BIKCM1, BIKCMX, BIKAM1, BIKAM3, BIKOM1 แยกประเภท 1=บุคคล, 2=บริษัท"""
    name_map = _build_customer_name_map(db)
    ct_map = _get_cde_map(db, "CT")
    dl_map = _get_cde_map(db, "DL")

    codes_sql = """
        SELECT DISTINCT cno FROM (
            SELECT TRIM("CNOCM1") AS cno FROM iszdta."BIKCM1" WHERE TRIM(COALESCE("CNOCM1", '')) != ''
            UNION
            SELECT TRIM("CNOCMX") AS cno FROM iszdta."BIKCMX" WHERE TRIM(COALESCE("CNOCMX", '')) != ''
            UNION
            SELECT TRIM("CNOAM1") AS cno FROM iszdta."BIKAM1" WHERE TRIM(COALESCE("CNOAM1", '')) != ''
            UNION
            SELECT TRIM("CNOAM3") AS cno FROM iszdta."BIKAM3" WHERE TRIM(COALESCE("CNOAM3", '')) != ''
            UNION
            SELECT TRIM("CNOOM1") AS cno FROM iszdta."BIKOM1" WHERE TRIM(COALESCE("CNOOM1", '')) != ''
        ) u
    """
    all_codes = [r[0] for r in db.execute(text(codes_sql)).fetchall() if r[0]]

    # Pre-aggregate open balance & doc count from BIKAM1
    bal_where = ["COALESCE(TRIM(\"STSAM1\"), 'A') != 'I'"]
    bal_params: Dict[str, Any] = {}
    if company_code and company_code.upper() != "ALL":
        bal_where.append('TRIM("CMPAM1") = :cmp')
        bal_params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        bal_where.append('TRIM("BRNAM1") = :brn')
        bal_params["brn"] = branch_code.strip()[:2]
    bal_rows = db.execute(
        text(f"""
            SELECT TRIM("CNOAM1") AS cno,
                   COUNT(*) AS doc_count,
                   SUM(COALESCE("BALAM1", 0)) AS open_balance
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(bal_where)}
            GROUP BY TRIM("CNOAM1")
        """),
        bal_params,
    ).mappings().all()
    bal_map = {r["cno"]: {"doc_count": int(r["doc_count"] or 0), "open_balance": _r2(r["open_balance"])} for r in bal_rows}

    q = (search or "").strip().lower()
    q_nodash = q.replace("-", "")
    ct_f = (customer_type or "").strip()
    cg_f = (customer_group or "ALL").strip().upper()

    items: List[Dict[str, Any]] = []
    for cno in all_codes:
        grp = "1" if cno.startswith("1") else ("2" if cno.startswith("2") else "")
        if cg_f in ("1", "2") and grp != cg_f:
            continue
        grp_label = "บุคคลธรรมดา" if grp == "1" else ("บริษัท / นิติบุคคล" if grp == "2" else "-")
        meta = name_map.get(cno) or {
            "customer_code": cno, "customer_name": f"รหัสลูกหนี้ {cno}", "eng_name": "",
            "address1": "", "address2": "", "customer_type": "", "detailer_code": "",
            "contact_person": "", "region": "", "area": "", "sub_area": "", "amphur": "",
            "status": "A", "start_date": "", "source": "BIKAM1",
        }
        if ct_f and ct_f.upper() != "ALL" and meta["customer_type"] != ct_f:
            continue
        if q:
            hay = f"{cno} {_fmt_cust_code(cno)} {meta['customer_name']} {meta['eng_name']} {meta['address1']} {meta['address2']}".lower()
            if q not in hay and q_nodash not in hay:
                continue
        binfo = bal_map.get(cno, {"doc_count": 0, "open_balance": 0.0})
        items.append({
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_group": grp,
            "customer_group_label": grp_label,
            "customer_name": meta["customer_name"],
            "eng_name": meta["eng_name"],
            "address": f"{meta['address1']} {meta['address2']}".strip(),
            "address1": meta["address1"],
            "address2": meta["address2"],
            "customer_type": meta["customer_type"],
            "customer_type_name": ct_map.get(meta["customer_type"], grp_label),
            "detailer_code": meta["detailer_code"],
            "detailer_name": dl_map.get(meta["detailer_code"], meta["detailer_code"] or "-"),
            "contact_person": meta["contact_person"],
            "status": meta["status"],
            "doc_count": binfo["doc_count"],
            "open_balance": binfo["open_balance"],
        })

    items.sort(key=lambda x: (1 if x["customer_code"][:1].isdigit() else 0, x["customer_code"].zfill(10) if x["customer_code"].isdigit() else x["customer_code"]))
    total_open = _r2(sum(i["open_balance"] for i in items))
    return {
        "total": len(items),
        "total_open_balance": total_open,
        "items": items[:limit],
    }


def query_arq110_co_outstanding(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    department_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    year: Optional[int] = None,
    order_no: Optional[str] = None,
    frame_no: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = "OUTSTANDING",
) -> Dict[str, Any]:
    """F2 — สอบถามใบสั่งขายค้างส่ง (SCRDA02 — BIKOM1 + BIKPM1)"""
    name_map = _build_customer_name_map(db)
    conds = ['TRIM(COALESCE(o."DCDOM1", \'101\')) = \'101\'']
    params: Dict[str, Any] = {}

    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM(o."CMPOM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM(o."BRNOM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if department_code and department_code.upper() != "ALL":
        conds.append('TRIM(o."DEPOM1") = :dep')
        params["dep"] = department_code.strip()[:2]
    if customer_code and customer_code.strip():
        conds.append('UPPER(TRIM(o."CNOOM1")) LIKE :cno')
        params["cno"] = f"%{customer_code.strip().upper().replace('-', '')[:10]}%"
    if year and int(year) > 0:
        conds.append('o."YAROM1" = :yar')
        params["yar"] = int(year) % 100
    if order_no and order_no.strip():
        digits = "".join(filter(str.isdigit, order_no))
        if digits:
            conds.append('o."ORDOM1" = :ord')
            params["ord"] = int(digits)
    if frame_no and frame_no.strip():
        conds.append('UPPER(TRIM(COALESCE(o."SEROM1", \'\'))) LIKE :ser')
        params["ser"] = f"%{frame_no.strip().upper()}%"

    ymd_f, _ = _parse_dmy_to_ymd_and_date(date_from)
    ymd_t, _ = _parse_dmy_to_ymd_and_date(date_to)
    if ymd_f > 0:
        conds.append('o."ODTOM1" >= :df')
        params["df"] = ymd_f
    if ymd_t > 0:
        conds.append('o."ODTOM1" <= :dt')
        params["dt"] = ymd_t

    sf = (status_filter or "OUTSTANDING").strip().upper()
    if sf == "OUTSTANDING":
        conds.append('COALESCE(TRIM(o."STSOM1"), \'A\') = \'A\' AND (COALESCE(o."BO1OM1", 0) != 0 OR COALESCE(o."BO2OM1", 0) != 0)')
    elif sf == "DELIVERED":
        conds.append('COALESCE(TRIM(o."STSOM1"), \'A\') = \'A\' AND COALESCE(o."BO1OM1", 0) = 0 AND COALESCE(o."BO2OM1", 0) = 0')
    elif sf == "CANCELLED":
        conds.append('COALESCE(TRIM(o."STSOM1"), \'A\') = \'I\'')

    rows = db.execute(
        text(f"""
            SELECT o."YAROM1" AS yar, TRIM(o."CMPOM1") AS cmp, TRIM(o."BRNOM1") AS brn,
                   TRIM(COALESCE(o."DEPOM1", '')) AS dep, o."ORDOM1" AS ord_no, o."SEQOM1" AS seq,
                   o."ODTOM1" AS odt, TRIM(COALESCE(o."STSOM1", 'A')) AS sts,
                   TRIM(COALESCE(o."CNOOM1", '')) AS cno,
                   TRIM(COALESCE(o."SEROM1", '')) AS ser,
                   TRIM(COALESCE(st."SNOSTY", '')) AS style_desc,
                   TRIM(COALESCE(o."PRDOM1", '')) AS prd,
                   TRIM(COALESCE(p."TN1PM1", p."EN1PM1", o."PRDOM1", '')) AS prd_name,
                   COALESCE(p."CVTPM1", 1) AS cvt,
                   COALESCE(o."QO1OM1", 0) AS qo1, COALESCE(o."QO2OM1", 0) AS qo2,
                   COALESCE(o."BO1OM1", 0) AS bo1, COALESCE(o."BO2OM1", 0) AS bo2,
                   COALESCE(o."UP1OM1", 0) AS up1, COALESCE(o."NATOM1", o."SATOM1", 0) AS net_amt,
                   TRIM(COALESCE(o."APPOM1", 'N')) AS app
            FROM iszdta."BIKOM1" o
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(o."PRDOM1")
            LEFT JOIN iszdta."BIKSTY" st ON TRIM(st."SERSTY") = TRIM(o."SEROM1")
            WHERE {' AND '.join(conds)}
            ORDER BY o."YAROM1" DESC, o."ORDOM1" DESC, o."SEQOM1" ASC
            LIMIT 500
        """),
        params,
    ).mappings().all()

    dp_map = _get_cde_map(db, "DP")
    items: List[Dict[str, Any]] = []
    tot_qo1 = tot_qo2 = tot_bo1 = tot_bo2 = 0
    tot_amt = 0.0
    for r in rows:
        cvt = max(1, int(r["cvt"] or 1))
        qo1, qo2 = int(r["qo1"] or 0), int(r["qo2"] or 0)
        bo1, bo2 = int(r["bo1"] or 0), int(r["bo2"] or 0)
        if bo1 < 0 and bo2 > 0 and cvt > 1:
            bo1 += 1
            bo2 -= cvt
        cno = r["cno"]
        sts = r["sts"]
        is_locked = sts == "I" or bo1 != qo1 or bo2 != qo2
        amt = _r2(r["net_amt"] or (qo1 * float(r["up1"] or 0)))
        tot_qo1 += qo1
        tot_qo2 += qo2
        tot_bo1 += bo1
        tot_bo2 += bo2
        if sts != "I":
            tot_amt = _r2(tot_amt + amt)
        items.append({
            "year": int(r["yar"] or 0),
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "department_code": r["dep"],
            "department_name": dp_map.get(r["dep"], ""),
            "acct_type": f"{r['cmp']}{r['dep']}",
            "order_no": str(int(r["ord_no"] or 0)).zfill(6),
            "seq": int(r["seq"] or 1),
            "order_date": _fmt_dmy(r["odt"]),
            "status": sts,
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
            "frame_no": r["ser"],
            "style_desc": r["style_desc"],
            "product_code": r["prd"],
            "product_name": r["prd_name"],
            "qty_1": qo1,
            "qty_2": qo2,
            "bal_1": bo1,
            "bal_2": bo2,
            "unit_price": _r2(r["up1"]),
            "amount": amt,
            "is_approved": r["app"] == "Y",
            "is_locked": is_locked,
        })
    return {
        "total": len(items),
        "summary": {
            "total_qty_1": tot_qo1, "total_qty_2": tot_qo2,
            "total_bal_1": tot_bo1, "total_bal_2": tot_bo2,
            "total_amount": tot_amt,
        },
        "items": items,
    }


def query_arq110_co_statement(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    department_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    year: Optional[int] = None,
    order_no: Optional[str] = None,
    frame_no: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    by_style: bool = False,
) -> Dict[str, Any]:
    """F3 (SCRDA03) & F4 (SCRDA07) — ความเคลื่อนไหวใบสั่งขาย + ใบส่งของ/ใบกำกับ (BIKOM1 LEFT JOIN BIKOM2 + BIKSTY)"""
    name_map = _build_customer_name_map(db)
    conds = ['TRIM(COALESCE(o."DCDOM1", \'101\')) = \'101\'']
    params: Dict[str, Any] = {}

    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM(o."CMPOM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM(o."BRNOM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if department_code and department_code.upper() != "ALL":
        conds.append('TRIM(o."DEPOM1") = :dep')
        params["dep"] = department_code.strip()[:2]
    if customer_code and customer_code.strip():
        conds.append('UPPER(TRIM(o."CNOOM1")) LIKE :cno')
        params["cno"] = f"%{customer_code.strip().upper().replace('-', '')[:10]}%"
    if year and int(year) > 0:
        conds.append('o."YAROM1" = :yar')
        params["yar"] = int(year) % 100
    if order_no and order_no.strip():
        digits = "".join(filter(str.isdigit, order_no))
        if digits:
            conds.append('o."ORDOM1" = :ord')
            params["ord"] = int(digits)
    if frame_no and frame_no.strip():
        conds.append('UPPER(TRIM(COALESCE(o."SEROM1", \'\'))) LIKE :ser')
        params["ser"] = f"%{frame_no.strip().upper()}%"
    elif by_style:
        conds.append('TRIM(COALESCE(o."SEROM1", \'\')) != \'\'')

    ymd_f, _ = _parse_dmy_to_ymd_and_date(date_from)
    ymd_t, _ = _parse_dmy_to_ymd_and_date(date_to)
    if ymd_f > 0:
        conds.append('o."ODTOM1" >= :df')
        params["df"] = ymd_f
    if ymd_t > 0:
        conds.append('o."ODTOM1" <= :dt')
        params["dt"] = ymd_t

    order_rows = db.execute(
        text(f"""
            SELECT o."YAROM1" AS yar, TRIM(o."CMPOM1") AS cmp, TRIM(o."BRNOM1") AS brn,
                   TRIM(COALESCE(o."DEPOM1", '')) AS dep, o."ORDOM1" AS ord_no, o."SEQOM1" AS seq,
                   o."ODTOM1" AS odt, TRIM(COALESCE(o."STSOM1", 'A')) AS sts,
                   TRIM(COALESCE(o."CNOOM1", '')) AS cno, TRIM(COALESCE(o."SEROM1", '')) AS ser,
                   TRIM(COALESCE(st."SNOSTY", '')) AS style_desc,
                   TRIM(COALESCE(o."PRDOM1", '')) AS prd,
                   TRIM(COALESCE(p."TN1PM1", p."EN1PM1", o."PRDOM1", '')) AS prd_name,
                   COALESCE(p."CVTPM1", 1) AS cvt,
                   COALESCE(o."QO1OM1", 0) AS qo1, COALESCE(o."QO2OM1", 0) AS qo2,
                   COALESCE(o."BO1OM1", 0) AS bo1, COALESCE(o."BO2OM1", 0) AS bo2,
                   COALESCE(o."UP1OM1", 0) AS up1, COALESCE(o."NATOM1", o."SATOM1", 0) AS net_amt
            FROM iszdta."BIKOM1" o
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(o."PRDOM1")
            LEFT JOIN iszdta."BIKSTY" st ON TRIM(st."SERSTY") = TRIM(o."SEROM1")
            WHERE {' AND '.join(conds)}
            ORDER BY o."YAROM1" DESC, o."ORDOM1" DESC, o."SEQOM1" ASC
            LIMIT 250
        """),
        params,
    ).mappings().all()

    style_header = None
    if frame_no and frame_no.strip():
        st_row = db.execute(
            text('SELECT TRIM("SERSTY") AS frame_no, TRIM(COALESCE("SNOSTY", \'\')) AS style_desc, TRIM(COALESCE("CNOSTY", \'\')) AS customer_code, TRIM(COALESCE("TCUSTY", "ECUSTY", \'\')) AS customer_name FROM iszdta."BIKSTY" WHERE UPPER(TRIM("SERSTY")) = :s LIMIT 1'),
            {"s": frame_no.strip().upper()},
        ).mappings().first()
        if st_row:
            style_header = dict(st_row)

    dp_map = _get_cde_map(db, "DP")
    items: List[Dict[str, Any]] = []
    tot_qo1 = tot_ship1 = tot_bal1 = 0
    tot_amt = 0.0
    for r in order_rows:
        cvt = max(1, int(r["cvt"] or 1))
        qo1, qo2 = int(r["qo1"] or 0), int(r["qo2"] or 0)
        ord_up1 = float(r["up1"] or 0)
        ord_amt = _r2(r["net_amt"] or (qo1 * ord_up1))
        if r["sts"] != "I":
            tot_amt = _r2(tot_amt + ord_amt)
        cno = r["cno"]
        ord_fmt = str(int(r["ord_no"] or 0)).zfill(6)
        tot_qo1 += qo1

        delivs = db.execute(
            text("""
                SELECT TRIM("DCDOM2") AS dcd, "DNOOM2" AS dno, "IDTOM2" AS idt,
                       COALESCE("SQ1OM2", 0) AS sq1, COALESCE("SQ2OM2", 0) AS sq2,
                       COALESCE("UP1OM2", 0) AS up1, COALESCE("UP2OM2", 0) AS up2,
                       COALESCE("PDCOM2", 0) AS pdc,
                       TRIM(COALESCE("STSOM2", 'A')) AS sts
                FROM iszdta."BIKOM2"
                WHERE TRIM("CMPOM2") = :cmp AND TRIM("BRNOM2") = :brn
                  AND "YAROM2" = :yar AND "RNOOM2" = :ord AND "RSQOM2" = :seq
                  AND COALESCE(TRIM("STSOM2"), 'A') != 'I'
                ORDER BY "IDTOM2" ASC, "DNOOM2" ASC
            """),
            {"cmp": r["cmp"], "brn": r["brn"], "yar": int(r["yar"] or 0), "ord": int(r["ord_no"] or 0), "seq": int(r["seq"] or 1)},
        ).mappings().all()

        rem1, rem2 = qo1, qo2
        is_ord_locked = r["sts"] == "I" or len(delivs) > 0
        items.append({
            "row_type": "ORDER",
            "department_code": r["dep"],
            "department_name": dp_map.get(r["dep"], ""),
            "acct_type": f"{r['cmp']}{r['dep']}",
            "doc_code": "101",
            "doc_code_label": "ใบสั่งขาย",
            "doc_no": ord_fmt,
            "order_no": ord_fmt,
            "doc_date": _fmt_dmy(r["odt"]),
            "status": r["sts"],
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
            "frame_no": r["ser"],
            "style_desc": r["style_desc"],
            "product_code": r["prd"],
            "product_name": r["prd_name"],
            "qty_1": qo1,
            "qty_2": qo2,
            "bal_1": qo1,
            "bal_2": qo2,
            "amount": ord_amt,
            "is_locked": is_ord_locked,
        })

        for d in delivs:
            sq1, sq2 = int(d["sq1"] or 0), int(d["sq2"] or 0)
            d_up1 = float(d["up1"] or 0) or ord_up1
            d_up2 = float(d["up2"] or 0)
            d_pdc = float(d["pdc"] or 0)
            d_gross = (sq1 * d_up1) + (sq2 * d_up2)
            deliv_amt = _r2(d_gross * (1.0 - d_pdc / 100.0) if d_pdc > 0 else d_gross)
            tot_ship1 += sq1
            rem_minor = (rem1 * cvt + rem2) - (sq1 * cvt + sq2)
            rem1, rem2 = (divmod(rem_minor, cvt) if rem_minor >= 0 else (rem1 - sq1, rem2 - sq2))
            dcd_lbl = "ใบกำกับ" if d["dcd"] in ("111", "112", "113") else d["dcd"]
            items.append({
                "row_type": "DELIVERY",
                "department_code": r["dep"],
                "department_name": dp_map.get(r["dep"], ""),
                "acct_type": f"{r['cmp']}{r['dep']}",
                "doc_code": d["dcd"],
                "doc_code_label": dcd_lbl,
                "doc_no": str(int(d["dno"] or 0)).zfill(6),
                "order_no": ord_fmt,
                "doc_date": _fmt_dmy(d["idt"]),
                "status": d["sts"],
                "customer_code": cno,
                "customer_code_fmt": _fmt_cust_code(cno),
                "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
                "frame_no": r["ser"],
                "style_desc": r["style_desc"],
                "product_code": r["prd"],
                "product_name": r["prd_name"],
                "qty_1": sq1,
                "qty_2": sq2,
                "bal_1": rem1,
                "bal_2": rem2,
                "amount": deliv_amt,
                "is_locked": True,
            })
        tot_bal1 += rem1

    return {
        "total": len(items),
        "style_header": style_header,
        "summary": {
            "total_order_qty": tot_qo1,
            "total_shipped_qty": tot_ship1,
            "total_balance_qty": tot_bal1,
            "total_amount": tot_amt,
        },
        "items": items,
    }


def query_arq110_fix_info(
    db: Session,
    customer_code: Optional[str] = None,
    direction: str = "current",
) -> Dict[str, Any]:
    """F5 — ข้อมูลหลักลูกหนี้ (SCRN02 — BIKCM1 + BIKCMX + BIKCDE RG/AR/SA/AC/CT/DL พร้อมเลื่อนก่อนหน้า/ถัดไป)"""
    name_map = _build_customer_name_map(db)
    sorted_codes = sorted(
        name_map.keys(),
        key=lambda x: (1 if x[:1].isdigit() else 0, x.zfill(10) if x.isdigit() else x),
    )
    if not sorted_codes:
        return {"found": False, "customer": None, "has_prev": False, "has_next": False}

    target = (customer_code or "").strip().replace("-", "")
    if not target:
        idx = 0
    elif target in name_map:
        idx = sorted_codes.index(target)
        if direction == "prev" and idx > 0:
            idx -= 1
        elif direction == "next" and idx < len(sorted_codes) - 1:
            idx += 1
    else:
        idx = next((i for i, c in enumerate(sorted_codes) if c >= target), 0)

    cno = sorted_codes[idx]
    m = name_map[cno]
    rg_map = _get_cde_map(db, "RG")
    ar_map = _get_cde_map(db, "AR")
    sa_map = _get_cde_map(db, "SA")
    ac_map = _get_cde_map(db, "AC")
    ct_map = _get_cde_map(db, "CT")
    dl_map = _get_cde_map(db, "DL")

    cmx = db.execute(
        text('SELECT TRIM(COALESCE("TAXCMX", \'\')) AS tax, TRIM(COALESCE("TELCMX", \'\')) AS tel, TRIM(COALESCE("BRNCMX", \'\')) AS brn FROM iszdta."BIKCMX" WHERE TRIM("CNOCMX") = :c LIMIT 1'),
        {"c": cno},
    ).mappings().first()

    are, sub, amp = m["area"], m["sub_area"], m["amphur"]
    return {
        "found": True,
        "has_prev": idx > 0,
        "has_next": idx < len(sorted_codes) - 1,
        "prev_code": sorted_codes[idx - 1] if idx > 0 else "",
        "next_code": sorted_codes[idx + 1] if idx < len(sorted_codes) - 1 else "",
        "customer": {
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": m["customer_name"],
            "eng_name": m["eng_name"],
            "status": m["status"],
            "address1": m["address1"],
            "address2": m["address2"],
            "region_code": m["region"],
            "region_name": rg_map.get(m["region"], ""),
            "area_code": are,
            "area_name": ar_map.get(are, ""),
            "sub_area_code": sub,
            "sub_area_name": sa_map.get(f"{are}{sub}", sa_map.get(sub, "")),
            "amphur_code": amp,
            "amphur_name": ac_map.get(f"{are}{sub}{amp}", ac_map.get(amp, "")),
            "customer_type": m["customer_type"],
            "customer_type_name": ct_map.get(m["customer_type"], ""),
            "detailer_code": m["detailer_code"],
            "detailer_name": dl_map.get(m["detailer_code"], ""),
            "contact_person": m["contact_person"] or (cmx["tel"] if cmx else ""),
            "tax_id": cmx["tax"] if cmx else "",
            "branch_code_tax": cmx["brn"] if cmx else "",
            "start_date": m["start_date"],
        },
    }


def query_arq110_outstanding(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    department_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    doc_no: Optional[str] = None,
    frame_no: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status_filter: Optional[str] = "OUTSTANDING",
) -> Dict[str, Any]:
    """F6 — หนี้คงค้างรายเอกสาร (SCRDA04 — BIKAM1 + BIKCDE 'DC') ไม่รวมเอกสารเช็ค (PDC/CHQ ซึ่งดูใน F11)"""
    name_map = _build_customer_name_map(db)
    dc_map = _get_doc_code_map(db)
    cheque_dcds = sorted(
        {"175", "135", "155"}
        | {k for k, v in dc_map.items() if (v.get("abb") or "").strip().upper() in ("PDC", "CHQ")}
    )
    conds = [
        'TRIM(COALESCE("DCDAM1", \'\')) NOT IN (' + ", ".join(f"'{c}'" for c in cheque_dcds) + ')'
    ]
    params: Dict[str, Any] = {}

    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM("CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM("BRNAM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if department_code and department_code.upper() != "ALL":
        conds.append('TRIM("DEPAM1") = :dep')
        params["dep"] = department_code.strip()[:2]
    if customer_code and customer_code.strip():
        conds.append('UPPER(TRIM("CNOAM1")) LIKE :cno')
        params["cno"] = f"%{customer_code.strip().upper().replace('-', '')[:10]}%"
    if doc_code and doc_code.upper() != "ALL":
        conds.append('TRIM("DCDAM1") = :dcd')
        params["dcd"] = doc_code.strip()[:3]
    if doc_no and doc_no.strip():
        conds.append('UPPER(TRIM("DNOAM1")) LIKE :dno')
        params["dno"] = f"%{doc_no.strip().upper()}%"
    if frame_no and frame_no.strip():
        conds.append('UPPER(TRIM(COALESCE("SERAM1", \'\'))) LIKE :ser')
        params["ser"] = f"%{frame_no.strip().upper()}%"

    ymd_f, _ = _parse_dmy_to_ymd_and_date(date_from)
    ymd_t, _ = _parse_dmy_to_ymd_and_date(date_to)
    if ymd_f > 0:
        conds.append('"IDTAM1" >= :df')
        params["df"] = ymd_f
    if ymd_t > 0:
        conds.append('"IDTAM1" <= :dt')
        params["dt"] = ymd_t

    sf = (status_filter or "OUTSTANDING").strip().upper()
    if sf in ("OUTSTANDING", "OPEN"):
        conds.append('COALESCE(TRIM("STSAM1"), \'A\') != \'I\' AND COALESCE("BALAM1", 0) > 0')
    elif sf == "PAID":
        conds.append('COALESCE(TRIM("STSAM1"), \'A\') != \'I\' AND COALESCE("BALAM1", 0) <= 0')
    elif sf == "CANCELLED":
        conds.append('COALESCE(TRIM("STSAM1"), \'A\') = \'I\'')

    rows = db.execute(
        text(f"""
            SELECT "YARAM1" AS yar, TRIM("CMPAM1") AS cmp, TRIM("BRNAM1") AS brn,
                   TRIM(COALESCE("DEPAM1", '')) AS dep, TRIM(COALESCE("CNOAM1", '')) AS cno,
                   TRIM(COALESCE("DCDAM1", '')) AS dcd, TRIM(COALESCE("DNOAM1", '')) AS dno,
                   "SEQAM1" AS seq, "IDTAM1" AS idt, "DDTAM1" AS ddt, "CDTAM1" AS cdt,
                   TRIM(COALESCE("BNKAM1", '')) AS bnk, TRIM(COALESCE("NTEAM1", '')) AS chq_no,
                   TRIM(COALESCE("ATPAM1", 'D')) AS atp, TRIM(COALESCE("FLGAM1", '')) AS flg,
                   TRIM(COALESCE("STSAM1", 'A')) AS sts, TRIM(COALESCE("SERAM1", '')) AS ser,
                   COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(conds)}
            ORDER BY "IDTAM1" DESC, TRIM("DNOAM1") DESC, "SEQAM1" ASC
            LIMIT 500
        """),
        params,
    ).mappings().all()

    dp_map = _get_cde_map(db, "DP")
    items: List[Dict[str, Any]] = []
    tot_amt = tot_bal = 0.0
    for r in rows:
        dcd = r["dcd"]
        atp = r["atp"]
        raw_amt = _r2(r["amt"])
        bal = _r2(r["bal"])
        signed_amt = -raw_amt if (atp == "C" or dcd == "171") and dcd != "175" else raw_amt
        due_ymd = r["cdt"] if dcd == "175" else r["ddt"]
        cno = r["cno"]
        sts = r["sts"]
        is_locked = sts == "I" or r["flg"] == "P" or abs(raw_amt - bal) > 0.009
        if sts != "I":
            tot_amt = _r2(tot_amt + signed_amt)
            tot_bal = _r2(tot_bal + bal)
        dc_info = dc_map.get(dcd, {"abb": dcd, "name": dcd})
        items.append({
            "year": int(r["yar"] or 0),
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "department_code": r["dep"],
            "department_name": dp_map.get(r["dep"], ""),
            "acct_type": f"{r['cmp']}{r['dep']}",
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
            "doc_code": dcd,
            "doc_code_abb": dc_info["abb"],
            "doc_code_name": dc_info["name"],
            "doc_no": r["dno"],
            "seq": int(r["seq"] or 1),
            "doc_date": _fmt_dmy(r["idt"]),
            "due_date": _fmt_dmy(due_ymd),
            "bank_code": r["bnk"],
            "cheque_no": r["chq_no"],
            "frame_no": r["ser"],
            "flag": r["flg"],
            "status": sts,
            "doc_amount": signed_amt,
            "balance_amount": bal,
            "is_locked": is_locked,
        })
    return {
        "total": len(items),
        "summary": {"total_amount": tot_amt, "total_balance": tot_bal},
        "items": items,
    }


def query_arq110_statement(
    db: Session,
    company_code: Optional[str] = "99",
    branch_code: Optional[str] = "00",
    department_code: Optional[str] = None,
    customer_code: Optional[str] = None,
    doc_code: Optional[str] = None,
    doc_no: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Dict[str, Any]:
    """F7 — สเตทเมนท์ลูกหนี้และการตัดชำระ (SCRDA05 — BIKAM1 LEFT JOIN BIKAM2)"""
    name_map = _build_customer_name_map(db)
    dc_map = _get_doc_code_map(db)
    conds = ['COALESCE(TRIM("STSAM1"), \'A\') != \'I\'']
    params: Dict[str, Any] = {}

    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM("CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM("BRNAM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if department_code and department_code.upper() != "ALL":
        conds.append('TRIM("DEPAM1") = :dep')
        params["dep"] = department_code.strip()[:2]
    if customer_code and customer_code.strip():
        conds.append('UPPER(TRIM("CNOAM1")) LIKE :cno')
        params["cno"] = f"%{customer_code.strip().upper().replace('-', '')[:10]}%"
    if doc_code and doc_code.upper() != "ALL":
        conds.append('TRIM("DCDAM1") = :dcd')
        params["dcd"] = doc_code.strip()[:3]
    if doc_no and doc_no.strip():
        conds.append('UPPER(TRIM("DNOAM1")) LIKE :dno')
        params["dno"] = f"%{doc_no.strip().upper()}%"

    ymd_f, _ = _parse_dmy_to_ymd_and_date(date_from)
    ymd_t, _ = _parse_dmy_to_ymd_and_date(date_to)
    if ymd_f > 0:
        conds.append('"IDTAM1" >= :df')
        params["df"] = ymd_f
    if ymd_t > 0:
        conds.append('"IDTAM1" <= :dt')
        params["dt"] = ymd_t

    am1_rows = db.execute(
        text(f"""
            SELECT TRIM("CMPAM1") AS cmp, TRIM("BRNAM1") AS brn, TRIM(COALESCE("DEPAM1", '')) AS dep,
                   TRIM("CNOAM1") AS cno, TRIM("DCDAM1") AS dcd, TRIM("DNOAM1") AS dno,
                   "SEQAM1" AS seq, "IDTAM1" AS idt, "DDTAM1" AS ddt, "CDTAM1" AS cdt,
                   TRIM(COALESCE("BNKAM1", '')) AS bnk, TRIM(COALESCE("NTEAM1", '')) AS chq_no,
                   TRIM(COALESCE("ATPAM1", 'D')) AS atp, TRIM(COALESCE("STSAM1", 'A')) AS sts,
                   COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(conds)}
            ORDER BY "IDTAM1" DESC, TRIM("DNOAM1") DESC, "SEQAM1" ASC
            LIMIT 250
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    tot_dr = tot_cr = tot_bal = 0.0
    for r in am1_rows:
        dcd = r["dcd"]
        cno = r["cno"]
        amt = _r2(r["amt"])
        due_ymd = r["cdt"] if dcd == "175" else r["ddt"]
        dc_info = dc_map.get(dcd, {"abb": dcd, "name": dcd})

        am2_rows = db.execute(
            text("""
                SELECT TRIM("DCDAM2") AS dcd, TRIM(CAST("DNOAM2" AS TEXT)) AS dno, "IDTAM2" AS idt,
                       "DDTAM2" AS ddt, TRIM(COALESCE("BNKAM2", '')) AS bnk,
                       TRIM(COALESCE("NTEAM2", '')) AS chq_no, TRIM(COALESCE("ATPAM2", 'C')) AS atp,
                       COALESCE("AMTAM2", 0) AS amt, TRIM(COALESCE("STSAM2", 'A')) AS sts
                FROM iszdta."BIKAM2"
                WHERE TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
                  AND TRIM("CNOAM2") = :cno AND TRIM("RDCAM2") = :rdc AND TRIM("RDNAM2") = :rdn
                  AND COALESCE(TRIM("STSAM2"), 'A') != 'I'
                ORDER BY "IDTAM2" ASC, "DNOAM2" ASC
            """),
            {"cmp": r["cmp"], "brn": r["brn"], "cno": cno, "rdc": dcd, "rdn": r["dno"]},
        ).mappings().all()

        wdr = amt
        wcr = 0.0
        tot_dr = _r2(tot_dr + amt)
        items.append({
            "row_type": "INVOICE",
            "acct_type": f"{r['cmp']}{r['dep']}",
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
            "doc_code": dcd,
            "doc_code_abb": dc_info["abb"],
            "doc_no": r["dno"],
            "doc_date": _fmt_dmy(r["idt"]),
            "bank_code": r["bnk"],
            "cheque_no": r["chq_no"],
            "due_date": _fmt_dmy(due_ymd),
            "amount": amt,
            "balance_amount": _r2(wdr - wcr) if not am2_rows else None,
            "status": r["sts"],
            "is_cheque": dcd == "175",
            "is_locked": len(am2_rows) > 0,
        })
        for idx2, s in enumerate(am2_rows):
            s_amt = _r2(s["amt"])
            s_dcd = s["dcd"]
            s_info = dc_map.get(s_dcd, {"abb": s_dcd, "name": s_dcd})
            # AS/400 MVE7L1/MVE7L2: ATPAM2='D' -> -AMTAM2 (reduces balance), else +AMTAM2
            signed = -s_amt if s["atp"] in ("C", "D") and s_dcd != "131" and s_dcd != "133" else s_amt
            if s["atp"] == "D" and s_dcd in ("131", "133", "134"):
                wdr = _r2(wdr + s_amt)
                signed = s_amt
            else:
                wcr = _r2(wcr + s_amt)
                signed = -s_amt
                tot_cr = _r2(tot_cr + s_amt)
            is_last = idx2 == len(am2_rows) - 1
            items.append({
                "row_type": "SETTLEMENT",
                "acct_type": "",
                "customer_code": cno,
                "customer_code_fmt": _fmt_cust_code(cno),
                "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
                "doc_code": s_dcd,
                "doc_code_abb": s_info["abb"],
                "doc_no": s["dno"],
                "doc_date": _fmt_dmy(s["idt"]),
                "bank_code": s["bnk"],
                "cheque_no": s["chq_no"],
                "due_date": "" if s["chq_no"] else _fmt_dmy(s["ddt"]),
                "amount": signed,
                "balance_amount": _r2(wdr - wcr) if is_last else None,
                "status": s["sts"],
                "is_cheque": False,
                "is_locked": True,
            })
        tot_bal = _r2(tot_bal + (wdr - wcr))

    return {
        "total": len(items),
        "summary": {"total_debit": tot_dr, "total_credit": tot_cr, "ending_balance": tot_bal},
        "items": items,
    }


def query_arq110_summary(
    db: Session,
    customer_code: str = "",
    direction: Optional[str] = None,
    company_code: str = "99",
    branch_code: str = "ALL",
) -> Dict[str, Any]:
    """F8 (SCRN03): สรุปยอดบัญชีลูกหนี้จาก BIKAM3 พร้อม Prev/Next และยอดค้างจริงจาก BIKAM1"""
    name_map = _build_customer_name_map(db)

    all_codes = sorted(
        {
            r[0]
            for r in db.execute(
                text("""
                    SELECT TRIM("CNOAM3") FROM iszdta."BIKAM3" WHERE TRIM(COALESCE("CNOAM3", '')) != ''
                    UNION
                    SELECT TRIM("CNOAM1") FROM iszdta."BIKAM1" WHERE TRIM(COALESCE("CNOAM1", '')) != ''
                    UNION
                    SELECT TRIM("CNOCM1") FROM iszdta."BIKCM1" WHERE TRIM(COALESCE("CNOCM1", '')) != ''
                """)
            ).fetchall()
            if r[0]
        }
    )

    code = (customer_code or "").strip().upper().replace("-", "")
    if direction in ("prev", "next") and all_codes:
        if code in all_codes:
            idx = all_codes.index(code)
            if direction == "prev" and idx > 0:
                code = all_codes[idx - 1]
            elif direction == "next" and idx < len(all_codes) - 1:
                code = all_codes[idx + 1]
        elif all_codes:
            code = all_codes[0]
    elif not code and all_codes:
        code = all_codes[0]

    cur_idx = all_codes.index(code) if code in all_codes else -1

    row = db.execute(
        text("""
            SELECT
                MAX(TRIM(COALESCE("STSAM3", 'A'))) AS sts,
                MAX(TRIM(COALESCE("ACCAM3", ''))) AS acc,
                MAX(COALESCE("CRTAM3", 0)) AS credit_term,
                MAX(COALESCE("CRLAM3", 0)) AS credit_limit,
                COALESCE(SUM("BFIAM3"), 0) AS balance_forward,
                COALESCE(SUM("MINAM3"), 0) AS mtd_sales_invoice,
                COALESCE(SUM("MRCAM3"), 0) AS mtd_receipt,
                COALESCE(SUM("MCHAM3"), 0) AS mtd_cash_sales,
                COALESCE(SUM("MDNAM3"), 0) AS mtd_debit_note,
                COALESCE(SUM("MCNAM3"), 0) AS mtd_credit_note,
                COALESCE(SUM("MAJAM3"), 0) AS mtd_adjustment,
                COALESCE(SUM("MDSAM3"), 0) AS mtd_discount,
                COALESCE(SUM("MITAM3"), 0) AS mtd_interest,
                COALESCE(SUM("PDCAM3"), 0) AS post_date_cheque_bal,
                COALESCE(SUM("UNCAM3"), 0) AS unclear_cheque_bal,
                COALESCE(SUM("CQRAM3"), 0) AS cheque_return_bal,
                COALESCE(SUM("ADNAM3"), 0) AS advance_debit_note,
                COALESCE(SUM("ACNAM3"), 0) AS advance_credit_note,
                COALESCE(SUM("ARCAM3"), 0) AS advance_payment_bal,
                COALESCE(SUM("YSLAM3"), 0) AS ytd_sales_order,
                COALESCE(SUM("YRCAM3"), 0) AS ytd_receipt
            FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :code
        """),
        {"code": code},
    ).mappings().first()

    # Live open balance snapshot from BIKAM1 (for reconciliation)
    m1_conds = ['TRIM("CNOAM1") = :code', 'COALESCE(TRIM("STSAM1"), \'A\') != \'I\'']
    m1_params: Dict[str, Any] = {"code": code}
    if company_code and company_code.upper() != "ALL":
        m1_conds.append('TRIM("CMPAM1") = :cmp')
        m1_params["cmp"] = company_code.strip()
    if branch_code and branch_code.upper() != "ALL":
        m1_conds.append('TRIM("BRNAM1") = :brn')
        m1_params["brn"] = branch_code.strip()

    live = db.execute(
        text(f"""
            SELECT
                COUNT(*) FILTER (WHERE COALESCE("BALAM1", 0) != 0) AS open_doc_count,
                COALESCE(SUM(CASE WHEN TRIM("DCDAM1") != '175' AND COALESCE("BALAM1", 0) != 0
                    THEN (CASE WHEN TRIM(COALESCE("ATPAM1", 'D')) = 'C' THEN -ABS("BALAM1") ELSE "BALAM1" END) ELSE 0 END), 0) AS live_inv_bal,
                COALESCE(SUM(CASE WHEN TRIM("DCDAM1") = '175' AND COALESCE("BALAM1", 0) != 0
                    THEN "BALAM1" ELSE 0 END), 0) AS live_chq_bal
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(m1_conds)}
        """),
        m1_params,
    ).mappings().first()

    nm = name_map.get(code) or {}
    r = dict(row) if row else {}
    bfi = _r2(r.get("balance_forward"))
    minv = _r2(r.get("mtd_sales_invoice"))
    mch = _r2(r.get("mtd_cash_sales"))
    mrc = _r2(r.get("mtd_receipt"))
    mdn = _r2(r.get("mtd_debit_note"))
    mcn = _r2(r.get("mtd_credit_note"))
    maj = _r2(r.get("mtd_adjustment"))
    ending_bal = _r2(bfi + minv + mch + mdn - mrc - mcn + maj)

    return {
        "customer_code": code,
        "customer_code_fmt": _fmt_cust_code(code),
        "customer_name": nm.get("customer_name") or code,
        "english_name": nm.get("english_name") or "",
        "status": r.get("sts") or nm.get("status") or "A",
        "account_code": r.get("acc") or "",
        "credit_term": int(r.get("credit_term") or 0),
        "credit_limit": _r2(r.get("credit_limit")),
        "balance_forward": bfi,
        "mtd_sales_invoice": minv,
        "mtd_receipt": mrc,
        "mtd_cash_sales": _r2(r.get("mtd_cash_sales")),
        "mtd_debit_note": mdn,
        "mtd_credit_note": mcn,
        "mtd_adjustment": maj,
        "mtd_discount": _r2(r.get("mtd_discount")),
        "mtd_interest": _r2(r.get("mtd_interest")),
        "ending_balance": ending_bal,
        "post_date_cheque_bal": _r2(r.get("post_date_cheque_bal")),
        "unclear_cheque_bal": _r2(r.get("unclear_cheque_bal")),
        "cheque_return_bal": _r2(r.get("cheque_return_bal")),
        "advance_debit_note": _r2(r.get("advance_debit_note")),
        "advance_credit_note": _r2(r.get("advance_credit_note")),
        "advance_payment_bal": _r2(r.get("advance_payment_bal")),
        "ytd_sales_order": _r2(r.get("ytd_sales_order")),
        "ytd_receipt": _r2(r.get("ytd_receipt")),
        "live_open_docs": int((live or {}).get("open_doc_count") or 0),
        "live_invoice_balance": _r2((live or {}).get("live_inv_bal")),
        "live_cheque_balance": _r2((live or {}).get("live_chq_bal")),
        "has_prev": cur_idx > 0,
        "has_next": cur_idx >= 0 and cur_idx < len(all_codes) - 1,
        "position": (cur_idx + 1) if cur_idx >= 0 else 0,
        "total_customers": len(all_codes),
    }


def query_arq110_aging(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    customer_code: str = "",
    as_of_date: Optional[str] = None,
    period_days: int = 30,
) -> Dict[str, Any]:
    """F9 (SCRN04): วิเคราะห์อายุหนี้และเช็คตามวันตั้งต้นและงวดวัน (CLCQ09/CLRC09)"""
    p = max(1, int(period_days or 30))
    _, parsed_dt = _parse_dmy_to_ymd_and_date(as_of_date)
    as_of_dt = parsed_dt or datetime.date.today()
    as_of_str = as_of_dt.strftime("%d/%m/%y")

    name_map = _build_customer_name_map(db)
    code = (customer_code or "").strip().upper().replace("-", "")

    conds = ['COALESCE(TRIM("STSAM1"), \'A\') != \'I\'', 'COALESCE("BALAM1", 0) != 0']
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM("CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM("BRNAM1") = :brn')
        params["brn"] = branch_code.strip()
    if dept_code and dept_code.upper() != "ALL":
        conds.append('TRIM(COALESCE("DEPAM1", \'\')) = :dep')
        params["dep"] = dept_code.strip()
    if code:
        conds.append('UPPER(TRIM("CNOAM1")) LIKE :cno')
        params["cno"] = f"%{code}%"

    rows = db.execute(
        text(f"""
            SELECT TRIM("DCDAM1") AS dcd, TRIM(COALESCE("ATPAM1", 'D')) AS atp,
                   "IDTAM1" AS idt, "DDTAM1" AS ddt, "CDTAM1" AS cdt,
                   COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(conds)}
        """),
        params,
    ).mappings().all()

    def _empty_side() -> Dict[str, Any]:
        return {
            "not_yet_due": [0.0, 0.0, 0.0, 0.0],
            "over_due": [0.0, 0.0, 0.0, 0.0],
            "not_yet_due_total": 0.0,
            "over_due_total": 0.0,
            "total": 0.0,
            "doc_count": 0,
        }

    inv = _empty_side()
    chq = _empty_side()

    for r in rows:
        dcd = r["dcd"]
        bal = _r2(r["bal"])
        is_chq = dcd == "175"
        if not is_chq and r["atp"] == "C" and bal > 0:
            bal = -bal
        due_dt = (
            _parse_ymd_to_date(r["cdt"]) or _parse_ymd_to_date(r["ddt"]) or _parse_ymd_to_date(r["idt"])
            if is_chq
            else _parse_ymd_to_date(r["ddt"]) or _parse_ymd_to_date(r["idt"])
        )
        due_dt = due_dt or as_of_dt
        diff = (due_dt - as_of_dt).days
        target = chq if is_chq else inv
        target["doc_count"] += 1

        if diff >= 0:
            idx = 0 if diff <= p else (1 if diff <= 2 * p else (2 if diff <= 3 * p else 3))
            target["not_yet_due"][idx] = _r2(target["not_yet_due"][idx] + bal)
        else:
            od = -diff
            idx = 0 if od <= p else (1 if od <= 2 * p else (2 if od <= 3 * p else 3))
            target["over_due"][idx] = _r2(target["over_due"][idx] + bal)

    for side in (inv, chq):
        side["not_yet_due_total"] = _r2(sum(side["not_yet_due"]))
        side["over_due_total"] = _r2(sum(side["over_due"]))
        side["total"] = _r2(side["not_yet_due_total"] + side["over_due_total"])

    nm = name_map.get(code) or {}
    return {
        "customer_code": code,
        "customer_code_fmt": _fmt_cust_code(code) if code else "",
        "customer_name": (nm.get("customer_name") or code) if code else "ลูกหนี้ทั้งหมดตามเงื่อนไข",
        "as_of_date": as_of_str,
        "period_days": p,
        "buckets": [
            f"1 – {p} วัน",
            f"{p + 1} – {2 * p} วัน",
            f"{2 * p + 1} – {3 * p} วัน",
            f"มากกว่า {3 * p} วัน",
        ],
        "sales_invoice": inv,
        "cheque": chq,
        "grand_not_yet_due": _r2(inv["not_yet_due_total"] + chq["not_yet_due_total"]),
        "grand_over_due": _r2(inv["over_due_total"] + chq["over_due_total"]),
        "grand_total": _r2(inv["total"] + chq["total"]),
    }


def query_arq110_cheques(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    customer_code: str = "",
    doc_no: str = "",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    cheque_status: str = "ALL",
) -> Dict[str, Any]:
    """F11 (SCRDA06): สอบถามเช็ครับตามวันครบกำหนด (BIKAM1 DCDAM1 IN ('175','135','155') หรือ NTEAM1!='')"""
    name_map = _build_customer_name_map(db)
    dc_map = _get_doc_code_map(db)
    bnk_map = _get_cde_map(db, "BK")

    conds = ['(TRIM("DCDAM1") IN (\'175\', \'135\', \'155\') OR TRIM(COALESCE("NTEAM1", \'\')) != \'\')']
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() != "ALL":
        conds.append('TRIM("CMPAM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.upper() != "ALL":
        conds.append('TRIM("BRNAM1") = :brn')
        params["brn"] = branch_code.strip()
    if dept_code and dept_code.upper() != "ALL":
        conds.append('TRIM(COALESCE("DEPAM1", \'\')) = :dep')
        params["dep"] = dept_code.strip()
    if customer_code and customer_code.strip():
        conds.append('UPPER(TRIM("CNOAM1")) LIKE :cno')
        params["cno"] = f"%{customer_code.strip().upper().replace('-', '')}%"
    if doc_no and doc_no.strip():
        conds.append('(TRIM("DNOAM1") LIKE :dno OR TRIM(COALESCE("NTEAM1", \'\')) LIKE :dno)')
        params["dno"] = f"%{doc_no.strip()}%"
    if cheque_status and cheque_status.upper() != "ALL":
        conds.append('TRIM(COALESCE("CQSAM1", \'\')) = :cqs')
        params["cqs"] = cheque_status.strip().upper()

    ymd_f, _ = _parse_dmy_to_ymd_and_date(date_from)
    ymd_t, _ = _parse_dmy_to_ymd_and_date(date_to)
    if ymd_f > 0:
        conds.append('COALESCE(NULLIF("CDTAM1", 0), "DDTAM1") >= :df')
        params["df"] = ymd_f
    if ymd_t > 0:
        conds.append('COALESCE(NULLIF("CDTAM1", 0), "DDTAM1") <= :dt')
        params["dt"] = ymd_t

    rows = db.execute(
        text(f"""
            SELECT TRIM("CMPAM1") AS cmp, TRIM("BRNAM1") AS brn, TRIM(COALESCE("DEPAM1", '')) AS dep,
                   TRIM("CNOAM1") AS cno, TRIM("DCDAM1") AS dcd, TRIM("DNOAM1") AS dno,
                   "IDTAM1" AS idt, "DDTAM1" AS ddt, "CDTAM1" AS cdt,
                   TRIM(COALESCE("PRCAM1", '')) AS prc, TRIM(COALESCE("CQSAM1", '')) AS cqs,
                   TRIM(COALESCE("PAYAM1", '')) AS pay, TRIM(COALESCE("BNKAM1", '')) AS bnk,
                   TRIM(COALESCE("NTEAM1", '')) AS chq_no, TRIM(COALESCE("STSAM1", 'A')) AS sts,
                   COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(conds)}
            ORDER BY COALESCE(NULLIF("CDTAM1", 0), "DDTAM1") DESC, TRIM("NTEAM1") ASC
            LIMIT 500
        """),
        params,
    ).mappings().all()

    cqs_labels = {
        "O": "เช็คในมือ",
        "E": "เช็คเข้าบัญชี",
        "P": "เช็คล่วงหน้า",
        "U": "รอเรียกเก็บ",
        "R": "เช็คคืน",
        "C": "ผ่านบัญชีแล้ว",
        "": "ปกติ",
    }

    dp_map = _get_cde_map(db, "DP")
    items: List[Dict[str, Any]] = []
    tot_amt = tot_bal = 0.0
    for r in rows:
        cno = r["cno"]
        amt = _r2(r["amt"])
        bal = _r2(r["bal"])
        tot_amt = _r2(tot_amt + amt)
        tot_bal = _r2(tot_bal + bal)
        dcd = r["dcd"]
        dc_info = dc_map.get(dcd, {"abb": dcd, "name": dcd})
        due_ymd = r["cdt"] if int(r["cdt"] or 0) > 0 else r["ddt"]
        cqs = r["cqs"]
        items.append({
            "acct_type": f"{r['cmp']}{r['dep']}",
            "cheque_due_date": _fmt_dmy(due_ymd),
            "process_flag": r["prc"],
            "cheque_status": cqs,
            "cheque_status_label": cqs_labels.get(cqs, cqs or "ปกติ"),
            "pay_type": r["pay"],
            "bank_code": r["bnk"],
            "bank_name": bnk_map.get(r["bnk"], ""),
            "cheque_no": r["chq_no"],
            "doc_code": dcd,
            "doc_code_abb": dc_info["abb"],
            "doc_no": r["dno"],
            "doc_date": _fmt_dmy(r["idt"]),
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
            "amount": amt,
            "balance_amount": bal,
            "status": r["sts"],
            "is_locked": r["sts"] == "I" or cqs == "R" or bal == 0,
        })

    return {
        "total": len(items),
        "summary": {"total_amount": tot_amt, "total_balance": tot_bal},
        "items": items,
    }


def query_arq110_styles(db: Session, search: str = "") -> Dict[str, Any]:
    """ค้นหาเลขตัวถัง / แบบรถ จาก BIKSTY สำหรับช่องค้นหา F4"""
    conds = ['TRIM(COALESCE("SERSTY", \'\')) != \'\'']
    params: Dict[str, Any] = {}
    if search and search.strip():
        conds.append(
            '(UPPER(TRIM("SERSTY")) LIKE :q OR UPPER(TRIM(COALESCE("SNOSTY", \'\'))) LIKE :q '
            'OR UPPER(TRIM(COALESCE("TCUSTY", \'\'))) LIKE :q OR UPPER(TRIM(COALESCE("CNOSTY", \'\'))) LIKE :q)'
        )
        params["q"] = f"%{search.strip().upper()}%"

    rows = db.execute(
        text(f"""
            SELECT TRIM("SERSTY") AS frame_no, TRIM(COALESCE("SNOSTY", '')) AS style_desc,
                   TRIM(COALESCE("CNOSTY", '')) AS customer_code,
                   TRIM(COALESCE("TCUSTY", "ECUSTY", '')) AS customer_name,
                   TRIM(COALESCE("STSSTY", 'A')) AS status
            FROM iszdta."BIKSTY"
            WHERE {' AND '.join(conds)}
            ORDER BY TRIM("SERSTY") ASC
            LIMIT 200
        """),
        params,
    ).mappings().all()

    return {"total": len(rows), "items": [dict(r) for r in rows]}


def query_arq110_documents(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    customer_code: str = "",
    search: str = "",
) -> Dict[str, Any]:
    """ค้นหาเลขที่เอกสารตั้งหนี้ / เช็ค (BIKAM1) และใบสั่งขาย (BIKOM1) สำหรับปุ่มค้นหาช่องเลขที่เอกสาร"""
    name_map = _build_customer_name_map(db)
    dc_map = _get_doc_code_map(db)
    q = (search or "").strip().upper()
    cno_f = (customer_code or "").strip().upper().replace("-", "")

    m1_conds = ["1=1"]
    o1_conds = ["1=1"]
    params: Dict[str, Any] = {}
    if company_code and company_code.upper() != "ALL":
        m1_conds.append('TRIM("CMPAM1") = :cmp')
        o1_conds.append('TRIM("CMPOM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.upper() != "ALL":
        m1_conds.append('TRIM("BRNAM1") = :brn')
        o1_conds.append('TRIM("BRNOM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if cno_f:
        m1_conds.append('UPPER(TRIM("CNOAM1")) LIKE :cno')
        o1_conds.append('UPPER(TRIM("CNOOM1")) LIKE :cno')
        params["cno"] = f"%{cno_f}%"
    if q:
        m1_conds.append('(UPPER(TRIM("DNOAM1")) LIKE :q OR UPPER(TRIM(COALESCE("NTEAM1", \'\'))) LIKE :q OR UPPER(TRIM("CNOAM1")) LIKE :q)')
        o1_conds.append('(CAST("ORDOM1" AS TEXT) LIKE :q OR UPPER(TRIM(COALESCE("SEROM1", \'\'))) LIKE :q OR UPPER(TRIM("CNOOM1")) LIKE :q)')
        params["q"] = f"%{q}%"

    am1_rows = db.execute(
        text(f"""
            SELECT TRIM("DCDAM1") AS dcd, TRIM("DNOAM1") AS dno, "IDTAM1" AS dt,
                   TRIM("CNOAM1") AS cno, COALESCE("AMTAM1", 0) AS amt,
                   COALESCE("BALAM1", 0) AS bal, TRIM(COALESCE("NTEAM1", '')) AS chq,
                   TRIM(COALESCE("STSAM1", 'A')) AS sts
            FROM iszdta."BIKAM1"
            WHERE {' AND '.join(m1_conds)}
            ORDER BY "IDTAM1" DESC, TRIM("DNOAM1") DESC
            LIMIT 80
        """),
        params,
    ).mappings().all()

    om1_rows = db.execute(
        text(f"""
            SELECT '101' AS dcd, LPAD(CAST("ORDOM1" AS TEXT), 6, '0') AS dno, "ODTOM1" AS dt,
                   TRIM("CNOOM1") AS cno, COALESCE("NATOM1", "SATOM1", 0) AS amt,
                   0 AS bal, TRIM(COALESCE("SEROM1", '')) AS ser,
                   TRIM(COALESCE("STSOM1", 'A')) AS sts
            FROM iszdta."BIKOM1"
            WHERE {' AND '.join(o1_conds)}
            ORDER BY "ODTOM1" DESC, "ORDOM1" DESC
            LIMIT 40
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    seen = set()
    for r in list(am1_rows) + list(om1_rows):
        key = (r["dcd"], r["dno"], r["cno"])
        if key in seen:
            continue
        seen.add(key)
        cno = r["cno"]
        dc = dc_map.get(r["dcd"], {"abb": r["dcd"], "name": r["dcd"]})
        items.append({
            "doc_code": r["dcd"],
            "doc_code_abb": dc["abb"],
            "doc_code_name": "ใบสั่งขาย" if r["dcd"] == "101" else dc["name"],
            "doc_no": r["dno"],
            "doc_date": _fmt_dmy(r["dt"]),
            "customer_code": cno,
            "customer_code_fmt": _fmt_cust_code(cno),
            "customer_name": (name_map.get(cno) or {}).get("customer_name") or cno,
            "amount": _r2(r["amt"]),
            "balance_amount": _r2(r["bal"]),
            "ref_info": r.get("chq") or r.get("ser") or "",
            "status": r["sts"],
        })

    return {"total": len(items), "items": items[:100]}
