"""
GLM210 Sub-Ledger Service for Purchase (LINK#=1 / SCRN11) & Sales (LINK#=2 / SCRN19)
Replicates AS/400 R011, RCPTNM, R012, ADDRT9, ADDRT0, AD@RT0, CHGVAT 100%:
  - Document Type 1 (Tax Invoice): BIKPV1 (602/600) or BIKSV1 (112/111), multi-invoice, walk-in BIKRT9/BIKRT0
  - Document Type 2 (Debit Note): BIKPV1+BIKYM1 (231, Debit only) or BIKSV1+BIKAM1 (131, Credit only)
  - Document Type 3 (Credit Note): BIKPV1+BIKYM1 (251, Credit only, negated) or BIKSV1+BIKAM1 (151, Debit only, negated)
  - Document Type 4 (Link A/P or A/R): BIKPV1 (601)+BIKYM1 (602) or BIKSV1 (111)+BIKAM1 (112), exact balance & paid lock
"""
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ddmmyy_to_yymmdd,
    ebcdic_order_expr,
    get_account_row,
    make_compact_account_code,
    make_full_account_code,
    normalize_status,
    parse_account_parts,
    yymmdd_to_ddmmyy,
)


def is_walkin_vendor(code: Optional[str]) -> bool:
    c = (code or "").strip().upper()
    if not c:
        return False
    if len(c) == 5 and "99900" <= c <= "99999":
        return True
    return c in ("11111", "66666", "AMEND")


def is_walkin_customer(code: Optional[str]) -> bool:
    return (code or "").strip().upper() == "2999999"


def _parse_yymmdd(raw: Any, label: str = "วันที่เอกสาร", fallback: int = 0) -> int:
    if raw is None:
        return fallback
    if isinstance(raw, int):
        return raw if raw > 0 else fallback
    s = str(raw).strip()
    if not s:
        return fallback
    if "/" in s:
        return ddmmyy_to_yymmdd(s, label)
    if "-" in s and len(s.split("-")[0]) == 4:
        yyyy, mm, dd = [int(x) for x in s.split("-")]
        if yyyy > 2400:
            yyyy -= 543
        date(yyyy, mm, dd)
        return (yyyy % 100) * 10000 + mm * 100 + dd
    if s.isdigit() and len(s) in (5, 6):
        z = s.zfill(6)
        date(2000 + int(z[0:2]), int(z[2:4]), int(z[4:6]))
        return int(z)
    raise HTTPException(status_code=400, detail=f"{label}ไม่ถูกต้อง กรุณาระบุรูปแบบ วัน/เดือน/ปี")


def _add_days_yymmdd(yymmdd: int, days: int) -> int:
    if not yymmdd or yymmdd <= 0:
        return 0
    s = str(yymmdd).zfill(6)
    try:
        dt = date(2000 + int(s[0:2]), int(s[2:4]), int(s[4:6])) + timedelta(days=int(days or 0))
        return (dt.year % 100) * 10000 + dt.month * 100 + dt.day
    except ValueError:
        return yymmdd


def _query_bikcde(db: Session, cid: str, prefix: str = "") -> List[Dict[str, Any]]:
    order_sql = ebcdic_order_expr('"CNOCDE"')
    conds = [
        'TRIM(COALESCE("FMTCDE", \'\')) = \'1\'',
        'TRIM(COALESCE("CIDCDE", \'\')) = :cid',
        'COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') != \'I\'',
    ]
    params: Dict[str, Any] = {"cid": cid}
    if prefix:
        conds.append('TRIM(COALESCE("CNOCDE", \'\')) LIKE :pfx')
        params["pfx"] = f"{prefix}%"
    rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("CNOCDE", '')) AS code,
                   TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                   TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                   TRIM(COALESCE("ABBCDE", '')) AS short_name,
                   COALESCE("VA2CDE", 0) AS rate
            FROM iszdta."BIKCDE"
            WHERE {" AND ".join(conds)}
            ORDER BY {order_sql}
            """
        ),
        params,
    ).mappings().fetchall()
    return [
        {
            "code": r["code"],
            "thai_name": r["thai_name"] or r["eng_name"] or r["code"],
            "eng_name": r["eng_name"] or "",
            "short_name": r["short_name"] or "",
            "rate": float(r["rate"] or 0),
        }
        for r in rows
        if r["code"]
    ]


def get_subledger_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    order_div = ebcdic_order_expr('"DIVORG"')
    org_rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("DIVORG", '')) AS code,
                   TRIM(COALESCE("TNMORG", '')) AS thai_name,
                   TRIM(COALESCE("ENMORG", '')) AS eng_name
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG", '')) = :cmp
              AND COALESCE(TRIM("DIVORG"), '') != ''
              AND COALESCE(TRIM("DEPORG"), '') = ''
              AND COALESCE(TRIM("SECORG"), '') = ''
              AND COALESCE(NULLIF(TRIM("STSORG"), ''), 'A') != 'I'
            ORDER BY {order_div}
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchall()
    bn_map = {
        r["code"][len(cmp):]: r["thai_name"]
        for r in _query_bikcde(db, "BN", prefix=cmp)
        if len(r["code"]) >= len(cmp) + 2
    }
    branches = [
        {
            "code": r["code"],
            "thai_name": bn_map.get(r["code"]) or r["thai_name"] or r["eng_name"] or r["code"],
            "name": bn_map.get(r["code"]) or r["thai_name"] or r["eng_name"] or r["code"],
        }
        for r in org_rows
        if r["code"]
    ]
    va_rows = _query_bikcde(db, "VA")
    va1 = next((v["rate"] for v in va_rows if v["code"] == "1" and v["rate"] > 0), 7.0)
    return {
        "branches": branches,
        "departments": _query_bikcde(db, "DP"),
        "vendor_types": _query_bikcde(db, "VT"),
        "establishment_types": _query_bikcde(db, "CQ"),
        "currencies": _query_bikcde(db, "CU"),
        "depreciation_types": _query_bikcde(db, "DE"),
        "wht_expense_types": _query_bikcde(db, "PT"),
        "default_vat_rate": float(va1),
    }


def _find_linked_gl_account(
    db: Session,
    table_name: str,
    sfx: str,
    from_col: str,
    to_col: str,
    cmp: str,
    partner_code: str,
) -> Tuple[str, str]:
    rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("{from_col}", '')) AS fval,
                   TRIM(COALESCE("{to_col}", '')) AS tval,
                   TRIM(COALESCE("ACC{sfx}", '')) AS acc
            FROM iszdta."{table_name}"
            WHERE TRIM(COALESCE("CMP{sfx}", '')) = :cmp
              AND COALESCE(NULLIF(TRIM("STS{sfx}"), ''), 'A') != 'I'
            ORDER BY "LVL{sfx}" ASC
            """
        ),
        {"cmp": cmp},
    ).mappings().fetchall()
    code_up = (partner_code or "").strip().upper()
    for r in rows:
        if r["fval"] <= code_up <= r["tval"] and r["acc"]:
            agp, asg, atp, arn = parse_account_parts(r["acc"])
            if arn:
                acc_row = get_account_row(db, cmp, agp, asg, atp, arn)
                name = (acc_row or {}).get("thai_name") or (acc_row or {}).get("eng_name") or ""
                return make_compact_account_code(agp, asg, atp, arn), name
    return "", ""


def get_subledger_partner_info(
    db: Session,
    kind: str,
    code: str,
    company_code: str = "99",
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    c = (code or "").strip().upper()
    if not c:
        return {"found": False, "code": "", "is_walkin": False}

    if kind == "vendor":
        row = db.execute(
            text(
                """
                SELECT TRIM(COALESCE(v."VNOVM1", '')) AS code,
                       TRIM(COALESCE(v."TNMVM1", '')) AS thai_name,
                       TRIM(COALESCE(v."ENMVM1", '')) AS eng_name,
                       TRIM(COALESCE(v."AMPVM1", '')) AS est_type,
                       COALESCE(v."SDTVM1", 0) AS sdt,
                       TRIM(COALESCE(v."VTPVM1", '')) AS vtp,
                       TRIM(COALESCE(v."TA1VM1", '')) AS ta1,
                       TRIM(COALESCE(v."TA2VM1", '')) AS ta2,
                       TRIM(COALESCE(v."TA3VM1", '')) AS ta3,
                       TRIM(COALESCE(v3."TAXVM3", '')) AS tax_id
                FROM iszdta."BIKVM1" v
                LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(COALESCE(v."VNOVM1", '')) = TRIM(COALESCE(v3."VNOVM3", ''))
                WHERE TRIM(COALESCE(v."VNOVM1", '')) = :c
                LIMIT 1
                """
            ),
            {"c": c},
        ).mappings().first()
        sdt = int(row["sdt"] or 0) if row else 0
        acc_code, acc_name = _find_linked_gl_account(
            db, "GSKVM2", "VM2", "FVDVM2", "TVDVM2", cmp, c
        )
        return {
            "found": bool(row),
            "code": c,
            "partner_name": (row["thai_name"] or row["eng_name"]) if row else "",
            "establishment_type": (row["est_type"] if row else "") or "00",
            "branch_no": str(sdt).zfill(5) if sdt > 0 else "",
            "tax_id": row["tax_id"] if row else "",
            "vendor_type": row["vtp"] if row else "",
            "address1": row["ta1"] if row else "",
            "address2": row["ta2"] if row else "",
            "address3": row["ta3"] if row else "",
            "is_walkin": is_walkin_vendor(c),
            "linked_account_code": acc_code,
            "linked_account_name": acc_name,
        }

    row = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("CNOCM1", '')) AS code,
                   TRIM(COALESCE("TNMCM1", '')) AS thai_name,
                   TRIM(COALESCE("ENMCM1", '')) AS eng_name,
                   TRIM(COALESCE("TA1CM1", '')) AS ta1,
                   TRIM(COALESCE("TA2CM1", '')) AS ta2
            FROM iszdta."BIKCM1"
            WHERE TRIM(COALESCE("CNOCM1", '')) = :c
            LIMIT 1
            """
        ),
        {"c": c},
    ).mappings().first()
    partner_name = (row["thai_name"] or row["eng_name"]) if row else ""
    addr1 = (row["ta1"] or "") if row else ""
    addr2 = (row["ta2"] or "") if row else ""
    found = bool(row)
    if not row and c.startswith("1") and len(c) == 7:
        mas = db.execute(
            text(
                """
                SELECT TRIM(COALESCE("PREMAS", '')) AS pre,
                       TRIM(COALESCE("FNMMAS", '')) AS fnm,
                       TRIM(COALESCE("LNMMAS", '')) AS lnm,
                       TRIM(COALESCE("AD1MAS", '')) AS ad1,
                       TRIM(COALESCE("AD2MAS", '')) AS ad2
                FROM iszdta."BIKMAS"
                WHERE TRIM(COALESCE("CMPMAS", '')) IN (:cmp, '99')
                  AND TRIM(COALESCE("ETYMAS", '')) = '1'
                  AND TRIM(COALESCE("EPNMAS", '')) = :epn
                LIMIT 1
                """
            ),
            {"cmp": cmp, "epn": c[1:]},
        ).mappings().first()
        if mas:
            found = True
            pre_txt = ""
            if mas["pre"]:
                pre_row = db.execute(
                    text(
                        """
                        SELECT TRIM(COALESCE("TNMCDE", '')) AS tnm
                        FROM iszdta."BIKCDE"
                        WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
                          AND TRIM(COALESCE("CIDCDE", '')) = 'PE'
                          AND TRIM(COALESCE("CNOCDE", '')) = :p
                        LIMIT 1
                        """
                    ),
                    {"p": mas["pre"]},
                ).mappings().first()
                pre_txt = (pre_row["tnm"] if pre_row else "") or ""
            partner_name = " ".join(p for p in [pre_txt, mas["fnm"], mas["lnm"]] if p)
            addr1 = mas["ad1"] or ""
            addr2 = mas["ad2"] or ""
    am3 = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("AMPAM3", '')) AS est_type,
                   COALESCE("BFIAM3", 0) AS bfi,
                   TRIM(COALESCE("DTLAM3", '')) AS dtl,
                   COALESCE("CRLAM3", 0) AS crl
            FROM iszdta."BIKAM3"
            WHERE TRIM(COALESCE("CNOAM3", '')) = :c
              AND TRIM(COALESCE("ACCAM3", '')) = '0000'
            LIMIT 1
            """
        ),
        {"c": c},
    ).mappings().first()
    bfi = int(am3["bfi"] or 0) if am3 else 0
    crl = int(am3["crl"] or 0) if am3 else 0
    dtl = (am3["dtl"] or "") if am3 else ""
    tax_id = f"{dtl}{str(crl).zfill(9)}" if (dtl or crl > 0) else ""
    acc_code, acc_name = _find_linked_gl_account(
        db, "GSKCM2", "CM2", "FCNCM2", "TCNCM2", cmp, c
    )
    return {
        "found": found,
        "code": c,
        "partner_name": partner_name,
        "establishment_type": (am3["est_type"] if am3 else "") or "00",
        "branch_no": str(bfi).zfill(5) if bfi > 0 else "",
        "tax_id": tax_id[:13],
        "vendor_type": "",
        "address1": addr1,
        "address2": addr2,
        "address3": "",
        "is_walkin": is_walkin_customer(c),
        "linked_account_code": acc_code,
        "linked_account_name": acc_name,
    }


