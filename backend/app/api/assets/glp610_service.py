"""
GLP610C Business Logic Service (Monthly Asset Depreciation Posting to GL)
Replicates AS/400 GLP610C -> GLR610 (Preview/Report) & GLP610 (Update GSKGT1/GSKGMM, DCD='427').
"""
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import format_as400_date, load_asset_group_names, load_company_names

GL_DCD_DEPR = "427"
_NDM = (31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)

# Exact account mapping from AS/400 GLP610 / GLR610 (ASBAS1, TYPAS1='101')
GLP610_ACCOUNT_MAP: Dict[str, Tuple[Tuple[str, str, str, str], Tuple[str, str, str, str]]] = {
    "21": (("9", "2", "11", "01"), ("2", "1", "00", "01")),
    "23": (("9", "1", "60", "00"), ("2", "3", "00", "01")),
    "24": (("9", "2", "11", "04"), ("2", "4", "00", "01")),
    "25": (("9", "2", "11", "05"), ("2", "5", "00", "01")),
    "32": (("9", "2", "21", "02"), ("3", "2", "00", "01")),
}


def _d2(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _parse_period(period: str) -> Tuple[int, int]:
    clean = (period or "").strip().replace("-", "/")
    if "/" in clean:
        parts = clean.split("/")
        if len(parts) != 2:
            raise HTTPException(status_code=400, detail={"message": "รูปแบบงวดบัญชีต้องเป็น MM/YY", "field": "period"})
        mm_s, yy_s = parts[0], parts[1]
    elif len(clean) == 4 and clean.isdigit():
        mm_s, yy_s = clean[:2], clean[2:]
    else:
        raise HTTPException(status_code=400, detail={"message": "รูปแบบงวดบัญชีต้องเป็น MM/YY", "field": "period"})
    try:
        mm = int(mm_s)
        yy = int(yy_s) % 100
    except ValueError:
        raise HTTPException(status_code=400, detail={"message": "รูปแบบงวดบัญชีไม่ถูกต้อง", "field": "period"})
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail={"message": "เดือนในงวดบัญชีต้องอยู่ระหว่าง 01 ถึง 12", "field": "period"})
    return mm, yy


def _month_end_yymmdd(yy: int, mm: int) -> int:
    dd = _NDM[mm - 1]
    if mm == 2 and yy % 4 == 0:
        dd = 29
    return yy * 10000 + mm * 100 + dd


def _load_gl_account_names(db: Session, cmp: str) -> Dict[Tuple[str, str, str, str], Dict[str, str]]:
    rows = db.execute(text("""
        SELECT TRIM("AGPAC1") AS agp, TRIM("ASGAC1") AS asg,
               LPAD(TRIM("ATPAC1"), 2, '0') AS atp, LPAD(TRIM("ARNAC1"), 2, '0') AS arn,
               TRIM(COALESCE("TNMAC1", '')) AS th_name, TRIM(COALESCE("ENMAC1", '')) AS en_name
        FROM iszdta."GSKAC1"
        WHERE "CMPAC1" = :cmp AND "AGPAC1" IS NOT NULL AND "ASGAC1" IS NOT NULL
    """), {"cmp": cmp}).mappings().fetchall()
    return {
        (str(r["agp"]), str(r["asg"]), str(r["atp"]), str(r["arn"])): {
            "th": str(r["th_name"] or ""),
            "en": str(r["en_name"] or ""),
        }
        for r in rows
    }


