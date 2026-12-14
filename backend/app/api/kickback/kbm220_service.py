"""
KBM220 Service — บันทึก/แก้ไข การรับเงินอ้างใบเสร็จรับเงิน (Menu 9).
Manages BIKRT2 ('177' + '171'), BIKAM1 (deducts BALAM1 + writes '175' PDC),
BIKAM2 ('171'), BIKAM3 (PDCAM3), BIKRT6 (TCFRT6='Y'), GSKGT1+GSKGMM ('401'),
and BIKPV2 (WHT '091200'). Full RTNOLD reversal on Edit/Cancel.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import (
    KB_BY_CODE,
    KB_BY_DCD_AR,
    allocate_biknb1,
    check_kickback_lock_date,
    parse_date_to_yymmdd,
    preview_biknb1,
    split_gl_acc,
    today_yymmdd,
    yymmdd_to_dmy,
)
from app.api.kickback.kbm210_service import _resolve_bank_gl


def list_kbm220(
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
    conds = ['TRIM(r."CMPRT2") = :cmp', 'TRIM(r."DCDRT2") = \'171\'', 'TRIM(COALESCE(r."RGCRT2", \'\')) = \'401\'']
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "limit": page_size,
        "offset": max(0, (page - 1) * page_size),
    }
    if branch_code and branch_code.strip():
        conds.append('TRIM(r."BRNRT2") = :brn')
        params["brn"] = branch_code.strip()
    df = parse_date_to_yymmdd(date_from)
    dt = parse_date_to_yymmdd(date_to)
    if df > 0:
        conds.append('r."IDTRT2" >= :df')
        params["df"] = df
    if dt > 0:
        conds.append('r."IDTRT2" <= :dt')
        params["dt"] = dt
    if kb_type and kb_type.strip() in KB_BY_CODE:
        conds.append('TRIM(r."RDCRT2") = :rdc')
        params["rdc"] = KB_BY_CODE[kb_type.strip()]["dcd_ar"]
    if status and status.strip() in ("A", "I"):
        conds.append('COALESCE(TRIM(r."STSRT2"), \'A\') = :sts')
        params["sts"] = status.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append('''(
            CAST(r."DNORT2" AS TEXT) ILIKE :s OR TRIM(r."CNORT2") ILIKE :s
            OR TRIM(COALESCE(r."NOTRT2", '')) ILIKE :s OR TRIM(r."RDNRT2") ILIKE :s
            OR COALESCE(TRIM(c."TNMCM1"), '') ILIKE :s
        )''')
    where_sql = " AND ".join(conds)

    cnt = db.execute(
        text(f'''
            SELECT COUNT(*) AS cnt, COALESCE(SUM(t.tot_amt), 0) AS sum_amt
            FROM (
                SELECT r."YARRT2", TRIM(r."CMPRT2"), TRIM(r."BRNRT2"), r."DNORT2", SUM(COALESCE(r."AMTRT2",0)) AS tot_amt
                FROM iszdta."BIKRT2" r
                LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
                WHERE {where_sql}
                GROUP BY r."YARRT2", TRIM(r."CMPRT2"), TRIM(r."BRNRT2"), r."DNORT2"
            ) t
        '''),
        params,
    ).mappings().first()

    rows = db.execute(
        text(f'''
            SELECT r."YARRT2" AS year_yy,
                   TRIM(r."CMPRT2") AS company_code,
                   TRIM(r."BRNRT2") AS branch_code,
                   r."DNORT2" AS doc_no,
                   MAX(r."IDTRT2") AS doc_date,
                   MAX(TRIM(r."CNORT2")) AS customer_code,
                   MAX(COALESCE(TRIM(c."TNMCM1"), '')) AS customer_name,
                   MAX(TRIM(r."RDCRT2")) AS ref_doc_code,
                   MAX(COALESCE(TRIM(r."BAKRT2"), '')) AS bank_code,
                   MAX(COALESCE(TRIM(r."NOTRT2"), '')) AS cheque_no,
                   MAX(COALESCE(r."DDTRT2", 0)) AS cheque_date,
                   MAX(COALESCE(TRIM(r."STSRT2"), 'A')) AS status,
                   COUNT(*) AS line_count,
                   SUM(COALESCE(r."AMTRT2", 0)) AS total_amount
            FROM iszdta."BIKRT2" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
            WHERE {where_sql}
            GROUP BY r."YARRT2", TRIM(r."CMPRT2"), TRIM(r."BRNRT2"), r."DNORT2"
            ORDER BY r."YARRT2" DESC, MAX(r."IDTRT2") DESC, r."DNORT2" DESC
            LIMIT :limit OFFSET :offset
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        info = KB_BY_DCD_AR.get(r["ref_doc_code"], {})
        is_active = r["status"] == "A"
        items.append({
            **dict(r),
            "year_yy": int(r["year_yy"] or 0),
            "doc_no": int(r["doc_no"] or 0),
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]),
            "cheque_date_dmy": yymmdd_to_dmy(r["cheque_date"]),
            "kb_type_code": info.get("code", ""),
            "kb_type_label": info.get("label", r["ref_doc_code"]),
            "line_count": int(r["line_count"] or 0),
            "total_amount": round(float(r["total_amount"] or 0), 2),
            "is_editable": is_active,
            "is_cancellable": is_active,
        })

    return {
        "items": items,
        "total": int(cnt["cnt"] or 0) if cnt else 0,
        "total_amount": round(float(cnt["sum_amt"] or 0), 2) if cnt else 0.0,
        "page": page,
        "page_size": page_size,
    }


def get_kbm220_next_no(db: Session, company_code: str, branch_code: str, doc_date: str) -> Dict[str, Any]:
    yymmdd = parse_date_to_yymmdd(doc_date) or today_yymmdd()
    return {"next_doc_no": preview_biknb1(db, yymmdd // 10000, company_code, branch_code, "401", (yymmdd // 100) % 100)}


def list_pending_adv_rv(
    db: Session,
    company_code: str,
    branch_code: str,
    customer_code: str,
    kb_type: str,
) -> List[Dict[str, Any]]:
    info = KB_BY_CODE.get(kb_type.strip())
    if not info:
        raise HTTPException(status_code=400, detail="ประเภทเงินจ่ายคืนไม่ถูกต้อง")
    rows = db.execute(
        text('''
            SELECT r."YARRT6" AS adv_year_yy,
                   r."DNORT6" AS adv_rv_no,
                   MAX(r."IDTRT6") AS adv_date,
                   MAX(TRIM(r."DEPRT6")) AS dept_code,
                   MAX(TRIM(COALESCE(r."BAKRT6",''))) AS bank_code,
                   MAX(TRIM(COALESCE(r."PINRT6",'L'))) AS payin_type,
                   COUNT(*) AS line_count,
                   SUM(COALESCE(r."AMTRT6", 0)) AS total_amount,
                   STRING_AGG(DISTINCT TRIM(r."RDNRT6"), ', ') AS ref_docs
            FROM iszdta."BIKRT6" r
            WHERE TRIM(r."CMPRT6")=:cmp AND TRIM(r."BRNRT6")=:brn
              AND TRIM(r."CNORT6")=:cno AND TRIM(r."DCDRT6") IN ('171','251','253')
              AND TRIM(r."RDCRT6")=:rdc AND COALESCE(TRIM(r."STSRT6"),'A')='A'
              AND COALESCE(TRIM(r."TCFRT6"),'N') <> 'Y'
            GROUP BY r."YARRT6", r."DNORT6"
            ORDER BY r."YARRT6" DESC, r."DNORT6" DESC
        '''),
        {"cmp": company_code.strip(), "brn": branch_code.strip(), "cno": customer_code.strip(), "rdc": info["dcd_ar"]},
    ).mappings().fetchall()
    return [
        {
            **dict(r),
            "adv_year_yy": int(r["adv_year_yy"] or 0),
            "adv_rv_no": int(r["adv_rv_no"] or 0),
            "adv_date_dmy": yymmdd_to_dmy(r["adv_date"]),
            "line_count": int(r["line_count"] or 0),
            "total_amount": round(float(r["total_amount"] or 0), 2),
        }
        for r in rows
    ]


def preview_kbm220_gl(
    db: Session,
    adv_year: int,
    company_code: str,
    branch_code: str,
    adv_rv_no: int,
    bank_code: Optional[str] = None,
) -> Dict[str, Any]:
    rows = db.execute(
        text('''
            SELECT g."SEQGT2" AS seq_no, TRIM(g."PFXGT2") AS prefix,
                   (TRIM(g."AGPGT2")||TRIM(g."ASGGT2")||TRIM(g."ATPGT2")||TRIM(g."ARNGT2")) AS account_code,
                   TRIM(g."DCRGT2") AS dcr, COALESCE(g."AMTGT2", 0) AS amount,
                   COALESCE(TRIM(g."NARGT2"), '') AS narration,
                   COALESCE(TRIM(g."LNKGT2"), 'N') AS link
            FROM iszdta."GSKGT2" g
            WHERE g."YARGT2"=:yar AND TRIM(g."CMPGT2")=:cmp AND TRIM(g."BRNGT2")=:brn
              AND TRIM(g."DCDGT2")='500' AND g."DNOGT2"=:dno AND COALESCE(TRIM(g."STSGT2"),'A')='A'
            ORDER BY g."SEQGT2" ASC
        '''),
        {"yar": int(adv_year) % 100, "cmp": company_code.strip(), "brn": branch_code.strip(), "dno": int(adv_rv_no)},
    ).mappings().fetchall()

    bank_gl = _resolve_bank_gl(db, bank_code or "002")
    lines = []
    has_wht_091200 = False
    for r in rows:
        acc = (r["account_code"] or "").strip() or bank_gl["acc"]
        if acc == "091200":
            has_wht_091200 = True
        nm = db.execute(
            text('SELECT COALESCE(TRIM("TNMAC1"),\'\') FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1")=:cmp AND (TRIM("AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1"))=:acc LIMIT 1'),
            {"cmp": company_code.strip(), "acc": acc},
        ).scalar() or ""
        lines.append({
            "seq_no": int(r["seq_no"]),
            "prefix": r["prefix"] or bank_gl["pfx"].strip(),
            "account_code": acc,
            "account_name": nm,
            "dcr": r["dcr"],
            "amount": round(float(r["amount"] or 0), 2),
            "narration": r["narration"],
            "link": r["link"],
        })

    tot_dr = round(sum(l["amount"] for l in lines if l["dcr"] == "D"), 2)
    tot_cr = round(sum(l["amount"] for l in lines if l["dcr"] == "C"), 2)
    return {"lines": lines, "total_debit": tot_dr, "total_credit": tot_cr, "diff": round(tot_dr - tot_cr, 2), "has_wht": has_wht_091200}


def get_kbm220_detail(db: Session, year: int, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    yar = int(year) % 100
    cmp_c = company_code.strip()
    brn_c = branch_code.strip()
    dno = int(doc_no)
    rt2_rows = db.execute(
        text('''
            SELECT r.*, COALESCE(TRIM(c."TNMCM1"),'') AS customer_name, COALESCE(TRIM(bk."TNMCDE"),'') AS bank_name
            FROM iszdta."BIKRT2" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT2") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."FMTCDE")='1' AND TRIM(bk."CIDCDE")='BK' AND TRIM(bk."CNOCDE")=TRIM(r."BAKRT2")
            WHERE r."YARRT2"=:yar AND TRIM(r."CMPRT2")=:cmp AND TRIM(r."BRNRT2")=:brn
              AND r."DNORT2"=:dno AND TRIM(r."DCDRT2") IN ('177','171')
            ORDER BY CASE WHEN TRIM(r."DCDRT2")='177' THEN 0 ELSE 1 END, r."SEQRT2" ASC
        '''),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).mappings().fetchall()
    if not rt2_rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบสำคัญรับเงินจริงที่ระบุ")

    details = [dict(r) for r in rt2_rows if (r["DCDRT2"] or "").strip() == "171"]
    hdr = dict(rt2_rows[0])
    ref_dcd = (details[0]["RDCRT2"] if details else hdr.get("RDCRT2") or "116").strip()
    info = KB_BY_DCD_AR.get(ref_dcd, {})

    gt1_rows = db.execute(
        text('''
            SELECT "SEQGT1" AS seq_no, TRIM("PFXGT1") AS prefix,
                   (TRIM("AGPGT1")||TRIM("ASGGT1")||TRIM("ATPGT1")||TRIM("ARNGT1")) AS account_code,
                   COALESCE(TRIM(ac."TNMAC1"), '') AS account_name,
                   TRIM("DCRGT1") AS dcr, COALESCE("AMTGT1", 0) AS amount,
                   COALESCE(TRIM("NARGT1"), '') AS narration,
                   COALESCE(TRIM("CHQGT1"), '') AS cheque_no
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" ac
                ON TRIM(ac."CMPAC1")=TRIM(g."CMPGT1")
               AND (TRIM(ac."AGPAC1")||TRIM("ASGAC1")||TRIM("ATPAC1")||TRIM("ARNAC1"))=(TRIM(g."AGPGT1")||TRIM(g."ASGGT1")||TRIM(g."ATPGT1")||TRIM(g."ARNGT1"))
            WHERE g."YARGT1"=:yar AND TRIM(g."CMPGT1")=:cmp AND TRIM(g."BRNGT1")=:brn
              AND TRIM(g."DCDGT1")='401' AND g."DNOGT1"=:dno
            ORDER BY g."SEQGT1" ASC
        '''),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).mappings().fetchall()

    is_active = (hdr.get("STSRT2") or "A").strip() == "A"
    return {
        "year_yy": yar, "company_code": cmp_c, "branch_code": brn_c, "doc_no": dno,
        "doc_date_dmy": yymmdd_to_dmy(hdr.get("IDTRT2")),
        "customer_code": (hdr.get("CNORT2") or "").strip(), "customer_name": hdr.get("customer_name") or "",
        "kb_type": info.get("code", "1"), "kb_type_label": info.get("label", ref_dcd),
        "bank_code": (hdr.get("BAKRT2") or "").strip(), "bank_name": hdr.get("bank_name") or "",
        "cheque_no": (hdr.get("NOTRT2") or "").strip(), "cheque_date_dmy": yymmdd_to_dmy(hdr.get("DDTRT2")),
        "status": (hdr.get("STSRT2") or "A").strip(),
        "is_editable": is_active, "is_cancellable": is_active,
        "total_amount": round(sum(float(d.get("AMTRT2") or 0) for d in details), 2),
        "lines": [
            {
                "seq_no": int(d.get("SEQRT2") or 1), "doc_code": (d.get("RDCRT2") or "").strip(),
                "doc_no": (d.get("RDNRT2") or "").strip(), "ref_date_dmy": yymmdd_to_dmy(d.get("RDTRT2")),
                "amount": round(float(d.get("AMTRT2") or 0), 2),
            }
            for d in details
        ],
        "gl_lines": [{**dict(g), "amount": float(g["amount"] or 0)} for g in gt1_rows],
    }


def _reverse_kbm220_records(db: Session, yar: int, cmp_c: str, brn_c: str, dno: int, hard_delete_rt2: bool) -> None:
    """Complete AS/400 RTNOLD reversal for KBM220."""
    rt2_rows = db.execute(
        text('SELECT * FROM iszdta."BIKRT2" WHERE "YARRT2"=:yar AND TRIM("CMPRT2")=:cmp AND TRIM("BRNRT2")=:brn AND "DNORT2"=:dno'),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).mappings().fetchall()
    if not rt2_rows:
        return

    k = {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno}
    db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE "YARGT1"=:yar AND TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn AND TRIM("DCDGT1")=\'401\' AND "DNOGT1"=:dno'), k)
    db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE "YARGMM"=:yar AND TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn AND TRIM("DCDGMM")=\'401\' AND "DNOGMM"=:dno'), k)
    db.execute(text('DELETE FROM iszdta."BIKSV1" WHERE "YARSV1"=:yar AND TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND TRIM("RDCSV1")=\'401\' AND "RDNSV1"=:dno'), k)
    db.execute(text('DELETE FROM iszdta."BIKPV2" WHERE "YARPV2"=:yar AND TRIM("CMPPV2")=:cmp AND TRIM("BRNPV2")=:brn AND TRIM("DCDPV2")=\'401\' AND "DNOPV2"=:dno'), k)
    db.execute(text('DELETE FROM iszdta."BIKAM2" WHERE "YARAM2"=:yar AND TRIM("CMPAM2")=:cmp AND TRIM("BRNAM2")=:brn AND TRIM("DCDAM2")=\'171\' AND "DNOAM2"=:dno'), k)

    # Restore BIKAM1 balances, BIKAM3 PDCAM3, and BIKRT6.TCFRT6='N'
    cno = (rt2_rows[0]["CNORT2"] or "").strip()
    chq_no = (rt2_rows[0]["NOTRT2"] or "").strip()
    for r in rt2_rows:
        if (r["DCDRT2"] or "").strip() != "171" or (r["STSRT2"] or "A").strip() != "A":
            continue
        amt = float(r["AMTRT2"] or 0)
        cat = float(r["CATRT2"] or amt)
        ar_yar = int(str(r["CTPRT2"] or yar).strip() or yar)
        rdc = (r["RDCRT2"] or "").strip()
        rdn = (r["RDNRT2"] or "").strip()
        dep = (r["DEPRT2"] or "01").strip()
        db.execute(
            text('''
                UPDATE iszdta."BIKAM1"
                SET "FLGAM1"='S', "PRCAM1"='U',
                    "BALAM1"=COALESCE("BALAM1",0) + :amt,
                    "BCYAM1"=COALESCE("BCYAM1",0) + :cat
                WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("CNOAM1")=:cno
                  AND TRIM("DCDAM1")=:rdc AND TRIM("DNOAM1")=:rdn AND "SEQAM1"=0
                  AND (TRIM("BRNAM1")=:brn OR TRIM("BRNAM1")='00')
            '''),
            {"amt": amt, "cat": cat, "yar": ar_yar, "cmp": cmp_c, "cno": cno, "rdc": rdc, "rdn": rdn, "brn": brn_c},
        )
        db.execute(
            text('UPDATE iszdta."BIKAM3" SET "PDCAM3"=GREATEST(COALESCE("PDCAM3",0)-:amt, 0) WHERE TRIM("CNOAM3")=:cno AND TRIM("ACCAM3")=:acc'),
            {"amt": amt, "cno": cno, "acc": f"{dep}{cmp_c}"},
        )
        # Reset TCFRT6='N' on matching BIKRT6 '171' and its '177' header
        adv_dnos = [x[0] for x in db.execute(
            text('SELECT DISTINCT "DNORT6" FROM iszdta."BIKRT6" WHERE TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn AND TRIM("RDCRT6")=:rdc AND TRIM("RDNRT6")=:rdn AND TRIM("DCDRT6")=\'171\''),
            {"cmp": cmp_c, "brn": brn_c, "rdc": rdc, "rdn": rdn},
        ).fetchall()]
        if adv_dnos:
            db.execute(
                text('UPDATE iszdta."BIKRT6" SET "TCFRT6"=\'N\', "NOTRT6"=\'\', "NTYRT6"=\'\' WHERE TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn AND "DNORT6" = ANY(:dnos)'),
                {"cmp": cmp_c, "brn": brn_c, "dnos": adv_dnos},
            )

    # Delete '175' PDC record in BIKAM1 created for this cheque/receipt
    if chq_no:
        db.execute(
            text('DELETE FROM iszdta."BIKAM1" WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("CNOAM1")=:cno AND TRIM("DCDAM1")=\'175\' AND TRIM("NTEAM1")=:chq'),
            {"yar": yar, "cmp": cmp_c, "brn": brn_c, "cno": cno, "chq": chq_no},
        )

    if hard_delete_rt2:
        db.execute(text('DELETE FROM iszdta."BIKRT2" WHERE "YARRT2"=:yar AND TRIM("CMPRT2")=:cmp AND TRIM("BRNRT2")=:brn AND "DNORT2"=:dno'), k)
    else:
        db.execute(text('UPDATE iszdta."BIKRT2" SET "STSRT2"=\'I\', "TCFRT2"=\'N\', "NOTRT2"=\'\' WHERE "YARRT2"=:yar AND TRIM("CMPRT2")=:cmp AND TRIM("BRNRT2")=:brn AND "DNORT2"=:dno'), k)


def save_kbm220(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn_c = str(payload.get("branch_code") or "00").strip()
    cno = str(payload.get("customer_code") or "").strip()
    adv_year = int(payload.get("adv_year_yy") or 0) % 100
    adv_rv_no = int(payload.get("adv_rv_no") or 0)
    cheque_no = str(payload.get("cheque_no") or "").strip()
    doc_date = parse_date_to_yymmdd(payload.get("doc_date")) or today_yymmdd()
    cheque_date = parse_date_to_yymmdd(payload.get("cheque_date"))
    yar = doc_date // 10000
    prd = (doc_date // 100) % 100

    check_kickback_lock_date(db, doc_date)
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    if adv_rv_no <= 0:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเลขที่ใบเสร็จรับเงินล่วงหน้า")
    if not cheque_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค / อ้างอิงการโอน")
    if not cheque_date:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เช็ค / วันที่รับเงินจริง")

    adv_lines = db.execute(
        text('''
            SELECT * FROM iszdta."BIKRT6"
            WHERE "YARRT6"=:yar AND TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn
              AND TRIM("DCDRT6")='171' AND "DNORT6"=:dno AND TRIM("CNORT6")=:cno
              AND COALESCE(TRIM("STSRT6"),'A')='A' AND COALESCE(TRIM("TCFRT6"),'N') <> 'Y'
            ORDER BY "SEQRT6" ASC
        '''),
        {"yar": adv_year, "cmp": cmp_c, "brn": brn_c, "dno": adv_rv_no, "cno": cno},
    ).mappings().fetchall()
    if not adv_lines:
        raise HTTPException(status_code=400, detail="ไม่พบใบเสร็จรับเงินล่วงหน้าที่รอรับเงินจริง (หรือถูกยืนยันแล้ว)")

    bank_code = (adv_lines[0].get("BAKRT6") or payload.get("bank_code") or "002").strip()
    payin_type = (adv_lines[0].get("PINRT6") or "L").strip()
    dep_c = (adv_lines[0].get("DEPRT6") or "01").strip()
    gl_lines = payload.get("gl_lines") or preview_kbm220_gl(db, adv_year, cmp_c, brn_c, adv_rv_no, bank_code)["lines"]
    tot_dr = round(sum(float(l.get("amount") or 0) for l in gl_lines if l.get("dcr") == "D"), 2)
    tot_cr = round(sum(float(l.get("amount") or 0) for l in gl_lines if l.get("dcr") == "C"), 2)
    if round(tot_dr - tot_cr, 2) != 0:
        raise HTTPException(status_code=400, detail=f"ยอดบัญชีเดบิต ({tot_dr:,.2f}) และเครดิต ({tot_cr:,.2f}) ไม่สมดุลกัน")

    is_edit = bool(payload.get("is_edit"))
    doc_no = int(payload.get("doc_no") or 0)
    if is_edit and doc_no > 0:
        _reverse_kbm220_records(db, yar, cmp_c, brn_c, doc_no, hard_delete_rt2=True)
    else:
        doc_no = allocate_biknb1(db, yar, cmp_c, brn_c, "401", prd)

    total_amt = round(sum(float(r.get("AMTRT6") or 0) for r in adv_lines), 2)
    nar = str(payload.get("narration") or adv_lines[0].get("NARRT6") or f"รับเงินจริงอ้างใบเสร็จ {adv_rv_no}").strip()[:60]

    # Write BIKRT2 header ('177')
    first_r = adv_lines[0]
    db.execute(
        text('''
            INSERT INTO iszdta."BIKRT2" (
                "STSRT2","YARRT2","CMPRT2","BRNRT2","CNORT2","RDCRT2","RDNRT2","RSQRT2","RDTRT2",
                "DEPRT2","PTPRT2","IDTRT2","DCDRT2","DNORT2","SEQRT2","CYTRT2","CYRRT2",
                "ATPRT2","CATRT2","AMTRT2","DDTRT2","PINRT2","BAKRT2","NOTRT2","NTYRT2",
                "RGCRT2","RGDRT2","RGSRT2","TGLRT2","TCFRT2","NARRT2"
            ) VALUES (
                'A',:yar,:cmp,:brn,:cno,:rdc,:rdn,0,:rdt,
                :dep,'P',:idt,'177',:dno,1,'BHT',1,
                'C',:tot,:tot,:ddt,:pin,:bak,:chq,'3',
                '401',:dno,1,'N','N',:nar
            )
        '''),
        {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "cno": cno,
            "rdc": (first_r.get("RDCRT6") or "116").strip(),
            "rdn": (first_r.get("RDNRT6") or "").strip()[:14],
            "rdt": int(first_r.get("RDTRT6") or doc_date),
            "dep": dep_c, "idt": doc_date, "dno": doc_no, "tot": total_amt,
            "ddt": cheque_date, "pin": payin_type[:1], "bak": bank_code[:3], "chq": cheque_no[:8], "nar": nar,
        },
    )

    for idx, r in enumerate(adv_lines, start=1):
        amt = round(float(r.get("AMTRT6") or 0), 2)
        cat = round(float(r.get("CATRT6") or amt), 2)
        ar_yar = int(str(r.get("CTPRT6") or adv_year).strip() or adv_year)
        rdc = (r.get("RDCRT6") or "116").strip()
        rdn = (r.get("RDNRT6") or "").strip()
        rdt = int(r.get("RDTRT6") or doc_date)
        dep_line = (r.get("DEPRT6") or dep_c).strip()

        # Detail BIKRT2 ('171')
        db.execute(
            text('''
                INSERT INTO iszdta."BIKRT2" (
                    "STSRT2","YARRT2","CMPRT2","BRNRT2","CNORT2","RDCRT2","RDNRT2","RSQRT2","RDTRT2",
                    "DEPRT2","PTPRT2","IDTRT2","DCDRT2","DNORT2","SEQRT2","CYTRT2","CYRRT2",
                    "ATPRT2","CATRT2","AMTRT2","CTPRT2","DDTRT2","PINRT2","BAKRT2","NOTRT2","NTYRT2",
                    "RGCRT2","RGDRT2","RGSRT2","TGLRT2","TCFRT2","NARRT2"
                ) VALUES (
                    'A',:yar,:cmp,:brn,:cno,:rdc,:rdn,0,:rdt,
                    :dep,'P',:idt,'171',:dno,:seq,'BHT',1,
                    'C',:cat,:amt,:ctp,0,:pin,:bak,:chq,'3',
                    '401',:dno,1,'N','N',:nar
                )
            '''),
            {
                "yar": yar, "cmp": cmp_c, "brn": brn_c, "cno": cno, "rdc": rdc, "rdn": rdn, "rdt": rdt,
                "dep": dep_line, "idt": doc_date, "dno": doc_no, "seq": idx,
                "cat": cat, "amt": amt, "ctp": str(ar_yar).zfill(2)[:2], "pin": payin_type[:1], "bak": bank_code[:3], "chq": cheque_no[:8], "nar": nar,
            },
        )
        # Deduct BIKAM1.BALAM1
        db.execute(
            text('''
                UPDATE iszdta."BIKAM1"
                SET "BALAM1"=COALESCE("BALAM1",0)-:amt, "BCYAM1"=COALESCE("BCYAM1",0)-:cat,
                    "FLGAM1"=CASE WHEN COALESCE("BALAM1",0)-:amt <= 0.005 THEN 'Y' ELSE "FLGAM1" END,
                    "PRCAM1"=CASE WHEN COALESCE("BALAM1",0)-:amt <= 0.005 THEN 'P' ELSE 'U' END
                WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("CNOAM1")=:cno
                  AND TRIM("DCDAM1")=:rdc AND TRIM("DNOAM1")=:rdn AND "SEQAM1"=0
                  AND (TRIM("BRNAM1")=:brn OR TRIM("BRNAM1")='00')
            '''),
            {"amt": amt, "cat": cat, "yar": ar_yar, "cmp": cmp_c, "cno": cno, "rdc": rdc, "rdn": rdn, "brn": brn_c},
        )
        # Write BIKAM2 ('171')
        db.execute(
            text('''
                INSERT INTO iszdta."BIKAM2" (
                    "STSAM2","YARAM2","CNOAM2","CMPAM2","RDTAM2","RDCAM2","RDNAM2","RSQAM2",
                    "BRNAM2","DEPAM2","PRTAM2","IDTAM2","DCDAM2","DNOAM2","SEQAM2",
                    "ATPAM2","ACYAM2","AMTAM2","CDTAM2","PAYAM2","BNKAM2","NTEAM2","NTPAM2","DDTAM2"
                ) VALUES (
                    'A',:yar,:cno,:cmp,:rdt,:rdc,:rdn,0,
                    :brn,:dep,'Y',:idt,'171',:dno,:seq,
                    'C',:cat,:amt,:cdt,:pin,:bak,:chq,'3',0
                )
            '''),
            {
                "yar": yar, "cno": cno, "cmp": cmp_c, "rdt": rdt, "rdc": rdc, "rdn": rdn,
                "brn": brn_c, "dep": dep_line, "idt": doc_date, "dno": doc_no, "seq": idx,
                "cat": cat, "amt": amt, "cdt": cheque_date, "pin": payin_type[:1], "bak": bank_code[:3], "chq": cheque_no[:8],
            },
        )
        # Update BIKAM3.PDCAM3
        db.execute(
            text('UPDATE iszdta."BIKAM3" SET "PDCAM3"=COALESCE("PDCAM3",0)+:amt WHERE TRIM("CNOAM3")=:cno AND TRIM("ACCAM3")=:acc'),
            {"amt": amt, "cno": cno, "acc": f"{dep_line}{cmp_c}"},
        )

    # Create '175' PDC cheque record in BIKAM1
    db.execute(
        text('''
            INSERT INTO iszdta."BIKAM1" (
                "STSAM1","YARAM1","CNOAM1","CMPAM1","IDTAM1","DCDAM1","DNOAM1","SEQAM1",
                "BRNAM1","DEPAM1","PRTAM1","PRCAM1","CQPAM1","CQSAM1","ATPAM1","CYTAM1","CYRAM1",
                "ACYAM1","BCYAM1","AMTAM1","BALAM1","CDTAM1","PAYAM1","BNKAM1","NTEAM1","NTYAM1","FLGAM1"
            ) VALUES (
                'A',:yar,:cno,:cmp,:idt,'175',:dno_str,1,
                :brn,:dep,'Y','U','U','O','C','BHT',1,
                :tot,:tot,:tot,:tot,:cdt,:pin,:bak,:chq,'3','N'
            )
        '''),
        {
            "yar": yar, "cno": cno, "cmp": cmp_c, "idt": int(first_r.get("IDTRT6") or doc_date),
            "dno_str": str(adv_rv_no), "brn": brn_c, "dep": dep_c, "tot": total_amt,
            "cdt": cheque_date, "pin": payin_type[:1], "bak": bank_code[:3], "chq": cheque_no[:8],
        },
    )

    # Mark BIKRT6 ('171' & '177') TCFRT6='Y'
    db.execute(
        text('''
            UPDATE iszdta."BIKRT6"
            SET "TCFRT6"='Y', "NOTRT6"=:chq, "NTYRT6"='3', "DDTRT6"=:cdt
            WHERE "YARRT6"=:yar AND TRIM("CMPRT6")=:cmp AND TRIM("BRNRT6")=:brn
              AND "DNORT6"=:dno AND TRIM("DCDRT6") IN ('171','177')
        '''),
        {"chq": cheque_no[:8], "cdt": cheque_date, "yar": adv_year, "cmp": cmp_c, "brn": brn_c, "dno": adv_rv_no},
    )

    # Write GL '401' into GSKGT1 & GSKGMM + BIKPV2 for '091200'
    udt = today_yymmdd()
    tim = int(datetime.now().strftime("%H%M%S"))
    gt2_base = float(gl_lines[0].get("amount") or total_amt) if gl_lines else total_amt
    for idx, ln in enumerate(gl_lines, start=1):
        acc = str(ln.get("account_code") or "").strip()
        amt = round(float(ln.get("amount") or 0), 2)
        agp, asg, atp, arn = split_gl_acc(acc)
        gp = {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "prd": prd, "dcd": "401", "dno": doc_no, "seq": idx,
            "ddt": doc_date, "nar": str(ln.get("narration") or nar)[:60], "rvc": cno[:7], "rcd": "401",
            "rno": str(doc_no), "rsq": idx, "rdt": doc_date, "pfx": str(ln.get("prefix") or f"{brn_c}{dep_c}").ljust(6)[:6],
            "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": ln.get("dcr", "D"), "amt": amt,
            "chq": cheque_no[:12], "lnk": str(ln.get("link") or "N")[:1], "udt": udt, "tim": tim,
        }
        db.execute(
            text('INSERT INTO iszdta."GSKGT1" ("STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1","BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1","PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1","CHQGT1","BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1") VALUES (\'A\',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,:rcd,:rno,:rsq,:rdt,:pfx,:agp,:asg,:atp,:arn,:dcr,:amt,:chq,0,\'N\',:lnk,\'WEB\',:udt,:tim)'),
            gp,
        )
        db.execute(
            text('INSERT INTO iszdta."GSKGMM" ("STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM","BATGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DDTGMM","PFXGMM","DCRGMM","AMTGMM","CHQGMM","BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM") VALUES (\'A\',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,0,:nar,:rvc,:rcd,:rno,:rsq,:rdt,:agp,:asg,:atp,:arn,:ddt,:pfx,:dcr,:amt,:chq,0,\'N\',:lnk,\'WEB\',:udt,:tim)'),
            gp,
        )
        if acc == "091200" and amt != 0:
            cust_row = db.execute(
                text('SELECT COALESCE(TRIM("TNMCM1"),\'\') AS nm, COALESCE(TRIM("TA1CM1"),\'\') AS a1, COALESCE(TRIM("TA2CM1"),\'\') AS a2 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1")=:c LIMIT 1'),
                {"c": cno},
            ).mappings().first()
            db.execute(
                text('''
                    INSERT INTO iszdta."BIKPV2" (
                        "STSPV2","YARPV2","CMPPV2","BRNPV2","IDTPV2","DCDPV2","DNOPV2","SEQPV2",
                        "DEPPV2","VNOPV2","AGPPV2","ASGPV2","ATPPV2","ARNPV2","ANMPV2",
                        "TNMPV2","TA1PV2","TA2PV2","TAXPV2","TDTPV2","WTHPV2","TPIPV2",
                        "VPCPV2","VAMPV2","AMTPV2","RDCPV2","RDNPV2","RSEPV2","RDTPV2"
                    ) VALUES (
                        'A',:yar,:cmp,:brn,:idt,'401',:dno,1,
                        :dep,:vno,:agp,:asg,:atp,:arn,'ภาษีหัก ณ ที่จ่าย',
                        :tnm,:ta1,:ta2,:tax,:idt,'R','06',
                        3,:vam,:base,'401',:dno,1,:idt
                    )
                '''),
                {
                    "yar": yar, "cmp": cmp_c, "brn": brn_c, "idt": doc_date, "dno": doc_no,
                    "dep": dep_c, "vno": cno[1:6] if len(cno) >= 6 else cno,
                    "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                    "tnm": cust_row["nm"] if cust_row else cno,
                    "ta1": cust_row["a1"] if cust_row else "",
                    "ta2": cust_row["a2"] if cust_row else "",
                    "tax": f"401-{doc_no}", "vam": amt, "base": gt2_base,
                },
            )

    db.commit()
    return {"success": True, "doc_no": doc_no, "year_yy": yar, "message": f"บันทึกใบสำคัญรับเงินจริงเลขที่ {doc_no} เรียบร้อยแล้ว"}


def cancel_kbm220(db: Session, year: int, company_code: str, branch_code: str, doc_no: int) -> Dict[str, Any]:
    _reverse_kbm220_records(db, int(year) % 100, company_code.strip(), branch_code.strip(), int(doc_no), hard_delete_rt2=False)
    db.commit()
    return {"success": True, "message": f"ยกเลิกและคืนสถานะใบสำคัญรับเงินจริงเลขที่ {doc_no} เรียบร้อยแล้ว"}
