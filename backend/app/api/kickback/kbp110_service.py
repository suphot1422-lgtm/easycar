"""
KBP110 & KBP999 Service — โอนข้อมูลระบบเงินจ่ายคืนเข้าระบบ (Menu 1).
Reads/imports staging records into iszdta."BIKKB3", enriches SERKB3/STYKB3
from iszdta."BIKOM3" (DCDOM3='501'), and normalizes W01 branch to '01' (KBP999).
"""
import csv
import io
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import KB_BY_DCD_KB3, parse_date_to_yymmdd, yymmdd_to_dmy


def get_kbp110_summary(
    db: Session,
    company_code: str = "99",
    year: Optional[int] = None,
    period: Optional[int] = None,
) -> Dict[str, Any]:
    conds = ['TRIM("CMPKB3") = :cmp']
    params: Dict[str, Any] = {"cmp": company_code.strip()}
    if year is not None and year > 0:
        conds.append('"YARKB3" = :yar')
        params["yar"] = int(year) % 100
    if period is not None and period > 0:
        conds.append('"PRDKB3" = :prd')
        params["prd"] = int(period)
    where_sql = " AND ".join(conds)

    rows = db.execute(
        text(f'''
            SELECT "YARKB3" AS year_yy,
                   "PRDKB3" AS period_mm,
                   TRIM("BRNKB3") AS branch_code,
                   TRIM("DCDKB3") AS doc_code,
                   TRIM(COALESCE("APPKB3", 'N')) AS app_flag,
                   COUNT(*) AS row_count,
                   COALESCE(SUM("AMTKB3"), 0) AS total_amount,
                   SUM(CASE WHEN TRIM(COALESCE("SERKB3", '')) = '' OR TRIM(COALESCE("STYKB3", '')) = '' THEN 1 ELSE 0 END) AS missing_vehicle_count,
                   SUM(CASE WHEN TRIM("BRNKB3") = '00' AND TRIM(COALESCE("TWHKB3", '')) = 'W01' AND TRIM(COALESCE("APPKB3", 'N')) = 'N' THEN 1 ELSE 0 END) AS w01_branch_mismatch_count
            FROM iszdta."BIKKB3"
            WHERE {where_sql}
            GROUP BY 1, 2, 3, 4, 5
            ORDER BY 1 DESC, 2 DESC, 3, 4, 5
        '''),
        params,
    ).mappings().fetchall()

    items = []
    pending_count = 0
    pending_amount = 0.0
    processed_count = 0
    processed_amount = 0.0
    missing_vehicle_total = 0
    w01_mismatch_total = 0

    for r in rows:
        kb_info = KB_BY_DCD_KB3.get(r["doc_code"], {})
        amt = float(r["total_amount"] or 0)
        cnt = int(r["row_count"] or 0)
        if r["app_flag"] == "Y":
            processed_count += cnt
            processed_amount += amt
        else:
            pending_count += cnt
            pending_amount += amt
        missing_vehicle_total += int(r["missing_vehicle_count"] or 0)
        w01_mismatch_total += int(r["w01_branch_mismatch_count"] or 0)
        items.append({
            "year_yy": int(r["year_yy"] or 0),
            "period_mm": int(r["period_mm"] or 0),
            "branch_code": r["branch_code"],
            "doc_code": r["doc_code"],
            "doc_label": kb_info.get("label", r["doc_code"]),
            "app_flag": r["app_flag"],
            "row_count": cnt,
            "total_amount": round(amt, 2),
            "missing_vehicle_count": int(r["missing_vehicle_count"] or 0),
            "w01_branch_mismatch_count": int(r["w01_branch_mismatch_count"] or 0),
        })

    return {
        "summary": {
            "pending_count": pending_count,
            "pending_amount": round(pending_amount, 2),
            "processed_count": processed_count,
            "processed_amount": round(processed_amount, 2),
            "missing_vehicle_total": missing_vehicle_total,
            "w01_mismatch_total": w01_mismatch_total,
        },
        "items": items,
    }


