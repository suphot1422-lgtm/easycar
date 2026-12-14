"""
KBP120-KBP124 Service — ประมวลผลระบบเงินจ่ายคืนเข้าระบบตั้งลูกหนี้ & ระบบบัญชี (Menu 4).
Implements the 5-step AS/400 batch pipeline:
  1. KBP122: Enrich DEPKB3 from BIKOM5 and normalize VNOKB3='30001'
  2. KBP120: Non-CAM (RKB, CKB, CVP, BKB, COM) -> BIKAM1 + GSKGT1/GSKGMM ('407')
  3. KBP121: CAM -> BIKAM1 ('119') + GSKGT1/GSKGMM ('407') via BIKCDE('CA')
  4. KBP123/124: Split Credit lines by DEPKB3 (PFX=BRN+DEP) & keep vouchers balanced
"""
from collections import defaultdict
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import (
    ENG_MONTHS_SHORT,
    KB_BY_CODE,
    KB_BY_DCD_KB3,
    next_gl_voucher_no,
    parse_date_to_yymmdd,
    split_gl_acc,
    today_yymmdd,
    yymmdd_to_dmy,
)


def _fetch_pending_kb3(
    db: Session,
    company_code: str,
    branch_code: Optional[str],
    kb_yy: int,
    kb_mm: int,
    sel_type: Optional[str],
) -> List[Dict[str, Any]]:
    conds = [
        'TRIM(k."CMPKB3") = :cmp',
        'k."YARKB3" = :yar',
        'k."PRDKB3" = :prd',
        'COALESCE(TRIM(k."APPKB3"), \'N\') = \'N\'',
    ]
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "yar": int(kb_yy) % 100,
        "prd": int(kb_mm),
    }
    if branch_code and branch_code.strip():
        conds.append('TRIM(k."BRNKB3") = :brn')
        params["brn"] = branch_code.strip()
    if sel_type and sel_type.strip() in KB_BY_CODE and KB_BY_CODE[sel_type.strip()]["dcd_kb3"]:
        conds.append('TRIM(k."DCDKB3") = :dcd')
        params["dcd"] = KB_BY_CODE[sel_type.strip()]["dcd_kb3"]

    rows = db.execute(
        text(f'''
            SELECT TRIM(k."CMPKB3") AS cmp,
                   TRIM(k."BRNKB3") AS brn,
                   k."YARKB3" AS yar,
                   k."PRDKB3" AS prd,
                   TRIM(k."DCDKB3") AS dcd,
                   TRIM(k."LCKB3") AS lc_no,
                   k."SEQKB3" AS seq_no,
                   k."ODTKB3" AS odt,
                   k."RDTKB3" AS rdt,
                   TRIM(COALESCE(k."DEPKB3", '01')) AS dep_kb3,
                   TRIM(COALESCE(m5."DEPOM5", '')) AS dep_om5,
                   TRIM(COALESCE(k."VNOKB3", '30001')) AS vno,
                   TRIM(COALESCE(k."SERKB3", '')) AS ser,
                   COALESCE(k."AMTKB3", 0) AS amt
            FROM iszdta."BIKKB3" k
            LEFT JOIN LATERAL (
                SELECT "DEPOM5" FROM iszdta."BIKOM5" o
                WHERE TRIM(o."CMPOM5") = TRIM(k."CMPKB3")
                  AND TRIM(o."SEROM5") = TRIM(k."SERKB3")
                  AND TRIM(COALESCE(k."SERKB3", '')) <> ''
                ORDER BY o."YAROM5" DESC, o."ODTOM5" DESC
                LIMIT 1
            ) m5 ON TRUE
            WHERE {" AND ".join(conds)}
            ORDER BY TRIM(k."CMPKB3"), TRIM(k."BRNKB3"), TRIM(k."DCDKB3"), TRIM(k."LCKB3"), k."SEQKB3"
        '''),
        params,
    ).mappings().fetchall()
    return [dict(r) for r in rows]