def _resolve_purchase_codes(doc_type: str, vat_doc_type: str) -> Tuple[str, Optional[str], str]:
    vte = "1" if vat_doc_type == "1" else "0"
    if doc_type == "1":
        return ("602" if vat_doc_type == "1" else "600"), None, vte
    if doc_type == "2":
        return "231", "231", vte
    if doc_type == "3":
        return "251", "251", vte
    if doc_type == "4":
        return "601", "602", vte
    raise HTTPException(status_code=400, detail="ประเภทเอกสารระบบซื้อไม่ถูกต้อง (ต้องเป็น 1-4)")


def _resolve_sales_codes(doc_type: str, vat_doc_type: str) -> Tuple[str, Optional[str], str]:
    vte = "1" if vat_doc_type == "1" else "0"
    if doc_type == "1":
        return ("112" if vat_doc_type == "1" else "111"), None, vte
    if doc_type == "2":
        return "131", "131", vte
    if doc_type == "3":
        # Per user workflow: Sales Credit Note (3) writes BIKSV1 (151) only, not BIKAM1
        return "151", None, vte
    if doc_type == "4":
        return "111", "112", vte
    raise HTTPException(status_code=400, detail="ประเภทเอกสารระบบขายไม่ถูกต้อง (ต้องเป็น 1-4)")


def _load_rt_map(
    db: Session, table_name: str, sfx: str, year: int, cmp: str, brn: str, dcd: str, doc_no: int
) -> Dict[Tuple[int, int], Dict[str, str]]:
    ssq_sel = f'"SSQ{sfx}" AS ssq,' if sfx == "RT0" else '0 AS ssq,'
    rows = db.execute(
        text(
            f"""
            SELECT "SEQ{sfx}" AS seq, {ssq_sel}
                   TRIM(COALESCE("TNM{sfx}", '')) AS name,
                   TRIM(COALESCE("AD1{sfx}", '')) AS ad1,
                   TRIM(COALESCE("AD2{sfx}", '')) AS ad2,
                   TRIM(COALESCE("TAX{sfx}", '')) AS tax
            FROM iszdta."{table_name}"
            WHERE "YAR{sfx}" = :yr AND TRIM(COALESCE("CMP{sfx}", '')) = :cmp
              AND TRIM(COALESCE("DCD{sfx}", '')) = :dcd
              AND "DNO{sfx}" = :dno
            """
        ),
        {"yr": year, "cmp": cmp, "dcd": dcd, "dno": doc_no},
    ).mappings().all()
    return {
        (int(r["seq"] or 0), int(r["ssq"] or 0)): {
            "name": r["name"] or "",
            "ad1": r["ad1"] or "",
            "ad2": r["ad2"] or "",
            "tax": r["tax"] or "",
        }
        for r in rows
    }


def _infer_purchase_doc_type(rcd: str) -> str:
    c = (rcd or "").strip()
    if c == "231":
        return "2"
    if c == "251":
        return "3"
    if c == "601":
        return "4"
    return "1"


def _infer_sales_doc_type(db: Session, rcd: str, yar: int, cmp: str, brn: str, rno: str) -> str:
    c = (rcd or "").strip()
    if c == "131":
        return "2"
    if c == "151":
        return "3"
    if c == "111":
        am1 = db.execute(
            text(
                """
                SELECT 1 FROM iszdta."BIKAM1"
                WHERE "YARAM1" = :yr AND TRIM(COALESCE("CMPAM1", '')) = :cmp
                  AND TRIM(COALESCE("BRNAM1", '')) = :brn
                  AND TRIM(COALESCE("DCDAM1", '')) = '112'
                  AND TRIM(COALESCE("DNOAM1", '')) = :rno
                  AND "SEQAM1" = 0
                LIMIT 1
                """
            ),
            {"yr": yar, "cmp": cmp, "brn": brn, "rno": rno},
        ).first()
        return "4" if am1 else "1"
    return "1"


