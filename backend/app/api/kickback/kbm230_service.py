"""
KBM230 & KBR230 Service — บันทึก/แก้ไข ใบแจ้งหนี้/ใบส่งสินค้าเงินจ่ายคืน (Menu 6).
Manages BIKST3 ('111'/'112'), BIKAM1, BIKAM3, BIKIM1/2/BIKIT1 (if stocked),
and GL journal '406' (GSKGT1 + GSKGMM) with monthly numbering via BIKNB1.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import (
    ENG_MONTHS_SHORT,
    allocate_biknb1,
    amount_to_thai_baht,
    calc_due_date_yymmdd,
    check_kickback_lock_date,
    parse_date_to_yymmdd,
    preview_biknb1,
    split_gl_acc,
    today_yymmdd,
    yymmdd_to_dmy,
)


def list_kbm230(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    dept_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 10,
) -> Dict[str, Any]:
    conds = ['TRIM(s."CMPST3") = :cmp', 'TRIM(s."DCDST3") IN (\'111\', \'112\')']
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "limit": page_size,
        "offset": max(0, (page - 1) * page_size),
    }
    if branch_code and branch_code.strip():
        conds.append('TRIM(s."BRNST3") = :brn')
        params["brn"] = branch_code.strip()
    if dept_code and dept_code.strip():
        conds.append('TRIM(s."DEPST3") = :dep')
        params["dep"] = dept_code.strip()
    df = parse_date_to_yymmdd(date_from)
    dt = parse_date_to_yymmdd(date_to)
    if df > 0:
        conds.append('s."IDTST3" >= :df')
        params["df"] = df
    if dt > 0:
        conds.append('s."IDTST3" <= :dt')
        params["dt"] = dt
    if status and status.strip() in ("A", "I"):
        conds.append('COALESCE(TRIM(s."STSST3"), \'A\') = :sts')
        params["sts"] = status.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append('''(
            CAST(s."DNOST3" AS TEXT) ILIKE :s OR TRIM(s."CNOST3") ILIKE :s
            OR TRIM(s."PRDST3") ILIKE :s OR COALESCE(TRIM(c."TNMCM1"), '') ILIKE :s
            OR COALESCE(TRIM(p."TN1PM1"), '') ILIKE :s
        )''')
    where_sql = " AND ".join(conds)

    cnt = db.execute(
        text(f'''
            SELECT COUNT(*) AS cnt,
                   COALESCE(SUM(ROUND((COALESCE(s."SQ1ST3",0)*COALESCE(s."UP1ST3",0) + COALESCE(s."SQ2ST3",0)*COALESCE(s."UP2ST3",0))*(1 - COALESCE(s."PDCST3",0)/100.0) + COALESCE(s."VAMST3",0), 2)), 0) AS total_amt
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOST3") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDST3") = TRIM(p."ITNPM1")
            WHERE {where_sql}
        '''),
        params,
    ).mappings().first()

    rows = db.execute(
        text(f'''
            SELECT COALESCE(TRIM(s."STSST3"), 'A') AS status,
                   s."YARST3" AS year_yy,
                   TRIM(s."CMPST3") AS company_code,
                   TRIM(s."BRNST3") AS branch_code,
                   TRIM(s."DCDST3") AS doc_code,
                   s."DNOST3" AS doc_no,
                   s."IDTST3" AS doc_date,
                   TRIM(COALESCE(s."DEPST3", '01')) AS dept_code,
                   TRIM(COALESCE(s."CNOST3", '')) AS customer_code,
                   COALESCE(TRIM(c."TNMCM1"), '') AS customer_name,
                   TRIM(COALESCE(s."PRDST3", '')) AS product_code,
                   COALESCE(TRIM(p."TN1PM1"), '') AS product_name,
                   COALESCE(s."SQ1ST3", 0) AS qty1,
                   COALESCE(s."UP1ST3", 0) AS price1,
                   COALESCE(s."PDCST3", 0) AS disc_pct,
                   COALESCE(s."VAMST3", 0) AS vat_amount,
                   COALESCE(TRIM(s."VATST3"), 'Y') AS vat_flag,
                   COALESCE(TRIM(s."VTEST3"), '2') AS vat_type,
                   COALESCE(TRIM(s."PRTST3"), 'N') AS printed_flag,
                   COALESCE(TRIM(am."FLGAM1"), '') AS ar_flag,
                   COALESCE(am."BALAM1", 0) AS ar_balance
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(s."CNOST3") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDST3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKAM1" am
                ON am."YARAM1" = s."YARST3" AND TRIM(am."CMPAM1") = TRIM(s."CMPST3")
               AND TRIM(am."BRNAM1") = TRIM(s."BRNST3") AND TRIM(am."DCDAM1") = TRIM(s."DCDST3")
               AND TRIM(am."DNOAM1") = CAST(s."DNOST3" AS TEXT) AND am."SEQAM1" = 0
            WHERE {where_sql}
            ORDER BY s."YARST3" DESC, s."IDTST3" DESC, s."DNOST3" DESC, s."SEQST3" ASC
            LIMIT :limit OFFSET :offset
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        net_amt = round(float(r["qty1"] or 0) * float(r["price1"] or 0) * (1.0 - float(r["disc_pct"] or 0) / 100.0), 2)
        vat_amt = float(r["vat_amount"] or 0)
        tot_amt = round(net_amt + vat_amt, 2)
        is_active = r["status"] == "A"
        is_paid = r["ar_flag"] == "P"
        items.append({
            **dict(r),
            "year_yy": int(r["year_yy"] or 0),
            "doc_no": int(r["doc_no"] or 0),
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]),
            "net_amount": net_amt,
            "vat_amount": vat_amt,
            "total_amount": tot_amt,
            "ar_balance": float(r["ar_balance"] or 0),
            "is_editable": is_active and not is_paid,
            "is_cancellable": is_active and not is_paid,
        })

    return {
        "items": items,
        "total": int(cnt["cnt"] or 0) if cnt else 0,
        "total_amount": round(float(cnt["total_amt"] or 0), 2) if cnt else 0.0,
        "page": page,
        "page_size": page_size,
    }


def get_kbm230_next_no(db: Session, company_code: str, branch_code: str, doc_code: str, doc_date: str) -> Dict[str, Any]:
    yymmdd = parse_date_to_yymmdd(doc_date) or today_yymmdd()
    yy = yymmdd // 10000
    mm = (yymmdd // 100) % 100
    return {"next_doc_no": preview_biknb1(db, yy, company_code, branch_code, doc_code, mm)}


def _customer_print_info(db: Session, cmp_c: str, brn_c: str, cno: str) -> Dict[str, str]:
    cno = cno.strip()
    if cno.startswith("1"):
        m = db.execute(
            text('''
                SELECT COALESCE(TRIM("PREMAS"),'') AS pre, COALESCE(TRIM("FNMMAS"),'') AS fnm,
                       COALESCE(TRIM("LNMMAS"),'') AS lnm,
                       COALESCE(TRIM("DA1MAS"),'') AS da1, COALESCE(TRIM("DA2MAS"),'') AS da2,
                       COALESCE(TRIM("DZPMAS"),'') AS dzp, COALESCE(TRIM("DTLMAS"),'') AS dtl,
                       COALESCE(TRIM("RA1MAS"),'') AS ra1, COALESCE(TRIM("RA2MAS"),'') AS ra2,
                       COALESCE(TRIM("RZPMAS"),'') AS rzp, COALESCE(TRIM("RTLMAS"),'') AS rtl
                FROM iszdta."BIKMAS"
                WHERE TRIM("CMPMAS")=:cmp AND "BRNMAS"=:brn AND TRIM("ETYMAS")='1' AND "EPNMAS"=:epn
                LIMIT 1
            '''),
            {"cmp": cmp_c, "brn": int(brn_c or 0), "epn": int(cno[1:]) if cno[1:].isdigit() else 0},
        ).mappings().first()
        if m:
            pre_name = ""
            if m["pre"]:
                pre_name = db.execute(
                    text('SELECT COALESCE(TRIM("TNMCDE"),\'\') FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'PE\' AND TRIM("CNOCDE")=:p LIMIT 1'),
                    {"p": m["pre"]},
                ).scalar() or ""
            return {
                "name": f"{pre_name}{m['fnm']} {m['lnm']}".strip(),
                "del_addr1": m["da1"],
                "del_addr2": f"{m['da2']} {m['dzp']}".strip(),
                "del_tel": f"โทร. {m['dtl']}" if m["dtl"] else "",
                "reg_addr1": m["ra1"],
                "reg_addr2": f"{m['ra2']} {m['rzp']}".strip(),
                "reg_tel": f"โทร. {m['rtl']}" if m["rtl"] else "",
            }
    c = db.execute(
        text('SELECT COALESCE(TRIM("TNMCM1"),\'\') AS n, COALESCE(TRIM("TA1CM1"),\'\') AS a1, COALESCE(TRIM("TA2CM1"),\'\') AS a2 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1")=:c LIMIT 1'),
        {"c": cno},
    ).mappings().first()
    if c:
        return {
            "name": c["n"],
            "del_addr1": c["a1"], "del_addr2": c["a2"], "del_tel": "",
            "reg_addr1": c["a1"], "reg_addr2": c["a2"], "reg_tel": "",
        }
    return {"name": cno, "del_addr1": "", "del_addr2": "", "del_tel": "", "reg_addr1": "", "reg_addr2": "", "reg_tel": ""}


def get_kbm230_detail(
    db: Session,
    year: int,
    company_code: str,
    branch_code: str,
    doc_code: str,
    doc_no: int,
) -> Dict[str, Any]:
    rows = db.execute(
        text('''
            SELECT s.*,
                   COALESCE(TRIM(p."TN1PM1"), '') AS product_name,
                   COALESCE(TRIM(p."UT1PM1"), 'คัน') AS unit_name,
                   COALESCE(TRIM(bn."TNMCDE"), TRIM(s."BRNST3")) AS branch_name,
                   COALESCE(TRIM(dp."TNMCDE"), TRIM(s."DEPST3")) AS dept_name,
                   COALESCE(TRIM(am."FLGAM1"), '') AS ar_flag,
                   COALESCE(am."BALAM1", 0) AS ar_balance
            FROM iszdta."BIKST3" s
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(s."PRDST3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" bn
                ON TRIM(bn."FMTCDE")='1' AND TRIM(bn."CIDCDE")='BN'
               AND TRIM(bn."CNOCDE") = TRIM(s."CMPST3") || TRIM(s."BRNST3")
            LEFT JOIN iszdta."BIKCDE" dp
                ON TRIM(dp."FMTCDE")='1' AND TRIM(dp."CIDCDE")='DP'
               AND TRIM(dp."CNOCDE") = TRIM(s."DEPST3")
            LEFT JOIN iszdta."BIKAM1" am
                ON am."YARAM1" = s."YARST3" AND TRIM(am."CMPAM1") = TRIM(s."CMPST3")
               AND TRIM(am."BRNAM1") = TRIM(s."BRNST3") AND TRIM(am."DCDAM1") = TRIM(s."DCDST3")
               AND TRIM(am."DNOAM1") = CAST(s."DNOST3" AS TEXT) AND am."SEQAM1" = 0
            WHERE s."YARST3"=:yar AND TRIM(s."CMPST3")=:cmp AND TRIM(s."BRNST3")=:brn
              AND TRIM(s."DCDST3")=:dcd AND s."DNOST3"=:dno
            ORDER BY s."SEQST3" ASC
        '''),
        {"yar": int(year) % 100, "cmp": company_code.strip(), "brn": branch_code.strip(), "dcd": doc_code.strip(), "dno": int(doc_no)},
    ).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารใบแจ้งหนี้/ใบส่งสินค้าที่ระบุ")

    h = dict(rows[0])
    cust = _customer_print_info(db, h["CMPST3"].strip(), h["BRNST3"].strip(), (h.get("CNOST3") or "").strip())
    items = []
    net_total = 0.0
    for r in rows:
        q1 = float(r.get("SQ1ST3") or 0)
        q2 = float(r.get("SQ2ST3") or 0)
        u1 = float(r.get("UP1ST3") or 0)
        u2 = float(r.get("UP2ST3") or 0)
        disc = float(r.get("PDCST3") or 0)
        line_net = round((q1 * u1 + q2 * u2) * (1.0 - disc / 100.0), 2)
        if (r.get("STSST3") or "A").strip() == "A":
            net_total += line_net
        items.append({
            "seq_no": int(r.get("SEQST3") or 1),
            "status": (r.get("STSST3") or "A").strip(),
            "product_code": (r.get("PRDST3") or "").strip(),
            "product_name": r.get("product_name") or "",
            "unit_name": r.get("unit_name") or "คัน",
            "color_code": (r.get("COLST3") or "").strip(),
            "qty1": q1,
            "qty2": q2,
            "unit_price1": u1,
            "unit_price2": u2,
            "disc_pct": disc,
            "net_amount": line_net,
        })

    vat_amt = float(h.get("VAMST3") or 0)
    grand_total = round(net_total + vat_amt, 2)

    gl_rows = db.execute(
        text('''
            SELECT "SEQGT1" AS seq_no, TRIM("PFXGT1") AS prefix,
                   (TRIM("AGPGT1")||TRIM("ASGGT1")||TRIM("ATPGT1")||TRIM("ARNGT1")) AS account_code,
                   COALESCE(TRIM(ac."TNMAC1"), '') AS account_name,
                   TRIM("DCRGT1") AS dcr, COALESCE("AMTGT1", 0) AS amount,
                   COALESCE(TRIM("NARGT1"), '') AS narration,
                   COALESCE(TRIM("STSGT1"), 'A') AS status
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" ac
                ON TRIM(ac."CMPAC1")=TRIM(g."CMPGT1")
               AND (TRIM(ac."AGPAC1")||TRIM(ac."ASGAC1")||TRIM(ac."ATPAC1")||TRIM(ac."ARNAC1")) = (TRIM(g."AGPGT1")||TRIM(g."ASGGT1")||TRIM(g."ATPGT1")||TRIM(g."ARNGT1"))
            WHERE g."YARGT1"=:yar AND TRIM(g."CMPGT1")=:cmp AND TRIM(g."BRNGT1")=:brn
              AND TRIM(g."DCDGT1")='406' AND g."DNOGT1"=:dno
            ORDER BY g."SEQGT1" ASC
        '''),
        {"yar": int(year) % 100, "cmp": company_code.strip(), "brn": branch_code.strip(), "dno": int(doc_no)},
    ).mappings().fetchall()

    is_active = (h.get("STSST3") or "A").strip() == "A"
    is_paid = (h.get("ar_flag") or "").strip() == "P"
    return {
        "year_yy": int(h["YARST3"]),
        "company_code": h["CMPST3"].strip(),
        "branch_code": h["BRNST3"].strip(),
        "branch_name": h["branch_name"],
        "doc_code": h["DCDST3"].strip(),
        "doc_no": int(h["DNOST3"]),
        "doc_date": int(h.get("IDTST3") or 0),
        "doc_date_dmy": yymmdd_to_dmy(h.get("IDTST3")),
        "ship_date": int(h.get("SDTST3") or 0),
        "ship_date_dmy": yymmdd_to_dmy(h.get("SDTST3")),
        "dept_code": (h.get("DEPST3") or "01").strip(),
        "dept_name": h["dept_name"],
        "customer_code": (h.get("CNOST3") or "").strip(),
        "customer": cust,
        "status": (h.get("STSST3") or "A").strip(),
        "payment_type": (h.get("ISUST3") or "S").strip(),
        "credit_days": int(h.get("CRTST3") or 30),
        "salesman_code": (h.get("STOST3") or "").strip(),
        "serial_no": (h.get("SERST3") or "").strip(),
        "ship_per": (h.get("SPRST3") or "L").strip(),
        "route_code": (h.get("SHPST3") or "").strip(),
        "warehouse_code": (h.get("FWHST3") or "W00").strip(),
        "vat_flag": (h.get("VATST3") or "Y").strip(),
        "vat_type": (h.get("VTEST3") or "2").strip(),
        "currency": (h.get("CYTST3") or "BHT").strip(),
        "rate": float(h.get("CYRST3") or 1.0),
        "remark1": (h.get("S01ST3") or "").strip(),
        "remark2": (h.get("S02ST3") or "").strip(),
        "remark3": (h.get("S03ST3") or "").strip(),
        "printed_flag": (h.get("PRTST3") or "N").strip(),
        "items": items,
        "net_amount": round(net_total, 2),
        "vat_amount": round(vat_amt, 2),
        "total_amount": grand_total,
        "total_baht_text": amount_to_thai_baht(grand_total),
        "ar_flag": h.get("ar_flag") or "",
        "ar_balance": float(h.get("ar_balance") or 0),
        "is_editable": is_active and not is_paid,
        "is_cancellable": is_active and not is_paid,
        "gl_entries": [{**dict(g), "amount": float(g["amount"] or 0)} for g in gl_rows],
    }


def _resolve_gskcm3_acc(db: Session, cmp_c: str, cno: str, prd: str) -> str:
    row = db.execute(
        text('''
            SELECT TRIM("ACCCM3") AS acc
            FROM iszdta."GSKCM3"
            WHERE TRIM("CMPCM3")=:cmp AND :cno >= TRIM("FVNCM3") AND :cno <= TRIM("TVNCM3")
              AND :prd >= TRIM("FTNCM3") AND :prd <= TRIM("TTNCM3")
            ORDER BY "LVLCM3" DESC
            LIMIT 1
        '''),
        {"cmp": cmp_c, "cno": cno.strip(), "prd": prd.strip()},
    ).mappings().first()
    return (row["acc"] if row and row["acc"] else "051630").strip()


def _resolve_gskpm5_acc(db: Session, cmp_c: str, cno: str, prd: str, vtest: str) -> str:
    row = db.execute(
        text('''
            SELECT COALESCE(TRIM("ACCPM5"), '') AS acc1, COALESCE(TRIM("ACNPM5"), '') AS acc2
            FROM iszdta."GSKPM5"
            WHERE TRIM("CMPPM5")=:cmp AND :cno >= TRIM("FVNPM5") AND :cno <= TRIM("TVNPM5")
              AND :prd >= TRIM("FTNPM5") AND :prd <= TRIM("TTNPM5")
            ORDER BY "LVLPM5" DESC
            LIMIT 1
        '''),
        {"cmp": cmp_c, "cno": cno.strip(), "prd": prd.strip()},
    ).mappings().first()
    if row:
        chosen = row["acc1"] if vtest == "1" else (row["acc2"] or row["acc1"])
        if chosen:
            return chosen.strip()
    return "860330"


def _reverse_kbm230_records(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dcd: str,
    dno: int,
    hard_delete: bool,
) -> None:
    """DELORD (hard_delete=True for F5 edit) vs CHKORD (hard_delete=False for F4 cancel)."""
    old_rows = db.execute(
        text('''
            SELECT s."CNOST3", s."DEPST3", s."PRDST3", s."COLST3", s."SERST3", s."FWHST3",
                   COALESCE(s."SQ1ST3",0) AS sq1, COALESCE(s."SQ2ST3",0) AS sq2,
                   COALESCE(s."UC1ST3",0) AS uc1, COALESCE(s."UC2ST3",0) AS uc2,
                   COALESCE(s."UP1ST3",0) AS up1, COALESCE(s."UP2ST3",0) AS up2,
                   COALESCE(s."PDCST3",0) AS pdc, COALESCE(s."CYRST3",1) AS cyr,
                   COALESCE(s."STSST3",'A') AS sts, COALESCE(s."STKST3",'N') AS stk
            FROM iszdta."BIKST3" s
            WHERE s."YARST3"=:yar AND TRIM(s."CMPST3")=:cmp AND TRIM(s."BRNST3")=:brn
              AND TRIM(s."DCDST3")=:dcd AND s."DNOST3"=:dno
        '''),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno},
    ).mappings().fetchall()
    if not old_rows:
        return

    cno = (old_rows[0]["CNOST3"] or "").strip()
    dep = (old_rows[0]["DEPST3"] or "01").strip()
    tot_net = 0.0
    for r in old_rows:
        if (r["sts"] or "A").strip() == "A":
            tot_net += round((float(r["sq1"]) * float(r["up1"]) + float(r["sq2"]) * float(r["up2"])) * (1.0 - float(r["pdc"]) / 100.0) * float(r["cyr"]), 2)
            if (r["stk"] or "N").strip() == "Y":
                db.execute(
                    text('''
                        UPDATE iszdta."BIKIM1"
                        SET "QT1IM1" = COALESCE("QT1IM1",0) + :q1,
                            "QT2IM1" = COALESCE("QT2IM1",0) + :q2,
                            "CT1IM1" = COALESCE("CT1IM1",0) + :c1,
                            "CT2IM1" = COALESCE("CT2IM1",0) + :c2
                        WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:prd
                          AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:ser AND TRIM("WHSIM1")=:whs
                    '''),
                    {
                        "q1": r["sq1"], "q2": r["sq2"], "c1": r["uc1"], "c2": r["uc2"],
                        "cmp": cmp_c, "prd": (r["PRDST3"] or "").strip(),
                        "col": (r["COLST3"] or "").strip(), "ser": (r["SERST3"] or "").strip(),
                        "whs": (r["FWHST3"] or "").strip(),
                    },
                )

    db.execute(
        text('UPDATE iszdta."BIKAM3" SET "MINAM3" = GREATEST(COALESCE("MINAM3",0) - :tot, 0) WHERE TRIM("CNOAM3")=:cno AND TRIM("ACCAM3")=:acc'),
        {"tot": tot_net, "cno": cno, "acc": f"{cmp_c}{dep}"},
    )

    k = {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "dno_str": str(dno)}
    if hard_delete:
        db.execute(text('DELETE FROM iszdta."BIKST3" WHERE "YARST3"=:yar AND TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND TRIM("DCDST3")=:dcd AND "DNOST3"=:dno'), k)
        db.execute(text('DELETE FROM iszdta."BIKAM1" WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno_str AND "SEQAM1"=0'), k)
        db.execute(text('DELETE FROM iszdta."BIKSV1" WHERE "YARSV1"=:yar AND TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND TRIM("RDCSV1")=:dcd AND "RDNSV1"=:dno'), k)
        db.execute(text('DELETE FROM iszdta."BIKIM2" WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd AND "DNOIM2"=:dno'), k)
        db.execute(text('DELETE FROM iszdta."BIKIT1" WHERE TRIM("CMPIT1")=:cmp AND TRIM("BRNIT1")=:brn AND TRIM("DCDIT1")=:dcd AND "DNOIT1"=:dno'), k)
        db.execute(text('DELETE FROM iszdta."GSKGT1" WHERE "YARGT1"=:yar AND TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn AND TRIM("DCDGT1")=\'406\' AND "DNOGT1"=:dno'), k)
        db.execute(text('DELETE FROM iszdta."GSKGMM" WHERE "YARGMM"=:yar AND TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn AND TRIM("DCDGMM")=\'406\' AND "DNOGMM"=:dno'), k)
    else:
        db.execute(text('UPDATE iszdta."BIKST3" SET "STSST3"=\'I\' WHERE "YARST3"=:yar AND TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND TRIM("DCDST3")=:dcd AND "DNOST3"=:dno'), k)
        db.execute(text('UPDATE iszdta."BIKST4" SET "STSST4"=\'I\' WHERE "YARST4"=:yar AND TRIM("CMPST4")=:cmp AND TRIM("BRNST4")=:brn AND TRIM("DCDST4")=:dcd AND "DNOST4"=:dno'), k)
        db.execute(text('UPDATE iszdta."BIKAM1" SET "STSAM1"=\'I\' WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno_str AND "SEQAM1"=0'), k)
        db.execute(text('UPDATE iszdta."BIKSV1" SET "STSSV1"=\'I\' WHERE "YARSV1"=:yar AND TRIM("CMPSV1")=:cmp AND TRIM("BRNSV1")=:brn AND TRIM("RDCSV1")=:dcd AND "RDNSV1"=:dno'), k)
        db.execute(text('UPDATE iszdta."BIKIM2" SET "STSIM2"=\'I\' WHERE TRIM("CMPIM2")=:cmp AND TRIM("BRNIM2")=:brn AND TRIM("DCDIM2")=:dcd AND "DNOIM2"=:dno'), k)
        db.execute(text('UPDATE iszdta."BIKIT1" SET "STSIT1"=\'I\' WHERE TRIM("CMPIT1")=:cmp AND TRIM("BRNIT1")=:brn AND TRIM("DCDIT1")=:dcd AND "DNOIT1"=:dno'), k)
        db.execute(text('UPDATE iszdta."GSKGT1" SET "STSGT1"=\'I\' WHERE "YARGT1"=:yar AND TRIM("CMPGT1")=:cmp AND TRIM("BRNGT1")=:brn AND TRIM("DCDGT1")=\'406\' AND "DNOGT1"=:dno'), k)
        db.execute(text('UPDATE iszdta."GSKGMM" SET "STSGMM"=\'I\' WHERE "YARGMM"=:yar AND TRIM("CMPGMM")=:cmp AND TRIM("BRNGMM")=:brn AND TRIM("DCDGMM")=\'406\' AND "DNOGMM"=:dno'), k)


def save_kbm230(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn_c = str(payload.get("branch_code") or "00").strip()
    dep_c = str(payload.get("dept_code") or "01").strip()
    dcd = str(payload.get("doc_code") or "112").strip()
    cno = str(payload.get("customer_code") or "").strip()
    doc_date = parse_date_to_yymmdd(payload.get("doc_date")) or today_yymmdd()
    ship_date = parse_date_to_yymmdd(payload.get("ship_date")) or doc_date
    yar = doc_date // 10000
    prd = (doc_date // 100) % 100

    if dcd not in ("111", "112"):
        raise HTTPException(status_code=400, detail="ประเภทเอกสารต้องเป็น 111 (เงินสด) หรือ 112 (เงินเชื่อ) เท่านั้น")
    check_kickback_lock_date(db, doc_date)
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    cust_ok = db.execute(text('SELECT 1 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1")=:c LIMIT 1'), {"c": cno}).scalar()
    if not cust_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกค้า '{cno}' ในระบบ")

    items = payload.get("items") or []
    if len(items) != 1:
        raise HTTPException(status_code=400, detail="เอกสารใบแจ้งหนี้เงินจ่ายคืนกำหนดให้มีรายการสินค้าได้ 1 รายการต่อใบ")

    it = items[0]
    prd_code = str(it.get("product_code") or "").strip()
    if not prd_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสินค้า")
    pm1 = db.execute(
        text('SELECT COALESCE(TRIM("TN1PM1"),\'\') AS tn1, COALESCE(TRIM("TN2PM1"),\'\') AS tn2, COALESCE("CVTPM1",1) AS cvt, COALESCE(TRIM("STKPM1"),\'N\') AS stk, COALESCE(TRIM("LOTPM1"),\'N\') AS lot FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1")=:p LIMIT 1'),
        {"p": prd_code},
    ).mappings().first()
    if not pm1:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสินค้า '{prd_code}' ในระบบ")

    sq1 = float(it.get("qty1") or 0)
    sq2 = float(it.get("qty2") or 0)
    up1 = float(it.get("unit_price1") or 0)
    up2 = float(it.get("unit_price2") or 0)
    disc = float(it.get("disc_pct") or 0)
    if sq1 <= 0 and sq2 <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนสินค้ามากกว่า 0")
    if up1 <= 0 and up2 <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุราคาต่อหน่วยมากกว่า 0")

    fwh = str(payload.get("warehouse_code") or ("W01" if brn_c == "01" else "W00")).strip()
    col = str(it.get("color_code") or "").strip()
    ser = str(payload.get("serial_no") or "").strip()
    vat_flag = str(payload.get("vat_flag") or "Y").strip().upper()
    vat_type = str(payload.get("vat_type") or "2").strip()
    cyr = float(payload.get("rate") or 1.0) or 1.0
    crt = int(payload.get("credit_days") or 30) or 30
    pty = str(payload.get("payment_type") or "S").strip()
    spr = str(payload.get("ship_per") or "L").strip()

    net_amt = round((sq1 * up1 + sq2 * up2) * (1.0 - disc / 100.0), 2)
    if vat_flag == "Y":
        vat_amt = float(payload.get("vat_amount")) if payload.get("vat_amount") is not None else round(net_amt * 0.07, 2)
    else:
        vat_amt = 0.0
    tot_amt = round(net_amt + vat_amt, 2)

    is_edit = bool(payload.get("is_edit"))
    doc_no = int(payload.get("doc_no") or 0)
    if is_edit and doc_no > 0:
        ar_chk = db.execute(
            text('SELECT COALESCE(TRIM("FLGAM1"),\'\') FROM iszdta."BIKAM1" WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0 LIMIT 1'),
            {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": str(doc_no)},
        ).scalar()
        if ar_chk == "P":
            raise HTTPException(status_code=400, detail="เอกสารนี้ถูกรับชำระเงินแล้ว ไม่สามารถแก้ไขได้")
        _reverse_kbm230_records(db, yar, cmp_c, brn_c, dcd, doc_no, hard_delete=True)
    else:
        doc_no = allocate_biknb1(db, yar, cmp_c, brn_c, dcd, prd)

    # Check stock if STKPM1 == 'Y'
    if pm1["stk"] == "Y":
        im1 = db.execute(
            text('SELECT COALESCE("QT1IM1",0) AS q1, COALESCE("CT1IM1",0) AS c1 FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:prd AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:ser AND TRIM("WHSIM1")=:whs LIMIT 1'),
            {"cmp": cmp_c, "prd": prd_code, "col": col, "ser": ser, "whs": fwh},
        ).mappings().first()
        if not im1 or float(im1["q1"]) < sq1:
            raise HTTPException(status_code=400, detail="สินค้าคงเหลือในคลังไม่เพียงพอสำหรับตัดสต็อก")
        avg_cost = round(float(im1["c1"]) / float(im1["q1"]), 2) if float(im1["q1"]) > 0 else 0.0
        deduct_c1 = round(avg_cost * sq1, 2)
        db.execute(
            text('UPDATE iszdta."BIKIM1" SET "QT1IM1"=COALESCE("QT1IM1",0)-:q1, "CT1IM1"=COALESCE("CT1IM1",0)-:c1 WHERE TRIM("CMPIM1")=:cmp AND TRIM("ITNIM1")=:prd AND TRIM("COLIM1")=:col AND TRIM("SERIM1")=:ser AND TRIM("WHSIM1")=:whs'),
            {"q1": sq1, "c1": deduct_c1, "cmp": cmp_c, "prd": prd_code, "col": col, "ser": ser, "whs": fwh},
        )
        db.execute(
            text('INSERT INTO iszdta."BIKIM2" ("STSIM2","CMPIM2","BRNIM2","ITNIM2","COLIM2","SERIM2","IDTIM2","MOVIM2","DCDIM2","DNOIM2","SEQIM2","DEPIM2","FWHIM2","QT1IM2","CT1IM2","AT1IM2","UC1IM2","UP1IM2","CNOIM2","FURIM2") VALUES (\'A\',:cmp,:brn,:prd,:col,:ser,:idt,\'21\',:dcd,:dno,1,:dep,:whs,:q1,:c1,:at1,:uc1,:up1,:cno,\'1\')'),
            {"cmp": cmp_c, "brn": brn_c, "prd": prd_code, "col": col, "ser": ser, "idt": doc_date, "dcd": dcd, "dno": doc_no, "dep": dep_c, "whs": fwh, "q1": sq1, "c1": deduct_c1, "at1": net_amt, "uc1": avg_cost, "up1": up1, "cno": cno},
        )
        db.execute(
            text('INSERT INTO iszdta."BIKIT1" ("STSIT1","CMPIT1","BRNIT1","DCDIT1","DNOIT1","SEQIT1","RCDIT1","RNOIT1","RSQIT1","IDTIT1","DEPIT1","ITNIT1","COLIT1","SERIT1","MOVIT1","FWHIT1","STKIT1","QT1IT1","CYTIT1","CYRIT1","CT1IT1","AT1IT1","UC1IT1","UP1IT1","CNOIT1","VATIT1","VAMIT1","VPCIT1","FURIT1") VALUES (\'A\',:cmp,:brn,:dcd,:dno,1,:dcd,:dno,1,:idt,:dep,:prd,:col,:ser,\'21\',:whs,\'Y\',:q1,\'BHT\',1,:c1,:at1,:uc1,:up1,:cno,:vat,:vam,:vpc,\'1\')'),
            {"cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": doc_no, "idt": doc_date, "dep": dep_c, "prd": prd_code, "col": col, "ser": ser, "whs": fwh, "q1": sq1, "c1": deduct_c1, "at1": net_amt, "uc1": avg_cost, "up1": up1, "cno": cno, "vat": vat_flag, "vam": vat_amt, "vpc": 7.0 if vat_flag == "Y" else 0.0},
        )

    # Write BIKST3
    db.execute(
        text('''
            INSERT INTO iszdta."BIKST3" (
                "STSST3","YARST3","CMPST3","BRNST3","DCDST3","DNOST3","SEQST3","IDTST3",
                "RCDST3","RNOST3","RSQST3","RDTST3","DEPST3","CNOST3","CDTST3","SPRST3",
                "SHPST3","STOST3","CRTST3","CYTST3","CYRST3","ISUST3","RFNST3","VATST3",
                "VTEST3","VPCST3","VAMST3","S01ST3","S02ST3","S03ST3","PRDST3","COLST3",
                "SERST3","SQ1ST3","SQ2ST3","BQ1ST3","BQ2ST3","UP1ST3","UP2ST3","PDCST3",
                "SASST3","STKST3","FURST3","PRTST3","MOVST3","FWHST3","CNVST3"
            ) VALUES (
                'A',:yar,:cmp,:brn,:dcd,:dno,1,:idt,
                :dcd,:dno,1,:idt,:dep,:cno,:cdt,:spr,
                :shp,:sto,:crt,'BHT',:cyr,:isu,:dno,:vat,
                :vte,:vpc,:vam,:s1,:s2,:s3,:prd,:col,
                :ser,:sq1,:sq2,:sq1,:sq2,:up1,:up2,:pdc,
                'B',:stk,'1','N','21',:fwh,'N'
            )
        '''),
        {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": doc_no, "idt": doc_date,
            "dep": dep_c, "cno": cno, "cdt": crt, "spr": spr,
            "shp": str(payload.get("route_code") or "").strip()[:4],
            "sto": str(payload.get("salesman_code") or "").strip()[:5],
            "crt": crt, "cyr": cyr, "isu": pty, "vat": vat_flag, "vte": vat_type,
            "vpc": 7.0 if vat_flag == "Y" else 0.0, "vam": vat_amt,
            "s1": str(payload.get("remark1") or "").strip()[:30],
            "s2": str(payload.get("remark2") or "").strip()[:30],
            "s3": str(payload.get("remark3") or "").strip()[:30],
            "prd": prd_code, "col": col, "ser": ser, "sq1": sq1, "sq2": sq2,
            "up1": up1, "up2": up2, "pdc": disc, "stk": pm1["stk"], "fwh": fwh,
        },
    )

    # Write BIKAM1
    due_dt = calc_due_date_yymmdd(doc_date, crt)
    tot_baht = round(tot_amt * cyr, 2)
    db.execute(
        text('''
            INSERT INTO iszdta."BIKAM1" (
                "STSAM1","YARAM1","CNOAM1","CMPAM1","IDTAM1","DCDAM1","DNOAM1","SEQAM1",
                "BRNAM1","DEPAM1","PRTAM1","PRCAM1","ATPAM1","CYTAM1","CYRAM1",
                "ACYAM1","BCYAM1","AMTAM1","BALAM1","SDTAM1","CRTAM1","CPDAM1",
                "FLGAM1","ORDAM1","DDTAM1","ITPAM1","SERAM1"
            ) VALUES (
                'A',:yar,:cno,:cmp,:idt,:dcd,:dno_str,0,
                :brn,:dep,'Y','U','D','BHT',:cyr,
                :tot,:tot,:tot_b,:tot_b,:sdt,:crt,:idt,
                'Y',:dno,:ddt,:vte,:prd
            )
        '''),
        {
            "yar": yar, "cno": cno, "cmp": cmp_c, "idt": doc_date, "dcd": dcd, "dno_str": str(doc_no),
            "brn": brn_c, "dep": dep_c, "cyr": cyr, "tot": tot_amt, "tot_b": tot_baht,
            "sdt": ship_date, "crt": crt, "dno": doc_no, "ddt": due_dt, "vte": vat_type, "prd": prd_code[:20],
        },
    )

    # Update BIKAM3.MINAM3
    db.execute(
        text('UPDATE iszdta."BIKAM3" SET "MINAM3" = COALESCE("MINAM3",0) + :net WHERE TRIM("CNOAM3")=:cno AND TRIM("ACCAM3")=:acc'),
        {"net": round(net_amt * cyr, 2), "cno": cno, "acc": f"{cmp_c}{dep_c}"},
    )

    # Write GL '406' to GSKGT1 & GSKGMM
    ar_acc = _resolve_gskcm3_acc(db, cmp_c, cno, prd_code)
    rev_acc = _resolve_gskpm5_acc(db, cmp_c, cno, prd_code, vat_type)
    nar = f"{pm1['tn1']} {pm1['tn2']} งวด-{ENG_MONTHS_SHORT[prd]}/{str(yar).zfill(2)}".strip()[:60]
    pfx = f"{brn_c}{dep_c}  "
    udt = today_yymmdd()
    tim = int(datetime.now().strftime("%H%M%S"))

    gl_lines = [
        {"seq": 1, "acc": ar_acc, "dcr": "D", "amt": tot_baht if vat_flag == "Y" else round(net_amt * cyr, 2), "vat": "N", "lnk": "N"},
        {"seq": 2, "acc": rev_acc, "dcr": "C", "amt": round(net_amt * cyr, 2), "vat": "N", "lnk": "N"},
    ]
    if vat_flag == "Y" and vat_amt != 0:
        vat_acc = "542000" if vat_type == "1" else "592000"
        gl_lines.append({"seq": 3, "acc": vat_acc, "dcr": "C", "amt": round(vat_amt * cyr, 2), "vat": "Y", "lnk": "2"})

    for ln in gl_lines:
        agp, asg, atp, arn = split_gl_acc(ln["acc"])
        gp = {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "prd": prd, "dcd": "406", "dno": doc_no,
            "seq": ln["seq"], "ddt": doc_date, "nar": nar, "rvc": cno[:7], "rcd": "112",
            "rno": str(doc_no), "rsq": ln["seq"], "rdt": doc_date, "pfx": pfx,
            "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": ln["dcr"],
            "amt": ln["amt"], "vat": ln["vat"], "lnk": ln["lnk"], "udt": udt, "tim": tim,
        }
        db.execute(
            text('INSERT INTO iszdta."GSKGT1" ("STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1","BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1","PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1","CHQGT1","BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1") VALUES (\'A\',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,0,:ddt,:nar,:rvc,:rcd,:rno,:rsq,:rdt,:pfx,:agp,:asg,:atp,:arn,:dcr,:amt,\'\',0,:vat,:lnk,\'WEB\',:udt,:tim)'),
            gp,
        )
        db.execute(
            text('INSERT INTO iszdta."GSKGMM" ("STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM","BATGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DDTGMM","PFXGMM","DCRGMM","AMTGMM","CHQGMM","BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM") VALUES (\'A\',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,0,:nar,:rvc,:rcd,:rno,:rsq,:rdt,:agp,:asg,:atp,:arn,:ddt,:pfx,:dcr,:amt,\'\',0,:vat,:lnk,\'WEB\',:udt,:tim)'),
            gp,
        )

    db.commit()
    return {"success": True, "doc_no": doc_no, "year_yy": yar, "doc_code": dcd, "message": f"บันทึกใบแจ้งหนี้เลขที่ {doc_no} เรียบร้อยแล้ว"}


def cancel_kbm230(db: Session, year: int, company_code: str, branch_code: str, doc_code: str, doc_no: int) -> Dict[str, Any]:
    yar = int(year) % 100
    ar_chk = db.execute(
        text('SELECT COALESCE(TRIM("FLGAM1"),\'\') FROM iszdta."BIKAM1" WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")=:brn AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0 LIMIT 1'),
        {"yar": yar, "cmp": company_code.strip(), "brn": branch_code.strip(), "dcd": doc_code.strip(), "dno": str(doc_no)},
    ).scalar()
    if ar_chk == "P":
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกรับชำระเงินแล้ว ไม่สามารถยกเลิกได้")
    _reverse_kbm230_records(db, yar, company_code.strip(), branch_code.strip(), doc_code.strip(), int(doc_no), hard_delete=False)
    db.commit()
    return {"success": True, "message": f"ยกเลิกใบแจ้งหนี้เลขที่ {doc_no} เรียบร้อยแล้ว"}


def mark_kbm230_printed(db: Session, year: int, company_code: str, branch_code: str, doc_code: str, doc_no: int) -> Dict[str, Any]:
    db.execute(
        text('UPDATE iszdta."BIKST3" SET "PRTST3"=\'Y\' WHERE "YARST3"=:yar AND TRIM("CMPST3")=:cmp AND TRIM("BRNST3")=:brn AND TRIM("DCDST3")=:dcd AND "DNOST3"=:dno'),
        {"yar": int(year) % 100, "cmp": company_code.strip(), "brn": branch_code.strip(), "dcd": doc_code.strip(), "dno": int(doc_no)},
    )
    db.commit()
    return {"success": True}