def _cam_accounts(db: Session, vno: str) -> Tuple[str, str]:
    row = db.execute(
        text('''
            SELECT COALESCE("VA1CDE", 0) AS va1, COALESCE("VA2CDE", 0) AS va2
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE")='1' AND TRIM("CIDCDE")='CA' AND TRIM("CNOCDE")=:vno
            LIMIT 1
        '''),
        {"vno": vno.strip()},
    ).mappings().first()
    if row and int(row["va1"] or 0) > 0 and float(row["va2"] or 0) > 0:
        ac1 = str(int(row["va1"])).zfill(6) + " "
        ac2 = str(int(round(float(row["va2"]) * 10000))).zfill(6) + " "
        return ac1, ac2
    return "051630 ", "860330 "


def _build_plan(
    db: Session,
    rows: List[Dict[str, Any]],
    as_date_yymmdd: int,
    kb_mm: int,
    kb_yy: int,
) -> Dict[str, Any]:
    edate = as_date_yymmdd
    dte3 = (edate // 100) % 100
    dte4 = edate // 10000
    sdaten = f"{str(kb_mm).zfill(2)}/{str(kb_yy).zfill(2)}"
    sdatec = f"{ENG_MONTHS_SHORT[kb_mm]}/{str(kb_yy).zfill(2)}"

    ar_groups: Dict[Tuple[str, str, str], Dict[str, Any]] = {}
    gl_groups: Dict[Tuple[str, str, str], List[Dict[str, Any]]] = defaultdict(list)

    for r in rows:
        dcd = r["dcd"]
        info = KB_BY_DCD_KB3.get(dcd)
        if not info:
            continue
        dep = (r["dep_om5"] or r["dep_kb3"] or "01").strip()[:2] or "01"
        amt = float(r["amt"] or 0)
        lcwrk = f"{info['doc_prefix']} {sdaten}"[:14]
        ar_key = (r["cmp"], info["dcd_ar"], lcwrk)
        if ar_key not in ar_groups:
            ar_groups[ar_key] = {
                "year_yy": dte4, "cmp": r["cmp"], "brn": "00", "dcd_ar": info["dcd_ar"],
                "dno_ar": lcwrk, "cno": "2300010", "amount": 0.0,
                "last_ser": r["ser"], "last_odt": int(r["odt"] or edate),
                "last_rdt": int(r["rdt"] or 0), "vno": "30001",
            }
        ar_groups[ar_key]["amount"] = round(ar_groups[ar_key]["amount"] + amt, 2)
        ar_groups[ar_key]["last_ser"] = r["ser"]
        ar_groups[ar_key]["last_odt"] = int(r["odt"] or edate)
        if dcd == "CAM":
            ar_groups[ar_key]["last_rdt"] = max(ar_groups[ar_key]["last_rdt"], int(r["rdt"] or r["odt"] or 0))

        gl_groups[(r["cmp"], r["brn"], dcd)].append({**r, "eff_dep": dep, "eff_amt": amt})

    gl_vouchers: List[Dict[str, Any]] = []
    # Track simulated voucher numbers per (cmp, brn)
    next_dno_cache: Dict[Tuple[str, str], int] = {}

    for (cmp_c, brn_c, dcd), grp_rows in sorted(gl_groups.items()):
        info = KB_BY_DCD_KB3[dcd]
        if (cmp_c, brn_c) not in next_dno_cache:
            next_dno_cache[(cmp_c, brn_c)] = next_gl_voucher_no(db, dte4, cmp_c, brn_c, dte3, "407")
        else:
            next_dno_cache[(cmp_c, brn_c)] += 1
        dno = next_dno_cache[(cmp_c, brn_c)]

        total_amt = round(sum(x["eff_amt"] for x in grp_rows), 2)
        if total_amt == 0:
            continue
        dept_sums: Dict[str, float] = defaultdict(float)
        for x in grp_rows:
            dept_sums[x["eff_dep"]] = round(dept_sums[x["eff_dep"]] + x["eff_amt"], 2)

        if dcd == "CAM":
            ac_dr, ac_cr = _cam_accounts(db, "30001")
            max_dt = max(int(x["rdt"] or x["odt"] or edate) for x in grp_rows)
            dd = max_dt % 100
            bucket = "01-10" if dd <= 10 else ("11-20" if dd <= 20 else "21-30")
            nar = f"Setup A/R - Campaign Gift Voucher 300 ({bucket} {sdatec})"[:60]
        else:
            ac_dr, ac_cr = info["ar_acc"], info["rev_acc"]
            nar = f"Setup A/R - {info['doc_prefix']} ( {sdatec} )"[:60]

        lines: List[Dict[str, Any]] = []
        seq = 1
        if dcd == "COM":
            gross = round(total_amt * 1.07, 2)
            vat_amt = round(gross - total_amt, 2)
            dr_amt = gross
        else:
            vat_amt = 0.0
            dr_amt = total_amt

        first_dep = sorted(dept_sums.keys())[0]
        last_row = grp_rows[-1]
        lines.append({
            "seq": seq, "dcr": "D", "acc": ac_dr.strip(),
            "pfx": f"{brn_c}{first_dep}  ", "amt": dr_amt, "nar": nar,
            "rno": last_row["lc_no"], "rdt": int(last_row["odt"] or edate),
        })
        seq += 1
        for dep_c, dep_amt in sorted(dept_sums.items()):
            if dep_amt == 0:
                continue
            lines.append({
                "seq": seq, "dcr": "C", "acc": ac_cr.strip(),
                "pfx": f"{brn_c}{dep_c}  ", "amt": dep_amt, "nar": nar,
                "rno": last_row["lc_no"], "rdt": int(last_row["odt"] or edate),
            })
            seq += 1
        if dcd == "COM" and vat_amt != 0:
            lines.append({
                "seq": seq, "dcr": "C", "acc": "542000",
                "pfx": f"{brn_c}{first_dep}  ", "amt": vat_amt, "nar": nar,
                "rno": last_row["lc_no"], "rdt": int(last_row["odt"] or edate),
            })

        gl_vouchers.append({
            "year_yy": dte4, "prd_mm": dte3, "cmp": cmp_c, "brn": brn_c,
            "dcd": "407", "dno": dno, "dcd_kb3": dcd, "rcd": info["dcd_ar"],
            "total_dr": round(sum(l["amt"] for l in lines if l["dcr"] == "D"), 2),
            "total_cr": round(sum(l["amt"] for l in lines if l["dcr"] == "C"), 2),
            "lines": lines,
        })

    return {
        "as_date_yymmdd": edate,
        "as_date_dmy": yymmdd_to_dmy(edate),
        "gl_year_yy": dte4,
        "gl_prd_mm": dte3,
        "records_count": len(rows),
        "ar_entries": [
            {**v, "amount": round(v["amount"], 2)} for v in sorted(ar_groups.values(), key=lambda x: (x["cmp"], x["dcd_ar"]))
        ],
        "gl_vouchers": gl_vouchers,
    }


def preview_kbp120(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    as_date: str = "",
    kb_mm: int = 1,
    kb_yy: int = 26,
    sel_type: Optional[str] = None,
) -> Dict[str, Any]:
    edate = parse_date_to_yymmdd(as_date) or today_yymmdd()
    if kb_mm < 1 or kb_mm > 12:
        raise HTTPException(status_code=400, detail="งวดเดือนเงินจ่ายคืนต้องอยู่ระหว่าง 01–12")
    rows = _fetch_pending_kb3(db, company_code, branch_code, kb_yy, kb_mm, sel_type)
    plan = _build_plan(db, rows, edate, kb_mm, kb_yy % 100)
    plan["warnings"] = [] if rows else ["ไม่พบรายการรอประมวลผลในงวดที่เลือก"]
    return plan


def execute_kbp120(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn_c = str(payload.get("branch_code") or "").strip() or None
    edate = parse_date_to_yymmdd(payload.get("as_date")) or today_yymmdd()
    kb_mm = int(payload.get("kb_mm") or 0)
    kb_yy = int(payload.get("kb_yy") or 0) % 100
    sel_type = str(payload.get("sel_type") or "").strip() or None

    if kb_mm < 1 or kb_mm > 12:
        raise HTTPException(status_code=400, detail="งวดเดือนเงินจ่ายคืนต้องอยู่ระหว่าง 01–12")

    rows = _fetch_pending_kb3(db, cmp_c, brn_c, kb_yy, kb_mm, sel_type)
    if not rows:
        raise HTTPException(status_code=400, detail="ไม่พบรายการรอประมวลผลสำหรับเงื่อนไขที่เลือก")

    plan = _build_plan(db, rows, edate, kb_mm, kb_yy)
    udt = today_yymmdd()
    tim = int(datetime.now().strftime("%H%M%S"))

    # 1. Step KBP122: Enrich DEPKB3 from BIKOM5 & set VNOKB3='30001'
    for r in rows:
        eff_dep = (r["dep_om5"] or r["dep_kb3"] or "01").strip()[:2] or "01"
        db.execute(
            text('''
                UPDATE iszdta."BIKKB3"
                SET "DEPKB3" = :dep, "VNOKB3" = '30001', "APPKB3" = 'Y'
                WHERE "YARKB3"=:yar AND "PRDKB3"=:prd AND TRIM("CMPKB3")=:cmp
                  AND TRIM("BRNKB3")=:brn AND TRIM("DCDKB3")=:dcd
                  AND TRIM("LCKB3")=:lc AND "SEQKB3"=:seq
            '''),
            {
                "dep": eff_dep, "yar": r["yar"], "prd": r["prd"],
                "cmp": r["cmp"], "brn": r["brn"], "dcd": r["dcd"],
                "lc": r["lc_no"], "seq": r["seq_no"],
            },
        )

    # 2. Step KBP120/121: Upsert BIKAM1 (consolidated BRNAM1='00', DEPAM1='00', CNOAM1='2300010')
    for ar in plan["ar_entries"]:
        ex = db.execute(
            text('''
                SELECT "ACYAM1","AMTAM1","BCYAM1","BALAM1"
                FROM iszdta."BIKAM1"
                WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")='00'
                  AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0
                LIMIT 1
            '''),
            {"yar": ar["year_yy"], "cmp": ar["cmp"], "dcd": ar["dcd_ar"], "dno": ar["dno_ar"]},
        ).mappings().first()
        if ex:
            db.execute(
                text('''
                    UPDATE iszdta."BIKAM1"
                    SET "ACYAM1" = COALESCE("ACYAM1",0) + :amt,
                        "AMTAM1" = COALESCE("AMTAM1",0) + :amt,
                        "BCYAM1" = COALESCE("BCYAM1",0) + :amt,
                        "BALAM1" = COALESCE("BALAM1",0) + :amt,
                        "SERAM1" = :ser, "DDTAM1" = :odt
                    WHERE "YARAM1"=:yar AND TRIM("CMPAM1")=:cmp AND TRIM("BRNAM1")='00'
                      AND TRIM("DCDAM1")=:dcd AND TRIM("DNOAM1")=:dno AND "SEQAM1"=0
                '''),
                {
                    "amt": ar["amount"], "ser": ar["last_ser"][:20], "odt": ar["last_odt"],
                    "yar": ar["year_yy"], "cmp": ar["cmp"], "dcd": ar["dcd_ar"], "dno": ar["dno_ar"],
                },
            )
        else:
            db.execute(
                text('''
                    INSERT INTO iszdta."BIKAM1" (
                        "STSAM1","YARAM1","CNOAM1","CMPAM1","IDTAM1","DCDAM1","DNOAM1","SEQAM1",
                        "BRNAM1","DEPAM1","PRTAM1","PRCAM1","ATPAM1","CYTAM1","CYRAM1",
                        "ACYAM1","AMTAM1","BCYAM1","BALAM1","BILAM1","SDTAM1","CRTAM1",
                        "CPDAM1","FLGAM1","ORDAM1","DDTAM1","SERAM1"
                    ) VALUES (
                        'A',:yar,'2300010',:cmp,:idt,:dcd,:dno,0,
                        '00','00','Y','U','D','BHT',1,
                        :amt,:amt,:amt,:amt,:bil,:sdt,30,
                        0,'N',0,:ddt,:ser
                    )
                '''),
                {
                    "yar": ar["year_yy"], "cmp": ar["cmp"], "idt": edate,
                    "dcd": ar["dcd_ar"], "dno": ar["dno_ar"], "amt": ar["amount"],
                    "bil": ar["vno"][:3] if ar["dcd_ar"] == "119" else "",
                    "sdt": ar["last_rdt"] if ar["dcd_ar"] == "119" else 0,
                    "ddt": ar["last_odt"], "ser": ar["last_ser"][:20],
                },
            )

    # 3. Step KBP120/121/123/124: Insert balanced GL vouchers ('407') into GSKGT1 & GSKGMM
    for v in plan["gl_vouchers"]:
        for ln in v["lines"]:
            agp, asg, atp, arn = split_gl_acc(ln["acc"])
            gl_params = {
                "yar": v["year_yy"], "cmp": v["cmp"], "brn": v["brn"], "prd": v["prd_mm"],
                "dcd": "407", "dno": v["dno"], "seq": ln["seq"], "ddt": edate,
                "nar": ln["nar"][:60], "rvc": "30001", "rcd": v["rcd"],
                "rno": ln["rno"][:14], "rsq": ln["seq"], "rdt": ln["rdt"],
                "pfx": ln["pfx"][:6], "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "dcr": ln["dcr"], "amt": ln["amt"], "udt": udt, "tim": tim,
            }
            db.execute(
                text('''
                    INSERT INTO iszdta."GSKGT1" (
                        "STSGT1","YARGT1","CMPGT1","BRNGT1","PRDGT1","DCDGT1","DNOGT1","SEQGT1",
                        "BATGT1","DDTGT1","NARGT1","RVCGT1","RCDGT1","RNOGT1","RSQGT1","RDTGT1",
                        "PFXGT1","AGPGT1","ASGGT1","ATPGT1","ARNGT1","DCRGT1","AMTGT1",
                        "CHQGT1","BNOGT1","VATGT1","LNKGT1","USRGT1","UDTGT1","TIMGT1"
                    ) VALUES (
                        'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                        0,:ddt,:nar,:rvc,:rcd,:rno,:rsq,:rdt,
                        :pfx,:agp,:asg,:atp,:arn,:dcr,:amt,
                        '',0,'N','N','WEB',:udt,:tim
                    )
                '''),
                gl_params,
            )
            db.execute(
                text('''
                    INSERT INTO iszdta."GSKGMM" (
                        "STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",
                        "BATGMM","NARGMM","RVCGMM","RCDGMM","RNOGMM","RSQGMM","RDTGMM",
                        "AGPGMM","ASGGMM","ATPGMM","ARNGMM","DDTGMM","PFXGMM","DCRGMM","AMTGMM",
                        "CHQGMM","BNOGMM","VATGMM","LNKGMM","USRGMM","UDTGMM","TIMGMM"
                    ) VALUES (
                        'A',:yar,:cmp,:brn,:prd,:dcd,:dno,:seq,
                        0,:nar,:rvc,:rcd,:rno,:rsq,:rdt,
                        :agp,:asg,:atp,:arn,:ddt,:pfx,:dcr,:amt,
                        '',0,'N','N','WEB',:udt,:tim
                    )
                '''),
                gl_params,
            )

    db.commit()
    return {
        "success": True,
        "message": f"ประมวลผลสำเร็จ {plan['records_count']} รายการ (ตั้งลูกหนี้ {len(plan['ar_entries'])} เอกสาร, ใบสำคัญบัญชี {len(plan['gl_vouchers'])} ใบ)",
        **plan,
    }
