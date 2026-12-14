"""
KBM210 & KBM211-KBM215 Service — บันทึก/แก้ไข ใบเสร็จรับเงิน Kickback (Menu 7).
Manages BIKRT6 ('177' header + '171' detail lines), BIKAM1.FLGAM1, GSKGT2 ('500'),
and for KBTP#='5' ('112'): BIKSV1 + GSKGT1/GSKGMM ('418' VAT reversal).
"""
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import (
    ENG_MONTHS_SHORT,
    KB_BY_CODE,
    KB_BY_DCD_AR,
    THAI_MONTHS,
    allocate_biknb1,
    amount_to_thai_baht,
    calc_due_date_yymmdd,
    check_kickback_lock_date,
    next_gl_voucher_no,
    parse_date_to_yymmdd,
    preview_biknb1,
    split_gl_acc,
    today_yymmdd,
    yymmdd_to_dmy,
)
from app.api.kickback.kbm230_service import _resolve_gskcm3_acc


def list_kbm210(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    kb_type: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 10,
) -> Dict[str, Any]:
    conds = ['TRIM(r."CMPRT6") = :cmp', 'TRIM(r."DCDRT6") = \'171\'']
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "limit": page_size,
        "offset": max(0, (page - 1) * page_size),
    }
    if branch_code and branch_code.strip():
        conds.append('TRIM(r."BRNRT6") = :brn')
        params["brn"] = branch_code.strip()
    df = parse_date_to_yymmdd(date_from)
    dt = parse_date_to_yymmdd(date_to)
    if df > 0:
        conds.append('r."IDTRT6" >= :df')
        params["df"] = df
    if dt > 0:
        conds.append('r."IDTRT6" <= :dt')
        params["dt"] = dt
    if kb_type and kb_type.strip() in KB_BY_CODE:
        conds.append('TRIM(r."RDCRT6") = :rdc')
        params["rdc"] = KB_BY_CODE[kb_type.strip()]["dcd_ar"]
    if status and status.strip() in ("A", "I"):
        conds.append('COALESCE(TRIM(r."STSRT6"), \'A\') = :sts')
        params["sts"] = status.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append('''(
            CAST(r."DNORT6" AS TEXT) ILIKE :s OR TRIM(r."CNORT6") ILIKE :s
            OR TRIM(r."RDNRT6") ILIKE :s OR COALESCE(TRIM(c."TNMCM1"), '') ILIKE :s
        )''')
    where_sql = " AND ".join(conds)

    cnt = db.execute(
        text(f'''
            SELECT COUNT(*) AS cnt, COALESCE(SUM(t.tot_amt), 0) AS sum_amt
            FROM (
                SELECT r."YARRT6", TRIM(r."CMPRT6"), TRIM(r."BRNRT6"), r."DNORT6", SUM(COALESCE(r."AMTRT6",0)) AS tot_amt
                FROM iszdta."BIKRT6" r
                LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT6") = TRIM(c."CNOCM1")
                WHERE {where_sql}
                GROUP BY r."YARRT6", TRIM(r."CMPRT6"), TRIM(r."BRNRT6"), r."DNORT6"
            ) t
        '''),
        params,
    ).mappings().first()

    rows = db.execute(
        text(f'''
            SELECT r."YARRT6" AS year_yy,
                   TRIM(r."CMPRT6") AS company_code,
                   TRIM(r."BRNRT6") AS branch_code,
                   r."DNORT6" AS doc_no,
                   MAX(r."IDTRT6") AS doc_date,
                   MAX(r."DDTRT6") AS due_date,
                   MAX(TRIM(r."CNORT6")) AS customer_code,
                   MAX(COALESCE(TRIM(c."TNMCM1"), '')) AS customer_name,
                   MAX(TRIM(r."RDCRT6")) AS ref_doc_code,
                   MAX(COALESCE(TRIM(r."BAKRT6"), '')) AS bank_code,
                   MAX(COALESCE(TRIM(r."PINRT6"), 'L')) AS payin_type,
                   MAX(COALESCE(TRIM(r."STSRT6"), 'A')) AS status,
                   MAX(COALESCE(TRIM(r."TCFRT6"), 'N')) AS tcf_flag,
                   COUNT(*) AS line_count,
                   SUM(COALESCE(r."AMTRT6", 0)) AS total_amount
            FROM iszdta."BIKRT6" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT6") = TRIM(c."CNOCM1")
            WHERE {where_sql}
            GROUP BY r."YARRT6", TRIM(r."CMPRT6"), TRIM(r."BRNRT6"), r."DNORT6"
            ORDER BY r."YARRT6" DESC, MAX(r."IDTRT6") DESC, r."DNORT6" DESC
            LIMIT :limit OFFSET :offset
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        info = KB_BY_DCD_AR.get(r["ref_doc_code"], {})
        is_active = r["status"] == "A"
        is_confirmed = r["tcf_flag"] == "Y"
        items.append({
            **dict(r),
            "year_yy": int(r["year_yy"] or 0),
            "doc_no": int(r["doc_no"] or 0),
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]),
            "due_date_dmy": yymmdd_to_dmy(r["due_date"]),
            "kb_type_code": info.get("code", ""),
            "kb_type_label": info.get("label", r["ref_doc_code"]),
            "line_count": int(r["line_count"] or 0),
            "total_amount": round(float(r["total_amount"] or 0), 2),
            "is_editable": is_active and not is_confirmed,
            "is_cancellable": is_active and not is_confirmed,
        })

    return {
        "items": items,
        "total": int(cnt["cnt"] or 0) if cnt else 0,
        "total_amount": round(float(cnt["sum_amt"] or 0), 2) if cnt else 0.0,
        "page": page,
        "page_size": page_size,
    }


def get_kbm210_next_no(db: Session, company_code: str, branch_code: str, doc_date: str) -> Dict[str, Any]:
    yymmdd = parse_date_to_yymmdd(doc_date) or today_yymmdd()
    return {"next_doc_no": preview_biknb1(db, yymmdd // 10000, company_code, branch_code, "500", (yymmdd // 100) % 100)}


def list_open_ar_for_kbm210(
    db: Session,
    company_code: str,
    branch_code: str,
    customer_code: str,
    kb_type: str,
) -> List[Dict[str, Any]]:
    info = KB_BY_CODE.get(kb_type.strip())
    if not info:
        raise HTTPException(status_code=400, detail="กรุณาเลือกประเภทเงินจ่ายคืนให้ถูกต้อง")
    dcd_ar = info["dcd_ar"]
    rows = db.execute(
        text('''
            SELECT a."YARAM1" AS year_yy,
                   TRIM(a."CMPAM1") AS company_code,
                   TRIM(a."BRNAM1") AS branch_code,
                   TRIM(a."DEPAM1") AS dept_code,
                   TRIM(a."DCDAM1") AS doc_code,
                   TRIM(a."DNOAM1") AS doc_no,
                   a."IDTAM1" AS doc_date,
                   TRIM(COALESCE(a."SERAM1", '')) AS serial_no,
                   COALESCE(a."AMTAM1", 0) AS orig_amount,
                   COALESCE(a."BALAM1", 0) AS balance_amount,
                   COALESCE(a."CYRAM1", 1) AS rate
            FROM iszdta."BIKAM1" a
            WHERE TRIM(a."CMPAM1") = :cmp
              AND (TRIM(a."BRNAM1") = :brn OR TRIM(a."BRNAM1") = '00')
              AND TRIM(a."CNOAM1") = :cno
              AND TRIM(a."DCDAM1") = :dcd
              AND a."SEQAM1" = 0
              AND COALESCE(TRIM(a."STSAM1"), 'A') = 'A'
              AND COALESCE(TRIM(a."FLGAM1"), 'N') <> 'P'
              AND COALESCE(a."BALAM1", 0) <> 0
            ORDER BY a."YARAM1" DESC, a."IDTAM1" DESC, TRIM(a."DNOAM1")
        '''),
        {"cmp": company_code.strip(), "brn": branch_code.strip(), "cno": customer_code.strip(), "dcd": dcd_ar},
    ).mappings().fetchall()
    return [
        {
            **dict(r),
            "year_yy": int(r["year_yy"] or 0),
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]),
            "orig_amount": round(float(r["orig_amount"] or 0), 2),
            "balance_amount": round(float(r["balance_amount"] or 0), 2),
            "rate": float(r["rate"] or 1.0),
        }
        for r in rows
    ]


def _resolve_bank_gl(db: Session, bank_code: str) -> Dict[str, str]:
    bk = db.execute(
        text('SELECT COALESCE("VA1CDE",0) AS va1, COALESCE("VA2CDE",0) AS va2, COALESCE(TRIM("TNMCDE"),\'\') AS nm FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BK\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": bank_code.strip()},
    ).mappings().first()
    hd = db.execute(
        text('SELECT COALESCE("VA1CDE",0) AS va1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'HD\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": bank_code.strip()},
    ).mappings().first()
    va1 = int(bk["va1"] or 0) if bk else 0
    va2 = int(round(float(bk["va2"] or 0) * 10000)) if bk else 0
    acc_num = va1 if va1 > 0 else va2
    acc = str(acc_num).zfill(6) if acc_num > 0 else "025000"
    hd_val = int(hd["va1"] or 0) if hd else 0
    pfx = ("99" + str(hd_val).zfill(2) + "  ") if hd_val > 0 else "9901  "
    return {"acc": acc, "pfx": pfx, "name": bk["nm"] if bk else bank_code}


def preview_kbm210_gl(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn_c = str(payload.get("branch_code") or "00").strip()
    cno = str(payload.get("customer_code") or "").strip()
    kb_type = str(payload.get("kb_type") or "1").strip()
    bank_code = str(payload.get("bank_code") or "002").strip()
    wht_flag = str(payload.get("wht_flag") or "Y").strip().upper()
    wht_pct = float(payload.get("wht_pct") or 3.0)
    allocs = payload.get("allocations") or []

    info = KB_BY_CODE.get(kb_type)
    if not info:
        raise HTTPException(status_code=400, detail="ประเภทเงินจ่ายคืนไม่ถูกต้อง")

    total_rec = round(sum(float(a.get("receive_amount") or 0) for a in allocs), 2)
    bank_gl = _resolve_bank_gl(db, bank_code)

    # AR credit account
    if kb_type == "5" and allocs:
        first_dno = int(str(allocs[0].get("doc_no") or "0") or 0)
        first_yar = int(allocs[0].get("year_yy") or 26) % 100
        first_brn = str(allocs[0].get("ar_branch_code") or brn_c).strip()
        st3 = db.execute(
            text('SELECT TRIM("PRDST3") AS prd, COALESCE(TRIM("VATST3"),\'N\') AS vat FROM iszdta."BIKST3" WHERE "YARST3"=:yar AND TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND TRIM("DCDST3")=\'112\' AND "DNOST3"=:dno LIMIT 1'),
            {"yar": first_yar, "cmp": cmp_c, "brn": first_brn, "dno": first_dno},
        ).mappings().first()
        prd_code = st3["prd"] if st3 else ""
        ar_acc = _resolve_gskcm3_acc(db, cmp_c, cno, prd_code)
        has_vat = bool(st3 and st3["vat"] == "Y")
        wht_base = round(total_rec / 1.07, 2) if has_vat else total_rec
    else:
        ar_acc = info["ar_acc"].strip() or "051630"
        wht_base = total_rec

    gross_amt = round(total_rec * 1.07, 2) if kb_type == "7" else total_rec
    nar = f"รับเงินจ่ายคืน ({info['doc_prefix']})"

    lines: List[Dict[str, Any]] = []
    if total_rec > 0:
        lines.append({"seq_no": 1, "prefix": bank_gl["pfx"].strip(), "account_code": bank_gl["acc"], "dcr": "D", "amount": gross_amt, "narration": nar, "link": "N"})
        lines.append({"seq_no": 2, "prefix": f"{brn_c}01", "account_code": ar_acc, "dcr": "C", "amount": gross_amt, "narration": nar, "link": "N"})
        if wht_flag == "Y" and wht_pct > 0:
            wht_amt = round(wht_base * wht_pct / 100.0, 2)
            if wht_amt != 0:
                lines.append({"seq_no": 3, "prefix": f"{brn_c}01", "account_code": "091200", "dcr": "D", "amount": wht_amt, "narration": f"ภาษีหัก ณ ที่จ่าย {wht_pct:g}%", "link": "N"})
                lines.append({"seq_no": 4, "prefix": bank_gl["pfx"].strip(), "account_code": bank_gl["acc"], "dcr": "C", "amount": wht_amt, "narration": f"หักภาษี ณ ที่จ่าย {wht_pct:g}%", "link": "N"})
    elif total_rec < 0:
        abs_gross = abs(gross_amt)
        lines.append({"seq_no": 1, "prefix": bank_gl["pfx"].strip(), "account_code": bank_gl["acc"], "dcr": "C", "amount": abs_gross, "narration": nar, "link": "N"})
        lines.append({"seq_no": 2, "prefix": f"{brn_c}01", "account_code": ar_acc, "dcr": "D", "amount": abs_gross, "narration": nar, "link": "N"})

    # Attach account names
    for ln in lines:
        nm = db.execute(
            text('SELECT COALESCE(TRIM("TNMAC1"),\'\') FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1")=:cmp AND (TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1"))=:acc LIMIT 1'),
            {"cmp": cmp_c, "acc": ln["account_code"]},
        ).scalar() or ""
        ln["account_name"] = nm

    tot_dr = round(sum(l["amount"] for l in lines if l["dcr"] == "D"), 2)
    tot_cr = round(sum(l["amount"] for l in lines if l["dcr"] == "C"), 2)
    return {"lines": lines, "total_debit": tot_dr, "total_credit": tot_cr, "diff": round(tot_dr - tot_cr, 2)}


def get_kbm210_detail(db: Session, year: int, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    yar = int(year) % 100
    cmp_c = company_code.strip()
    brn_c = branch_code.strip()
    dno = int(doc_no)

    rt6_rows = db.execute(
        text('''
            SELECT r.*, COALESCE(TRIM(c."TNMCM1"), '') AS customer_name,
                   COALESCE(TRIM(bk."TNMCDE"), '') AS bank_name
            FROM iszdta."BIKRT6" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT6") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."FMTCDE")='1' AND TRIM(bk."CIDCDE")='BK' AND TRIM(bk."CNOCDE")=TRIM(r."BAKRT6")
            WHERE r."YARRT6"=:yar AND TRIM(r."CMPRT6")=:cmp AND TRIM(r."BRNRT6")=:brn
              AND r."DNORT6"=:dno AND TRIM(r."DCDRT6") IN ('177','171')
            ORDER BY CASE WHEN TRIM(r."DCDRT6")='177' THEN 0 ELSE 1 END, r."SEQRT6" ASC
        '''),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).mappings().fetchall()
    if not rt6_rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบเสร็จรับเงินที่ระบุ")

    details = [dict(r) for r in rt6_rows if (r["DCDRT6"] or "").strip() == "171"]
    hdr = dict(rt6_rows[0])
    ref_dcd = (details[0]["RDCRT6"] if details else hdr.get("RDCRT6") or "116").strip()
    info = KB_BY_DCD_AR.get(ref_dcd, {})

    gt2_rows = db.execute(
        text('''
            SELECT "SEQGT2" AS seq_no, TRIM("PFXGT2") AS prefix,
                   (TRIM("AGPGT2")||TRIM("ASGGT2")||TRIM("ATPGT2")||TRIM("ARNGT2")) AS account_code,
                   COALESCE(TRIM(ac."TNMAC1"), '') AS account_name,
                   TRIM("DCRGT2") AS dcr, COALESCE("AMTGT2", 0) AS amount,
                   COALESCE(TRIM("NARGT2"), '') AS narration,
                   COALESCE(TRIM("CHQGT2"), '') AS cheque_no,
                   COALESCE(TRIM("LNKGT2"), 'N') AS link
            FROM iszdta."GSKGT2" g
            LEFT JOIN iszdta."GSKAC1" ac
                ON TRIM(ac."CMPAC1")=TRIM(g."CMPGT2")
               AND (TRIM(ac."AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1"))=(TRIM(g."AGPGT2")||TRIM(g."ASGGT2")||TRIM(g."ATPGT2")||TRIM(g."ARNGT2"))
            WHERE g."YARGT2"=:yar AND TRIM(g."CMPGT2")=:cmp AND TRIM(g."BRNGT2")=:brn
              AND TRIM(g."DCDGT2")='500' AND g."DNOGT2"=:dno AND COALESCE(TRIM(g."STSGT2"),'A')='A'
            ORDER BY g."SEQGT2" ASC
        '''),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).mappings().fetchall()

    is_active = (hdr.get("STSRT6") or "A").strip() == "A"
    is_confirmed = any((d.get("TCFRT6") or "N").strip() == "Y" for d in details) or (hdr.get("TCFRT6") or "N").strip() == "Y"

    return {
        "year_yy": yar,
        "company_code": cmp_c,
        "branch_code": brn_c,
        "doc_no": dno,
        "doc_date": int(hdr.get("IDTRT6") or 0),
        "doc_date_dmy": yymmdd_to_dmy(hdr.get("IDTRT6")),
        "due_date": int(hdr.get("DDTRT6") or 0),
        "due_date_dmy": yymmdd_to_dmy(hdr.get("DDTRT6")),
        "customer_code": (hdr.get("CNORT6") or "").strip(),
        "customer_name": hdr.get("customer_name") or "",
        "kb_type": info.get("code", "1"),
        "kb_type_label": info.get("label", ref_dcd),
        "bank_code": (hdr.get("BAKRT6") or "").strip(),
        "bank_name": hdr.get("bank_name") or "",
        "payin_type": (hdr.get("PINRT6") or "L").strip(),
        "status": (hdr.get("STSRT6") or "A").strip(),
        "tcf_flag": "Y" if is_confirmed else "N",
        "is_editable": is_active and not is_confirmed,
        "is_cancellable": is_active and not is_confirmed,
        "total_amount": round(sum(float(d.get("AMTRT6") or 0) for d in details), 2),
        "allocations": [
            {
                "seq_no": int(d.get("SEQRT6") or 1),
                "year_yy": int(str(d.get("CTPRT6") or yar).strip() or yar),
                "dept_code": (d.get("DEPRT6") or "01").strip(),
                "doc_code": (d.get("RDCRT6") or "").strip(),
                "doc_no": (d.get("RDNRT6") or "").strip(),
                "ref_date_dmy": yymmdd_to_dmy(d.get("RDTRT6")),
                "receive_amount": round(float(d.get("AMTRT6") or 0), 2),
            }
            for d in details
        ],
        "gl_lines": [{**dict(g), "amount": float(g["amount"] or 0)} for g in gt2_rows],
    }


def _reverse_kbm210_records(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    hard_delete_rt6: bool,
) -> None:
    """AS/400 RTNOLD + UPIRT6 for KBM210."""
    rt6_lines = db.execute(
        text('''
            SELECT TRIM("DCDRT6") AS dcd, "CTPRT6" AS ar_yar, TRIM("RDCRT6") AS rdc,
                   TRIM("RDNRT6") AS rdn, TRIM("CNORT6") AS cno,
                   COALESCE(TRIM("TCFRT6"), 'N') AS tcf
            FROM iszdta."BIKRT6"
            WHERE "YARRT6"=:yar AND TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn AND "DNORT6"=:dno
        '''),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).mappings().fetchall()
    if any(r["tcf"] == "Y" for r in rt6_lines):
        raise HTTPException(status_code=400, detail="ใบเสร็จรับเงินนี้ถูกนำไปยืนยันรับเงินแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้")

    for r in rt6_lines:
        if r["dcd"] == "171" and r["rdc"] and r["rdn"]:
            db.execute(
                text('''
                    UPDATE iszdta."BIKAM1"
                    SET "FLGAM1" = 'N'
                    WHERE "YARAM1" = :ar_yar AND TRIM("CMPAM1") = :cmp
                      AND TRIM("CNOAM1") = :cno AND TRIM("DCDAM1") = :rdc
                      AND TRIM("DNOAM1") = :rdn AND "SEQAM1" = 0
                      AND (TRIM("BRNAM1") = :brn OR TRIM("BRNAM1") = '00')
                '''),
                {"ar_yar": int(str(r["ar_yar"] or yar).strip() or yar), "cmp": cmp_c, "cno": r["cno"], "rdc": r["rdc"], "rdn": r["rdn"], "brn": brn_c},
            )

    k = {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno, "dno_str": str(dno)}
    db.execute(text('DELETE FROM iszdta."GSKGT2" WHERE "YARGT2"=:yar AND TRIM("CMPGT2")=:cmp AND TRIM("BRNGT2")=:brn AND TRIM("DCDGT2")=\'500\' AND "DNOGT2"=:dno'), k)
    db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE "YARGT1"=:yar AND TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn AND TRIM("RCDGT1")=\'500\' AND TRIM("RNOGT1")=:dno_str'), k)
    db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE "YARGMM"=:yar AND TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn AND TRIM("RCDGMM")=\'500\' AND TRIM("RNOGMM")=:dno_str'), k)
    db.execute(text('DELETE FROM iszdta."BIKSV1" WHERE "YARSV1"=:yar AND TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND TRIM("RDCSV1")=\'112\' AND "RDNSV1"=:dno'), k)

    if hard_delete_rt6:
        db.execute(text('DELETE FROM iszdta."BIKRT6" WHERE "YARRT6"=:yar AND TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn AND "DNORT6"=:dno'), k)
    else:
        db.execute(text('UPDATE iszdta."BIKRT6" SET "STSRT6"=\'I\' WHERE "YARRT6"=:yar AND TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn AND "DNORT6"=:dno'), k)


def save_kbm210(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn_c = str(payload.get("branch_code") or "00").strip()
    cno = str(payload.get("customer_code") or "").strip()
    kb_type = str(payload.get("kb_type") or "1").strip()
    bank_code = str(payload.get("bank_code") or "002").strip()
    payin_type = str(payload.get("payin_type") or "L").strip()
    doc_date = parse_date_to_yymmdd(payload.get("doc_date")) or today_yymmdd()
    due_date = parse_date_to_yymmdd(payload.get("due_date")) or calc_due_date_yymmdd(doc_date, 30)
    yar = doc_date // 10000
    prd = (doc_date // 100) % 100

    info = KB_BY_CODE.get(kb_type)
    if not info:
        raise HTTPException(status_code=400, detail="กรุณาเลือกประเภทเงินจ่ายคืนให้ถูกต้อง")
    check_kickback_lock_date(db, doc_date)
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")

    allocs = payload.get("allocations") or []
    if not allocs:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรายการตั้งลูกหนี้อย่างน้อย 1 รายการ")

    gl_lines = payload.get("gl_lines") or preview_kbm210_gl(db, payload)["lines"]
    tot_dr = round(sum(float(l.get("amount") or 0) for l in gl_lines if l.get("dcr") == "D"), 2)
    tot_cr = round(sum(float(l.get("amount") or 0) for l in gl_lines if l.get("dcr") == "C"), 2)
    if round(tot_dr - tot_cr, 2) != 0:
        raise HTTPException(status_code=400, detail=f"ยอดบัญชีเดบิต ({tot_dr:,.2f}) และเครดิต ({tot_cr:,.2f}) ไม่สมดุลกัน")

    is_edit = bool(payload.get("is_edit"))
    doc_no = int(payload.get("doc_no") or 0)
    if is_edit and doc_no > 0:
        _reverse_kbm210_records(db, yar, cmp_c, brn_c, doc_no, hard_delete_rt6=True)
    else:
        doc_no = allocate_biknb1(db, yar, cmp_c, brn_c, "500", prd)

    total_rec = round(sum(float(a.get("receive_amount") or 0) for a in allocs), 2)
    full_flag = "P" if bool(payload.get("receive_all", True)) else "S"

    # Write BIKRT6 header ('177')
    first_a = allocs[0]
    db.execute(
        text('''
            INSERT INTO iszdta."BIKRT6" (
                "STSRT6","YARRT6","CMPRT6","BRNRT6","CNORT6","RDCRT6","RDNRT6","RSQRT6","RDTRT6",
                "RRCRT6","DEPRT6","PTPRT6","IDTRT6","DCDRT6","DNORT6","SEQRT6","CYTRT6","CYRRT6",
                "ATPRT6","CATRT6","AMTRT6","DDTRT6","PINRT6","BAKRT6","NOTRT6","NTYRT6",
                "RGCRT6","RGDRT6","RGSRT6","TGLRT6","TCFRT6","NARRT6"
            ) VALUES (
                'A',:yar,:cmp,:brn,:cno,:rdc,:rdn,0,:rdt,
                '',:dep,'P',:idt,'177',:dno,1,'BHT',1,
                'C',:tot,:tot,:ddt,:pin,:bak,'','3',
                '500',:dno,1,'N','N',''
            )
        '''),
        {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "cno": cno,
            "rdc": info["dcd_ar"], "rdn": str(first_a.get("doc_no") or "")[:14],
            "rdt": parse_date_to_yymmdd(first_a.get("ref_date") or first_a.get("doc_date_dmy")) or doc_date,
            "dep": str(first_a.get("dept_code") or "01").strip()[:2],
            "idt": doc_date, "dno": doc_no, "tot": total_rec, "ddt": due_date,
            "pin": payin_type, "bak": bank_code,
        },
    )

    # Write BIKRT6 detail lines ('171') + update BIKAM1.FLGAM1
    for idx, a in enumerate(allocs, start=1):
        ar_yar = int(a.get("year_yy") or yar) % 100
        ar_brn = str(a.get("ar_branch_code") or a.get("branch_code") or "00").strip()
        rdn = str(a.get("doc_no") or "").strip()
        rec_amt = round(float(a.get("receive_amount") or 0), 2)
        if rec_amt == 0:
            continue

        ar_row = db.execute(
            text('SELECT COALESCE("BALAM1",0) AS bal, "IDTAM1" AS idt, COALESCE(TRIM("DEPAM1"),\'01\') AS dep FROM iszdta."BIKAM1" WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0 LIMIT 1'),
            {"yar": ar_yar, "cmp": cmp_c, "brn": ar_brn, "dcd": info["dcd_ar"], "dno": rdn},
        ).mappings().first()
        if not ar_row:
            raise HTTPException(status_code=400, detail=f"ไม่พบรายการตั้งลูกหนี้ {rdn} ในระบบ")
        if rec_amt > float(ar_row["bal"]) + 0.01 and not rdn.startswith("25"):
            raise HTTPException(status_code=400, detail=f"ยอดรับชำระ ({rec_amt:,.2f}) เกินยอดคงค้าง ({float(ar_row['bal']):,.2f}) ของเอกสาร {rdn}")

        db.execute(
            text('''
                INSERT INTO iszdta."BIKRT6" (
                    "STSRT6","YARRT6","CMPRT6","BRNRT6","CNORT6","RDCRT6","RDNRT6","RSQRT6","RDTRT6",
                    "RRCRT6","DEPRT6","PTPRT6","IDTRT6","DCDRT6","DNORT6","SEQRT6","CYTRT6","CYRRT6",
                    "ATPRT6","CATRT6","AMTRT6","CTPRT6","DDTRT6","PINRT6","BAKRT6","NOTRT6","NTYRT6",
                    "RGCRT6","RGDRT6","RGSRT6","TGLRT6","TCFRT6","NARRT6"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:cno,:rdc,:rdn,0,:rdt,
                    '',:dep,'P',:idt,'171',:dno,:seq,'BHT',1,
                    'C',:amt,:amt,:ctp,:ddt,:pin,:bak,'','3',
                    '500',:dno,1,'N','N',''
                )
            '''),
            {
                "yar": yar, "cmp": cmp_c, "brn": brn_c, "cno": cno[:7],
                "rdc": info["dcd_ar"], "rdn": rdn[:30], "rdt": int(ar_row["idt"] or doc_date),
                "dep": (ar_row["dep"] or "01")[:2], "idt": doc_date, "dno": doc_no, "seq": idx,
                "amt": rec_amt, "ctp": str(ar_yar).zfill(2)[:2], "ddt": due_date, "pin": payin_type[:1], "bak": bank_code[:3],
            },
        )
        new_flg = "P" if (full_flag == "P" or abs(rec_amt - float(ar_row["bal"])) < 0.01) else "S"
        db.execute(
            text('UPDATE iszdta."BIKAM1" SET "FLGAM1"=:flg WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0'),
            {"flg": new_flg, "yar": ar_yar, "cmp": cmp_c, "brn": ar_brn, "dcd": info["dcd_ar"], "dno": rdn},
        )

    # Write GSKGT2 ('500')
    udt = today_yymmdd()
    tim = int(datetime.now().strftime("%H%M%S"))
    for idx, ln in enumerate(gl_lines, start=1):
        agp, asg, atp, arn = split_gl_acc(str(ln.get("account_code") or ""))
        db.execute(
            text('''
                INSERT INTO iszdta."GSKGT2" (
                    "STSGT2","YARGT2","CMPGT2","BRNGT2","PRDGT2","DCDGT2","DNOGT2","SEQGT2",
                    "BATGT2","DDTGT2","NARGT2","RVCGT2","RCDGT2","RNOGT2","RSQGT2","RDTGT2",
                    "PFXGT2","AGPGT2","ASGGT2","ATPGT2","ARNGT2","DCRGT2","AMTGT2",
                    "CHQGT2","BNOGT2","VATGT2","LNKGT2","USRGT2","UDTGT2","TIMGT2"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:prd,'500',:dno,:seq,
                    0,:ddt,:nar,:rvc,'177',:rno,:seq,:rdt,
                    :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,
                    :chq,0,'N',:lnk,'WEB',:udt,:tim
                )
            '''),
            {
                "yar": yar, "cmp": cmp_c, "brn": brn_c, "prd": prd, "dno": doc_no, "seq": idx,
                "ddt": doc_date, "nar": str(ln.get("narration") or "")[:60], "rvc": cno[:5],
                "rno": str(doc_no)[:15], "rdt": doc_date, "pfx": str(ln.get("prefix") or f"{brn_c}01").ljust(6)[:6],
                "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": ln.get("dcr", "D"),
                "amt": round(float(ln.get("amount") or 0), 2),
                "chq": str(ln.get("cheque_no") or "")[:12], "lnk": str(ln.get("link") or "N")[:1],
                "udt": udt, "tim": tim,
            },
        )

    # Special KBTP#='5' ('112'): BIKSV1 + GL '418' VAT reversal (Dr 592000 / Cr 542000)
    if kb_type == "5" and total_rec != 0:
        first_dno = int(str(first_a.get("doc_no") or "0") or 0)
        first_yar = int(first_a.get("year_yy") or yar) % 100
        first_brn = str(first_a.get("ar_branch_code") or brn_c).strip()
        st3 = db.execute(
            text('SELECT * FROM iszdta."BIKST3" WHERE "YARST3"=:yar AND TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND TRIM("DCDST3")=\'112\' AND "DNOST3"=:dno LIMIT 1'),
            {"yar": first_yar, "cmp": cmp_c, "brn": first_brn, "dno": first_dno},
        ).mappings().first()
        if st3 and (st3.get("VATST3") or "").strip() == "Y":
            vam = float(st3.get("VAMST3") or 0)
            net_st3 = round(float(st3.get("SQ1ST3") or 0) * float(st3.get("UP1ST3") or 0), 2)
            dep_st3 = (st3.get("DEPST3") or "01").strip()
            db.execute(
                text('''
                    INSERT INTO iszdta."BIKSV1" (
                        "STSSV1","YARSV1","CMPSV1","BRNSV1","DEPSV1","RCDSV1","RNOSV1","RSQSV1",
                        "RDVSV1","CNOSV1","CYTSV1","CYRSV1","AC1SV1","AT1SV1","VATSV1","VTESV1",
                        "VPCSV1","VAMSV1","RDCSV1","RDNSV1","RDTSV1","PRTSV1"
                    ) VALUES (
                        'A',:yar,:cmp,:brn,:dep,'112',:rno,1,
                        :rdv,:cno,'BHT',1,:net,:net,'Y','5',
                        7,:vam,'112',:rdn,:rdt,'N'
                    )
                '''),
                {
                    "yar": yar, "cmp": cmp_c, "brn": brn_c, "dep": dep_st3,
                    "rno": str(doc_no), "rdv": doc_date, "cno": cno, "net": net_st3,
                    "vam": vam, "rdn": first_dno, "rdt": int(st3.get("IDTST3") or doc_date),
                },
            )
            if (st3.get("VTEST3") or "").strip() == "2" and vam != 0:
                v_dno = next_gl_voucher_no(db, yar, cmp_c, brn_c, prd, "418")
                pfx_st3 = f"{brn_c}{dep_st3}  "
                for s_idx, (acc, dcr) in enumerate([("592000", "D"), ("542000", "C")], start=1):
                    agp, asg, atp, arn = split_gl_acc(acc)
                    gp = {
                        "yar": yar, "cmp": cmp_c, "brn": brn_c, "prd": prd, "dcd": "418", "dno": v_dno,
                        "seq": s_idx, "ddt": doc_date, "nar": f"กลับรายการภาษีขายยังไม่ถึงกำหนด ใบเสร็จ {doc_no}",
                        "rvc": cno[:7], "rcd": "500", "rno": str(doc_no)[:15], "rsq": s_idx, "rdt": doc_date,
                        "pfx": pfx_st3, "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": dcr,
                        "amt": vam, "udt": udt, "tim": tim,
                    }
                    db.execute(
                        text('INSERT INTO iszdta."GSKGT1" ("STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1","BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1","PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1","CHQGT1","BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1") VALUES (\'A\',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,:rcd,:rno,:rsq,:rdt,:pfx,:agp,:asg,:atp,:arn,:dcr,:amt,\'\',0,\'N\',\'N\',\'WEB\',:udt,:tim)'),
                        gp,
                    )
                    db.execute(
                        text('INSERT INTO iszdta."GSKGMM" ("STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM","BATGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DDTGMM","PFXGMM","DCRGMM","AMTGMM","CHQGMM","BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM") VALUES (\'A\',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,0,:nar,:rvc,:rcd,:rno,:rsq,:rdt,:agp,:asg,:atp,:arn,:ddt,:pfx,:dcr,:amt,\'\',0,\'N\',\'N\',\'WEB\',:udt,:tim)'),
                        gp,
                    )

    db.commit()
    return {"success": True, "doc_no": doc_no, "year_yy": yar, "message": f"บันทึกใบเสร็จรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว"}


def cancel_kbm210(db: Session, year: int, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    _reverse_kbm210_records(db, int(year) % 100, company_code.strip(), branch_code.strip(), int(doc_no), hard_delete_rt6=False)
    db.commit()
    return {"success": True, "message": f"ยกเลิกใบเสร็จรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว"}


def _receipt_customer_tax_info(db: Session, cmp_c: str, brn_c: str, cno: str) -> Dict[str, str]:
    cno = cno.strip()
    c = db.execute(
        text('SELECT COALESCE(TRIM("TNMCM1"),\'\') AS nm, COALESCE(TRIM("TA1CM1"),\'\') AS a1, COALESCE(TRIM("TA2CM1"),\'\') AS a2 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1")=:c LIMIT 1'),
        {"c": cno},
    ).mappings().first()
    am3 = db.execute(
        text('SELECT COALESCE("BFIAM3",0) AS bfi, COALESCE(TRIM("AMPAM3"),\'\') AS amp, COALESCE(TRIM("DTLAM3"),\'\') AS dtl, COALESCE("CRLAM3",0) AS crl FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3")=:c LIMIT 1'),
        {"c": cno},
    ).mappings().first()
    tax_id = ""
    branch_txt = ""
    if am3:
        dtl = (am3["dtl"] or "").strip()
        crl = int(am3["crl"] or 0)
        if dtl or crl:
            tax_id = f"{dtl}{str(crl).zfill(4) if crl else ''}".strip()
        bfi = int(am3["bfi"] or 0)
        if bfi > 0:
            branch_txt = f"สาขาที่ {str(bfi).zfill(5)}"
        elif am3["amp"]:
            branch_txt = db.execute(
                text('SELECT COALESCE(TRIM("TNMCDE"),\'\') FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'CQ\' AND TRIM("CNOCDE")=:a LIMIT 1'),
                {"a": am3["amp"]},
            ).scalar() or ""
    return {
        "name": (c["nm"] if c else cno),
        "addr1": (c["a1"] if c else ""),
        "addr2": (c["a2"] if c else ""),
        "branch_txt": branch_txt,
        "tax_id": tax_id,
    }


def _pay_method_label(nty: str, form: str) -> str:
    n = (nty or "3").strip()
    if n == "1":
        return "เงินสด"
    if n == "2":
        return "เงินโอน" if form in ("KBM211", "KBM214", "KBM215") else "เช็ค"
    if n == "3":
        return "เช็ค"
    if n == "4":
        return "บัตร"
    return "เช็ค"


def get_kbm210_print(
    db: Session,
    mode: str = "single",
    year: int = 26,
    company_code: str = "99",
    branch_code: str = "00",
    doc_no: Optional[int] = None,
    kb_type: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Build print payloads for KBM211 (single std), KBM212 (campaign),
    KBM213 (Other/112 VAT-inclusive), KBM214 (batch std), KBM215 (batch SC-COM VAT-excl).
    """
    yar = int(year) % 100
    cmp_c = company_code.strip()
    brn_c = branch_code.strip()

    conds = ['r."YARRT6"=:yar', 'TRIM(r."CMPRT6")=:cmp', 'TRIM(r."DCDRT6")=\'171\'', 'COALESCE(TRIM(r."STSRT6"),\'A\')=\'A\'']
    params: Dict[str, Any] = {"yar": yar, "cmp": cmp_c}
    if mode == "single" and doc_no:
        conds.extend(['TRIM(r."BRNRT6")=:brn', 'r."DNORT6"=:dno'])
        params["brn"] = brn_c
        params["dno"] = int(doc_no)
    else:
        if brn_c:
            conds.append('TRIM(r."BRNRT6")=:brn')
            params["brn"] = brn_c
        if kb_type and kb_type.strip() in KB_BY_CODE:
            conds.append('TRIM(r."RDCRT6")=:rdc')
            params["rdc"] = KB_BY_CODE[kb_type.strip()]["dcd_ar"]
        df = parse_date_to_yymmdd(date_from)
        dt = parse_date_to_yymmdd(date_to)
        if df > 0:
            conds.append('r."IDTRT6" >= :df')
            params["df"] = df
        if dt > 0:
            conds.append('r."IDTRT6" <= :dt')
            params["dt"] = dt

    rows = db.execute(
        text(f'''
            SELECT r.*, COALESCE(TRIM(bn."TNMCDE"), TRIM(r."BRNRT6")) AS branch_name,
                   COALESCE(TRIM(bk."TNMCDE"), '') AS bank_name
            FROM iszdta."BIKRT6" r
            LEFT JOIN iszdta."BIKCDE" bn ON TRIM(bn."FMTCDE")='1' AND TRIM(bn."CIDCDE")='BN' AND TRIM(bn."CNOCDE")=TRIM(r."CMPRT6")||TRIM(r."BRNRT6")
            LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."FMTCDE")='1' AND TRIM(bk."CIDCDE")='BK' AND TRIM(bk."CNOCDE")=TRIM(r."BAKRT6")
            WHERE {" AND ".join(conds)}
            ORDER BY r."DNORT6" ASC, r."SEQRT6" ASC
        '''),
        params,
    ).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลใบเสร็จรับเงินสำหรับพิมพ์")

    by_doc: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for r in rows:
        by_doc[int(r["DNORT6"])].append(dict(r))

    documents: List[Dict[str, Any]] = []
    for dno, d_rows in by_doc.items():
        h = d_rows[0]
        rdc = (h.get("RDCRT6") or "116").strip()
        brn_row = (h.get("BRNRT6") or "00").strip()
        cust = _receipt_customer_tax_info(db, cmp_c, brn_row, (h.get("CNORT6") or "").strip())

        if mode == "single":
            form = "KBM213" if rdc == "112" else ("KBM212" if rdc == "119" else "KBM211")
        else:
            form = "KBM215" if rdc == "123" else "KBM214"

        prefix_brn = {"00": "RY-", "01": "PD-", "02": "BP-"}.get(brn_row, "RY-") if form in ("KBM214", "KBM215") else ""
        if form == "KBM215":
            prefix_brn = "RY-"
        display_doc_no = f"{prefix_brn}{dno}"

        lines: List[Dict[str, Any]] = []
        raw_total = round(sum(float(x.get("AMTRT6") or 0) for x in d_rows), 2)

        if form == "KBM213":
            first_rdn = int(str(h.get("RDNRT6") or "0") or 0)
            st3 = db.execute(
                text('SELECT s."VATST3", s."S01ST3", s."S02ST3", s."S03ST3", COALESCE(TRIM(p."TN1PM1"),\'\') AS prd_nm FROM iszdta."BIKST3" s LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDST3")=TRIM(p."ITNPM1") WHERE s."YARST3"=:yar AND TRIM(s."CMPST3")=:cmp AND TRIM(s."BRNST3")=:brn AND TRIM(s."DCDST3")=\'112\' AND s."DNOST3"=:dno LIMIT 1'),
                {"yar": int(str(h.get("CTPRT6") or yar).strip() or yar), "cmp": cmp_c, "brn": brn_row, "dno": first_rdn},
            ).mappings().first()
            has_vat = bool(st3 and (st3["VATST3"] or "").strip() == "Y")
            net = round(raw_total / 1.07, 2) if has_vat else raw_total
            vat = round(raw_total - net, 2) if has_vat else 0.0
            grand = raw_total
            desc = (st3["prd_nm"] if st3 else "") or "เงินจ่ายคืนอื่นๆ"
            lines.append({"description": desc, "amount": net})
        elif form == "KBM215":
            net = raw_total
            gross = round(net * 1.07, 2)
            vat = round(gross - net, 2)
            grand = gross
            mm = (int(h.get("IDTRT6") or 0) // 100) % 100 or 1
            yy_ce = 2000 + (int(h.get("IDTRT6") or 0) // 10000)
            lines.append({"description": f"เงินจ่ายคืน SC-COM ประจำเดือน {THAI_MONTHS[mm]} ค.ศ. {yy_ce}", "amount": net})
        elif form == "KBM212":
            net, vat, grand = raw_total, 0.0, raw_total
            idt = int(h.get("IDTRT6") or 0)
            dd = idt % 100
            mm = (idt // 100) % 100 or 1
            yy_s = str(idt // 10000).zfill(2)
            bkt = "01-10" if dd <= 10 else ("11-20" if dd <= 20 else "21-30")
            lines.append({"description": f"เงินจ่ายคืนแคมเปญ ช่วงวันที่ {bkt} {ENG_MONTHS_SHORT[mm]}/{yy_s}", "amount": net})
        else:
            net, vat, grand = raw_total, 0.0, raw_total
            typ_txt = {"116": "RKB", "117": "CKB", "118": "CVIP", "122": "BKB", "119": "CASH", "123": "CASH"}.get(rdc, rdc)
            month_buckets: Dict[tuple, float] = defaultdict(float)
            for x in d_rows:
                rdt = int(x.get("RDTRT6") or x.get("IDTRT6") or 0)
                mm = (rdt // 100) % 100 or 1
                yy_s = (rdt // 10000)
                month_buckets[(yy_s, mm)] += float(x.get("AMTRT6") or 0)
            for (yy_s, mm), m_amt in sorted(month_buckets.items()):
                lines.append({"description": f"เงินจ่ายคืน {typ_txt} ประจำเดือน {THAI_MONTHS[mm]} ค.ศ. {2000 + yy_s}", "amount": round(m_amt, 2)})

        documents.append({
            "form_type": form,
            "doc_no": dno,
            "display_doc_no": display_doc_no,
            "doc_date_dmy": yymmdd_to_dmy(h.get("IDTRT6")),
            "branch_name": h["branch_name"],
            "issued_by_text": f"สาขาที่ออกใบกำกับภาษี คือ {h['branch_name']}" if form == "KBM215" else f"ออกโดย {h['branch_name']}",
            "customer": cust,
            "pay_method": _pay_method_label(h.get("NTYRT6"), form),
            "bank_name": h.get("bank_name") or "",
            "cheque_no": (h.get("NOTRT6") or "").strip(),
            "due_date_dmy": yymmdd_to_dmy(h.get("DDTRT6")),
            "lines": lines,
            "has_vat": vat > 0,
            "net_amount": round(net, 2),
            "vat_amount": round(vat, 2),
            "total_amount": round(grand, 2),
            "total_baht_text": amount_to_thai_baht(grand),
        })

    return {"mode": mode, "documents": documents}
