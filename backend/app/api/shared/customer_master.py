"""
Unified Customer Master Lookup Service (Single Source of Truth)
- กลุ่ม 1 (บุคคลธรรมดา): iszdta."BIKMAS" (ETYMAS='1' + LPAD(EPNMAS, 6, '0') = 7 หลัก เช่น 1035000 / 1-035000)
- กลุ่ม 2 (บริษัท / นิติบุคคล): iszdta."BIKCM1" (CNOCM1 = 7 หลัก เช่น 2500060 / 2-500060)
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session


def format_customer_code_hyphen(code: str) -> str:
    c = (code or "").strip()
    if len(c) >= 2 and "-" not in c:
        return f"{c[0]}-{c[1:]}"
    return c


def _load_credit_days_map(
    db: Session, company_code: str = "99", department_code: Optional[str] = None
) -> Dict[str, int]:
    cmp_clean = (company_code or "99").strip()[:2]
    dep_clean = (department_code or "62").strip()[:2]
    acc_target = f"{cmp_clean}{dep_clean}"[:4]
    credit_map: Dict[str, int] = {}
    for r in db.execute(
        text("""
            SELECT
                TRIM("CNOAM3") AS cno,
                COALESCE(
                    MAX(CASE WHEN TRIM("ACCAM3") = :acc_target AND "CRTAM3" > 0 THEN CAST("CRTAM3" AS INTEGER) END),
                    MAX(CASE WHEN TRIM("ACCAM3") = '0000' AND "CRTAM3" > 0 THEN CAST("CRTAM3" AS INTEGER) END),
                    MAX(CASE WHEN "CRTAM3" > 0 THEN CAST("CRTAM3" AS INTEGER) END),
                    30
                ) AS credit_days
            FROM iszdta."BIKAM3"
            WHERE "CNOAM3" IS NOT NULL AND TRIM("CNOAM3") != ''
            GROUP BY TRIM("CNOAM3")
        """),
        {"acc_target": acc_target},
    ).mappings().all():
        crt = int(r["credit_days"] if r["credit_days"] is not None else 30)
        credit_map[r["cno"]] = 30 if crt > 365 else crt
    return credit_map


def _bikcmx_has_wht_cols(db: Session) -> bool:
    cols = {
        r[0]
        for r in db.execute(
            text("""
                SELECT column_name FROM information_schema.columns
                WHERE table_schema = 'iszdta' AND table_name = 'BIKCMX'
                  AND column_name IN ('TPICMX', 'VPCCMX')
            """)
        ).fetchall()
    }
    return "TPICMX" in cols and "VPCCMX" in cols


def _load_customer_wht_map(db: Session) -> Dict[str, Dict[str, Any]]:
    if not _bikcmx_has_wht_cols(db):
        return {}
    out: Dict[str, Dict[str, Any]] = {}
    for r in db.execute(
        text("""
            SELECT
                TRIM(x."CNOCMX") AS cno,
                TRIM(COALESCE(x."TPICMX", '')) AS income_type,
                TRIM(COALESCE(pt."TNMCDE", pt."ENMCDE", '')) AS income_type_name,
                COALESCE(x."VPCCMX", 0) AS vpccmx,
                COALESCE(pt."VA2CDE", 0) AS pt_rate
            FROM iszdta."BIKCMX" x
            LEFT JOIN iszdta."BIKCDE" pt
              ON TRIM(pt."CIDCDE") = 'PT' AND TRIM(pt."CNOCDE") = TRIM(COALESCE(x."TPICMX", ''))
            WHERE x."CNOCMX" IS NOT NULL AND TRIM(x."CNOCMX") != ''
        """)
    ).mappings().all():
        cno = (r["cno"] or "").strip()
        if not cno:
            continue
        tpi = (r["income_type"] or "").strip()
        vpc = float(r["vpccmx"] or 0.0)
        rate = vpc if vpc > 0 else (float(r["pt_rate"] or 0.0) if tpi else 0.0)
        out[cno] = {
            "income_type": tpi,
            "income_type_name": (r["income_type_name"] or "").strip(),
            "wht_rate": round(rate, 2),
        }
    return out


def _resolve_customer_wht(db: Session, cno: str) -> Dict[str, Any]:
    clean = (cno or "").replace("-", "").strip()[:7]
    if not clean or not _bikcmx_has_wht_cols(db):
        return {"income_type": "", "income_type_name": "", "wht_rate": 0.0}
    r = db.execute(
        text("""
            SELECT
                TRIM(COALESCE(x."TPICMX", '')) AS income_type,
                TRIM(COALESCE(pt."TNMCDE", pt."ENMCDE", '')) AS income_type_name,
                COALESCE(x."VPCCMX", 0) AS vpccmx,
                COALESCE(pt."VA2CDE", 0) AS pt_rate
            FROM iszdta."BIKCMX" x
            LEFT JOIN iszdta."BIKCDE" pt
              ON TRIM(pt."CIDCDE") = 'PT' AND TRIM(pt."CNOCDE") = TRIM(COALESCE(x."TPICMX", ''))
            WHERE TRIM(x."CNOCMX") = :cno
            LIMIT 1
        """),
        {"cno": clean},
    ).mappings().first()
    if not r:
        return {"income_type": "", "income_type_name": "", "wht_rate": 0.0}
    tpi = (r["income_type"] or "").strip()
    vpc = float(r["vpccmx"] or 0.0)
    rate = vpc if vpc > 0 else (float(r["pt_rate"] or 0.0) if tpi else 0.0)
    return {
        "income_type": tpi,
        "income_type_name": (r["income_type_name"] or "").strip(),
        "wht_rate": round(rate, 2),
    }


def fetch_master_customers(
    db: Session,
    search: Optional[str] = None,
    customer_group: Optional[str] = "ALL",
    company_code: Optional[str] = "99",
    department_code: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
    include_credit: bool = True,
) -> Tuple[List[Dict[str, Any]], int]:
    """
    Single Source of Truth for Customer Lookups across the entire ERP:
      - Group '1' (บุคคลธรรมดา): iszdta."BIKMAS"
      - Group '2' (บริษัท / นิติบุคคล): iszdta."BIKCM1"
    Returns (paged_items, total_count).
    """
    cg = (customer_group or "ALL").strip().upper()
    q = (search or "").strip().lower()
    q_nodash = q.replace("-", "")
    credit_map = _load_credit_days_map(db, company_code or "99", department_code) if include_credit else {}
    wht_map = _load_customer_wht_map(db)

    all_rows: List[Dict[str, Any]] = []
    seen: set = set()

    # 1. บุคคลธรรมดา — จาก iszdta."BIKMAS" เท่านั้น
    if cg in ("ALL", "1", ""):
        mas_rows = db.execute(
            text("""
                SELECT
                    TRIM(COALESCE(NULLIF(TRIM(m."ETYMAS"), ''), '1')) || LPAD(CAST(CAST(m."EPNMAS" AS BIGINT) AS TEXT), 6, '0') AS code,
                    CAST(m."EPNMAS" AS BIGINT) AS epn,
                    TRIM(COALESCE(pe."TNMCDE", '')) AS prefix_th,
                    TRIM(COALESCE(m."FNMMAS", '')) AS fnm,
                    TRIM(COALESCE(m."LNMMAS", '')) AS lnm,
                    TRIM(COALESCE(NULLIF(TRIM(m."AD1MAS"), ''), m."RA1MAS", '')) AS addr1,
                    TRIM(COALESCE(NULLIF(TRIM(m."AD2MAS"), ''), m."RA2MAS", '')) AS addr2,
                    TRIM(COALESCE(NULLIF(TRIM(m."PHNMAS"), ''), m."RTLMAS", '')) AS tel,
                    TRIM(COALESCE(e."CDNECI", '')) AS tax_id,
                    TRIM(COALESCE(m."DIVMAS", '')) AS dept_code,
                    COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') AS status
                FROM iszdta."BIKMAS" m
                LEFT JOIN LATERAL (
                    SELECT p."TNMCDE" FROM iszdta."BIKCDE" p
                    WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
                    LIMIT 1
                ) pe ON TRUE
                LEFT JOIN LATERAL (
                    SELECT ec."CDNECI" FROM iszdta."BIKECI" ec
                    WHERE ec."EPNECI" = m."EPNMAS" AND (TRIM(COALESCE(ec."CDCECI", '')) IN ('001', ''))
                    LIMIT 1
                ) e ON TRUE
                WHERE m."EPNMAS" IS NOT NULL
                  AND COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') != 'I'
                ORDER BY m."EPNMAS" DESC
            """)
        ).mappings().all()
        for r in mas_rows:
            code = (r["code"] or "").strip()
            if not code or code in seen:
                continue
            seen.add(code)
            pre = (r["prefix_th"] or "").strip()
            fnm = (r["fnm"] or "").strip()
            lnm = (r["lnm"] or "").strip()
            full_name = " ".join(part for part in (pre, fnm, lnm) if part).strip() or code
            code_fmt = format_customer_code_hyphen(code)
            addr1 = r["addr1"] or ""
            addr2 = r["addr2"] or ""
            addr = f"{addr1} {addr2}".strip()
            tel = r["tel"] or ""
            tax_id = r["tax_id"] or ""
            if q:
                hay = f"{code} {code_fmt} {r['epn']} {full_name} {addr} {tel} {tax_id}".lower()
                if q not in hay and q_nodash not in hay:
                    continue
            crt = credit_map.get(code, 30)
            wht_info = wht_map.get(code, {})
            all_rows.append({
                "customer_code": code,
                "customer_code_formatted": code_fmt,
                "customer_group": "1",
                "customer_group_label": "บุคคลธรรมดา",
                "customer_name": full_name,
                "eng_name": "",
                "address1": addr1,
                "address2": addr2,
                "address": addr,
                "tel": tel,
                "tax_id": tax_id,
                "salesman_code": "",
                "currency_code": "BHT",
                "route_code": "01",
                "delivery_method": "L",
                "department_code": r["dept_code"] or "",
                "credit_days": crt,
                "payment_type": "S" if crt == 0 else "C",
                "income_type": wht_info.get("income_type", ""),
                "income_type_name": wht_info.get("income_type_name", ""),
                "wht_rate": float(wht_info.get("wht_rate", 0.0)),
                "status": "A",
                "source": "BIKMAS",
            })

    # 2. บริษัท / นิติบุคคล — จาก iszdta."BIKCM1" เท่านั้น
    if cg in ("ALL", "2", ""):
        cm1_rows = db.execute(
            text("""
                SELECT
                    TRIM(c."CNOCM1") AS code,
                    TRIM(COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), NULLIF(TRIM(c."ENMCM1"), ''), TRIM(c."CNOCM1"))) AS name,
                    TRIM(COALESCE(c."ENMCM1", '')) AS eng_name,
                    TRIM(COALESCE(c."TA1CM1", '')) AS addr1,
                    TRIM(COALESCE(c."TA2CM1", '')) AS addr2,
                    TRIM(COALESCE(c."DTLCM1", '')) AS salesman_code,
                    COALESCE(NULLIF(TRIM(c."CURCM1"), ''), 'BHT') AS currency_code,
                    COALESCE(NULLIF(TRIM(c."SHPCM1"), ''), '01') AS route_code,
                    COALESCE(NULLIF(TRIM(c."SPRCM1"), ''), 'L') AS delivery_method,
                    COALESCE(NULLIF(TRIM(c."STSCM1"), ''), 'A') AS status
                FROM iszdta."BIKCM1" c
                WHERE c."CNOCM1" IS NOT NULL AND TRIM(c."CNOCM1") != ''
                  AND COALESCE(NULLIF(TRIM(c."STSCM1"), ''), 'A') != 'I'
                ORDER BY TRIM(c."CNOCM1") ASC
            """)
        ).mappings().all()
        for r in cm1_rows:
            code = (r["code"] or "").strip()
            if not code or code in seen:
                continue
            seen.add(code)
            code_fmt = format_customer_code_hyphen(code)
            cname = r["name"] or code
            eng_name = r["eng_name"] or ""
            addr1 = r["addr1"] or ""
            addr2 = r["addr2"] or ""
            addr = f"{addr1} {addr2}".strip()
            if q:
                hay = f"{code} {code_fmt} {cname} {eng_name} {addr}".lower()
                if q not in hay and q_nodash not in hay:
                    continue
            crt = credit_map.get(code, 30)
            wht_info = wht_map.get(code, {})
            all_rows.append({
                "customer_code": code,
                "customer_code_formatted": code_fmt,
                "customer_group": "2",
                "customer_group_label": "บริษัท / นิติบุคคล",
                "customer_name": cname,
                "eng_name": eng_name,
                "address1": addr1,
                "address2": addr2,
                "address": addr,
                "tel": "",
                "tax_id": "",
                "salesman_code": r["salesman_code"],
                "currency_code": r["currency_code"],
                "route_code": r["route_code"],
                "delivery_method": r["delivery_method"],
                "department_code": "",
                "credit_days": crt,
                "payment_type": "S" if crt == 0 else "C",
                "income_type": wht_info.get("income_type", ""),
                "income_type_name": wht_info.get("income_type_name", ""),
                "wht_rate": float(wht_info.get("wht_rate", 0.0)),
                "status": "A",
                "source": "BIKCM1",
            })

    total = len(all_rows)
    start = max(0, int(offset or 0))
    end = start + max(1, int(limit or 500))
    return all_rows[start:end], total


def resolve_master_customer(db: Session, raw_cno: str) -> Optional[Dict[str, Any]]:
    """
    Resolve a customer code against BIKCM1 (นิติบุคคล) or BIKMAS (บุคคลธรรมดา 1-xxxxxx / 1xxxxxx / EPNMAS).
    Returns normalized customer dict or None if not found.
    """
    cno = (raw_cno or "").replace("-", "").strip()[:7]
    if not cno:
        return None

    # 1. Check BIKCM1 (นิติบุคคล)
    row = db.execute(
        text("""
            SELECT TRIM("CNOCM1") AS cno,
                   TRIM(COALESCE(NULLIF(TRIM("TNMCM1"), ''), "ENMCM1", '')) AS tnm,
                   TRIM(COALESCE("ENMCM1", '')) AS enm,
                   TRIM(COALESCE("TA1CM1", '')) AS ta1,
                   TRIM(COALESCE("TA2CM1", '')) AS ta2,
                   TRIM(COALESCE("REGCM1", '')) AS reg,
                   TRIM(COALESCE("ARECM1", '')) AS are,
                   TRIM(COALESCE("SUBCM1", '')) AS sub,
                   TRIM(COALESCE("AMPCM1", '')) AS amp,
                   TRIM(COALESCE("CTPCM1", '')) AS ctp,
                   TRIM(COALESCE("CPSCM1", '')) AS cps,
                   TRIM(COALESCE("DTLCM1", '')) AS dtl
            FROM iszdta."BIKCM1"
            WHERE TRIM("CNOCM1") = :cno
              AND COALESCE(NULLIF(TRIM("STSCM1"), ''), 'A') != 'I'
            LIMIT 1
        """),
        {"cno": cno},
    ).mappings().first()
    if row:
        amp_val = (row["amp"] or "")[:2]
        wht_info = _resolve_customer_wht(db, (row["cno"] or cno)[:7])
        return {
            "cno": (row["cno"] or cno)[:7],
            "tnm": row["tnm"] or cno,
            "enm": row["enm"] or "",
            "ta1": row["ta1"] or "",
            "ta2": row["ta2"] or "",
            "reg": (row["reg"] or "")[:1],
            "are": (row["are"] or "")[:1],
            "sub": (row["sub"] or "")[:1],
            "amp": amp_val,
            "sap": amp_val[:1],
            "ctp": (row["ctp"] or "")[:2],
            "cps": (row["cps"] or "")[:4],
            "dtl": (row["dtl"] or "")[:4],
            "income_type": wht_info["income_type"],
            "income_type_name": wht_info["income_type_name"],
            "wht_rate": wht_info["wht_rate"],
            "source": "BIKCM1",
        }

    # 2. Check BIKMAS (บุคคลธรรมดา 1 + 6-digit EPNMAS, or numeric EPNMAS directly)
    epn_num: Optional[int] = None
    if len(cno) == 7 and cno.startswith("1") and cno[1:].isdigit():
        epn_num = int(cno[1:])
    elif cno.isdigit():
        epn_num = int(cno)
    if epn_num is not None:
        m = db.execute(
            text("""
                SELECT
                    TRIM(COALESCE(NULLIF(TRIM(m."ETYMAS"), ''), '1')) || LPAD(CAST(CAST(m."EPNMAS" AS BIGINT) AS TEXT), 6, '0') AS cno,
                    TRIM(COALESCE(pe."TNMCDE", '')) AS prefix_th,
                    TRIM(COALESCE(m."FNMMAS", '')) AS fnm,
                    TRIM(COALESCE(m."LNMMAS", '')) AS lnm,
                    TRIM(COALESCE(NULLIF(TRIM(m."AD1MAS"), ''), m."RA1MAS", '')) AS ta1,
                    TRIM(COALESCE(NULLIF(TRIM(m."AD2MAS"), ''), m."RA2MAS", '')) AS ta2
                FROM iszdta."BIKMAS" m
                LEFT JOIN LATERAL (
                    SELECT p."TNMCDE" FROM iszdta."BIKCDE" p
                    WHERE TRIM(p."CIDCDE") = 'PE' AND TRIM(p."CNOCDE") = TRIM(m."PREMAS")
                    LIMIT 1
                ) pe ON TRUE
                WHERE m."EPNMAS" = :epn
                  AND COALESCE(NULLIF(TRIM(m."STSMAS"), ''), 'A') != 'I'
                LIMIT 1
            """),
            {"epn": epn_num},
        ).mappings().first()
        if m:
            full_name = " ".join(p for p in (m["prefix_th"], m["fnm"], m["lnm"]) if p).strip() or m["cno"]
            wht_info = _resolve_customer_wht(db, (m["cno"] or cno)[:7])
            return {
                "cno": (m["cno"] or cno)[:7],
                "tnm": full_name,
                "enm": "",
                "ta1": m["ta1"] or "",
                "ta2": m["ta2"] or "",
                "reg": "",
                "are": "",
                "sub": "",
                "amp": "",
                "sap": "",
                "ctp": "",
                "cps": "",
                "dtl": "",
                "income_type": wht_info["income_type"],
                "income_type_name": wht_info["income_type_name"],
                "wht_rate": wht_info["wht_rate"],
                "source": "BIKMAS",
            }
    return None