def run_kbp110_sync(
    db: Session,
    company_code: str = "99",
    year: Optional[int] = None,
    period: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Execute KBP110 (sync SERKB3/STYKB3 from BIKOM3 DCDOM3='501')
    and KBP999 (normalize TWHKB3='W01' from BRNKB3='00' to '01' for APPKB3='N').
    """
    conds = ['TRIM("CMPKB3") = :cmp', 'COALESCE(TRIM("APPKB3"), \'N\') = \'N\'']
    params: Dict[str, Any] = {"cmp": company_code.strip()}
    if year is not None and year > 0:
        conds.append('"YARKB3" = :yar')
        params["yar"] = int(year) % 100
    if period is not None and period > 0:
        conds.append('"PRDKB3" = :prd')
        params["prd"] = int(period)
    where_sql = " AND ".join(conds)

    # KBP110: enrich SERKB3 & STYKB3 from BIKOM3 (DCDOM3='501')
    enriched_res = db.execute(
        text(f'''
            UPDATE iszdta."BIKKB3" k
            SET "SERKB3" = m."SEROM3",
                "STYKB3" = m."STYOM3"
            FROM (
                SELECT DISTINCT ON ("YAROM3", TRIM("CMPOM3"), TRIM("LCOM3"), TRIM("PRDOM3"), TRIM("COLOM3"))
                    "YAROM3", TRIM("CMPOM3") AS cmp, TRIM("LCOM3") AS lc,
                    TRIM("PRDOM3") AS prd, TRIM("COLOM3") AS col,
                    "SEROM3", "STYOM3"
                FROM iszdta."BIKOM3"
                WHERE TRIM("DCDOM3") = '501'
                  AND COALESCE(TRIM("STSOM3"), 'A') <> 'I'
                ORDER BY "YAROM3", TRIM("CMPOM3"), TRIM("LCOM3"), TRIM("PRDOM3"), TRIM("COLOM3"), "SEQOM3"
            ) m
            WHERE {where_sql.replace('"CMPKB3"', 'k."CMPKB3"').replace('"APPKB3"', 'k."APPKB3"').replace('"YARKB3"', 'k."YARKB3"').replace('"PRDKB3"', 'k."PRDKB3"')}
              AND k."YARKB3" = m."YAROM3"
              AND TRIM(k."CMPKB3") = m.cmp
              AND TRIM(k."LCKB3") = m.lc
              AND TRIM(k."ITNKB3") = m.prd
              AND TRIM(k."COLKB3") = m.col
              AND (COALESCE(TRIM(k."SERKB3"), '') <> TRIM(m."SEROM3")
                   OR COALESCE(TRIM(k."STYKB3"), '') <> TRIM(m."STYOM3"))
        '''),
        params,
    )
    enriched_count = int(enriched_res.rowcount or 0)

    # KBP999: move BRNKB3='00' & TWHKB3='W01' -> BRNKB3='01' (when target key doesn't collide)
    norm_res = db.execute(
        text(f'''
            UPDATE iszdta."BIKKB3" k
            SET "BRNKB3" = '01'
            WHERE {where_sql.replace('"CMPKB3"', 'k."CMPKB3"').replace('"APPKB3"', 'k."APPKB3"').replace('"YARKB3"', 'k."YARKB3"').replace('"PRDKB3"', 'k."PRDKB3"')}
              AND TRIM(k."BRNKB3") = '00'
              AND TRIM(COALESCE(k."TWHKB3", '')) = 'W01'
              AND NOT EXISTS (
                  SELECT 1 FROM iszdta."BIKKB3" dup
                  WHERE dup."YARKB3" = k."YARKB3"
                    AND dup."PRDKB3" = k."PRDKB3"
                    AND TRIM(dup."CMPKB3") = TRIM(k."CMPKB3")
                    AND TRIM(dup."BRNKB3") = '01'
                    AND TRIM(dup."DCDKB3") = TRIM(k."DCDKB3")
                    AND TRIM(dup."LCKB3") = TRIM(k."LCKB3")
                    AND dup."SEQKB3" = k."SEQKB3"
              )
        '''),
        params,
    )
    normalized_count = int(norm_res.rowcount or 0)
    db.commit()
    return {
        "enriched_vehicle_count": enriched_count,
        "normalized_branch_count": normalized_count,
    }


_HEADER_ALIASES = {
    "year": "year", "ปี": "year", "yarkb3": "year",
    "period": "period", "งวด": "period", "เดือน": "period", "prdkb3": "period",
    "company": "company", "บริษัท": "company", "cmpkb3": "company",
    "branch": "branch", "สาขา": "branch", "brnkb3": "branch",
    "doc_code": "doc_code", "type": "doc_code", "ประเภท": "doc_code", "รหัสเอกสาร": "doc_code", "dcdk": "doc_code", "dcdkb3": "doc_code",
    "lc_no": "lc_no", "doc_no": "lc_no", "เลขที่เอกสาร": "lc_no", "lckb3": "lc_no",
    "seq": "seq", "seq_no": "seq", "ลำดับ": "seq", "seqkb3": "seq",
    "doc_date": "doc_date", "date": "doc_date", "วันที่เอกสาร": "doc_date", "odtkb3": "doc_date",
    "dept": "dept", "department": "dept", "แผนก": "dept", "depkb3": "dept",
    "serial_no": "serial_no", "chassis": "serial_no", "เลขตัวถัง": "serial_no", "serkb3": "serial_no",
    "model": "model", "model_code": "model", "รุ่นรถ": "model", "itnkb3": "model",
    "color": "color", "color_code": "color", "สี": "color", "colkb3": "color",
    "engine_no": "engine_no", "engine": "engine_no", "เลขเครื่อง": "engine_no", "stykb3": "engine_no",
    "unit_price": "unit_price", "ราคารถ": "unit_price", "uc1kb3": "unit_price",
    "amount": "amount", "kb_amount": "amount", "ยอดเงิน": "amount", "ยอดเงินจ่ายคืน": "amount", "amtkb3": "amount",
    "warehouse": "warehouse", "คลัง": "warehouse", "twhkb3": "warehouse",
    "description": "description", "remark": "description", "หมายเหตุ": "description", "deskb3": "description",
}


def _parse_upload_rows(file_bytes: bytes, filename: str) -> List[Dict[str, Any]]:
    ext = (filename or "").lower().rsplit(".", 1)[-1]
    raw_rows: List[Dict[str, Any]] = []
    if ext in ("xlsx", "xlsm"):
        try:
            import openpyxl
        except ImportError:
            raise HTTPException(status_code=400, detail="ระบบยังไม่รองรับไฟล์ .xlsx กรุณาบันทึกเป็น .csv")
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        ws = wb.active
        it = ws.iter_rows(values_only=True)
        headers = [str(h or "").strip().lower() for h in next(it, [])]
        for row in it:
            if not any(v is not None and str(v).strip() != "" for v in row):
                continue
            raw_rows.append({headers[i]: row[i] for i in range(min(len(headers), len(row)))})
    else:
        decoded = None
        for enc in ("utf-8-sig", "utf-8", "cp874", "tis-620"):
            try:
                decoded = file_bytes.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        if decoded is None:
            raise HTTPException(status_code=400, detail="ไม่สามารถอ่านรหัสอักขระของไฟล์ได้ กรุณาใช้ UTF-8 หรือ TIS-620 CSV")
        reader = csv.DictReader(io.StringIO(decoded))
        for r in reader:
            raw_rows.append({str(k or "").strip().lower(): v for k, v in r.items()})

    normalized: List[Dict[str, Any]] = []
    for r in raw_rows:
        item: Dict[str, Any] = {}
        for k, v in r.items():
            mapped = _HEADER_ALIASES.get(k.strip().lower())
            if mapped:
                item[mapped] = v
        normalized.append(item)
    return normalized


def import_kbp110_file(
    db: Session,
    file_bytes: bytes,
    filename: str,
    default_company: str = "99",
    default_year: Optional[int] = None,
    default_period: Optional[int] = None,
) -> Dict[str, Any]:
    rows = _parse_upload_rows(file_bytes, filename)
    if not rows:
        raise HTTPException(status_code=400, detail="ไม่พบรายการข้อมูลในไฟล์ที่อัปโหลด")

    inserted = 0
    updated = 0
    skipped_locked = 0
    errors: List[str] = []

    for idx, r in enumerate(rows, start=2):
        dcd = str(r.get("doc_code") or "RKB").strip().upper()
        if dcd not in KB_BY_DCD_KB3:
            errors.append(f"แถว {idx}: ประเภท '{dcd}' ไม่ถูกต้อง")
            continue
        lc_no = str(r.get("lc_no") or "").strip()
        if not lc_no:
            errors.append(f"แถว {idx}: ไม่มีเลขที่เอกสารอ้างอิง")
            continue

        odt = parse_date_to_yymmdd(r.get("doc_date"))
        yar = int(r.get("year") or (default_year or (odt // 10000 if odt else 26))) % 100
        prd = int(r.get("period") or (default_period or ((odt // 100) % 100 if odt else 1)))
        if prd < 1 or prd > 12:
            errors.append(f"แถว {idx}: งวดเดือน '{prd}' ต้องอยู่ระหว่าง 1–12")
            continue

        cmp_c = str(r.get("company") or default_company).strip()[:2]
        twh = str(r.get("warehouse") or "").strip()[:3]
        brn_c = str(r.get("branch") or ("01" if twh == "W01" else "00")).strip()[:2]
        if not twh:
            twh = "W01" if brn_c == "01" else "W00"
        seq = int(r.get("seq") or 1)
        amt = float(r.get("amount") or 0)
        uc1 = float(r.get("unit_price") or 0)

        existing = db.execute(
            text('''
                SELECT COALESCE(TRIM("APPKB3"), 'N') AS app_flag
                FROM iszdta."BIKKB3"
                WHERE "YARKB3"=:yar AND "PRDKB3"=:prd AND TRIM("CMPKB3")=:cmp
                  AND TRIM("BRNKB3")=:brn AND TRIM("DCDKB3")=:dcd
                  AND TRIM("LCKB3")=:lc AND "SEQKB3"=:seq
                LIMIT 1
            '''),
            {"yar": yar, "prd": prd, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "lc": lc_no, "seq": seq},
        ).mappings().first()

        if existing and existing["app_flag"] == "Y":
            skipped_locked += 1
            continue

        params = {
            "cmp": cmp_c, "brn": brn_c, "yar": yar, "prd": prd, "dcd": dcd, "seq": seq,
            "odt": odt, "dep": str(r.get("dept") or "01").strip()[:2], "vno": "30001",
            "ser": str(r.get("serial_no") or "").strip()[:20],
            "itn": str(r.get("model") or "").strip()[:20],
            "col": str(r.get("color") or "").strip()[:4],
            "sty": str(r.get("engine_no") or "").strip()[:20],
            "lc": lc_no[:14], "uc1": uc1, "amt": amt, "twh": twh,
            "rdt": odt if dcd == "CAM" else 0,
            "des": str(r.get("description") or "").strip()[:85],
        }
        if existing:
            db.execute(
                text('''
                    UPDATE iszdta."BIKKB3"
                    SET "ODTKB3"=:odt, "DEPKB3"=:dep, "VNOKB3"=:vno, "SERKB3"=:ser,
                        "ITNKB3"=:itn, "COLKB3"=:col, "STYKB3"=:sty, "UC1KB3"=:uc1,
                        "AMTKB3"=:amt, "TWHKB3"=:twh, "RDTKB3"=:rdt, "DESKB3"=:des
                    WHERE "YARKB3"=:yar AND "PRDKB3"=:prd AND TRIM("CMPKB3")=:cmp
                      AND TRIM("BRNKB3")=:brn AND TRIM("DCDKB3")=:dcd
                      AND TRIM("LCKB3")=:lc AND "SEQKB3"=:seq
                '''),
                params,
            )
            updated += 1
        else:
            db.execute(
                text('''
                    INSERT INTO iszdta."BIKKB3" (
                        "STSKB3","CMPKB3","BRNKB3","YARKB3","PRDKB3","DCDKB3","SEQKB3",
                        "ODTKB3","DEPKB3","VNOKB3","SERKB3","ITNKB3","COLKB3","STYKB3",
                        "LCKB3","QO1KB3","QO2KB3","CYTKB3","CYRKB3","UC1KB3","UC2KB3",
                        "AMTKB3","TWHKB3","RDTKB3","APPKB3","PRTKB3","DESKB3"
                    ) VALUES (
                        'A',:cmp,:brn,:yar,:prd,:dcd,:seq,
                        :odt,:dep,:vno,:ser,:itn,:col,:sty,
                        :lc,1,0,'BHT',1,:uc1,0,
                        :amt,:twh,:rdt,'N','Y',:des
                    )
                '''),
                params,
            )
            inserted += 1

    db.commit()
    sync_res = run_kbp110_sync(db, company_code=default_company, year=default_year, period=default_period)
    return {
        "inserted": inserted,
        "updated": updated,
        "skipped_locked": skipped_locked,
        "errors": errors[:20],
        **sync_res,
    }


def build_kbp110_csv_template() -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "year", "period", "company", "branch", "doc_code", "lc_no", "seq",
        "doc_date", "dept", "serial_no", "model", "color", "engine_no",
        "unit_price", "amount", "warehouse", "description",
    ])
    writer.writerow(["26", "12", "99", "00", "RKB", "6002149892", "1", "14/12/26", "20", "MP1TFR41JTT000362", "UNM10", "SBW", "FJK723", "609000", "5000", "W00", ""])
    writer.writerow(["26", "12", "99", "01", "CKB", "6002153226", "1", "14/12/26", "20", "MP1TFR41JTG004617", "USE30", "DWP", "FJY355", "978000", "5000", "W01", "ส่วนลดลูกค้าเก่าอีซูซุ"])
    return "\ufeff" + buf.getvalue()