def load_purchase_sales_subledgers(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
) -> Dict[int, Dict[str, Any]]:
    out: Dict[int, Dict[str, Any]] = {}
    params = {"yr": year, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}
    rt9_map = _load_rt_map(db, "BIKRT9", "RT9", year, cmp, brn, dcd, doc_no)
    rt0_map = _load_rt_map(db, "BIKRT0", "RT0", year, cmp, brn, dcd, doc_no)

    pv1_rows = db.execute(
        text(
            """
            SELECT COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') AS status,
                   "RSEPV1" AS seq_no, "RSQPV1" AS sub_seq,
                   TRIM(COALESCE("SBNPV1", "BRNPV1", '')) AS branch_code,
                   TRIM(COALESCE("DEPPV1", '')) AS dept_code,
                   TRIM(COALESCE("RCDPV1", '')) AS rcd,
                   TRIM(COALESCE("RNOPV1", '')) AS tax_invoice_no,
                   "RDVPV1" AS ref_date,
                   TRIM(COALESCE("VNOPV1", '')) AS partner_code,
                   TRIM(COALESCE("TNMPV1", '')) AS tnm,
                   TRIM(COALESCE("VTPPV1", '')) AS vendor_type,
                   TRIM(COALESCE("AMPPV1", '')) AS est_type,
                   TRIM(COALESCE("AGPPV1", '')) AS agp,
                   TRIM(COALESCE("ASGPV1", '')) AS asg,
                   TRIM(COALESCE("ATPPV1", '')) AS atp,
                   TRIM(COALESCE("ARNPV1", '')) AS arn,
                   TRIM(COALESCE("CYTPV1", 'BHT')) AS cur_code,
                   COALESCE("CYRPV1", 1) AS cur_rate,
                   COALESCE("AC1PV1", 0) AS cur_amt,
                   COALESCE("AT1PV1", 0) AS base_amt,
                   TRIM(COALESCE("VATPV1", 'Y')) AS has_vat,
                   TRIM(COALESCE("VTEPV1", '1')) AS vte,
                   COALESCE("VPCPV1", 7) AS vat_rate,
                   COALESCE("VAMPV1", 0) AS vat_amount,
                   TRIM(COALESCE(v."TNMVM1", '')) AS vm_name,
                   TRIM(COALESCE(v."AMPVM1", '')) AS vm_est,
                   COALESCE(v."SDTVM1", 0) AS vm_sdt,
                   TRIM(COALESCE(v3."TAXVM3", '')) AS vm_tax
            FROM iszdta."BIKPV1" p
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(COALESCE(p."VNOPV1", '')) = TRIM(COALESCE(v."VNOVM1", ''))
            LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(COALESCE(p."VNOPV1", '')) = TRIM(COALESCE(v3."VNOVM3", ''))
            WHERE p."YARPV1" = :yr
              AND TRIM(COALESCE(p."CMPPV1", '')) = :cmp
              AND TRIM(COALESCE(p."RDCPV1", '')) = :dcd
              AND p."RDNPV1" = :dno
            ORDER BY p."RSEPV1" ASC, p."RSQPV1" ASC
            """
        ),
        params,
    ).mappings().all()

    pv_groups: Dict[int, List[Dict[str, Any]]] = {}
    for r in pv1_rows:
        seq = int(r["seq_no"] or 0)
        if seq <= 0:
            continue
        sub_seq = int(r["sub_seq"] or 1)
        dtype = _infer_purchase_doc_type(r["rcd"])
        pcode = r["partner_code"] or ""
        rt = (rt9_map.get((seq, 0)) if dtype == "1" else rt0_map.get((seq, sub_seq))) if is_walkin_vendor(pcode) else None
        pname = (rt["name"] if rt and rt["name"] else "") or r["vm_name"] or r["tnm"] or ""
        est = (rt["ad1"] if rt and rt["ad1"] else "") or r["vm_est"] or r["est_type"] or "00"
        sdt = int(r["vm_sdt"] or 0)
        bno = (rt["ad2"] if rt and rt["ad2"] else "") or (str(sdt).zfill(5) if sdt > 0 else "")
        tax = (rt["tax"] if rt and rt["tax"] else "") or r["vm_tax"] or ""
        acc_compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        acc_row = get_account_row(db, cmp, r["agp"], r["asg"], r["atp"], r["arn"]) if r["arn"] else None
        pv_groups.setdefault(seq, []).append(
            {
                "sub_seq": sub_seq,
                "status": normalize_status(r["status"]),
                "doc_type": dtype,
                "branch_code": r["branch_code"] or brn,
                "dept_code": r["dept_code"] or "00",
                "tax_invoice_no": r["tax_invoice_no"] or "",
                "tax_invoice_date": yymmdd_to_ddmmyy(r["ref_date"]),
                "vendor_type": r["vendor_type"] or "",
                "partner_code": pcode,
                "partner_name": pname,
                "establishment_type": est,
                "branch_no": bno,
                "tax_id": tax,
                "account_code": acc_compact,
                "account_name": (acc_row or {}).get("thai_name") or (acc_row or {}).get("eng_name") or r["tnm"] or "",
                "currency_code": r["cur_code"] or "BHT",
                "exchange_rate": round(float(r["cur_rate"] or 1.0), 4),
                "cur_amount": (
                    -round(abs(float(r["cur_amt"] or 0)), 2) if dtype == "3"
                    else round(float(r["cur_amt"] or 0), 2) if dtype == "4"
                    else round(abs(float(r["cur_amt"] or 0)), 2)
                ),
                "base_amount": (
                    -round(abs(float(r["base_amt"] or 0)), 2) if dtype == "3"
                    else round(float(r["base_amt"] or 0), 2) if dtype == "4"
                    else round(abs(float(r["base_amt"] or 0)), 2)
                ),
                "has_vat": "N" if (r["has_vat"] or "Y") == "N" else "Y",
                "vat_doc_type": "2" if (r["vte"] or "1") == "0" else "1",
                "vat_rate": float(r["vat_rate"] or 0),
                "vat_amount": (
                    0.0 if (r["has_vat"] or "Y") == "N"
                    else -round(abs(float(r["vat_amount"] or 0)), 2) if dtype == "3"
                    else round(float(r["vat_amount"] or 0), 2) if dtype == "4"
                    else round(abs(float(r["vat_amount"] or 0)), 2)
                ),
            }
        )

    for seq, items in pv_groups.items():
        first = items[0]
        out[seq] = {"link_type": "1", **first, "items": items}

    sv1_rows = db.execute(
        text(
            """
            SELECT COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') AS status,
                   "RSESV1" AS seq_no, "RSQSV1" AS sub_seq,
                   TRIM(COALESCE("SBNSV1", "BRNSV1", '')) AS branch_code,
                   TRIM(COALESCE("DEPSV1", '')) AS dept_code,
                   TRIM(COALESCE("RCDSV1", '')) AS rcd,
                   TRIM(COALESCE("RNOSV1", '')) AS tax_invoice_no,
                   "RDVSV1" AS ref_date,
                   TRIM(COALESCE("CNOSV1", '')) AS partner_code,
                   TRIM(COALESCE("TNMSV1", '')) AS tnm,
                   TRIM(COALESCE("AMPSV1", '')) AS est_type,
                   TRIM(COALESCE("AGPSV1", '')) AS agp,
                   TRIM(COALESCE("ASGSV1", '')) AS asg,
                   TRIM(COALESCE("ATPSV1", '')) AS atp,
                   TRIM(COALESCE("ARNSV1", '')) AS arn,
                   TRIM(COALESCE("CYTSV1", 'BHT')) AS cur_code,
                   COALESCE("CYRSV1", 1) AS cur_rate,
                   COALESCE("AC1SV1", 0) AS cur_amt,
                   COALESCE("AT1SV1", 0) AS base_amt,
                   TRIM(COALESCE("VATSV1", 'Y')) AS has_vat,
                   TRIM(COALESCE("VTESV1", '1')) AS vte,
                   COALESCE("VPCSV1", 7) AS vat_rate,
                   COALESCE("VAMSV1", 0) AS vat_amount,
                   TRIM(COALESCE(c."TNMCM1", '')) AS cm_name
            FROM iszdta."BIKSV1" s
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(COALESCE(s."CNOSV1", '')) = TRIM(COALESCE(c."CNOCM1", ''))
            WHERE s."YARSV1" = :yr
              AND TRIM(COALESCE(s."CMPSV1", '')) = :cmp
              AND TRIM(COALESCE(s."RDCSV1", '')) = :dcd
              AND s."RDNSV1" = :dno
            ORDER BY s."RSESV1" ASC, s."RSQSV1" ASC
            """
        ),
        params,
    ).mappings().all()

    sv_groups: Dict[int, List[Dict[str, Any]]] = {}
    for r in sv1_rows:
        seq = int(r["seq_no"] or 0)
        if seq <= 0:
            continue
        sub_seq = int(r["sub_seq"] or 1)
        dtype = _infer_sales_doc_type(db, r["rcd"], year, cmp, r["branch_code"] or brn, r["tax_invoice_no"] or "")
        pcode = r["partner_code"] or ""
        rt = rt0_map.get((seq, sub_seq)) if is_walkin_customer(pcode) else None
        p_info = get_subledger_partner_info(db, "customer", pcode, cmp) if pcode and not rt else None
        pname = (rt["name"] if rt and rt["name"] else "") or r["cm_name"] or (p_info or {}).get("partner_name") or r["tnm"] or ""
        est = (rt["ad1"] if rt and rt["ad1"] else "") or (p_info or {}).get("establishment_type") or r["est_type"] or "00"
        bno = (rt["ad2"] if rt and rt["ad2"] else "") or (p_info or {}).get("branch_no") or ""
        tax = (rt["tax"] if rt and rt["tax"] else "") or (p_info or {}).get("tax_id") or ""
        acc_compact = make_compact_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        acc_row = get_account_row(db, cmp, r["agp"], r["asg"], r["atp"], r["arn"]) if r["arn"] else None
        sv_groups.setdefault(seq, []).append(
            {
                "sub_seq": sub_seq,
                "status": normalize_status(r["status"]),
                "doc_type": dtype,
                "branch_code": r["branch_code"] or brn,
                "dept_code": r["dept_code"] or "00",
                "tax_invoice_no": r["tax_invoice_no"] or "",
                "tax_invoice_date": yymmdd_to_ddmmyy(r["ref_date"]),
                "vendor_type": "",
                "partner_code": pcode,
                "partner_name": pname,
                "establishment_type": est,
                "branch_no": bno,
                "tax_id": tax,
                "account_code": acc_compact,
                "account_name": (acc_row or {}).get("thai_name") or (acc_row or {}).get("eng_name") or r["tnm"] or "",
                "currency_code": r["cur_code"] or "BHT",
                "exchange_rate": round(float(r["cur_rate"] or 1.0), 4),
                "cur_amount": (
                    -round(abs(float(r["cur_amt"] or 0)), 2) if dtype == "3"
                    else round(float(r["cur_amt"] or 0), 2) if dtype == "4"
                    else round(abs(float(r["cur_amt"] or 0)), 2)
                ),
                "base_amount": (
                    -round(abs(float(r["base_amt"] or 0)), 2) if dtype == "3"
                    else round(float(r["base_amt"] or 0), 2) if dtype == "4"
                    else round(abs(float(r["base_amt"] or 0)), 2)
                ),
                "has_vat": "N" if (r["has_vat"] or "Y") == "N" else "Y",
                "vat_doc_type": "2" if (r["vte"] or "1") == "0" else "1",
                "vat_rate": float(r["vat_rate"] or 0),
                "vat_amount": (
                    0.0 if (r["has_vat"] or "Y") == "N"
                    else -round(abs(float(r["vat_amount"] or 0)), 2) if dtype == "3"
                    else round(float(r["vat_amount"] or 0), 2) if dtype == "4"
                    else round(abs(float(r["vat_amount"] or 0)), 2)
                ),
            }
        )

    for seq, items in sv_groups.items():
        first = items[0]
        out[seq] = {"link_type": "2", **first, "items": items}

    return out


