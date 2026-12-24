"""
Shared helpers for MRP110-MRP140 batch processing services (AS/400 SERVSRC).
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.service_center.service_common import (
    ebcdic_order_sql, f, fmt_doc, fmt_ymd6, get_company_report_header,
    i, month_end_day, now_hhmmss, s, today_ymd6,
)


def ymd8_to_ymd6(ymd8: int) -> int:
    return ymd8 % 1000000 if ymd8 > 0 else 0


def format_acct_code(acct_raw: str) -> str:
    a = s(acct_raw).ljust(6)
    arn = a[4:7].strip() if len(a) >= 7 else a[4:6].strip()
    return f"{a[0]}-{a[1]}-{a[2:4]}-{arn}"


def format_prefix_code(pfx_raw: str) -> str:
    p = s(pfx_raw)
    if len(p) >= 4:
        return f"{p[0:2]}-{p[2:4]}"
    return p


def get_acc_maps(db: Session, cmp_code: str) -> Tuple[Dict[str, str], Dict[str, str]]:
    """Return (thai_name_map, eng_name_map) from iszdta.GSKAC1 for a company."""
    rows = db.execute(
        text("""
            SELECT TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1") AS code,
                   TRIM(COALESCE("TNMAC1", '')) AS th_nm,
                   TRIM(COALESCE("ENMAC1", '')) AS en_nm
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("CMPAC1",'')) = :cmp
        """),
        {"cmp": cmp_code.strip()},
    ).fetchall()
    th_map: Dict[str, str] = {}
    en_map: Dict[str, str] = {}
    for code, th_nm, en_nm in rows:
        k = s(code)
        th_map[k] = s(th_nm) or s(en_nm)
        en_map[k] = s(en_nm) or s(th_nm)
    return th_map, en_map


def pick_report_name(th_nm: str, en_nm: str, report_type: str = "1") -> str:
    rt = s(report_type) or "1"
    if rt == "2":
        return en_nm or th_nm
    if rt == "3":
        if th_nm and en_nm and th_nm != en_nm:
            return f"{th_nm} / {en_nm}"
        return th_nm or en_nm
    return th_nm or en_nm


def _ddt_clause_and_params(
    yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, ddt6: int, vat: str,
) -> Tuple[str, Dict[str, Any]]:
    params: Dict[str, Any] = {
        "y": yar2, "c": cmp_c.strip(), "b": brn_c.strip(),
        "p": prd, "dcd": dcd.strip(), "vat": vat.strip(),
    }
    if prd == 2:
        params["ddt28"] = yar2 * 10000 + 228
        params["ddt29"] = yar2 * 10000 + 229
        return 'COALESCE("DDTGT1",0) IN (:ddt28, :ddt29)', params
    params["ddt"] = ddt6
    return 'COALESCE("DDTGT1",0) = :ddt', params


def find_existing_gl(
    db: Session, yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, ddt6: int, vat: str,
) -> List[int]:
    """Find distinct existing GSKGT1.DNOGT1 values; checks Feb 28 & 29 for leap years."""
    ddt_clause, params = _ddt_clause_and_params(yar2, cmp_c, brn_c, prd, dcd, ddt6, vat)
    rows = db.execute(
        text(f"""
            SELECT DISTINCT "DNOGT1" FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND TRIM(COALESCE("BRNGT1",''))=:b AND COALESCE("PRDGT1",0)=:p
              AND TRIM(COALESCE("DCDGT1",''))=:dcd AND {ddt_clause}
              AND TRIM(COALESCE("VATGT1",''))=:vat
            ORDER BY "DNOGT1"
        """),
        params,
    ).fetchall()
    return [i(r[0]) for r in rows]


def find_existing_gl_headers(
    db: Session, yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, ddt6: int, vat: str,
) -> List[Dict[str, Any]]:
    """Return metadata per existing voucher for deterministic matching (never positional)."""
    ddt_clause, params = _ddt_clause_and_params(yar2, cmp_c, brn_c, prd, dcd, ddt6, vat)
    rows = db.execute(
        text(f"""
            SELECT "DNOGT1",
                   TRIM(COALESCE("NARGT1",'')) AS nar,
                   TRIM(COALESCE("RVCGT1",'')) AS rvc,
                   TRIM("AGPGT1")||TRIM("ASGGT1")||TRIM("ATPGT1")||TRIM("ARNGT1") AS acct
            FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND TRIM(COALESCE("BRNGT1",''))=:b AND COALESCE("PRDGT1",0)=:p
              AND TRIM(COALESCE("DCDGT1",''))=:dcd AND {ddt_clause}
              AND TRIM(COALESCE("VATGT1",''))=:vat
            ORDER BY "DNOGT1", "SEQGT1"
        """),
        params,
    ).fetchall()
    grouped: Dict[int, Dict[str, Any]] = {}
    for dno_raw, nar, rvc, acct in rows:
        dno = i(dno_raw)
        entry = grouped.setdefault(dno, {
            "doc_no": dno, "nar": s(nar), "rvc": s(rvc), "accounts": set(),
        })
        if s(acct):
            entry["accounts"].add(s(acct))
    return list(grouped.values())


def match_existing_gl_doc_no(
    headers: List[Dict[str, Any]], *,
    nar_contains: str = "", rvc: str = "", account_code: str = "",
) -> Optional[int]:
    """Deterministically match an existing voucher by narration prefix, ref code, or GL account."""
    if nar_contains:
        for h in headers:
            if nar_contains in h["nar"]:
                return h["doc_no"]
    if account_code:
        for h in headers:
            if account_code in h["accounts"]:
                return h["doc_no"]
    if rvc:
        for h in headers:
            if h["rvc"] == rvc:
                return h["doc_no"]
    return None


def find_existing_gl_branches(
    db: Session, yar2: int, cmp_c: str, prd: int, dcd: str, ddt6: int, vat: str,
) -> List[str]:
    """List distinct branches already posted in GSKGT1 for a period/dcd/vat (checks Feb 28/29)."""
    params: Dict[str, Any] = {"y": yar2, "c": cmp_c.strip(), "p": prd, "dcd": dcd.strip(), "vat": vat.strip()}
    if prd == 2:
        params["ddt28"] = yar2 * 10000 + 228
        params["ddt29"] = yar2 * 10000 + 229
        ddt_clause = 'COALESCE("DDTGT1",0) IN (:ddt28, :ddt29)'
    else:
        params["ddt"] = ddt6
        ddt_clause = 'COALESCE("DDTGT1",0) = :ddt'
    rows = db.execute(
        text(f"""
            SELECT DISTINCT TRIM(COALESCE("BRNGT1",'')) AS brn
            FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND COALESCE("PRDGT1",0)=:p AND TRIM(COALESCE("DCDGT1",''))=:dcd
              AND {ddt_clause} AND TRIM(COALESCE("VATGT1",''))=:vat
            ORDER BY {ebcdic_order_sql('"BRNGT1"')}
        """),
        params,
    ).fetchall()
    return [s(r[0]) for r in rows if s(r[0])]


def load_saved_gl_vouchers(
    db: Session, *,
    yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, ddt6: int, vat: str,
    report_type: str = "1",
) -> List[Dict[str, Any]]:
    """Read actual saved GSKGT1 rows + Thai/Eng account names for reprint mode."""
    ddt_clause, params = _ddt_clause_and_params(yar2, cmp_c, brn_c, prd, dcd, ddt6, vat)
    rows = db.execute(
        text(f"""
            SELECT "DCDGT1","DNOGT1","DDTGT1","BRNGT1","BATGT1","SEQGT1",
                   "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1",
                   "DCRGT1","AMTGT1","NARGT1","RVCGT1","RNOGT1","CHQGT1"
            FROM iszdta."GSKGT1"
            WHERE COALESCE("YARGT1",0)=:y AND TRIM(COALESCE("CMPGT1",''))=:c
              AND TRIM(COALESCE("BRNGT1",''))=:b AND COALESCE("PRDGT1",0)=:p
              AND TRIM(COALESCE("DCDGT1",''))=:dcd AND {ddt_clause}
              AND TRIM(COALESCE("VATGT1",''))=:vat
            ORDER BY "DNOGT1", "SEQGT1"
        """),
        params,
    ).fetchall()
    th_map, en_map = get_acc_maps(db, cmp_c)
    out: List[Dict[str, Any]] = []
    for r in rows:
        d_dcd, d_no, d_dt, d_brn, d_bat, d_seq = s(r[0]), i(r[1]), i(r[2]), s(r[3]), i(r[4]), i(r[5])
        pfx, agp, asg, atp, arn = s(r[6]), s(r[7]), s(r[8]), s(r[9]), s(r[10])
        dcr, amt_r = s(r[11]), round(f(r[12]), 2)
        nar, rvc, rno, chq = s(r[13]), s(r[14]), s(r[15]), s(r[16])
        raw_acct = f"{agp}{asg}{atp}{arn}"
        th_nm = th_map.get(raw_acct, "")
        en_nm = en_map.get(raw_acct, "")
        out.append({
            "doc_code": d_dcd,
            "doc_no": fmt_doc(d_no),
            "doc_date": fmt_ymd6(d_dt),
            "branch_code": d_brn,
            "batch_no": d_bat,
            "seq": d_seq,
            "prefix": pfx,
            "prefix_display": format_prefix_code(pfx),
            "account_code": format_acct_code(raw_acct),
            "account_name": pick_report_name(th_nm, en_nm, report_type),
            "account_name_th": th_nm,
            "account_name_en": en_nm,
            "dcr": dcr,
            "dr_amt": amt_r if dcr == "D" else 0.0,
            "cr_amt": amt_r if dcr == "C" else 0.0,
            "narration": nar,
            "ref_code": rvc,
            "ref_no": rno,
            "cheque_no": chq,
        })
    return out


def _unpack_line(line: Tuple[Any, ...]) -> Tuple[str, str, str, float, str]:
    if len(line) >= 5:
        return s(line[0]), s(line[1]), s(line[2]), round(f(line[3]), 2), s(line[4])
    return s(line[0]), s(line[1]), s(line[2]), round(f(line[3]), 2), ""


def write_gl_voucher(
    db: Session, *,
    yar2: int, cmp_c: str, brn_c: str, prd: int, dcd: str, dno: int, ddt6: int,
    vat: str, rvc: str, rno: str, nar: str, lines: List[Tuple[Any, ...]],
    usr: str, report_type: str = "1",
) -> List[Dict[str, Any]]:
    """Replace lines in GSKGT1 & GSKGMM with RSQ=1, RDT=ddt6, 60-char nar, contiguous seq, optional chq_gmm."""
    key_p = {"y": yar2, "c": cmp_c, "b": brn_c, "p": prd, "dcd": dcd, "dno": dno}
    db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE COALESCE("YARGT1",0)=:y AND TRIM("CMPGT1")=:c AND TRIM("BRNGT1")=:b AND COALESCE("PRDGT1",0)=:p AND TRIM("DCDGT1")=:dcd AND COALESCE("DNOGT1",0)=:dno'), key_p)
    db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE COALESCE("YARGMM",0)=:y AND TRIM("CMPGMM")=:c AND TRIM("BRNGMM")=:b AND COALESCE("PRDGMM",0)=:p AND TRIM("DCDGMM")=:dcd AND COALESCE("DNOGMM",0)=:dno'), key_p)

    udt, tim = today_ymd6(), now_hhmmss()
    th_map, en_map = get_acc_maps(db, cmp_c)
    nar60 = nar[:60]
    out: List[Dict[str, Any]] = []
    seq_idx = 0
    for line in lines:
        acct6, pfx, dcr, amt_r, chq_gmm = _unpack_line(line)
        if amt_r == 0:
            continue
        seq_idx += 1
        a = acct6.strip().ljust(6)
        raw_acct = a.strip()
        th_nm = th_map.get(raw_acct, "")
        en_nm = en_map.get(raw_acct, "")
        params = {
            "y": yar2, "c": cmp_c, "b": brn_c, "p": prd, "dcd": dcd, "dno": dno,
            "seq": seq_idx, "ddt": ddt6, "nar": nar60, "rvc": rvc[:7], "rno": rno[:15],
            "pfx": pfx[:6], "agp": a[0], "asg": a[1], "atp": a[2:4], "arn": a[4:6].ljust(3),
            "dcr": dcr, "amt": amt_r, "vat": vat[:1], "usr": usr[:10], "udt": udt, "tim": tim,
            "chq_gt1": "", "chq_gmm": chq_gmm[:12],
        }
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
                    "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
                    "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1",
                    "CHQGT1","BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1"
                ) VALUES (
                    'A',:y,:c,:b,:p,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,'',:rno,1,:ddt,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,:chq_gt1,0,:vat,'N',:usr,:udt,:tim
                )
            """),
            params,
        )
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
                    "BATGMM","DDTGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
                    "PFXGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DCRGMM","AMTGMM",
                    "CHQGMM","BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM"
                ) VALUES (
                    'A',:y,:c,:b,:p,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,'',:rno,1,:ddt,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,:chq_gmm,0,:vat,'N',:usr,:udt,:tim
                )
            """),
            params,
        )
        out.append({
            "doc_code": dcd, "doc_no": fmt_doc(dno), "doc_date": fmt_ymd6(ddt6),
            "branch_code": brn_c, "batch_no": 0, "seq": seq_idx,
            "prefix": pfx, "prefix_display": format_prefix_code(pfx),
            "account_code": format_acct_code(a),
            "account_name": pick_report_name(th_nm, en_nm, report_type),
            "account_name_th": th_nm, "account_name_en": en_nm,
            "dcr": dcr, "dr_amt": amt_r if dcr == "D" else 0.0,
            "cr_amt": amt_r if dcr == "C" else 0.0,
            "narration": nar60, "ref_code": rvc, "ref_no": rno, "cheque_no": chq_gmm,
        })
    return out


def preview_gl_lines(
    db: Session, *,
    cmp_c: str, brn_c: str, dcd: str, dno_label: str, ddt6: int,
    nar: str, rvc: str, rno: str = "", lines: List[Tuple[Any, ...]],
    report_type: str = "1",
) -> List[Dict[str, Any]]:
    th_map, en_map = get_acc_maps(db, cmp_c)
    nar60 = nar[:60]
    out: List[Dict[str, Any]] = []
    seq_idx = 0
    for line in lines:
        acct6, pfx, dcr, amt_r, chq_gmm = _unpack_line(line)
        if amt_r == 0:
            continue
        seq_idx += 1
        a = acct6.strip().ljust(6)
        raw_acct = a.strip()
        th_nm = th_map.get(raw_acct, "")
        en_nm = en_map.get(raw_acct, "")
        out.append({
            "doc_code": dcd, "doc_no": dno_label, "doc_date": fmt_ymd6(ddt6),
            "branch_code": brn_c, "batch_no": 0, "seq": seq_idx,
            "prefix": pfx, "prefix_display": format_prefix_code(pfx),
            "account_code": format_acct_code(a),
            "account_name": pick_report_name(th_nm, en_nm, report_type),
            "account_name_th": th_nm, "account_name_en": en_nm,
            "dcr": dcr, "dr_amt": amt_r if dcr == "D" else 0.0,
            "cr_amt": amt_r if dcr == "C" else 0.0,
            "narration": nar60, "ref_code": rvc, "ref_no": rno, "cheque_no": chq_gmm,
        })
    return out


def get_prtf_meta(
    db: Session,
    cmp_code: str,
    brn_code: str,
    dcd: str,
    period_from: str,
    period_to: str,
    rep_status: str,
    *,
    is_balanced: bool = True,
    report_type: str = "1",
) -> Dict[str, Any]:
    """Return PRTF header metadata (GSKORG, BIKCDE DC, period range, status, balance flag)."""
    cmp_c = s(cmp_code)
    brn_c = s(brn_code)
    dcd_c = s(dcd)
    org_row = db.execute(
        text("""
            SELECT TRIM(COALESCE("TNMORG",'')), TRIM(COALESCE("ENMORG",''))
            FROM iszdta."GSKORG"
            WHERE TRIM(COALESCE("CMPORG",'')) = :cmp
              AND TRIM(COALESCE("DIVORG",'')) = ''
              AND TRIM(COALESCE("DEPORG",'')) = ''
              AND TRIM(COALESCE("SECORG",'')) = ''
            LIMIT 1
        """),
        {"cmp": cmp_c},
    ).fetchone()
    hdr = get_company_report_header(db, cmp_c, "" if brn_c.upper() == "ALL" else brn_c)
    org_th = s(org_row[0]) if org_row and s(org_row[0]) else hdr["company_name_th"]
    org_en = s(org_row[1]) if org_row and s(org_row[1]) else hdr["company_name_en"]

    dc_row = db.execute(
        text("""
            SELECT TRIM(COALESCE("TNMCDE",'')), TRIM(COALESCE("ENMCDE",''))
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='DC' AND TRIM("CNOCDE")=:dcd
            LIMIT 1
        """),
        {"dcd": dcd_c},
    ).fetchone() if dcd_c else None
    dc_th = s(dc_row[0]) if dc_row else ""
    dc_en = s(dc_row[1]) if dc_row else ""

    return {
        "org_name": pick_report_name(org_th, org_en, report_type) or cmp_c,
        "org_name_th": org_th or cmp_c,
        "org_name_en": org_en or org_th or cmp_c,
        "branch_name_th": hdr["branch_name_th"],
        "branch_name_en": hdr["branch_name_en"],
        "doc_code": dcd_c,
        "doc_code_name": pick_report_name(dc_th, dc_en, report_type),
        "doc_code_name_th": dc_th,
        "doc_code_name_en": dc_en,
        "period_from": period_from,
        "period_to": period_to,
        "rep_status": rep_status,
        "is_balanced": is_balanced,
        "report_type": s(report_type) or "1",
    }


def vendor_map(db: Session) -> Dict[Tuple[str, str], str]:
    """Load BIKVM5 mappings; STSVM5 is NULL in live migrated iszdta."""
    rows = db.execute(
        text("""
            SELECT TRIM("TYPVM5"), TRIM("VN1VM5"), TRIM("VN2VM5")
            FROM iszdta."BIKVM5"
            WHERE COALESCE(NULLIF(TRIM("STSVM5"),''),'A') = 'A'
        """)
    ).fetchall()
    return {(s(r[0]), s(r[1])): s(r[2]) for r in rows if s(r[1])}


def resolve_vendor(vmap: Dict[Tuple[str, str], str], primary_typ: str, vcode: str, fallback: str) -> str:
    other_typ = "S" if primary_typ == "P" else "P"
    return vmap.get((primary_typ, vcode)) or vmap.get((other_typ, vcode)) or fallback


def get_allowed_branch(db: Session, user_id: str) -> Optional[str]:
    """Return user's restricted branch from BIKSBN, or None if unrestricted (handles NULL row in live DB)."""
    uid = s(user_id)
    if not uid:
        return None
    row = db.execute(
        text("""
            SELECT TRIM(COALESCE("BRNSBN",''))
            FROM iszdta."BIKSBN"
            WHERE TRIM(COALESCE("USRSBN",'')) = :uid
            LIMIT 1
        """),
        {"uid": uid},
    ).fetchone()
    if not row:
        return None
    brn = s(row[0])
    return brn if brn else None


def month_period_bounds(yr4: int, mo: int) -> Tuple[int, str, str, str]:
    yar2 = yr4 % 100
    eom = month_end_day(yr4, mo)
    ddt6 = yar2 * 10000 + mo * 100 + eom
    return ddt6, f"01/{mo:02d}/{yar2:02d}", f"{eom:02d}/{mo:02d}/{yar2:02d}", f"{mo:02d}/{yar2:02d}"
