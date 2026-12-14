"""
KBM110 Service — บันทึก/แก้ไข ข้อมูลการโอนระบบเงินจ่ายคืน (Menu 2).
Manages iszdta."BIKKB3" rows (APPKB3='N' editable, APPKB3='Y' locked).
"""
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.kickback.kb_common import KB_BY_DCD_KB3, parse_date_to_yymmdd, today_yymmdd, yymmdd_to_dmy


def list_kbm110(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
    year: Optional[int] = None,
    period: Optional[int] = None,
    doc_code: Optional[str] = None,
    app_status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 10,
) -> Dict[str, Any]:
    conds = ['TRIM(k."CMPKB3") = :cmp']
    params: Dict[str, Any] = {
        "cmp": company_code.strip(),
        "limit": page_size,
        "offset": max(0, (page - 1) * page_size),
    }
    if branch_code and branch_code.strip():
        conds.append('TRIM(k."BRNKB3") = :brn')
        params["brn"] = branch_code.strip()
    if year is not None and year > 0:
        conds.append('k."YARKB3" = :yar')
        params["yar"] = int(year) % 100
    if period is not None and period > 0:
        conds.append('k."PRDKB3" = :prd')
        params["prd"] = int(period)
    if doc_code and doc_code.strip():
        conds.append('TRIM(k."DCDKB3") = :dcd')
        params["dcd"] = doc_code.strip().upper()
    if app_status and app_status.strip() in ("N", "Y"):
        conds.append('COALESCE(TRIM(k."APPKB3"), \'N\') = :app')
        params["app"] = app_status.strip()
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        conds.append('''(
            TRIM(k."LCKB3") ILIKE :s OR TRIM(k."SERKB3") ILIKE :s
            OR TRIM(k."ITNKB3") ILIKE :s OR TRIM(k."STYKB3") ILIKE :s
            OR COALESCE(TRIM(p."TN1PM1"), '') ILIKE :s
        )''')
    where_sql = " AND ".join(conds)

    cnt_row = db.execute(
        text(f'''
            SELECT COUNT(*) AS cnt, COALESCE(SUM(k."AMTKB3"), 0) AS sum_amt
            FROM iszdta."BIKKB3" k
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."ITNKB3") = TRIM(p."ITNPM1")
            WHERE {where_sql}
        '''),
        params,
    ).mappings().first()
    total = int(cnt_row["cnt"] or 0) if cnt_row else 0
    sum_amt = float(cnt_row["sum_amt"] or 0) if cnt_row else 0.0

    rows = db.execute(
        text(f'''
            SELECT TRIM(k."STSKB3") AS status,
                   TRIM(k."CMPKB3") AS company_code,
                   TRIM(k."BRNKB3") AS branch_code,
                   COALESCE(TRIM(bn."TNMCDE"), TRIM(k."BRNKB3")) AS branch_name,
                   k."YARKB3" AS year_yy,
                   k."PRDKB3" AS period_mm,
                   TRIM(k."DCDKB3") AS doc_code,
                   k."SEQKB3" AS seq_no,
                   k."ODTKB3" AS doc_date,
                   TRIM(COALESCE(k."DEPKB3", '01')) AS dept_code,
                   TRIM(COALESCE(k."VNOKB3", '30001')) AS vendor_code,
                   TRIM(COALESCE(k."SERKB3", '')) AS serial_no,
                   TRIM(COALESCE(k."ITNKB3", '')) AS model_code,
                   COALESCE(TRIM(p."TN1PM1"), '') AS model_name,
                   TRIM(COALESCE(k."COLKB3", '')) AS color_code,
                   COALESCE(TRIM(ic."TNMCDE"), '') AS color_name,
                   TRIM(COALESCE(k."STYKB3", '')) AS engine_no,
                   TRIM(COALESCE(k."LCKB3", '')) AS lc_no,
                   COALESCE(k."UC1KB3", 0) AS unit_price,
                   COALESCE(k."AMTKB3", 0) AS amount,
                   TRIM(COALESCE(k."TWHKB3", 'W00')) AS warehouse_code,
                   COALESCE(TRIM(k."APPKB3"), 'N') AS app_flag,
                   COALESCE(TRIM(k."DESKB3"), '') AS description
            FROM iszdta."BIKKB3" k
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(k."ITNKB3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" bn
                ON TRIM(bn."FMTCDE")='1' AND TRIM(bn."CIDCDE")='BN'
               AND TRIM(bn."CNOCDE") = TRIM(k."CMPKB3") || TRIM(k."BRNKB3")
            LEFT JOIN iszdta."BIKCDE" ic
                ON TRIM(ic."FMTCDE")='1' AND TRIM(ic."CIDCDE")='IC'
               AND TRIM(ic."CNOCDE") = TRIM(k."COLKB3")
            WHERE {where_sql}
            ORDER BY k."YARKB3" DESC, k."PRDKB3" DESC, k."ODTKB3" DESC, TRIM(k."DCDKB3"), TRIM(k."LCKB3"), k."SEQKB3"
            LIMIT :limit OFFSET :offset
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        info = KB_BY_DCD_KB3.get(r["doc_code"], {})
        items.append({
            **dict(r),
            "year_yy": int(r["year_yy"] or 0),
            "period_mm": int(r["period_mm"] or 0),
            "seq_no": int(r["seq_no"] or 1),
            "doc_date": int(r["doc_date"] or 0),
            "doc_date_dmy": yymmdd_to_dmy(r["doc_date"]),
            "doc_label": info.get("label", r["doc_code"]),
            "unit_price": float(r["unit_price"] or 0),
            "amount": float(r["amount"] or 0),
            "is_editable": r["app_flag"] != "Y",
        })

    return {
        "items": items,
        "total": total,
        "total_amount": round(sum_amt, 2),
        "page": page,
        "page_size": page_size,
    }


def search_kbm110_vehicles(db: Session, search: Optional[str] = None, limit: int = 30) -> List[Dict[str, Any]]:
    """F2 Vehicle lookup from BIKSTY + BIKOM3 + BIKPM1 + BIKCDE(IC)."""
    cond = 'COALESCE(TRIM(s."STSSTY"), \'A\') <> \'I\''
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond += ' AND (TRIM(s."SERSTY") ILIKE :s OR TRIM(COALESCE(s."SNOSTY", \'\')) ILIKE :s OR TRIM(COALESCE(o."STYOM3", \'\')) ILIKE :s OR TRIM(COALESCE(o."PRDOM3", \'\')) ILIKE :s)'

    rows = db.execute(
        text(f'''
            SELECT DISTINCT ON (TRIM(s."SERSTY"))
                   TRIM(s."SERSTY") AS serial_no,
                   COALESCE(TRIM(s."SNOSTY"), '') AS frame_ref,
                   COALESCE(TRIM(o."PRDOM3"), '') AS model_code,
                   COALESCE(TRIM(p."TN1PM1"), TRIM(s."TATSTY"), '') AS model_name,
                   COALESCE(TRIM(o."COLOM3"), '') AS color_code,
                   COALESCE(TRIM(ic."TNMCDE"), '') AS color_name,
                   COALESCE(TRIM(o."STYOM3"), '') AS engine_no,
                   COALESCE(o."UC1OM3", 0) AS unit_price
            FROM iszdta."BIKSTY" s
            INNER JOIN iszdta."BIKOM3" o ON TRIM(s."SERSTY") = TRIM(o."SEROM3")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM3") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" ic
                ON TRIM(ic."FMTCDE")='1' AND TRIM(ic."CIDCDE")='IC'
               AND TRIM(ic."CNOCDE") = TRIM(o."COLOM3")
            WHERE {cond}
            ORDER BY TRIM(s."SERSTY"), o."YAROM3" DESC NULLS LAST, o."ODTOM3" DESC NULLS LAST
            LIMIT :limit
        '''),
        params,
    ).mappings().fetchall()
    return [{**dict(r), "unit_price": float(r["unit_price"] or 0)} for r in rows]


def upsert_kbm110(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Create or update a staging Kickback row in BIKKB3 (KBM110)."""
    yar = int(payload.get("year_yy") or 0) % 100
    prd = int(payload.get("period_mm") or 0)
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn_c = str(payload.get("branch_code") or "00").strip()
    dcd = str(payload.get("doc_code") or "").strip().upper()
    lc_no = str(payload.get("lc_no") or "").strip()
    seq = int(payload.get("seq_no") or 1)
    ser = str(payload.get("serial_no") or "").strip()
    amt = float(payload.get("amount") or 0)
    odt = parse_date_to_yymmdd(payload.get("doc_date")) or today_yymmdd()

    if prd < 1 or prd > 12 or yar > 41:
        raise HTTPException(status_code=400, detail="งวดเดือน/ปีไม่ถูกต้อง (เดือนต้องเป็น 01–12)")
    if dcd not in KB_BY_DCD_KB3:
        raise HTTPException(status_code=400, detail="กรุณาเลือกประเภทเงินจ่ายคืนให้ถูกต้อง")
    if not lc_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เอกสารอ้างอิง")
    if not ser:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ตัวถังรถยนต์")
    if amt == 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินจ่ายคืนต้องไม่เท่ากับ 0")

    # Validate company & branch in BIKCDE
    cm_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:c LIMIT 1'),
        {"c": cmp_c},
    ).scalar()
    if not cm_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท '{cmp_c}' ในระบบ")
    bn_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:b LIMIT 1'),
        {"b": f"{cmp_c}{brn_c}"},
    ).scalar()
    if not bn_ok:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา '{brn_c}' ในระบบ")

    # Check lock status on existing row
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
        raise HTTPException(status_code=400, detail="รายการนี้ผ่านการประมวลผลตั้งลูกหนี้และบัญชีแล้ว ไม่สามารถแก้ไขได้")

    # Validate serial against BIKSTY and BIKOM3 (auto-populate vehicle fields)
    sty_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKSTY" WHERE TRIM("SERSTY")=:ser LIMIT 1'),
        {"ser": ser},
    ).scalar()
    om3 = db.execute(
        text('''
            SELECT TRIM("PRDOM3") AS model_code,
                   TRIM(COALESCE("COLOM3", '')) AS color_code,
                   TRIM(COALESCE("STYOM3", '')) AS engine_no,
                   COALESCE("UC1OM3", 0) AS unit_price
            FROM iszdta."BIKOM3"
            WHERE TRIM("SEROM3") = :ser
            ORDER BY "YAROM3" DESC, "ODTOM3" DESC
            LIMIT 1
        '''),
        {"ser": ser},
    ).mappings().first()
    if not sty_ok or not om3:
        raise HTTPException(status_code=400, detail=f"ไม่พบเลขตัวถังรถยนต์ '{ser}' ในทะเบียนรถยนต์หรือข้อมูลรับรถ")

    dep_c = str(payload.get("dept_code") or "01").strip()[:2]
    twh = "W01" if brn_c == "01" else "W00"
    des = str(payload.get("description") or "").strip()[:85]
    rdt = odt if dcd == "CAM" else 0

    params = {
        "cmp": cmp_c, "brn": brn_c, "yar": yar, "prd": prd, "dcd": dcd, "seq": seq,
        "odt": odt, "dep": dep_c, "ser": ser[:20],
        "itn": om3["model_code"][:20], "col": om3["color_code"][:4], "sty": om3["engine_no"][:20],
        "lc": lc_no[:14], "uc1": float(om3["unit_price"] or 0), "amt": amt,
        "twh": twh, "rdt": rdt, "des": des,
    }

    if existing:
        db.execute(
            text('''
                UPDATE iszdta."BIKKB3"
                SET "STSKB3"='A', "ODTKB3"=:odt, "DEPKB3"=:dep, "VNOKB3"='30001',
                    "SERKB3"=:ser, "ITNKB3"=:itn, "COLKB3"=:col, "STYKB3"=:sty,
                    "UC1KB3"=:uc1, "AMTKB3"=:amt, "TWHKB3"=:twh, "RDTKB3"=:rdt,
                    "APPKB3"='N', "PRTKB3"='Y', "DESKB3"=:des
                WHERE "YARKB3"=:yar AND "PRDKB3"=:prd AND TRIM("CMPKB3")=:cmp
                  AND TRIM("BRNKB3")=:brn AND TRIM("DCDKB3")=:dcd
                  AND TRIM("LCKB3")=:lc AND "SEQKB3"=:seq
            '''),
            params,
        )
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
                    :odt,:dep,'30001',:ser,:itn,:col,:sty,
                    :lc,1,0,'BHT',1,:uc1,0,
                    :amt,:twh,:rdt,'N','Y',:des
                )
            '''),
            params,
        )
    db.commit()
    return {
        "success": True,
        "message": "บันทึกข้อมูลการโอนเงินจ่ายคืนเรียบร้อยแล้ว",
        "doc_date_dmy": yymmdd_to_dmy(odt),
        "model_code": om3["model_code"],
        "color_code": om3["color_code"],
        "engine_no": om3["engine_no"],
        "unit_price": float(om3["unit_price"] or 0),
    }