def _handle_existing_ap_ar_links(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
    action: str,  # "delete" or "cancel"
) -> None:
    """
    AS/400 R011/RCPTNM paid guard: block modifying/cancelling any AP (BIKYM1) or AR (BIKAM1)
    document that already has payments/receipts applied, then delete or mark 'I'.
    """
    params = {"yr": year, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}
    pv_ap = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("BRNPV1", '')) AS b, TRIM(COALESCE("VNOPV1", '')) AS vno,
                   TRIM(COALESCE("RCDPV1", '')) AS rcd, TRIM(COALESCE("RNOPV1", '')) AS rno
            FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
              AND TRIM(COALESCE("RDCPV1", '')) = :dcd AND "RDNPV1" = :dno
              AND TRIM(COALESCE("RCDPV1", '')) IN ('231', '251', '601')
              AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
            """
        ),
        params,
    ).mappings().all()
    for row in pv_ap:
        ym_dcd = "602" if row["rcd"] == "601" else row["rcd"]
        ym = db.execute(
            text(
                """
                SELECT COALESCE("AMTYM1", 0) AS amt, COALESCE("BALYM1", 0) AS bal, COALESCE("AVBYM1", 0) AS avb
                FROM iszdta."BIKYM1"
                WHERE "YARYM1" = :yr AND TRIM(COALESCE("CMPYM1", '')) = :cmp
                  AND TRIM(COALESCE("BRNYM1", '')) = :b AND TRIM(COALESCE("VNOYM1", '')) = :vno
                  AND TRIM(COALESCE("DCDYM1", '')) = :ym_dcd AND TRIM(COALESCE("DNOYM1", '')) = :rno
                  AND "SEQYM1" = 0 AND COALESCE(NULLIF(TRIM("STSYM1"), ''), 'A') != 'I'
                LIMIT 1
                """
            ),
            {"yr": year, "cmp": cmp, "b": row["b"], "vno": row["vno"], "ym_dcd": ym_dcd, "rno": row["rno"]},
        ).mappings().first()
        if ym:
            if abs(float(ym["amt"]) - float(ym["bal"])) > 0.005 or abs(float(ym["amt"]) - float(ym["avb"])) > 0.005:
                raise HTTPException(
                    status_code=400,
                    detail=f"ไม่สามารถ{'ยกเลิก' if action == 'cancel' else 'แก้ไข'}ได้ เนื่องจากเอกสารเจ้าหนี้เลขที่ {row['rno']} ถูกนำไปทำจ่ายชำระเงินแล้ว",
                )
            sql_ym = (
                'DELETE FROM iszdta."BIKYM1"'
                if action == "delete"
                else 'UPDATE iszdta."BIKYM1" SET "STSYM1" = \'I\''
            )
            db.execute(
                text(
                    f"""
                    {sql_ym}
                    WHERE "YARYM1" = :yr AND TRIM(COALESCE("CMPYM1", '')) = :cmp
                      AND TRIM(COALESCE("BRNYM1", '')) = :b AND TRIM(COALESCE("VNOYM1", '')) = :vno
                      AND TRIM(COALESCE("DCDYM1", '')) = :ym_dcd AND TRIM(COALESCE("DNOYM1", '')) = :rno
                      AND "SEQYM1" = 0
                    """
                ),
                {"yr": year, "cmp": cmp, "b": row["b"], "vno": row["vno"], "ym_dcd": ym_dcd, "rno": row["rno"]},
            )

    sv_ar = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("BRNSV1", '')) AS b, TRIM(COALESCE("CNOSV1", '')) AS cno,
                   TRIM(COALESCE("RCDSV1", '')) AS rcd, TRIM(COALESCE("RNOSV1", '')) AS rno
            FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("RDCSV1", '')) = :dcd AND "RDNSV1" = :dno
              AND TRIM(COALESCE("RCDSV1", '')) IN ('131', '151', '111')
              AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
            """
        ),
        params,
    ).mappings().all()
    for row in sv_ar:
        am_dcd = "112" if row["rcd"] == "111" else row["rcd"]
        am = db.execute(
            text(
                """
                SELECT COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
                FROM iszdta."BIKAM1"
                WHERE "YARAM1" = :yr AND TRIM(COALESCE("CMPAM1", '')) = :cmp
                  AND TRIM(COALESCE("BRNAM1", '')) = :b
                  AND TRIM(COALESCE("CNOAM1", '')) = :cno
                  AND TRIM(COALESCE("DCDAM1", '')) = :am_dcd AND TRIM(COALESCE("DNOAM1", '')) = :rno
                  AND "SEQAM1" = 0 AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') != 'I'
                LIMIT 1
                """
            ),
            {"yr": year, "cmp": cmp, "b": row["b"], "cno": row["cno"], "am_dcd": am_dcd, "rno": row["rno"]},
        ).mappings().first()
        if am:
            if abs(float(am["amt"]) - float(am["bal"])) > 0.005:
                raise HTTPException(
                    status_code=400,
                    detail=f"ไม่สามารถ{'ยกเลิก' if action == 'cancel' else 'แก้ไข'}ได้ เนื่องจากเอกสารลูกหนี้เลขที่ {row['rno']} ถูกนำไปรับชำระแล้ว",
                )
            sql_am = (
                'DELETE FROM iszdta."BIKAM1"'
                if action == "delete"
                else 'UPDATE iszdta."BIKAM1" SET "STSAM1" = \'I\''
            )
            db.execute(
                text(
                    f"""
                    {sql_am}
                    WHERE "YARAM1" = :yr AND TRIM(COALESCE("CMPAM1", '')) = :cmp
                      AND TRIM(COALESCE("BRNAM1", '')) = :b AND TRIM(COALESCE("CNOAM1", '')) = :cno
                      AND TRIM(COALESCE("DCDAM1", '')) = :am_dcd AND TRIM(COALESCE("DNOAM1", '')) = :rno
                      AND "SEQAM1" = 0
                    """
                ),
                {"yr": year, "cmp": cmp, "b": row["b"], "cno": row["cno"], "am_dcd": am_dcd, "rno": row["rno"]},
            )


def check_and_delete_purchase_sales_links(
    db: Session, year: int, cmp: str, brn: str, dcd: str, doc_no: int
) -> Dict[Tuple[str, str, str, str, str, int], Dict[str, Any]]:
    _handle_existing_ap_ar_links(db, year, cmp, brn, dcd, doc_no, action="delete")
    params = {"yr": year, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}
    preserved_vat_filing: Dict[Tuple[str, str, str, str, str, int], Dict[str, Any]] = {}
    pv_filed = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("BRNPV1", '')) AS b, TRIM(COALESCE("VNOPV1", '')) AS vno,
                   TRIM(COALESCE("RCDPV1", '')) AS rcd, TRIM(COALESCE("RNOPV1", '')) AS rno,
                   COALESCE("RSQPV1", 1) AS rsq, TRIM(COALESCE("VUPPV1", 'N')) AS vup,
                   COALESCE("VPRPV1", 0) AS vpr, COALESCE("VDNPV1", 0) AS vdn,
                   COALESCE("VTMPV1", 0) AS vtm
            FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
              AND TRIM(COALESCE("RDCPV1", '')) = :dcd AND "RDNPV1" = :dno
              AND TRIM(COALESCE("VUPPV1", 'N')) = 'Y'
            """
        ),
        params,
    ).mappings().all()
    for r in pv_filed:
        k = ("1", r["b"], r["vno"], r["rcd"], r["rno"], int(r["rsq"] or 1))
        preserved_vat_filing[k] = {"vup": r["vup"] or "Y", "vpr": int(r["vpr"] or 0), "vdn": int(r["vdn"] or 0), "vtm": int(r["vtm"] or 0)}
    sv_filed = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("BRNSV1", '')) AS b, TRIM(COALESCE("CNOSV1", '')) AS cno,
                   TRIM(COALESCE("RCDSV1", '')) AS rcd, TRIM(COALESCE("RNOSV1", '')) AS rno,
                   COALESCE("RSQSV1", 1) AS rsq, TRIM(COALESCE("VUPSV1", 'N')) AS vup,
                   COALESCE("VPRSV1", 0) AS vpr, COALESCE("VDNSV1", 0) AS vdn,
                   COALESCE("VTMSV1", 0) AS vtm
            FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("RDCSV1", '')) = :dcd AND "RDNSV1" = :dno
              AND TRIM(COALESCE("VUPSV1", 'N')) = 'Y'
            """
        ),
        params,
    ).mappings().all()
    for r in sv_filed:
        k = ("2", r["b"], r["cno"], r["rcd"], r["rno"], int(r["rsq"] or 1))
        preserved_vat_filing[k] = {"vup": r["vup"] or "Y", "vpr": int(r["vpr"] or 0), "vdn": int(r["vdn"] or 0), "vtm": int(r["vtm"] or 0)}
    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
              AND TRIM(COALESCE("RDCPV1", '')) = :dcd AND "RDNPV1" = :dno
            """
        ),
        params,
    )
    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("RDCSV1", '')) = :dcd AND "RDNSV1" = :dno
            """
        ),
        params,
    )
    for tbl, sfx in (("BIKRT9", "RT9"), ("BIKRT0", "RT0")):
        db.execute(
            text(
                f"""
                DELETE FROM iszdta."{tbl}"
                WHERE "YAR{sfx}" = :yr AND TRIM(COALESCE("CMP{sfx}", '')) = :cmp
                  AND TRIM(COALESCE("DCD{sfx}", '')) = :dcd AND "DNO{sfx}" = :dno
                """
            ),
            params,
        )
    return preserved_vat_filing


def cancel_purchase_sales_links(
    db: Session, year: int, cmp: str, brn: str, dcd: str, doc_no: int
) -> None:
    _handle_existing_ap_ar_links(db, year, cmp, brn, dcd, doc_no, action="cancel")
    params = {"yr": year, "cmp": cmp, "brn": brn, "dcd": dcd, "dno": doc_no}
    db.execute(
        text(
            """
            UPDATE iszdta."BIKPV1" SET "STSPV1" = 'I'
            WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
              AND TRIM(COALESCE("RDCPV1", '')) = :dcd AND "RDNPV1" = :dno
            """
        ),
        params,
    )
    db.execute(
        text(
            """
            UPDATE iszdta."BIKSV1" SET "STSSV1" = 'I'
            WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("RDCSV1", '')) = :dcd AND "RDNSV1" = :dno
            """
        ),
        params,
    )
    for tbl, sfx in (("BIKRT9", "RT9"), ("BIKRT0", "RT0")):
        db.execute(
            text(
                f"""
                UPDATE iszdta."{tbl}" SET "STS{sfx}" = 'I'
                WHERE "YAR{sfx}" = :yr AND TRIM(COALESCE("CMP{sfx}", '')) = :cmp
                  AND TRIM(COALESCE("DCD{sfx}", '')) = :dcd AND "DNO{sfx}" = :dno
                """
            ),
            params,
        )


def sync_voucher_ref_fields(
    db: Session, year: int, cmp: str, brn: str, period: int, dcd: str, doc_no: int, ref_info: Dict[str, Any]
) -> None:
    """AS/400 CHGVAT/CHGVT1: update RVC/RCD/RNO/RSQ/RDT on all GSKGT1 and GSKGMM rows of voucher."""
    params = {
        "yr": year, "cmp": cmp, "brn": brn, "prd": period, "dcd": dcd, "dno": doc_no,
        "rvc": str(ref_info.get("rvc") or "")[:7],
        "rcd": str(ref_info.get("rcd") or "")[:3],
        "rno": str(ref_info.get("rno") or "")[:15],
        "rsq": int(ref_info.get("rsq") or 0),
        "rdt": int(ref_info.get("rdt") or 0),
    }
    for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
        db.execute(
            text(
                f"""
                UPDATE iszdta."{tbl}"
                SET "RVC{sfx}" = :rvc, "RCD{sfx}" = :rcd, "RNO{sfx}" = :rno,
                    "RSQ{sfx}" = :rsq, "RDT{sfx}" = :rdt
                WHERE "YAR{sfx}" = :yr AND TRIM(COALESCE("CMP{sfx}", '')) = :cmp
                  AND TRIM(COALESCE("BRN{sfx}", '')) = :brn AND "PRD{sfx}" = :prd
                  AND TRIM(COALESCE("DCD{sfx}", '')) = :dcd AND "DNO{sfx}" = :dno
                """
            ),
            params,
        )