def _build_monthly_depreciation_documents(db: Session, company_code: str, period: str) -> Dict[str, Any]:
    cmp_c = (company_code or "").strip()
    if not cmp_c:
        raise HTTPException(status_code=400, detail={"message": "กรุณาระบุรหัสบริษัท", "field": "company_code"})
    mm, yy = _parse_period(period)
    dcymd = yy * 10000 + mm * 100 + 31
    doc_date_num = _month_end_yymmdd(yy, mm)
    doc_date_disp = format_as400_date(doc_date_num)
    amt_col = f"A{mm:02d}AS1"

    comp_row = db.execute(text("""
        SELECT TRIM(COALESCE("TNMORG", '')) AS th_name, TRIM(COALESCE("ENMORG", '')) AS en_name
        FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp AND ("DIVORG" IS NULL OR TRIM("DIVORG") = '')
        LIMIT 1
    """), {"cmp": cmp_c}).mappings().fetchone()
    if not comp_row:
        raise HTTPException(status_code=400, detail={"message": f"ไม่พบรหัสบริษัท {cmp_c}", "field": "company_code"})

    rows = db.execute(text(f"""
        SELECT TRIM(a."ASBAS1") AS asb, TRIM(a."TYPAS1") AS typ, TRIM(a."BRNAS1") AS brn,
               TRIM(a."DEPAS1") AS dep, TRIM(a."ASTAS1") AS ast, a."SERAS1" AS ser,
               a."YPSAS1" AS yps, COALESCE(a."ENDAS1", 0) AS end_ymd, COALESCE(a."{amt_col}", 0) AS amt
        FROM iszdta."BIKAS1" a
        WHERE a."CMPAS1" = :cmp
          AND COALESCE(NULLIF(TRIM(a."STSAS1"), ''), 'A') = 'A'
          AND COALESCE(a."RDVAS1", 0) <= :dcymd
          AND (FLOOR(COALESCE(a."STDAS1", 0) / 10000) = :yy OR FLOOR(COALESCE(a."ENDAS1", 0) / 10000) = :yy)
          AND NOT EXISTS (
              SELECT 1 FROM iszdta."BIKAS2" a2
              WHERE a2."CMPAS2" = a."CMPAS1" AND a2."RCDAS2" = '607'
                AND a2."ASBAS2" = a."ASBAS1" AND a2."ASTAS2" = a."ASTAS1" AND a2."SERAS2" = a."SERAS1"
                AND MOD(CAST(COALESCE(a2."RSQAS2", 0) AS INTEGER), 10) != 0
                AND COALESCE(a2."RDVAS2", 0) > :dcymd
          )
        ORDER BY TRIM(a."ASBAS1"), TRIM(a."TYPAS1"), TRIM(a."BRNAS1"), TRIM(a."DEPAS1"),
                 TRIM(a."ASTAS1"), a."SERAS1", a."YPSAS1"
    """), {"cmp": cmp_c, "dcymd": dcymd, "yy": yy}).mappings().fetchall()

    # Per-asset first-row deduplication (*IN60) and L1 aggregation by (ASBAS1, TYPAS1, BRNAS1, DEPAS1)
    seen_assets = set()
    grouped: Dict[Tuple[str, str, str, str], Decimal] = {}
    ordered_keys: List[Tuple[str, str, str, str]] = []
    counted_assets = 0

    for r in rows:
        asb = str(r["asb"] or "").strip()
        typ = str(r["typ"] or "").strip()
        brn = str(r["brn"] or "").strip().zfill(2)[:2]
        dep = str(r["dep"] or "").strip().zfill(2)[:2]
        ast = str(r["ast"] or "").strip()
        ser = int(r["ser"] or 0)
        asset_key = (asb, typ, brn, dep, ast, ser)
        if asset_key in seen_assets:
            continue
        seen_assets.add(asset_key)

        end_ymd = int(r["end_ymd"] or 0)
        if (end_ymd // 100) % 100 == 99:
            continue

        amt = _d2(r["amt"])
        if amt <= Decimal("0.00"):
            continue
        counted_assets += 1
        g_key = (asb, typ, brn, dep)
        if g_key not in grouped:
            grouped[g_key] = Decimal("0.00")
            ordered_keys.append(g_key)
        grouped[g_key] += amt

    acc_names = _load_gl_account_names(db, cmp_c)
    grp_names = load_asset_group_names(db)
    documents: List[Dict[str, Any]] = []
    doc_idx = 0
    cur_asb: Optional[str] = None
    cur_doc_no = 0
    cur_seq = 0
    cur_doc: Optional[Dict[str, Any]] = None

    def _open_new_doc(asb_code: str) -> Dict[str, Any]:
        nonlocal doc_idx, cur_doc_no, cur_seq
        doc_idx += 1
        cur_doc_no = mm * 10000 + doc_idx
        cur_seq = 0
        d = {
            "doc_no": cur_doc_no,
            "asset_group": asb_code,
            "asset_group_name": grp_names.get(asb_code, f"หมวด {asb_code}"),
            "doc_date": doc_date_disp,
            "lines": [],
            "total_debit": 0.0,
            "total_credit": 0.0,
        }
        documents.append(d)
        return d

    for asb, typ, brn, dep in ordered_keys:
        amt_d = _d2(grouped[(asb, typ, brn, dep)])
        if amt_d <= Decimal("0.00"):
            continue
        pair = GLP610_ACCOUNT_MAP.get(asb)
        if not pair:
            raise HTTPException(
                status_code=400,
                detail={"message": f"ไม่พบผังคู่บัญชีค่าเสื่อมราคาสำหรับหมวดทรัพย์สิน {asb} ({typ})", "field": "company_code"},
            )
        if cur_asb != asb or cur_doc is None:
            cur_asb = asb
            cur_doc = _open_new_doc(asb)
        if cur_seq >= 99:
            cur_doc = _open_new_doc(asb)

        pfx_raw = "0055  " if brn == "02" else f"{brn}{dep if typ == '101' else '03'}".ljust(6)[:6]
        pfx_disp = "00-55" if brn == "02" else f"{brn}-{dep if typ == '101' else '03'}"
        nar = f"TYPE-{asb},CAL.-{typ}"
        amt_f = float(amt_d)

        for dcr, acc_t in (("D", pair[0]), ("C", pair[1])):
            cur_seq += 1
            agp, asg, atp, arn = acc_t
            names = acc_names.get((agp, asg, atp, arn), {})
            cur_doc["lines"].append({
                "doc_no": cur_doc_no,
                "seq": cur_seq,
                "doc_date": doc_date_disp,
                "narration": nar,
                "prefix_raw": pfx_raw,
                "prefix_display": pfx_disp,
                "agp": agp,
                "asg": asg,
                "atp": atp,
                "arn": arn.ljust(3)[:3],
                "account_code": f"{agp}-{asg}-{atp}-{arn}",
                "account_name_th": names.get("th", ""),
                "account_name_en": names.get("en", ""),
                "dcr": dcr,
                "debit": amt_f if dcr == "D" else 0.0,
                "credit": amt_f if dcr == "C" else 0.0,
                "amount": amt_f,
            })

    tot_dr = Decimal("0.00")
    tot_cr = Decimal("0.00")
    tot_lines = 0
    for d in documents:
        d_dr = sum(_d2(l["debit"]) for l in d["lines"])
        d_cr = sum(_d2(l["credit"]) for l in d["lines"])
        d["total_debit"] = float(d_dr)
        d["total_credit"] = float(d_cr)
        tot_dr += d_dr
        tot_cr += d_cr
        tot_lines += len(d["lines"])

    return {
        "company_code": cmp_c,
        "company_name_th": str(comp_row["th_name"] or ""),
        "company_name_en": str(comp_row["en_name"] or ""),
        "period": f"{mm:02d}/{yy:02d}",
        "year": yy,
        "month": mm,
        "doc_date_num": doc_date_num,
        "doc_date_display": doc_date_disp,
        "doc_code": GL_DCD_DEPR,
        "asset_count": counted_assets,
        "documents_count": len(documents),
        "total_lines": tot_lines,
        "total_debit": float(tot_dr),
        "total_credit": float(tot_cr),
        "documents": documents,
    }


def get_glp610_status(db: Session, company_code: str = "99", period: str = "12/26") -> Dict[str, Any]:
    mm, yy = _parse_period(period)
    cmp_c = (company_code or "99").strip()
    companies = [{"code": k, "name": v} for k, v in load_company_names(db).items()]
    rows = db.execute(text("""
        SELECT "DNOGT1" AS dno, "DCRGT1" AS dcr, COALESCE("AMTGT1", 0) AS amt
        FROM iszdta."GSKGT1"
        WHERE "YARGT1"=:yar AND "CMPGT1"=:cmp AND "BRNGT1"='00' AND "PRDGT1"=:prd AND TRIM("DCDGT1")='427'
        ORDER BY "DNOGT1", "SEQGT1"
    """), {"yar": yy, "cmp": cmp_c, "prd": mm}).mappings().fetchall()
    doc_nos = sorted({int(r["dno"]) for r in rows})
    tot_dr = sum(_d2(r["amt"]) for r in rows if str(r["dcr"]).strip() == "D")
    tot_cr = sum(_d2(r["amt"]) for r in rows if str(r["dcr"]).strip() == "C")
    return {
        "companies": companies,
        "company_code": cmp_c,
        "period": f"{mm:02d}/{yy:02d}",
        "already_posted": len(rows) > 0,
        "posted_doc_count": len(doc_nos),
        "posted_line_count": len(rows),
        "posted_total_debit": float(tot_dr),
        "posted_total_credit": float(tot_cr),
        "posted_doc_nos": doc_nos,
    }


def preview_glp610(db: Session, company_code: str, period: str, report_lang: str = "1") -> Dict[str, Any]:
    data = _build_monthly_depreciation_documents(db, company_code, period)
    return {
        "status": "success",
        "is_preview": True,
        "report_lang": report_lang if report_lang in ("1", "2", "3") else "1",
        **data,
    }


def post_glp610(db: Session, company_code: str, period: str, re_update: str = "N") -> Dict[str, Any]:
    data = _build_monthly_depreciation_documents(db, company_code, period)
    if not data["documents"] or data["total_lines"] == 0:
        raise HTTPException(
            status_code=400,
            detail={"message": f"ไม่พบยอดค่าเสื่อมราคาที่ต้องผ่านรายการในงวด {data['period']}", "field": "period"},
        )

    tot_dr = _d2(data["total_debit"])
    tot_cr = _d2(data["total_credit"])
    if abs(tot_dr - tot_cr) >= Decimal("0.01"):
        raise HTTPException(
            status_code=400,
            detail={"message": f"ยอดเดบิต ({tot_dr:,.2f}) และเครดิต ({tot_cr:,.2f}) ไม่สมดุลกัน", "field": "period"},
        )

    yy = data["year"]
    mm = data["month"]
    cmp_c = data["company_code"]
    ddt = data["doc_date_num"]
    reup = (re_update or "N").strip().upper() == "Y"

    now = datetime.now()
    udt = int(f"{now.day:02d}{now.month:02d}{str(now.year)[-2:]}")
    tim = int(now.strftime("%H%M%S"))

    if reup:
        for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
            db.execute(text(f"""
                DELETE FROM iszdta."{tbl}"
                WHERE "YAR{sfx}"=:yar AND "CMP{sfx}"=:cmp AND "BRN{sfx}"='00' AND "PRD{sfx}"=:prd AND TRIM("DCD{sfx}")=:dcd
            """), {"yar": yy, "cmp": cmp_c, "prd": mm, "dcd": GL_DCD_DEPR})

    written = 0
    for doc in data["documents"]:
        for line in doc["lines"]:
            params = {
                "yar": yy, "cmp": cmp_c, "brn": "00", "prd": mm, "dcd": GL_DCD_DEPR,
                "dno": line["doc_no"], "seq": line["seq"], "ddt": ddt,
                "nar": line["narration"][:60], "pfx": line["prefix_raw"],
                "agp": line["agp"], "asg": line["asg"], "atp": line["atp"], "arn": line["arn"],
                "dcr": line["dcr"], "amt": line["amount"], "udt": udt, "tim": tim,
            }
            for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
                exists = False
                if not reup:
                    exists = bool(db.execute(text(f"""
                        SELECT 1 FROM iszdta."{tbl}"
                        WHERE "YAR{sfx}"=:yar AND "CMP{sfx}"=:cmp AND "BRN{sfx}"=:brn
                          AND "PRD{sfx}"=:prd AND TRIM("DCD{sfx}")=:dcd AND "DNO{sfx}"=:dno AND "SEQ{sfx}"=:seq
                        LIMIT 1
                    """), params).fetchone())
                if exists:
                    db.execute(text(f"""
                        UPDATE iszdta."{tbl}"
                        SET "STS{sfx}"='A', "BAT{sfx}"=0, "DDT{sfx}"=:ddt, "NAR{sfx}"=:nar,
                            "RVC{sfx}"='', "RCD{sfx}"='', "RNO{sfx}"='', "RSQ{sfx}"=0, "RDT{sfx}"=0,
                            "PFX{sfx}"=:pfx, "AGP{sfx}"=:agp, "ASG{sfx}"=:asg, "ATP{sfx}"=:atp, "ARN{sfx}"=:arn,
                            "DCR{sfx}"=:dcr, "AMT{sfx}"=:amt, "CHQ{sfx}"='', "BNO{sfx}"=0,
                            "VAT{sfx}"='N', "LNK{sfx}"='N', "USR{sfx}"='WEBUSER', "UDT{sfx}"=:udt, "TIM{sfx}"=:tim
                        WHERE "YAR{sfx}"=:yar AND "CMP{sfx}"=:cmp AND "BRN{sfx}"=:brn
                          AND "PRD{sfx}"=:prd AND TRIM("DCD{sfx}")=:dcd AND "DNO{sfx}"=:dno AND "SEQ{sfx}"=:seq
                    """), params)
                else:
                    db.execute(text(f"""
                        INSERT INTO iszdta."{tbl}" (
                            "STS{sfx}", "YAR{sfx}", "CMP{sfx}", "BRN{sfx}", "PRD{sfx}", "DCD{sfx}", "DNO{sfx}", "SEQ{sfx}",
                            "BAT{sfx}", "DDT{sfx}", "NAR{sfx}", "RVC{sfx}", "RCD{sfx}", "RNO{sfx}", "RSQ{sfx}", "RDT{sfx}",
                            "PFX{sfx}", "AGP{sfx}", "ASG{sfx}", "ATP{sfx}", "ARN{sfx}", "DCR{sfx}", "AMT{sfx}",
                            "CHQ{sfx}", "BNO{sfx}", "VAT{sfx}", "LNK{sfx}", "USR{sfx}", "UDT{sfx}", "TIM{sfx}"
                        ) VALUES (
                            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
                            0, :ddt, :nar, '', '', '', 0, 0,
                            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                            '', 0, 'N', 'N', 'WEBUSER', :udt, :tim
                        )
                    """), params)
            written += 1

    db.commit()
    return {
        "status": "success",
        "is_preview": False,
        "message": f"ผ่านรายการค่าเสื่อมราคาประจำงวด {data['period']} เข้าบัญชีแยกประเภทเรียบร้อยแล้ว ({data['documents_count']} ใบสำคัญ, {written} บรรทัด)",
        "lines_written": written,
        **data,
    }