def _write_rt_row(
    db: Session,
    table_name: str,
    sfx: str,
    yar: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
    seq_no: int,
    sub_seq: int,
    doc_date: int,
    partner_code: str,
    partner_name: str,
    est_type: str,
    branch_no: str,
    tax_id: str,
    item_status: str,
) -> None:
    if table_name == "BIKRT9":
        # AS/400 ADDRT9: key is (YAR, CMP, BRN, DCD, DNO, SEQ) with no sub-seq; upsert cleanly on multi-invoice lines
        db.execute(
            text(
                """
                DELETE FROM iszdta."BIKRT9"
                WHERE "YARRT9" = :yar AND TRIM(COALESCE("CMPRT9", '')) = :cmp
                  AND TRIM(COALESCE("DCDRT9", '')) = :dcd AND "DNORT9" = :dno
                  AND "SEQRT9" = :seq
                """
            ),
            {"yar": yar, "cmp": cmp, "dcd": dcd, "dno": doc_no, "seq": seq_no},
        )
        db.execute(
            text(
                """
                INSERT INTO iszdta."BIKRT9" (
                    "STSRT9", "YARRT9", "CMPRT9", "BRNRT9", "DCDRT9", "DNORT9", "SEQRT9",
                    "IDTRT9", "VNORT9", "TNMRT9", "TA1RT9", "TA2RT9", "TAXRT9", "AD1RT9", "AD2RT9"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :dcd, :dno, :seq,
                    :idt, :pcode, :pname, '', '', :tax, :ad1, :ad2
                )
                """
            ),
            {
                "sts": item_status, "yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd,
                "dno": doc_no, "seq": seq_no, "idt": doc_date, "pcode": partner_code[:7],
                "pname": partner_name[:40], "tax": tax_id[:13],
                "ad1": est_type[:2], "ad2": branch_no[:5],
            },
        )
    else:
        db.execute(
            text(
                """
                INSERT INTO iszdta."BIKRT0" (
                    "STSRT0", "YARRT0", "CMPRT0", "BRNRT0", "DCDRT0", "DNORT0", "SEQRT0", "SSQRT0",
                    "IDTRT0", "VNORT0", "TNMRT0", "TA1RT0", "TA2RT0", "TAXRT0", "AD1RT0", "AD2RT0"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :dcd, :dno, :seq, :ssq,
                    :idt, :pcode, :pname, '', '', :tax, :ad1, :ad2
                )
                """
            ),
            {
                "sts": item_status, "yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd,
                "dno": doc_no, "seq": seq_no, "ssq": sub_seq, "idt": doc_date,
                "pcode": partner_code[:7], "pname": partner_name[:40],
                "tax": tax_id[:13], "ad1": est_type[:2], "ad2": branch_no[:5],
            },
        )


def _get_dc_abbr(db: Session, code: str) -> str:
    val = db.execute(
        text(
            """
            SELECT TRIM(COALESCE("ABBCDE", ''))
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = 'DC'
              AND TRIM(COALESCE("CNOCDE", '')) = :code
            LIMIT 1
            """
        ),
        {"code": code},
    ).scalar()
    return (val or "")[:10]


def _resolve_acc_parts(db: Session, cmp: str, raw_acc: str, fallback_ln: Dict[str, Any]) -> Tuple[str, str, str, str, str]:
    acc_str = (raw_acc or "").strip()
    if acc_str:
        agp, asg, atp, arn = parse_account_parts(acc_str)
        if arn:
            row = get_account_row(db, cmp, agp, asg, atp, arn)
            if not row:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชี '{acc_str}' ในผังบัญชี")
            return agp[:1], asg[:1], atp[:2], arn[:3], (row.get("thai_name") or row.get("eng_name") or "")[:40]
    row = get_account_row(db, cmp, fallback_ln["agp"], fallback_ln["asg"], fallback_ln["atp"], fallback_ln["arn"])
    tname = (row.get("thai_name") or row.get("eng_name") or "") if row else ""
    return fallback_ln["agp"], fallback_ln["asg"], fallback_ln["atp"], fallback_ln["arn"], tname[:40]


def _normalize_ps_items(v: Dict[str, Any], ln: Dict[str, Any], sl: Dict[str, Any]) -> List[Dict[str, Any]]:
    raw_items = sl.get("items")
    if isinstance(raw_items, list) and len(raw_items) > 0:
        return [x for x in raw_items if isinstance(x, dict)]
    return [sl]


def write_purchase_sales_subledger(
    db: Session,
    v: Dict[str, Any],
    doc_no: int,
    ln: Dict[str, Any],
    sl: Dict[str, Any],
    ltype: str,
    preserved_vat_filing: Optional[Dict[Tuple[str, str, str, str, str, int], Dict[str, Any]]] = None,
) -> Tuple[List[Dict[str, Any]], Optional[Dict[str, Any]]]:
    """Write Purchase (ltype='1') or Sales (ltype='2') sub-ledger entries for one GL line."""
    items = _normalize_ps_items(v, ln, sl)
    created_refs: List[Dict[str, Any]] = []
    chgvat_ref: Optional[Dict[str, Any]] = None
    yar, cmp, hdr_brn = v["year"], v["company_code"], v["branch_code"]
    dcr = ln["debit_credit"]
    line_amt = float(ln["amount"] or 0)

    first_dtype = str(items[0].get("doc_type") or sl.get("doc_type") or "1").strip()
    if first_dtype not in ("1", "2", "3", "4"):
        raise HTTPException(status_code=400, detail="ประเภทเอกสารระบบซื้อ/ขายต้องเป็น 1, 2, 3 หรือ 4")
    if first_dtype not in ("1", "4") and len(items) > 1:
        raise HTTPException(status_code=400, detail="บันทึกหลายใบกำกับภาษีใน 1 บรรทัดได้เฉพาะประเภท 1 (ใบกำกับภาษี) และประเภท 4 (เชื่อมระบบเจ้าหนี้/ลูกหนี้) เท่านั้น")

    if ltype == "1":
        if first_dtype == "2" and dcr != "D":
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: ใบเพิ่มหนี้ระบบซื้อ (ประเภท 2) ใช้ได้เฉพาะด้านเดบิตเท่านั้น")
        if first_dtype == "3" and dcr != "C":
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: ใบลดหนี้ระบบซื้อ (ประเภท 3) ใช้ได้เฉพาะด้านเครดิตเท่านั้น")
    else:
        if first_dtype == "2" and dcr != "C":
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: ใบเพิ่มหนี้ระบบขาย (ประเภท 2) ใช้ได้เฉพาะด้านเครดิตเท่านั้น")
        if first_dtype == "3" and dcr != "D":
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: ใบลดหนี้ระบบขาย (ประเภท 3) ใช้ได้เฉพาะด้านเดบิตเท่านั้น")

    seen_keys = set()
    active_vat_sum = 0.0
    has_active_vat_item = False
    active_apar_sum = 0.0
    has_active_apar_item = False
    for idx, it in enumerate(items, start=1):
        dtype = str(it.get("doc_type") or first_dtype).strip()
        item_sts = "I" if str(it.get("status") or "A").strip().upper() == "I" else "A"
        item_brn = str(it.get("branch_code") or hdr_brn).strip()[:2] or hdr_brn
        default_dep = ln["prefix_code"][2:4] if len(ln["prefix_code"]) >= 4 else "00"
        item_dep = str(it.get("dept_code") or default_dep).strip()[:2] or "00"
        inv_no = str(it.get("tax_invoice_no") or it.get("invoice_no") or ln["ref_doc_no"] or "").strip()[:15]
        if not inv_no:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: กรุณาระบุเลขที่ใบกำกับภาษี / เอกสาร")
        inv_date = _parse_yymmdd(it.get("tax_invoice_date") or it.get("invoice_date") or it.get("ref_date"), "วันที่เอกสารอ้างอิง", fallback=v["doc_date"])
        today_yymmdd = int(date.today().strftime("%y%m%d"))
        if item_sts == "A" and inv_date > today_yymmdd:
            raise HTTPException(
                status_code=400,
                detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: วันที่ใบกำกับภาษี / เอกสารต้องไม่เกินวันที่ปัจจุบัน",
            )
        pcode = str(it.get("partner_code") or it.get("vendor_code" if ltype == "1" else "customer_code") or ln["ref_code"] or "").strip().upper()[:7]
        if not pcode:
            lbl = "เจ้าหนี้" if ltype == "1" else "ลูกหนี้"
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: กรุณาระบุรหัส{lbl}")
        vtp = str(it.get("vendor_type") or "").strip()[:2]
        if ltype == "1" and dtype == "4" and not vtp:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: กรุณาระบุประเภทเจ้าหนี้สำหรับการเชื่อมระบบเจ้าหนี้")

        pinfo = get_subledger_partner_info(db, "vendor" if ltype == "1" else "customer", pcode, cmp)
        if not pinfo["found"] and not pinfo["is_walkin"]:
            lbl = "เจ้าหนี้" if ltype == "1" else "ลูกหนี้"
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: ไม่พบรหัส{lbl} '{pcode}' ในระบบ")

        pname = (str(it.get("partner_name") or "").strip() if pinfo["is_walkin"] else "") or pinfo["partner_name"] or str(it.get("partner_name") or ln["narration"] or "").strip()
        if not pname:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']}: กรุณาระบุชื่อ{'เจ้าหนี้' if ltype == '1' else 'ลูกหนี้'}")
        est_type = (str(it.get("establishment_type") or "").strip()[:2] if pinfo["is_walkin"] else "") or str(it.get("establishment_type") or pinfo["establishment_type"] or "00").strip()[:2]
        branch_no = (str(it.get("branch_no") or "").strip()[:5] if pinfo["is_walkin"] else "") or str(it.get("branch_no") or pinfo["branch_no"] or "").strip()[:5]
        tax_id = (str(it.get("tax_id") or "").strip()[:13] if pinfo["is_walkin"] else "") or str(it.get("tax_id") or pinfo["tax_id"] or "").strip()[:13]
        if ltype == "1" and dtype == "4" and not str(it.get("account_code") or "").strip() and pinfo["linked_account_code"]:
            raw_acc = pinfo["linked_account_code"]
        else:
            raw_acc = str(it.get("account_code") or "").strip()
        agp, asg, atp, arn, acc_tnm = _resolve_acc_parts(db, cmp, raw_acc, ln)

        cur_code = str(it.get("currency_code") or "BHT").strip().upper()[:3] or "BHT"
        cur_rate = round(float(it.get("exchange_rate") or 1.0), 4)
        cur_amt = round(float(it.get("cur_amount") if it.get("cur_amount") is not None else (it.get("base_amount") or line_amt)), 2)
        base_amt = round(float(it.get("base_amount") if it.get("base_amount") is not None else round(cur_amt * cur_rate, 2)), 2)
        if dtype == "3":
            cur_amt = abs(cur_amt)
            base_amt = abs(base_amt)
        if dtype == "4":
            if base_amt == 0 and cur_amt != 0:
                base_amt = round(cur_amt * cur_rate, 2)
            if cur_amt == 0 or base_amt == 0:
                raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: จำนวนเงินต้องไม่เท่ากับ 0")
        else:
            if base_amt <= 0 and cur_amt > 0:
                base_amt = round(cur_amt * cur_rate, 2)
            if cur_amt <= 0:
                raise HTTPException(status_code=400, detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: จำนวนเงินต้องมากกว่า 0")

        has_vat = "N" if str(it.get("has_vat") or "Y").strip().upper() == "N" else "Y"
        vat_doc_type = "2" if str(it.get("vat_doc_type") or "1").strip() == "2" else "1"
        vat_rate = float(it.get("vat_rate") if it.get("vat_rate") is not None else 7.0) if has_vat == "Y" else 0.0
        vat_amt = round(float(it.get("vat_amount") or 0.0), 2) if has_vat == "Y" else 0.0
        if dtype == "3":
            vat_amt = abs(vat_amt)
        if item_sts == "A" and has_vat == "Y" and vat_rate > 0:
            if (abs(base_amt) <= 0 if dtype == "4" else base_amt <= 0):
                raise HTTPException(
                    status_code=400,
                    detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: กรุณาระบุมูลค่าฐานภาษีก่อนภาษีมูลค่าเพิ่ม",
                )
            if abs(vat_amt) >= abs(base_amt):
                raise HTTPException(
                    status_code=400,
                    detail=f"บรรทัดที่ {ln['seq_no']} รายการย่อย {idx}: ยอดภาษีมูลค่าเพิ่ม ({vat_amt:,.2f}) ต้องน้อยกว่ามูลค่าฐานภาษี ({base_amt:,.2f}) กรุณาระบุมูลค่าฐานภาษีก่อน VAT",
                )
        if item_sts == "A" and dtype == "4":
            active_apar_sum = round(active_apar_sum + base_amt + vat_amt, 2)
            has_active_apar_item = True
        if item_sts == "A" and has_vat == "Y":
            active_vat_sum += vat_amt
            has_active_vat_item = True
        if ltype == "1":
            wrcd, ym1_dcd, vte = _resolve_purchase_codes(dtype, vat_doc_type)
            pfx_clean = str(ln.get("prefix_code") or "").strip()
            line_brn = pfx_clean[:2] if len(pfx_clean) >= 2 else hdr_brn
            dup_k = (line_brn, pcode[:5], wrcd, inv_no)
            if item_sts == "A":
                if dup_k in seen_keys:
                    raise HTTPException(status_code=409, detail=f"เลขที่ใบกำกับภาษี {inv_no} ซ้ำกันในบรรทัดเดียวกัน")
                seen_keys.add(dup_k)
                ex_pv = db.execute(
                    text(
                        """
                        SELECT 1 FROM iszdta."BIKPV1"
                        WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                          AND TRIM(COALESCE("BRNPV1", '')) = :brn AND TRIM(COALESCE("VNOPV1", '')) = :pcode
                          AND TRIM(COALESCE("RCDPV1", '')) = :rcd AND TRIM(COALESCE("RNOPV1", '')) = :rno
                          AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
                        LIMIT 1
                        """
                    ),
                    {"yr": yar, "cmp": cmp, "brn": line_brn, "pcode": pcode[:5], "rcd": wrcd, "rno": inv_no},
                ).first()
                if ex_pv:
                    raise HTTPException(status_code=409, detail=f"เลขที่ใบกำกับภาษีซื้อ {inv_no} ({wrcd}) ของเจ้าหนี้ {pcode} มีอยู่แล้วในระบบ")
                ex_600_i = db.execute(
                    text(
                        """
                        SELECT 1 FROM iszdta."BIKPV1"
                        WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                          AND TRIM(COALESCE("BRNPV1", '')) = :brn AND TRIM(COALESCE("VNOPV1", '')) = :pcode
                          AND TRIM(COALESCE("RCDPV1", '')) = '600' AND TRIM(COALESCE("RNOPV1", '')) = :rno
                          AND "RSQPV1" = 1 AND UPPER(TRIM(COALESCE("STSPV1", 'A'))) = 'I'
                        LIMIT 1
                        """
                    ),
                    {"yr": yar, "cmp": cmp, "brn": line_brn, "pcode": pcode[:5], "rno": inv_no},
                ).first()
                if ex_600_i:
                    raise HTTPException(
                        status_code=409,
                        detail=f"เลขที่ใบกำกับภาษีซื้อ {inv_no} (600) ของเจ้าหนี้ {pcode} เคยถูกยกเลิกไปแล้ว ไม่สามารถนำมาใช้ซ้ำได้",
                    )
                if ym1_dcd:
                    ex_ym = db.execute(
                        text(
                            """
                            SELECT 1 FROM iszdta."BIKYM1"
                            WHERE "YARYM1" = :yr AND TRIM(COALESCE("CMPYM1", '')) = :cmp
                              AND TRIM(COALESCE("BRNYM1", '')) = :brn AND TRIM(COALESCE("VNOYM1", '')) = :pcode
                              AND TRIM(COALESCE("DCDYM1", '')) = :rcd AND TRIM(COALESCE("DNOYM1", '')) = :rno
                              AND "SEQYM1" = 0 AND COALESCE(NULLIF(TRIM("STSYM1"), ''), 'A') != 'I'
                            LIMIT 1
                            """
                        ),
                        {"yr": yar, "cmp": cmp, "brn": item_brn, "pcode": pcode[:5], "rcd": ym1_dcd, "rno": inv_no},
                    ).first()
                    if ex_ym:
                        raise HTTPException(status_code=409, detail=f"เอกสารเจ้าหนี้ {ym1_dcd}-{inv_no} ของเจ้าหนี้ {pcode} มีอยู่แล้วในระบบ")

            vm_row = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("REGVM1", '')) AS reg, TRIM(COALESCE("AREVM1", '')) AS are,
                           TRIM(COALESCE("SUBVM1", '')) AS sub, TRIM(COALESCE("CPSVM1", '')) AS cps
                    FROM iszdta."BIKVM1" WHERE TRIM(COALESCE("VNOVM1", '')) = :c LIMIT 1
                    """
                ),
                {"c": pcode[:5]},
            ).mappings().first()

            pv_ac1 = -cur_amt if wrcd == "251" else cur_amt
            pv_at1 = -base_amt if wrcd == "251" else base_amt
            pv_vam = -vat_amt if wrcd == "251" else vat_amt
            pv_filing = (preserved_vat_filing or {}).get(("1", line_brn, pcode[:5], wrcd, inv_no, idx))
            db.execute(
                text(
                    """
                    INSERT INTO iszdta."BIKPV1" (
                        "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1",
                        "RCDPV1", "RNOPV1", "RSQPV1", "RDVPV1", "VNOPV1",
                        "REGPV1", "AREPV1", "SUBPV1", "AMPPV1", "VTPPV1",
                        "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1", "TNMPV1",
                        "ORTPV1", "CPSPV1", "SDTPV1", "CRTPV1", "TTPPV1",
                        "RDCPV1", "RDNPV1", "RSEPV1", "RDTPV1", "DDTPV1",
                        "SHPPV1", "SBNPV1", "PRDPV1",
                        "CYTPV1", "CYRPV1", "AC1PV1", "AC2PV1", "AT1PV1", "AT2PV1",
                        "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1", "VDNPV1", "VUPPV1", "VTMPV1", "PRTPV1", "VPRPV1"
                    ) VALUES (
                        :sts, :yar, :cmp, :brn, :dep,
                        :rcd, :rno, :rsq, :rdv, :vno,
                        :reg, :are, :sub, :amp, :vtp,
                        :agp, :asg, :atp, :arn, :tnm,
                        'S', :cps, :sdt, 0, 'S',
                        :dcd, :dno, :seq, :ddt, :ddt,
                        :cmp, :sbn, '',
                        :cyt, :cyr, :ac1, 0, :at1, 0,
                        :vat, :vte, :vpct, :vamt, :vdn, :vup, :vtm, 'N', :vpr
                    )
                    """
                ),
                {
                    "sts": item_sts, "yar": yar, "cmp": cmp, "brn": line_brn, "dep": item_dep,
                    "rcd": wrcd, "rno": inv_no, "rsq": idx, "rdv": inv_date, "vno": pcode[:5],
                    "reg": (vm_row["reg"] if vm_row else ""), "are": (vm_row["are"] if vm_row else ""),
                    "sub": (vm_row["sub"] if vm_row else ""), "amp": est_type[:2], "vtp": vtp[:2],
                    "agp": agp, "asg": asg, "atp": atp, "arn": arn, "tnm": acc_tnm,
                    "cps": (vm_row["cps"] if vm_row else ""), "sdt": v["doc_date"],
                    "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"], "ddt": v["doc_date"],
                    "sbn": item_brn, "cyt": cur_code, "cyr": cur_rate,
                    "ac1": pv_ac1, "at1": pv_at1, "vat": has_vat, "vte": vte,
                    "vpct": vat_rate, "vamt": pv_vam,
                    "vdn": pv_filing["vdn"] if pv_filing else 0,
                    "vup": pv_filing["vup"] if pv_filing else "N",
                    "vtm": pv_filing["vtm"] if pv_filing else 0,
                    "vpr": pv_filing["vpr"] if pv_filing else 0,
                },
            )
            if pinfo["is_walkin"]:
                if dtype == "1":
                    _write_rt_row(db, "BIKRT9", "RT9", yar, cmp, item_brn, v["doc_code"], doc_no, ln["seq_no"], 0, v["doc_date"], pcode, pname, est_type, branch_no, tax_id, item_sts)
                elif dtype == "4":
                    _write_rt_row(db, "BIKRT0", "RT0", yar, cmp, item_brn, v["doc_code"], doc_no, ln["seq_no"], idx, v["doc_date"], pcode, pname, est_type, branch_no, tax_id, item_sts)
            if ym1_dcd:
                total_ym = round(base_amt + vat_amt, 2)
                sign = -1.0 if ym1_dcd == "251" else 1.0
                fx_val = 0.0 if cur_code == "BHT" else round(cur_amt * sign, 2)
                bht_val = round(total_ym * sign, 2)
                db.execute(
                    text(
                        """
                        INSERT INTO iszdta."BIKYM1" (
                            "STSYM1", "YARYM1", "CMPYM1", "BRNYM1", "VNOYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                            "DEPYM1", "PRTYM1", "PRCYM1", "ATPYM1", "IDTYM1", "CYTYM1", "CYRYM1",
                            "REGYM1", "AREYM1", "SUBYM1", "AMPYM1", "VTPYM1", "CPSYM1", "FLGYM1",
                            "ACYYM1", "BCYYM1", "AVCYM1", "AMTYM1", "BALYM1", "AVBYM1",
                            "CRTYM1", "DDTYM1", "ABBYM1"
                        ) VALUES (
                            :sts, :yar, :cmp, :brn, :vno, :ydcd, :rno, 0,
                            :dep, 'Y', 'U', 'D', :idt, :cyt, :cyr,
                            :reg, :are, :sub, :amp, :vtp, :cps, 'N',
                            :acy, :acy, :acy, :amt, :amt, :amt,
                            30, :ddt, :abb
                        )
                        """
                    ),
                    {
                        "sts": item_sts, "yar": yar, "cmp": cmp, "brn": item_brn, "vno": pcode[:5],
                        "ydcd": ym1_dcd, "rno": inv_no, "dep": item_dep, "idt": inv_date,
                        "cyt": cur_code, "cyr": cur_rate,
                        "reg": (vm_row["reg"] if vm_row else ""), "are": (vm_row["are"] if vm_row else ""),
                        "sub": (vm_row["sub"] if vm_row else ""), "amp": est_type[:2],
                        "vtp": vtp[:2], "cps": (vm_row["cps"] if vm_row else ""),
                        "acy": fx_val, "amt": bht_val,
                        "ddt": _add_days_yymmdd(inv_date, 30), "abb": _get_dc_abbr(db, "602"),
                    },
                )
            chgvat_ref = {"rvc": pcode[:5], "rcd": wrcd, "rno": inv_no, "rsq": idx, "rdt": inv_date}
            created_refs.append({"link_type": "1", "doc_type": dtype, "rcd": wrcd, "rno": inv_no, "rsq": idx})
        else:
            wrcd, am1_dcd, vte = _resolve_sales_codes(dtype, vat_doc_type)
            dup_k = (item_brn, pcode[:7], wrcd, inv_no)
            if item_sts == "A":
                if dup_k in seen_keys:
                    raise HTTPException(status_code=409, detail=f"เลขที่ใบกำกับภาษี {inv_no} ซ้ำกันในบรรทัดเดียวกัน")
                seen_keys.add(dup_k)
                ex_sv = db.execute(
                    text(
                        """
                        SELECT 1 FROM iszdta."BIKSV1"
                        WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
                          AND TRIM(COALESCE("BRNSV1", '')) = :brn AND TRIM(COALESCE("CNOSV1", '')) = :pcode
                          AND TRIM(COALESCE("RCDSV1", '')) = :rcd AND TRIM(COALESCE("RNOSV1", '')) = :rno
                          AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
                        LIMIT 1
                        """
                    ),
                    {"yr": yar, "cmp": cmp, "brn": item_brn, "pcode": pcode[:7], "rcd": wrcd, "rno": inv_no},
                ).first()
                if ex_sv:
                    raise HTTPException(status_code=409, detail=f"เลขที่ใบกำกับภาษีขาย {inv_no} ({wrcd}) ของลูกหนี้ {pcode} มีอยู่แล้วในระบบ")
                if am1_dcd:
                    ex_am = db.execute(
                        text(
                            """
                            SELECT 1 FROM iszdta."BIKAM1"
                            WHERE "YARAM1" = :yr AND TRIM(COALESCE("CMPAM1", '')) = :cmp
                              AND TRIM(COALESCE("BRNAM1", '')) = :brn
                              AND TRIM(COALESCE("DCDAM1", '')) = :rcd AND TRIM(COALESCE("DNOAM1", '')) = :rno
                              AND "SEQAM1" = 0 AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') != 'I'
                            LIMIT 1
                            """
                        ),
                        {"yr": yar, "cmp": cmp, "brn": item_brn, "rcd": am1_dcd, "rno": inv_no},
                    ).first()
                    if ex_am:
                        raise HTTPException(status_code=409, detail=f"เอกสารลูกหนี้ {am1_dcd}-{inv_no} ของลูกหนี้ {pcode} มีอยู่แล้วในระบบ")

            cm_row = db.execute(
                text(
                    """
                    SELECT TRIM(COALESCE("REGCM1", '')) AS reg, TRIM(COALESCE("ARECM1", '')) AS are,
                           TRIM(COALESCE("SUBCM1", '')) AS sub, TRIM(COALESCE("CTPCM1", '')) AS ctp
                    FROM iszdta."BIKCM1" WHERE TRIM(COALESCE("CNOCM1", '')) = :c LIMIT 1
                    """
                ),
                {"c": pcode[:7]},
            ).mappings().first()

            sv_ac1 = -cur_amt if wrcd == "151" else cur_amt
            sv_at1 = -base_amt if wrcd == "151" else base_amt
            sv_vam = -vat_amt if wrcd == "151" else vat_amt
            sv_filing = (preserved_vat_filing or {}).get(("2", item_brn, pcode[:7], wrcd, inv_no, idx))
            db.execute(
                text(
                    """
                    INSERT INTO iszdta."BIKSV1" (
                        "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1",
                        "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "CNOSV1",
                        "REGSV1", "ARESV1", "SUBSV1", "AMPSV1", "CTPSV1",
                        "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1",
                        "ORTSV1", "CPSSV1", "SDTSV1", "CRTSV1", "TTPSV1",
                        "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
                        "SHPSV1", "SBNSV1", "PRDSV1",
                        "CYTSV1", "CYRSV1", "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                        "VATSV1", "VTESV1", "VPCSV1", "VAMSV1", "VDNSV1", "VUPSV1", "VTMSV1", "PRTSV1", "VPRSV1"
                    ) VALUES (
                        :sts, :yar, :cmp, :brn, :dep,
                        :rcd, :rno, :rsq, :rdv, :cno,
                        :reg, :are, :sub, :amp, :ctp,
                        :agp, :asg, :atp, :arn, :tnm,
                        'S', '', :sdt, 0, 'S',
                        :dcd, :dno, :seq, :ddt, :ddt,
                        :cmp, :sbn, '',
                        :cyt, :cyr, :ac1, 0, :at1, 0,
                        :vat, :vte, :vpct, :vamt, :vdn, :vup, :vtm, 'N', :vpr
                    )
                    """
                ),
                {
                    "sts": item_sts, "yar": yar, "cmp": cmp, "brn": item_brn, "dep": item_dep,
                    "rcd": wrcd, "rno": inv_no, "rsq": idx, "rdv": inv_date, "cno": pcode[:7],
                    "reg": (cm_row["reg"] if cm_row else ""), "are": (cm_row["are"] if cm_row else ""),
                    "sub": (cm_row["sub"] if cm_row else ""), "amp": est_type[:2],
                    "ctp": (cm_row["ctp"] if cm_row else ""),
                    "agp": agp, "asg": asg, "atp": atp, "arn": arn, "tnm": acc_tnm,
                    "sdt": v["doc_date"], "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"],
                    "ddt": v["doc_date"], "sbn": item_brn, "cyt": cur_code, "cyr": cur_rate,
                    "ac1": sv_ac1, "at1": sv_at1, "vat": has_vat, "vte": vte,
                    "vpct": vat_rate, "vamt": sv_vam,
                    "vdn": sv_filing["vdn"] if sv_filing else 0,
                    "vup": sv_filing["vup"] if sv_filing else "N",
                    "vtm": sv_filing["vtm"] if sv_filing else 0,
                    "vpr": sv_filing["vpr"] if sv_filing else 0,
                },
            )
            if dtype == "1" and pinfo["is_walkin"]:
                _write_rt_row(db, "BIKRT0", "RT0", yar, cmp, item_brn, v["doc_code"], doc_no, ln["seq_no"], idx, v["doc_date"], pcode, pname, est_type, branch_no, tax_id, item_sts)
            if am1_dcd:
                crt_days = int(
                    db.execute(
                        text(
                            """
                            SELECT COALESCE("CRTAM3", 0) FROM iszdta."BIKAM3"
                            WHERE TRIM(COALESCE("CNOAM3", '')) = :cno
                              AND TRIM(COALESCE("ACCAM3", '')) = :kyac
                            LIMIT 1
                            """
                        ),
                        {"cno": pcode[:7], "kyac": f"{cmp}{item_dep}"},
                    ).scalar()
                    or 0
                )
                total_am = round(base_amt + vat_amt, 2)
                sign = -1.0 if am1_dcd == "151" else 1.0
                fx_val = 0.0 if cur_code == "BHT" else round(cur_amt * sign, 2)
                bht_val = round(total_am * sign, 2)
                db.execute(
                    text(
                        """
                        INSERT INTO iszdta."BIKAM1" (
                            "STSAM1", "YARAM1", "DCDAM1", "DNOAM1", "SEQAM1", "CNOAM1",
                            "CMPAM1", "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1", "ATPAM1", "IDTAM1",
                            "CYTAM1", "CYRAM1", "REGAM1", "AREAM1", "SUBAM1", "AMPAM1", "CTPAM1",
                            "FLGAM1", "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1", "CRTAM1", "DDTAM1", "ABBAM1"
                        ) VALUES (
                            :sts, :yar, :adcd, :rno, 0, :cno,
                            :cmp, :brn, :dep, 'Y', 'U', 'D', :idt,
                            :cyt, :cyr, :reg, :are, :sub, :amp, :ctp,
                            'N', :acy, :acy, :amt, :amt, :crt, :ddt, :abb
                        )
                        """
                    ),
                    {
                        "sts": item_sts, "yar": yar, "adcd": am1_dcd, "rno": inv_no, "cno": pcode[:7],
                        "cmp": cmp, "brn": item_brn, "dep": item_dep, "idt": inv_date,
                        "cyt": cur_code, "cyr": cur_rate,
                        "reg": (cm_row["reg"] if cm_row else ""), "are": (cm_row["are"] if cm_row else ""),
                        "sub": (cm_row["sub"] if cm_row else ""), "amp": est_type[:2],
                        "ctp": (cm_row["ctp"] if cm_row else ""),
                        "acy": fx_val, "amt": bht_val, "crt": crt_days,
                        "ddt": _add_days_yymmdd(inv_date, crt_days), "abb": _get_dc_abbr(db, "112"),
                    },
                )
            chgvat_ref = {"rvc": pcode[:7], "rcd": wrcd, "rno": inv_no, "rsq": idx, "rdt": inv_date}
            created_refs.append({"link_type": "2", "doc_type": dtype, "rcd": wrcd, "rno": inv_no, "rsq": idx})

    if first_dtype == "1" and active_vat_sum > line_amt + 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {ln['seq_no']}: ยอดภาษีรวม ({active_vat_sum:,.2f}) เกินยอดเงินในบรรทัดบัญชี ({line_amt:,.2f})",
        )
    if first_dtype == "1" and has_active_vat_item and active_vat_sum < line_amt - 0.01:
        remain_amt = round(line_amt - active_vat_sum, 2)
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {ln['seq_no']}: ยอดภาษีรวม ({active_vat_sum:,.2f}) น้อยกว่ายอดเงินในบรรทัดบัญชี ({line_amt:,.2f}) ขาดอีก {remain_amt:,.2f} บาท กรุณาเพิ่มใบกำกับภาษีย่อยให้ครบ",
        )
    if first_dtype == "4" and has_active_apar_item:
        abs_apar_sum = round(abs(active_apar_sum), 2)
        if abs_apar_sum > line_amt + 0.01:
            raise HTTPException(
                status_code=400,
                detail=f"บรรทัดที่ {ln['seq_no']}: ยอดมูลค่ารวมภาษี ({active_apar_sum:,.2f}) เกินยอดบรรทัดบัญชี ({line_amt:,.2f})",
            )
        if abs_apar_sum < line_amt - 0.01:
            remain_amt = round(line_amt - abs_apar_sum, 2)
            raise HTTPException(
                status_code=400,
                detail=f"บรรทัดที่ {ln['seq_no']}: ยอดมูลค่ารวมภาษี ({active_apar_sum:,.2f}) น้อยกว่ายอดบรรทัดบัญชี ({line_amt:,.2f}) ขาดอีก {remain_amt:,.2f} บาท กรุณาเพิ่มใบตั้งหนี้ย่อยให้ครบ",
            )
    return created_refs, chgvat_ref


def check_subledger_duplicate(
    db: Session,
    link_type: str,
    doc_type: str,
    vat_doc_type: str,
    year: int,
    company_code: str,
    branch_code: str,
    line_branch_code: str,
    partner_code: str,
    tax_invoice_no: str,
    exclude_doc_code: str = "",
    exclude_doc_no: int = 0,
) -> Dict[str, Any]:
    """Check if a Purchase/Sales tax invoice number already exists in DB (excluding current voucher in edit mode)."""
    ltype = (link_type or "").strip()
    inv_no = (tax_invoice_no or "").strip().upper()[:15]
    pcode = (partner_code or "").strip().upper()
    if ltype not in ("1", "2") or not inv_no or not pcode:
        return {"duplicate": False, "message": ""}

    dtype = (doc_type or "1").strip()
    vdt = "2" if (vat_doc_type or "1").strip() == "2" else "1"
    yar = int(year) % 100 if int(year) >= 100 else int(year)
    cmp = (company_code or "99").strip() or "99"
    hdr_brn = (branch_code or "00").strip()[:2] or "00"
    item_brn = (line_branch_code or hdr_brn).strip()[:2] or hdr_brn
    ex_dcd = (exclude_doc_code or "").strip().upper()
    ex_dno = int(exclude_doc_no or 0)
    has_ex = bool(ex_dcd and ex_dno > 0)

    if ltype == "1":
        wrcd, ym1_dcd, _ = _resolve_purchase_codes(dtype, vdt)
        pv_params: Dict[str, Any] = {
            "yr": yar, "cmp": cmp, "brn": item_brn,
            "pcode": pcode[:5], "rcd": wrcd, "rno": inv_no,
        }
        ex_sql = ""
        if has_ex:
            ex_sql = 'AND NOT (TRIM(COALESCE("RDCPV1", \'\')) = :ex_dcd AND COALESCE("RDNPV1", 0) = :ex_dno)'
            pv_params.update({"ex_dcd": ex_dcd, "ex_dno": ex_dno})
        row = db.execute(
            text(
                f"""
                SELECT TRIM(COALESCE("RDCPV1", '')) AS dcd, COALESCE("RDNPV1", 0) AS dno
                FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                  AND TRIM(COALESCE("BRNPV1", '')) = :brn AND TRIM(COALESCE("VNOPV1", '')) = :pcode
                  AND TRIM(COALESCE("RCDPV1", '')) = :rcd AND TRIM(COALESCE("RNOPV1", '')) = :rno
                  AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
                  {ex_sql}
                LIMIT 1
                """
            ),
            pv_params,
        ).mappings().first()
        if row:
            c_doc = f"{row['dcd']}-{int(row['dno']):06d}" if row["dcd"] else ""
            msg = f"เลขที่ใบกำกับภาษีซื้อ {inv_no} ของเจ้าหนี้ {pcode[:5]} มีอยู่แล้ว"
            if c_doc:
                msg += f"ในใบสำคัญ {c_doc}"
            return {"duplicate": True, "source": "BIKPV1", "conflict_doc": c_doc, "message": msg}

        p600_params: Dict[str, Any] = {
            "yr": yar, "cmp": cmp, "brn": item_brn, "pcode": pcode[:5], "rno": inv_no,
        }
        if has_ex:
            p600_params.update({"ex_dcd": ex_dcd, "ex_dno": ex_dno})
        row_600 = db.execute(
            text(
                f"""
                SELECT 1 FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                  AND TRIM(COALESCE("BRNPV1", '')) = :brn AND TRIM(COALESCE("VNOPV1", '')) = :pcode
                  AND TRIM(COALESCE("RCDPV1", '')) = '600' AND TRIM(COALESCE("RNOPV1", '')) = :rno
                  AND "RSQPV1" = 1 AND UPPER(TRIM(COALESCE("STSPV1", 'A'))) = 'I'
                  {ex_sql}
                LIMIT 1
                """
            ),
            p600_params,
        ).first()
        if row_600:
            return {
                "duplicate": True,
                "source": "BIKPV1_600_I",
                "conflict_doc": "",
                "message": f"เลขที่ใบกำกับภาษีซื้อ {inv_no} ของเจ้าหนี้ {pcode[:5]} เคยถูกยกเลิกไปแล้ว ไม่สามารถนำมาใช้ซ้ำได้",
            }

        if ym1_dcd:
            ex_ym = db.execute(
                text(
                    """
                    SELECT 1 FROM iszdta."BIKYM1"
                    WHERE "YARYM1" = :yr AND TRIM(COALESCE("CMPYM1", '')) = :cmp
                      AND TRIM(COALESCE("BRNYM1", '')) = :brn AND TRIM(COALESCE("VNOYM1", '')) = :pcode
                      AND TRIM(COALESCE("DCDYM1", '')) = :rcd AND TRIM(COALESCE("DNOYM1", '')) = :rno
                      AND "SEQYM1" = 0 AND COALESCE(NULLIF(TRIM("STSYM1"), ''), 'A') != 'I'
                    LIMIT 1
                    """
                ),
                {"yr": yar, "cmp": cmp, "brn": item_brn, "pcode": pcode[:5], "rcd": ym1_dcd, "rno": inv_no},
            ).first()
            if ex_ym:
                owned = has_ex and db.execute(
                    text(
                        """
                        SELECT 1 FROM iszdta."BIKPV1"
                        WHERE "YARPV1" = :yr AND TRIM(COALESCE("CMPPV1", '')) = :cmp
                          AND TRIM(COALESCE("SBNPV1", '')) = :brn AND TRIM(COALESCE("VNOPV1", '')) = :pcode
                          AND TRIM(COALESCE("RCDPV1", '')) = :wrcd AND TRIM(COALESCE("RNOPV1", '')) = :rno
                          AND TRIM(COALESCE("RDCPV1", '')) = :ex_dcd AND COALESCE("RDNPV1", 0) = :ex_dno
                        LIMIT 1
                        """
                    ),
                    {
                        "yr": yar, "cmp": cmp, "brn": item_brn, "pcode": pcode[:5],
                        "wrcd": wrcd, "rno": inv_no, "ex_dcd": ex_dcd, "ex_dno": ex_dno,
                    },
                ).first()
                if not owned:
                    return {
                        "duplicate": True,
                        "source": "BIKYM1",
                        "conflict_doc": "",
                        "message": f"เลขที่เอกสารเจ้าหนี้ {inv_no} ของเจ้าหนี้ {pcode[:5]} มีอยู่แล้วในระบบเจ้าหนี้",
                    }
        return {"duplicate": False, "message": ""}

    # Sales (ltype == "2")
    wrcd, am1_dcd, _ = _resolve_sales_codes(dtype, vdt)
    sv_params: Dict[str, Any] = {
        "yr": yar, "cmp": cmp, "brn": item_brn,
        "pcode": pcode[:7], "rcd": wrcd, "rno": inv_no,
    }
    ex_sv_sql = ""
    if has_ex:
        ex_sv_sql = 'AND NOT (TRIM(COALESCE("RDCSV1", \'\')) = :ex_dcd AND COALESCE("RDNSV1", 0) = :ex_dno)'
        sv_params.update({"ex_dcd": ex_dcd, "ex_dno": ex_dno})
    sv_row = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("RDCSV1", '')) AS dcd, COALESCE("RDNSV1", 0) AS dno
            FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
              AND TRIM(COALESCE("BRNSV1", '')) = :brn AND TRIM(COALESCE("CNOSV1", '')) = :pcode
              AND TRIM(COALESCE("RCDSV1", '')) = :rcd AND TRIM(COALESCE("RNOSV1", '')) = :rno
              AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
              {ex_sv_sql}
            LIMIT 1
            """
        ),
        sv_params,
    ).mappings().first()
    if sv_row:
        c_doc = f"{sv_row['dcd']}-{int(sv_row['dno']):06d}" if sv_row["dcd"] else ""
        msg = f"เลขที่ใบกำกับภาษีขาย {inv_no} ของลูกหนี้ {pcode[:7]} มีอยู่แล้ว"
        if c_doc:
            msg += f"ในใบสำคัญ {c_doc}"
        return {"duplicate": True, "source": "BIKSV1", "conflict_doc": c_doc, "message": msg}

    if am1_dcd:
        ex_am = db.execute(
            text(
                """
                SELECT 1 FROM iszdta."BIKAM1"
                WHERE "YARAM1" = :yr AND TRIM(COALESCE("CMPAM1", '')) = :cmp
                  AND TRIM(COALESCE("BRNAM1", '')) = :brn
                  AND TRIM(COALESCE("DCDAM1", '')) = :rcd AND TRIM(COALESCE("DNOAM1", '')) = :rno
                  AND "SEQAM1" = 0 AND COALESCE(NULLIF(TRIM("STSAM1"), ''), 'A') != 'I'
                LIMIT 1
                """
            ),
            {"yr": yar, "cmp": cmp, "brn": item_brn, "rcd": am1_dcd, "rno": inv_no},
        ).first()
        if ex_am:
            owned = has_ex and db.execute(
                text(
                    """
                    SELECT 1 FROM iszdta."BIKSV1"
                    WHERE "YARSV1" = :yr AND TRIM(COALESCE("CMPSV1", '')) = :cmp
                      AND TRIM(COALESCE("SBNSV1", '')) = :brn
                      AND TRIM(COALESCE("RCDSV1", '')) = :wrcd AND TRIM(COALESCE("RNOSV1", '')) = :rno
                      AND TRIM(COALESCE("RDCSV1", '')) = :ex_dcd AND COALESCE("RDNSV1", 0) = :ex_dno
                    LIMIT 1
                    """
                ),
                {
                    "yr": yar, "cmp": cmp, "brn": item_brn,
                    "wrcd": wrcd, "rno": inv_no, "ex_dcd": ex_dcd, "ex_dno": ex_dno,
                },
            ).first()
            if not owned:
                return {
                    "duplicate": True,
                    "source": "BIKAM1",
                    "conflict_doc": "",
                    "message": f"เลขที่เอกสารลูกหนี้ {inv_no} ของลูกหนี้ {pcode[:7]} มีอยู่แล้วในระบบลูกหนี้",
                }
    return {"duplicate": False, "message": ""}
