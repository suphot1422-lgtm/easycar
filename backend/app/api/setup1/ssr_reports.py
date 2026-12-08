"""
SSR Reports API — Menu Lstset (รายงาน กำหนดค่าเริ่มต้นระบบ)
ข้อมูลทั้งหมดจาก PostgreSQL iszdta schema — ไม่ query AS/400 โดยตรง

Reports:
  SSR110 — รหัสเริ่มต้นของระบบ           (BIKCDE)
  SSR120 — รายละเอียดลูกหนี้              (BIKCM1)
  SSR130 — รายละเอียดสินค้า/วัตถุดิบ      (BIKCDE: IT/IS/IM codes)
  SSR140 — รายละเอียดเจ้าหนี้             (BIKCM3)
  SSR160 — เป้าหมายขายวิเคราะห์การขาย    (BIKCDE: QS code)
  SSR170 — มูลค่าเริ่มต้นสินค้าคงคลัง     (BIKBG1)
  SSR180 — รายละเอียด Frame No.          (BIKSTY)
  SSR210 — การเคลื่อนไหวลูกหนี้           (BIKAM2)
  SSR230 — การเคลื่อนไหวเจ้าหนี้          (BIKOM3)
"""
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import text
from urllib.parse import quote
from datetime import datetime
import io
import re

try:
    import openpyxl
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from openpyxl.utils import get_column_letter
    HAS_OPENPYXL = True
except ImportError:
    HAS_OPENPYXL = False

from app.database import get_db

router = APIRouter(prefix="/api/v1/reports", tags=["SSR Reports — Lstset"])

COMPANY_NAME = "Isuzu Andaman Sales Co., Ltd."

# ── Helpers ──────────────────────────────────────────────────────────────────

def s(v) -> str:
    """Strip AS/400 trailing spaces from char fields"""
    return str(v).strip() if v is not None else ""


def as400_order(col: str) -> str:
    """Returns SQL expression for AS/400 EBCDIC Natural sorting (Letters before Numbers, Numbers sorted numerically)."""
    return f"""(CASE WHEN TRIM({col}) ~ '^[0-9]' THEN 2 ELSE 1 END),
(CASE WHEN TRIM({col}) ~ '^[0-9]+$' THEN LPAD(TRIM({col}), 10, '0') ELSE TRIM({col}) END) ASC"""


def as400_sort_key(code: str | None):
    """AS/400 Natural Collation: Letters before Numbers, Numbers in natural numerical order."""
    if not code:
        return ()
    tokens = re.split(r'(\d+)', str(code).strip().upper())
    key = []
    for token in tokens:
        if not token:
            continue
        if token.isdigit():
            key.append((1, int(token), len(token)))
        else:
            key.append((0, token))
    return tuple(key)


def make_excel(title: str, headers: list[str], rows: list[list]) -> io.BytesIO:
    """Generic Excel builder — premium styling"""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = title[:31]

    hdr_fill = PatternFill("solid", fgColor="1E3A5F")
    hdr_font = Font(name="Calibri", bold=True, color="FFFFFF", size=10)
    data_font = Font(name="Calibri", size=9)
    mono_font = Font(name="Consolas", size=9)
    thin = Side(style="thin", color="D0D0D0")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    # Title row
    ws.merge_cells(f"A1:{get_column_letter(len(headers))}1")
    ws["A1"] = f"{COMPANY_NAME}  |  {title}"
    ws["A1"].font = Font(name="Calibri", bold=True, size=12, color="1E3A5F")
    ws["A2"] = f"พิมพ์วันที่: {datetime.now().strftime('%d/%m/%Y %H:%M')}"
    ws["A2"].font = Font(name="Calibri", size=9, color="666666")
    ws.row_dimensions[1].height = 22
    ws.row_dimensions[2].height = 14

    # Headers
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=3, column=col, value=h)
        cell.fill = hdr_fill
        cell.font = hdr_font
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
    ws.row_dimensions[3].height = 28

    # Data rows
    for ri, row in enumerate(rows, 4):
        ws.row_dimensions[ri].height = 16
        for ci, val in enumerate(row, 1):
            cell = ws.cell(row=ri, column=ci, value=val)
            cell.border = border
            # Alternate row fill
            if ri % 2 == 0:
                cell.fill = PatternFill("solid", fgColor="F5F7FA")
            if isinstance(val, (int, float)):
                cell.alignment = Alignment(horizontal="right")
                cell.number_format = "#,##0.00"
                cell.font = mono_font
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")
                cell.font = data_font

    # Auto column width
    for col_idx in range(1, len(headers) + 1):
        col_letter = get_column_letter(col_idx)
        max_len = max(
            len(str(ws.cell(row=r, column=col_idx).value or ""))
            for r in range(1, len(rows) + 4)
        )
        ws.column_dimensions[col_letter].width = min(max(max_len + 2, 10), 40)

    # Freeze header
    ws.freeze_panes = "A4"

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def excel_response(buf: io.BytesIO, filename: str) -> StreamingResponse:
    enc = quote(filename)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{enc}",
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


def ts() -> str:
    return datetime.now().strftime("%Y%m%d_%H%M%S")


# ── SSR110: รหัสเริ่มต้นของระบบ (BIKCDE) ────────────────────────────────────

@router.get("/ssr110", summary="SSR110 — รหัสเริ่มต้นของระบบ")
def ssr110(
    main_code: str | None = Query(None, description="กรอง Main Code เช่น PT, CTP"),
    status: str | None = Query(None),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
):
    sql = """
        SELECT "STSCDE","FMTCDE","CIDCDE","CNOCDE","ENMCDE","TNMCDE","ABBCDE"
        FROM iszdta."BIKCDE"
        WHERE 1=1
        {where}
        ORDER BY TRANSLATE(UPPER(TRIM("CIDCDE")), '0123456789', 'uvwxyz{{|}}~') ASC,
                 TRANSLATE(UPPER(TRIM("CNOCDE")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if main_code:
        conditions.append('"CIDCDE" ILIKE :main_code')
        params["main_code"] = f"%{main_code}%"
    if status:
        conditions.append('"STSCDE" = :status')
        params["status"] = status
    if search:
        conditions.append('("CNOCDE" ILIKE :s OR "ENMCDE" ILIKE :s OR "TNMCDE" ILIKE :s)')
        params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR110",
        "title": "รายงานรหัสเริ่มต้นของระบบ",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSCDE),
                "format": s(r.FMTCDE),
                "main_code": s(r.CIDCDE),
                "sub_code": s(r.CNOCDE),
                "name_en": s(r.ENMCDE),
                "name_th": s(r.TNMCDE),
                "abbr": s(r.ABBCDE),
            }
            for r in rows
        ],
    }


@router.get("/ssr110/export", summary="SSR110 — Export Excel")
def ssr110_export(
    main_code: str | None = Query(None),
    status: str | None = Query(None),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
):
    data = ssr110(main_code=main_code, status=status, search=search, db=db)["data"]
    headers = ["สถานะ", "Format", "รหัสหลัก", "รหัสย่อย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "อักษรย่อ"]
    rows = [[d["status"], d["format"], d["main_code"], d["sub_code"], d["name_en"], d["name_th"], d["abbr"]] for d in data]
    return excel_response(make_excel("SSR110 รหัสเริ่มต้นระบบ", headers, rows), f"SSR110_{ts()}.xlsx")


# ── SSR120: รายละเอียดลูกหนี้ (BIKCM1) ──────────────────────────────────────

@router.get("/ssr120", summary="SSR120 — รหัสและรายละเอียดลูกหนี้ (เรียงตามรหัสลูกหนี้)")
def ssr120(
    status: str | None = Query(None),
    cust_type: str | None = Query(None),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
):
    sql = """
        SELECT "STSCM1","CNOCM1","ENMCM1","TNMCM1","TA1CM1","TA2CM1",
               "REGCM1","ARECM1","AMPCM1","CTPCM1","DTLCM1","CPSCM1",
               "CURCM1","SHPCM1","SPRCM1"
        FROM iszdta."BIKCM1"
        WHERE 1=1 {where}
        ORDER BY TRANSLATE(UPPER(TRIM("CNOCM1")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if status:
        conditions.append('"STSCM1" = :status'); params["status"] = status
    if cust_type:
        conditions.append('"CTPCM1" ILIKE :ct'); params["ct"] = f"%{cust_type}%"
    if search:
        conditions.append('("CNOCM1" ILIKE :s OR "ENMCM1" ILIKE :s OR "TNMCM1" ILIKE :s)')
        params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR120", "title": "รายงานรหัสและรายละเอียดลูกหนี้ (เรียงตามรหัสลูกหนี้)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSCM1), "cust_no": s(r.CNOCM1),
                "name_en": s(r.ENMCM1), "name_th": s(r.TNMCM1),
                "address1": s(r.TA1CM1), "address2": s(r.TA2CM1),
                "region": s(r.REGCM1), "area": s(r.ARECM1), "amphoe": s(r.AMPCM1),
                "cust_type": s(r.CTPCM1), "detailer": s(r.DTLCM1),
                "postal": s(r.CPSCM1), "currency": s(r.CURCM1),
                "ship": s(r.SHPCM1),
            }
            for r in rows
        ],
    }


@router.get("/ssr120/export", summary="SSR120 — Export Excel")
def ssr120_export(status: str | None = Query(None), cust_type: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr120(status=status, cust_type=cust_type, search=search, db=db)["data"]
    headers = ["รหัสลูกค้า", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ผู้ทำเอกสาร", "สกุลเงิน", "วิธีจัดส่ง", "สถานะ"]
    rows = [[d["cust_no"], d["name_en"], d["name_th"], d["address1"], d["region"], d["area"], d["amphoe"], d["detailer"], d["currency"], d["ship"], d["status"]] for d in data]
    return excel_response(make_excel("SSR120 รายละเอียดลูกหนี้", headers, rows), f"SSR120_{ts()}.xlsx")


# ── SSR121: รายละเอียดลูกหนี้ (BIKCM1+BIKAM3) ───────────────────────────────

@router.get("/ssr121", summary="SSR121 — รหัสและรายละเอียดลูกหนี้ (เรียงตามรหัสลูกหนี้และแผนก)")
def ssr121(
    status: str | None = Query(None),
    cust_type: str | None = Query(None),
    search: str | None = Query(None),
    db: Session = Depends(get_db),
):
    sql = """
        SELECT c."STSCM1", c."CNOCM1", c."ENMCM1", c."TNMCM1", c."TA1CM1", c."TA2CM1",
               c."REGCM1", c."ARECM1", c."AMPCM1", c."CTPCM1", c."DTLCM1", c."CPSCM1",
               c."CURCM1", c."SHPCM1"
        FROM iszdta."BIKCM1" c
        LEFT JOIN iszdta."BIKAM3" a ON c."CNOCM1" = a."CNOAM3"
        WHERE 1=1 {where}
        ORDER BY TRANSLATE(UPPER(TRIM(c."CNOCM1")), '0123456789', 'uvwxyz{{|}}~') ASC, c."DTLCM1"
    """
    conditions, params = [], {}
    if status:
        conditions.append('c."STSCM1" = :status'); params["status"] = status
    if cust_type:
        conditions.append('c."CTPCM1" ILIKE :ct'); params["ct"] = f"%{cust_type}%"
    if search:
        conditions.append('(c."CNOCM1" ILIKE :s OR c."ENMCM1" ILIKE :s OR c."TNMCM1" ILIKE :s)')
        params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR121", "title": "รายงานรหัสและรายละเอียดลูกหนี้ (เรียงตามรหัสลูกหนี้และแผนก)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSCM1), "cust_no": s(r.CNOCM1),
                "name_en": s(r.ENMCM1), "name_th": s(r.TNMCM1),
                "address1": s(r.TA1CM1), "address2": s(r.TA2CM1),
                "region": s(r.REGCM1), "area": s(r.ARECM1), "amphoe": s(r.AMPCM1),
                "cust_type": s(r.CTPCM1), "detailer": s(r.DTLCM1),
                "postal": s(r.CPSCM1), "currency": s(r.CURCM1),
                "ship": s(r.SHPCM1),
            }
            for r in rows
        ],
    }


@router.get("/ssr121/export", summary="SSR121 — Export Excel")
def ssr121_export(status: str | None = Query(None), cust_type: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr121(status=status, cust_type=cust_type, search=search, db=db)["data"]
    headers = ["รหัสลูกค้า", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ผู้ทำเอกสาร", "สกุลเงิน", "วิธีจัดส่ง", "สถานะ"]
    rows = [[d["cust_no"], d["name_en"], d["name_th"], d["address1"], d["region"], d["area"], d["amphoe"], d["detailer"], d["currency"], d["ship"], d["status"]] for d in data]
    return excel_response(make_excel("SSR121 รายละเอียดลูกหนี้", headers, rows), f"SSR121_{ts()}.xlsx")


# ── SSR130: รายละเอียดสินค้า/วัตถุดิบ (BIKCDE: IT/IS/IM) ───────────────────

@router.get("/ssr130", summary="SSR130 — รหัสและรายละเอียดสินค้า/วัตถุดิบ")
def ssr130(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "STSCDE","CIDCDE","CNOCDE","ENMCDE","TNMCDE","ABBCDE","FMTCDE"
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" IN ('IT','IS','IM','IC')
        {where}
        ORDER BY TRANSLATE(UPPER(TRIM("CIDCDE")), '0123456789', 'uvwxyz{{|}}~') ASC,
                 TRANSLATE(UPPER(TRIM("CNOCDE")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if status:
        conditions.append('"STSCDE" = :status'); params["status"] = status
    if search:
        conditions.append('("CNOCDE" ILIKE :s OR "ENMCDE" ILIKE :s OR "TNMCDE" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR130", "title": "รายงานรหัสและรายละเอียดสินค้า/วัตถุดิบ",
        "total": len(rows),
        "data": [{"status":s(r.STSCDE),"main_code":s(r.CIDCDE),"sub_code":s(r.CNOCDE),"name_en":s(r.ENMCDE),"name_th":s(r.TNMCDE),"abbr":s(r.ABBCDE)} for r in rows],
    }


@router.get("/ssr130/export")
def ssr130_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr130(status=status, search=search, db=db)["data"]
    headers = ["สถานะ", "รหัสหลัก", "รหัสย่อย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "อักษรย่อ"]
    rows = [[d["status"],d["main_code"],d["sub_code"],d["name_en"],d["name_th"],d["abbr"]] for d in data]
    return excel_response(make_excel("SSR130 รายละเอียดสินค้า", headers, rows), f"SSR130_{ts()}.xlsx")


# ── SSR140: รายละเอียดเจ้าหนี้ (BIKVM1) ─────────────────────────────────────

@router.get("/ssr140", summary="SSR140 — รหัสและรายละเอียดเจ้าหนี้ (เรียงตามรหัสเจ้าหนี้)")
def ssr140(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "STSVM1", "VNOVM1", "ENMVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1", "REGVM1", "AREVM1", "AMPVM1", "ZIPVM1", "VTPVM1"
        FROM iszdta."BIKVM1"
        WHERE 1=1 {where}
        ORDER BY TRANSLATE(UPPER(TRIM("VNOVM1")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if status:
        conditions.append('"STSVM1" = :status'); params["status"] = status
    if search:
        conditions.append('("ENMVM1" ILIKE :s OR "TNMVM1" ILIKE :s OR "TA1VM1" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    
    def get_addr(r):
        return s(r.TA1VM1) + " " + s(r.TA2VM1) + " " + s(r.TA3VM1)
        
    return {
        "report": "SSR140", "title": "รายงานรหัสและรายละเอียดเจ้าหนี้ (เรียงตามรหัสเจ้าหนี้)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSVM1), "vend_no": s(r.VNOVM1),
                "name_en": s(r.ENMVM1), "name_th": s(r.TNMVM1),
                "address": get_addr(r),
                "region": s(r.REGVM1), "area": s(r.AREVM1),
                "amphoe": s(r.AMPVM1), "zip": s(r.ZIPVM1),
                "vend_type": s(r.VTPVM1)
            }
            for r in rows
        ],
    }


@router.get("/ssr140/export")
def ssr140_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr140(status=status, search=search, db=db)["data"]
    headers = ["รหัสผู้ขาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ไปรษณีย์", "ประเภทผู้ขาย", "สถานะ"]
    rows = [[d["vend_no"], d["name_en"], d["name_th"], d["address"], d["region"], d["area"], d["amphoe"], d["zip"], d["vend_type"], d["status"]] for d in data]
    return excel_response(make_excel("SSR140 รายละเอียดเจ้าหนี้", headers, rows), f"SSR140_{ts()}.xlsx")


# ── SSR141: รายละเอียดเจ้าหนี้ (BIKVM1+BIKYM3) ───────────────────────────────

@router.get("/ssr141", summary="SSR141 — รหัสและรายละเอียดเจ้าหนี้ (เรียงตามรหัสเจ้าหนี้และแผนก)")
def ssr141(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT m1."STSVM1", m1."VNOVM1", m1."ENMVM1", m1."TNMVM1", m1."TA1VM1", m1."TA2VM1", m1."TA3VM1",
               m1."REGVM1", m1."AREVM1", m1."AMPVM1", m1."ZIPVM1", m1."VTPVM1"
        FROM iszdta."BIKYM3" ym3
        LEFT JOIN iszdta."BIKVM1" m1 ON ym3."VNOYM3" = m1."VNOVM1"
        WHERE 1=1 {where}
        ORDER BY TRANSLATE(UPPER(TRIM(ym3."VNOYM3")), '0123456789', 'uvwxyz{{|}}~') ASC, ym3."ACCYM3"
    """
    conditions, params = [], {}
    if status:
        conditions.append('m1."STSVM1" = :status'); params["status"] = status
    if search:
        conditions.append('(m1."ENMVM1" ILIKE :s OR m1."TNMVM1" ILIKE :s OR m1."TA1VM1" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    
    def get_addr(r):
        return s(r.TA1VM1) + " " + s(r.TA2VM1) + " " + s(r.TA3VM1)
        
    return {
        "report": "SSR141", "title": "รายงานรหัสและรายละเอียดเจ้าหนี้ (เรียงตามรหัสเจ้าหนี้และแผนก)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSVM1), "vend_no": s(r.VNOVM1),
                "name_en": s(r.ENMVM1), "name_th": s(r.TNMVM1),
                "address": get_addr(r),
                "region": s(r.REGVM1), "area": s(r.AREVM1),
                "amphoe": s(r.AMPVM1), "zip": s(r.ZIPVM1),
                "vend_type": s(r.VTPVM1)
            }
            for r in rows
        ],
    }


@router.get("/ssr141/export")
def ssr141_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr141(status=status, search=search, db=db)["data"]
    headers = ["รหัสผู้ขาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ไปรษณีย์", "ประเภทผู้ขาย", "สถานะ"]
    rows = [[d["vend_no"], d["name_en"], d["name_th"], d["address"], d["region"], d["area"], d["amphoe"], d["zip"], d["vend_type"], d["status"]] for d in data]
    return excel_response(make_excel("SSR141 รายละเอียดเจ้าหนี้", headers, rows), f"SSR141_{ts()}.xlsx")


# ── SSR142: รายละเอียดเจ้าหนี้ (BIKVM1) ─────────────────────────────────────

@router.get("/ssr142", summary="SSR142 — รหัสและรายละเอียดเจ้าหนี้ (เรียงตามชื่อของเจ้าหนี้)")
def ssr142(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "STSVM1", "VNOVM1", "ENMVM1", "TNMVM1", "TA1VM1", "TA2VM1", "TA3VM1", "REGVM1", "AREVM1", "AMPVM1", "ZIPVM1", "VTPVM1"
        FROM iszdta."BIKVM1"
        WHERE 1=1 {where}
        ORDER BY "TNMVM1", "VNOVM1"
    """
    conditions, params = [], {}
    if status:
        conditions.append('"STSVM1" = :status'); params["status"] = status
    if search:
        conditions.append('("ENMVM1" ILIKE :s OR "TNMVM1" ILIKE :s OR "TA1VM1" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    
    def get_addr(r):
        return s(r.TA1VM1) + " " + s(r.TA2VM1) + " " + s(r.TA3VM1)
        
    return {
        "report": "SSR142", "title": "รายงานรหัสและรายละเอียดเจ้าหนี้ (เรียงตามชื่อของเจ้าหนี้)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSVM1), "vend_no": s(r.VNOVM1),
                "name_en": s(r.ENMVM1), "name_th": s(r.TNMVM1),
                "address": get_addr(r),
                "region": s(r.REGVM1), "area": s(r.AREVM1),
                "amphoe": s(r.AMPVM1), "zip": s(r.ZIPVM1),
                "vend_type": s(r.VTPVM1)
            }
            for r in rows
        ],
    }


@router.get("/ssr142/export")
def ssr142_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr142(status=status, search=search, db=db)["data"]
    headers = ["รหัสผู้ขาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "ที่อยู่", "ภาค", "เขต", "อำเภอ/จังหวัด", "ไปรษณีย์", "ประเภทผู้ขาย", "สถานะ"]
    rows = [[d["vend_no"], d["name_en"], d["name_th"], d["address"], d["region"], d["area"], d["amphoe"], d["zip"], d["vend_type"], d["status"]] for d in data]
    return excel_response(make_excel("SSR142 รายละเอียดเจ้าหนี้", headers, rows), f"SSR142_{ts()}.xlsx")


@router.get("/ssr160", summary="SSR160 — เป้าหมายขายระบบวิเคราะห์การขาย (เรียงตามรหัสสินค้า)")
def ssr160(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "STSCDE","CIDCDE","CNOCDE","ENMCDE","TNMCDE","VA1CDE","VA2CDE","ABBCDE"
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'QS'
        {where}
        ORDER BY TRANSLATE(UPPER(TRIM("CNOCDE")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if status:
        conditions.append('"STSCDE" = :status'); params["status"] = status
    if search:
        conditions.append('("CNOCDE" ILIKE :s OR "ENMCDE" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR160", "title": "รายงานเป้าหมายขายระบบวิเคราะห์การขาย (เรียงตามรหัสสินค้า)",
        "total": len(rows),
        "data": [{"status":s(r.STSCDE),"code":s(r.CNOCDE),"name_en":s(r.ENMCDE),"name_th":s(r.TNMCDE),"val1":s(r.VA1CDE),"val2":s(r.VA2CDE),"abbr":s(r.ABBCDE)} for r in rows],
    }


@router.get("/ssr160/export")
def ssr160_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr160(status=status, search=search, db=db)["data"]
    headers = ["สถานะ", "รหัสเป้าหมาย", "ชื่อภาษาอังกฤษ", "ชื่อภาษาไทย", "มูลค่าเป้าหมาย 1", "มูลค่าเป้าหมาย 2", "อักษรย่อ"]
    rows = [[d["status"],d["code"],d["name_en"],d["name_th"],d["val1"],d["val2"],d["abbr"]] for d in data]
    return excel_response(make_excel("SSR160 เป้าหมายขาย", headers, rows), f"SSR160_{ts()}.xlsx")


# ── SSR161: เป้าหมายขาย (BIKBG2+BIKCM1) ─────────────────────────────────────

@router.get("/ssr161", summary="SSR161 — เป้าหมายขายระบบวิเคราะห์การขาย (เรียงตามรหัสลูกค้าและรหัสสินค้า)")
def ssr161(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT g."STSBG2", g."CMPBG2", g."BRNBG2", g."PRDBG2", g."CNOBG2", c."TNMCM1",
               g."Q01BG2", g."Q02BG2", g."Q03BG2", g."Q04BG2", g."Q05BG2", g."Q06BG2",
               g."Q07BG2", g."Q08BG2", g."Q09BG2", g."Q10BG2", g."Q11BG2", g."Q12BG2"
        FROM iszdta."BIKBG2" g
        LEFT JOIN iszdta."BIKCM1" c ON g."CNOBG2" = c."CNOCM1"
        WHERE 1=1 {where}
        ORDER BY TRANSLATE(UPPER(TRIM(g."CNOBG2")), '0123456789', 'uvwxyz{{|}}~') ASC,
                 TRANSLATE(UPPER(TRIM(g."PRDBG2")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if status:
        conditions.append('g."STSBG2" = :status'); params["status"] = status
    if search:
        conditions.append('(g."CNOBG2" ILIKE :s OR g."PRDBG2" ILIKE :s OR c."TNMCM1" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    
    return {
        "report": "SSR161", "title": "รายงานเป้าหมายขายระบบวิเคราะห์การขาย (เรียงตามรหัสลูกค้าและรหัสสินค้า)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.STSBG2), "company": s(r.CMPBG2), "branch": s(r.BRNBG2),
                "cust_no": s(r.CNOBG2), "cust_name": s(r.TNMCM1), "product": s(r.PRDBG2),
                "qty": [int(getattr(r, f"Q{str(m).zfill(2)}BG2", 0) or 0) for m in range(1, 13)]
            }
            for r in rows
        ],
    }


@router.get("/ssr161/export")
def ssr161_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr161(status=status, search=search, db=db)["data"]
    months = ["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."]
    headers = ["สถานะ", "บริษัท", "สาขา", "รหัสลูกค้า", "ชื่อลูกค้า", "รหัสสินค้า"] + [f"เป้าหมาย {m}" for m in months]
    rows = [[d["status"], d["company"], d["branch"], d["cust_no"], d["cust_name"], d["product"]] + d["qty"] for d in data]
    return excel_response(make_excel("SSR161 เป้าหมายขายแยกตามสินค้าลูกค้า", headers, rows), f"SSR161_{ts()}.xlsx")


# ── SSR170: มูลค่าเริ่มต้นสินค้าคงคลัง (BIKBG1) ─────────────────────────────

@router.get("/ssr170", summary="SSR170 — มูลค่าเริ่มต้นของสินค้าคงคลัง")
def ssr170(company: str | None = Query(None), branch: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "STSBG1","CMPBG1","BRNBG1","PRDBG1",
               "Q01BG1","Q02BG1","Q03BG1","Q04BG1","Q05BG1","Q06BG1",
               "Q07BG1","Q08BG1","Q09BG1","Q10BG1","Q11BG1","Q12BG1",
               "A01BG1","A02BG1","A03BG1","A04BG1","A05BG1","A06BG1",
               "A07BG1","A08BG1","A09BG1","A10BG1","A11BG1","A12BG1"
        FROM iszdta."BIKBG1"
        WHERE 1=1 {where}
        ORDER BY "CMPBG1","BRNBG1","PRDBG1"
    """
    conditions, params = [], {}
    if company:
        conditions.append('"CMPBG1" = :cmp'); params["cmp"] = company
    if branch:
        conditions.append('"BRNBG1" = :brn'); params["brn"] = branch
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    months = ["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."]
    return {
        "report": "SSR170", "title": "รายงานมูลค่าเริ่มต้นของสินค้าคงคลัง",
        "total": len(rows),
        "months": months,
        "data": [
            {
                # PostgreSQL lowercases column names from text() queries — use lowercase keys
                "status":s(getattr(r, "stsbg1", None)),"company":s(getattr(r, "cmpbg1", None)),
                "branch":s(getattr(r, "brnbg1", None)),"product":s(getattr(r, "prdbg1", None)),
                "qty": [getattr(r, f"q{str(m).zfill(2)}bg1", 0) or 0 for m in range(1,13)],
                "amt": [getattr(r, f"a{str(m).zfill(2)}bg1", 0) or 0 for m in range(1,13)],
            }
            for r in rows
        ],
    }


@router.get("/ssr170/export")
def ssr170_export(company: str | None = Query(None), branch: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr170(company=company, branch=branch, db=db)["data"]
    months = ["ม.ค.","ก.พ.","มี.ค.","เม.ย.","พ.ค.","มิ.ย.","ก.ค.","ส.ค.","ก.ย.","ต.ค.","พ.ย.","ธ.ค."]
    headers = ["สถานะ","บริษัท","สาขา","รหัสสินค้า"] + [f"Qty {m}" for m in months] + [f"Amt {m}" for m in months]
    rows = [[d["status"],d["company"],d["branch"],d["product"]] + d["qty"] + d["amt"] for d in data]
    return excel_response(make_excel("SSR170 มูลค่าเริ่มต้นสินค้า", headers, rows), f"SSR170_{ts()}.xlsx")


# ── SSR180: Frame No. (BIKSTY) ───────────────────────────────────────────────

@router.get("/ssr180", summary="SSR180 — รหัสและรายละเอียด Frame No.")
def ssr180(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "STSSTY","SERSTY","EATSTY","TATSTY","ECUSTY","TCUSTY","CNOSTY","ACCSTY","SNOSTY"
        FROM iszdta."BIKSTY"
        WHERE 1=1 {where}
        ORDER BY TRANSLATE(UPPER(TRIM("SERSTY")), '0123456789', 'uvwxyz{{|}}~') ASC
    """
    conditions, params = [], {}
    if status:
        conditions.append('"STSSTY" = :status'); params["status"] = status
    if search:
        conditions.append('("SERSTY" ILIKE :s OR "ECUSTY" ILIKE :s OR "TCUSTY" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR180", "title": "รายงานรหัสและรายละเอียด Frame No.",
        "total": len(rows),
        "data": [{"status":s(r.STSSTY),"frame_no":s(r.SERSTY),"eng_at":s(r.EATSTY),"thai_at":s(r.TATSTY),"cust_en":s(r.ECUSTY),"cust_th":s(r.TCUSTY),"cust_no":s(r.CNOSTY),"acc":s(r.ACCSTY),"seq":s(r.SNOSTY)} for r in rows],
    }


@router.get("/ssr180/export")
def ssr180_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr180(status=status, search=search, db=db)["data"]
    headers = ["สถานะ", "เลขเครื่อง/ตัวถัง", "รายละเอียดเครื่องยนต์ EN", "รายละเอียดเครื่องยนต์ TH", "ชื่อลูกค้า EN", "ชื่อลูกค้า TH", "รหัสลูกค้า", "บัญชี", "ลำดับ"]
    rows = [[d["status"],d["frame_no"],d["eng_at"],d["thai_at"],d["cust_en"],d["cust_th"],d["cust_no"],d["acc"],d["seq"]] for d in data]
    return excel_response(make_excel("SSR180 Frame No.", headers, rows), f"SSR180_{ts()}.xlsx")


# ── SSR210: การเคลื่อนไหวลูกหนี้ (BIKAM2) ───────────────────────────────────

@router.get("/ssr210", summary="SSR210 — การเคลื่อนไหวของระบบลูกหนี้")
def ssr210(
    company: str | None = Query(None), branch: str | None = Query(None),
    cust_no: str | None = Query(None), year: int | None = Query(None),
    status: str | None = Query(None), search: str | None = Query(None),
    page: int = Query(1, ge=1), page_size: int = Query(50, le=200),
    db: Session = Depends(get_db),
):
    sql_base = """
        FROM iszdta."BIKAM2"
        WHERE 1=1 {where}
    """
    conditions, params = [], {}
    if company:  conditions.append('"CMPAM2" = :cmp');  params["cmp"] = company
    if branch:   conditions.append('"BRNAM2" = :brn');  params["brn"] = branch
    if cust_no:  conditions.append('"CNOAM2" ILIKE :cn'); params["cn"] = f"%{cust_no}%"
    if year:     conditions.append('"YARAM2" = :yr');   params["yr"] = year
    if status:   conditions.append('"STSAM2" = :sts');  params["sts"] = status
    if search:   conditions.append('"RDNAM2" ILIKE :s'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""

    total = db.execute(text(f"SELECT COUNT(*) {sql_base.format(where=where)}"), params).scalar()
    rows = db.execute(text(
        f'SELECT "STSAM2","YARAM2","CMPAM2","BRNAM2","CNOAM2","RDNAM2","RSQAM2","RDTAM2","DCDAM2","DNOAM2","SEQAM2","AMTAM2","ACYAM2","PAYAM2","BNKAM2","SERAM2" '
        f"{sql_base.format(where=where)} ORDER BY \"YARAM2\" DESC, \"RDNAM2\", \"RSQAM2\" LIMIT :lim OFFSET :off"
    ), {**params, "lim": page_size, "off": (page - 1) * page_size}).fetchall()

    return {
        "report": "SSR210", "title": "รายงานการเคลื่อนไหวของระบบลูกหนี้",
        "total": total, "page": page, "page_size": page_size,
        "data": [
            {
                "status":s(r.STSAM2),"year":r.YARAM2,"company":s(r.CMPAM2),"branch":s(r.BRNAM2),
                "cust_no":s(r.CNOAM2),"doc_no":s(r.RDNAM2).strip(),"seq":r.RSQAM2,
                "rec_date":r.RDTAM2,"doc_type":s(r.DCDAM2),"orig_doc_no":s(r.DNOAM2),
                "orig_seq":r.SEQAM2,"pay_amt":float(r.AMTAM2 or 0),"adj_amt":float(r.ACYAM2 or 0),
                "pay_method":s(r.PAYAM2),"bank":s(r.BNKAM2),"cheque":s(r.SERAM2),
            }
            for r in rows
        ],
    }


@router.get("/ssr210/export")
def ssr210_export(company: str | None = Query(None), branch: str | None = Query(None), cust_no: str | None = Query(None), year: int | None = Query(None), status: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr210(company=company, branch=branch, cust_no=cust_no, year=year, status=status, page=1, page_size=5000, db=db)["data"]
    headers = ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสลูกค้า", "เลขที่เอกสาร", "ลำดับ", "วันที่ชำระ", "ประเภทเอกสาร", "อ้างอิงเอกสารเดิม", "ยอดรับชำระ", "ยอดปรับปรุง/ส่วนลด", "วิธีการชำระเงิน", "ธนาคาร", "เลขที่เช็ค"]
    rows = [[d["status"],d["year"],d["company"],d["branch"],d["cust_no"],d["doc_no"],d["seq"],d["rec_date"],d["doc_type"],d["orig_doc_no"],d["pay_amt"],d["adj_amt"],d["pay_method"],d["bank"],d["cheque"]] for d in data]
    return excel_response(make_excel("SSR210 การเคลื่อนไหวลูกหนี้", headers, rows), f"SSR210_{ts()}.xlsx")


# ── SSR230: การเคลื่อนไหวเจ้าหนี้ (BIKOM3) ──────────────────────────────────

@router.get("/ssr230", summary="SSR230 — การเคลื่อนไหวของระบบเจ้าหนี้")
def ssr230(
    company: str | None = Query(None), branch: str | None = Query(None),
    vend_no: str | None = Query(None), year: int | None = Query(None),
    status: str | None = Query(None),
    page: int = Query(1, ge=1), page_size: int = Query(50, le=200),
    db: Session = Depends(get_db),
):
    sql_base = 'FROM iszdta."BIKOM3" WHERE 1=1 {where}'
    conditions, params = [], {}
    if company: conditions.append('"CMPOM3" = :cmp'); params["cmp"] = company
    if branch:  conditions.append('"BRNOM3" = :brn'); params["brn"] = branch
    if vend_no: conditions.append('"VNOOM3" ILIKE :vn'); params["vn"] = f"%{vend_no}%"
    if year:    conditions.append('"YAROM3" = :yr');  params["yr"] = year
    if status:  conditions.append('"STSOM3" = :sts'); params["sts"] = status
    where = ("AND " + " AND ".join(conditions)) if conditions else ""

    total = db.execute(text(f"SELECT COUNT(*) {sql_base.format(where=where)}"), params).scalar()
    rows = db.execute(text(
        f'SELECT "STSOM3","YAROM3","CMPOM3","BRNOM3","DCDOM3","ORDOM3","SEQOM3","ODTOM3","VNOOM3","UC1OM3","NTEOM3","VTPOM3","REGOM3","AREOM3","AMPOM3" '
        f"{sql_base.format(where=where)} ORDER BY \"YAROM3\" DESC,\"ORDOM3\",\"SEQOM3\" LIMIT :lim OFFSET :off"
    ), {**params, "lim": page_size, "off": (page - 1) * page_size}).fetchall()

    return {
        "report": "SSR230", "title": "รายงานการเคลื่อนไหวของระบบเจ้าหนี้",
        "total": total, "page": page, "page_size": page_size,
        "data": [
            {
                "status":s(r.STSOM3),"year":r.YAROM3,"company":s(r.CMPOM3),"branch":s(r.BRNOM3),
                "doc_type":s(r.DCDOM3),"doc_no":str(r.ORDOM3 or ""),"seq":r.SEQOM3,
                "pay_date":r.ODTOM3,"vend_no":s(r.VNOOM3),"pay_amt":float(r.UC1OM3 or 0),
                "note":s(r.NTEOM3),"pay_type":s(r.VTPOM3),
                "region":s(r.REGOM3),"area":s(r.AREOM3),"amphoe":s(r.AMPOM3),
            }
            for r in rows
        ],
    }


@router.get("/ssr230/export")
def ssr230_export(company: str | None = Query(None), branch: str | None = Query(None), vend_no: str | None = Query(None), year: int | None = Query(None), status: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr230(company=company, branch=branch, vend_no=vend_no, year=year, status=status, page=1, page_size=5000, db=db)["data"]
    headers = ["สถานะ", "ปี", "บริษัท", "สาขา", "ประเภทเอกสาร", "เลขที่ใบสำคัญ", "ลำดับ", "วันที่จ่ายชำระ", "รหัสเจ้าหนี้", "ยอดเงินที่จ่าย", "หมายเหตุ", "ประเภทการชำระ"]
    rows = [[d["status"],d["year"],d["company"],d["branch"],d["doc_type"],d["doc_no"],d["seq"],d["pay_date"],d["vend_no"],d["pay_amt"],d["note"],d["pay_type"]] for d in data]
    return excel_response(make_excel("SSR230 การเคลื่อนไหวเจ้าหนี้", headers, rows), f"SSR230_{ts()}.xlsx")


# ── SSR220: ยอดค้างชำระลูกหนี้คงเหลือ (BIKAM1) ────────────────────────────────

@router.get("/ssr220", summary="SSR220 — รายงานความเคลื่อนไหวระบบลูกหนี้ (AR Outstanding)")
def ssr220(
    company: str | None = Query(None), branch: str | None = Query(None),
    cust_no: str | None = Query(None), status: str | None = Query(None),
    balance_only: bool = Query(False, description="แสดงเฉพาะที่มียอดค้าง > 0"),
    page: int = Query(1, ge=1), page_size: int = Query(100, le=500),
    db: Session = Depends(get_db),
):
    """รายงานยอดค้างชำระลูกหนี้คงเหลือ — BIKAM1 (AR Outstanding)"""
    conds, params = [], {}
    if company: conds.append('"CMPAM1" = :cmp'); params["cmp"] = company
    if branch:  conds.append('"BRNAM1" = :brn'); params["brn"] = branch
    if cust_no: conds.append('"CNOAM1" ILIKE :cn'); params["cn"] = f"%{cust_no}%"
    if status:  conds.append('"STSAM1" = :sts'); params["sts"] = status
    if balance_only: conds.append('"BALAM1" > 0')
    where = ("AND " + " AND ".join(conds)) if conds else ""

    base = f'FROM iszdta."BIKAM1" WHERE 1=1 {where}'
    total = db.execute(text(f"SELECT COUNT(*) {base}"), params).scalar() or 0
    rows = db.execute(text(
        f'SELECT "STSAM1","YARAM1","CMPAM1","BRNAM1","CNOAM1","DCDAM1","DNOAM1","SEQAM1",'
        f'"AMTAM1","BALAM1","IDTAM1","DDTAM1","DEPAM1","PAYAM1" '
        f'FROM iszdta."BIKAM1" '
        f'WHERE 1=1 {where} ORDER BY "YARAM1","CMPAM1","BRNAM1","CNOAM1","DNOAM1" '
        f'LIMIT :lim OFFSET :off'
    ), {**params, "lim": page_size, "off": (page - 1) * page_size}).fetchall()

    def fmt_date(n):
        if not n: return None
        ns = str(int(n)).zfill(6)
        yy, mm, dd = ns[0:2], ns[2:4], ns[4:6]
        return f"{dd}/{mm}/{yy}"

    return {
        "report": "SSR220", "title": "รายงานยอดค้างชำระลูกหนี้คงเหลือ (AR Outstanding)",
        "total": total, "page": page, "page_size": page_size,
        "data": [
            {
                "status": s(r.STSAM1), "year": r.YARAM1,
                "company": s(r.CMPAM1), "branch": s(r.BRNAM1),
                "cust_no": s(r.CNOAM1), "doc_type": s(r.DCDAM1),
                "doc_no": s(r.DNOAM1), "seq": r.SEQAM1,
                "orig_amt": float(r.AMTAM1 or 0), "balance": float(r.BALAM1 or 0),
                "doc_date": fmt_date(r.IDTAM1), "due_date": fmt_date(r.DDTAM1),
                "dep_code": s(r.DEPAM1), "pay_method": s(r.PAYAM1),
            }
            for r in rows
        ],
    }


@router.get("/ssr220/export")
def ssr220_export(
    company: str | None = Query(None), branch: str | None = Query(None),
    cust_no: str | None = Query(None), status: str | None = Query(None),
    balance_only: bool = Query(False), db: Session = Depends(get_db),
):
    data = ssr220(company=company, branch=branch, cust_no=cust_no, status=status,
                  balance_only=balance_only, page=1, page_size=5000, db=db)["data"]
    headers = ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสลูกค้า", "ประเภทเอกสาร",
               "เลขที่เอกสาร", "ลำดับ", "ยอดเงินต้น", "ยอดคงเหลือ",
               "วันที่เอกสาร", "ครบกำหนด", "แผนก", "วิธีชำระ"]
    rows = [[d["status"],d["year"],d["company"],d["branch"],d["cust_no"],d["doc_type"],
             d["doc_no"],d["seq"],d["orig_amt"],d["balance"],
             d["doc_date"],d["due_date"],d["dep_code"],d["pay_method"]] for d in data]
    return excel_response(make_excel("SSR220 ยอดค้างชำระลูกหนี้", headers, rows), f"SSR220_{ts()}.xlsx")


# ── SSR240: ยอดค้างชำระเจ้าหนี้คงเหลือ (BIKYM1) ────────────────────────────────

@router.get("/ssr240", summary="SSR240 — รายงานความเคลื่อนไหวระบบเจ้าหนี้ (AP Outstanding)")
def ssr240(
    company: str | None = Query(None), branch: str | None = Query(None),
    vend_no: str | None = Query(None), status: str | None = Query(None),
    balance_only: bool = Query(False, description="แสดงเฉพาะที่มียอดค้าง > 0"),
    page: int = Query(1, ge=1), page_size: int = Query(100, le=500),
    db: Session = Depends(get_db),
):
    """รายงานยอดค้างชำระเจ้าหนี้คงเหลือ — BIKYM1 (AP Outstanding)"""
    conds, params = [], {}
    if company: conds.append('"CMPYM1" = :cmp'); params["cmp"] = company
    if branch:  conds.append('"BRNYM1" = :brn'); params["brn"] = branch
    if vend_no: conds.append('"VNOYM1" ILIKE :vn'); params["vn"] = f"%{vend_no}%"
    if status:  conds.append('"STSYM1" = :sts'); params["sts"] = status
    if balance_only: conds.append('"BALYM1" > 0')
    where = ("AND " + " AND ".join(conds)) if conds else ""

    base = f'FROM iszdta."BIKYM1" WHERE 1=1 {where}'
    total = db.execute(text(f"SELECT COUNT(*) {base}"), params).scalar() or 0
    rows = db.execute(text(
        f'SELECT "STSYM1","YARYM1","CMPYM1","BRNYM1","VNOYM1","DNOYM1","DCDYM1",'
        f'"AMTYM1","BALYM1","IDTYM1","DDTYM1","DEPYM1","VTPYM1","POYM1","SERYM1" '
        f'FROM iszdta."BIKYM1" '
        f'WHERE 1=1 {where} '
        f'ORDER BY "YARYM1","CMPYM1","BRNYM1","VNOYM1","DNOYM1" '
        f'LIMIT :lim OFFSET :off'
    ), {**params, "lim": page_size, "off": (page - 1) * page_size}).fetchall()

    def fmt_date_n(n):
        if not n or n == 0: return None
        ns = str(int(n)).zfill(6)
        yy, mm, dd = ns[0:2], ns[2:4], ns[4:6]
        return f"{dd}/{mm}/{yy}"

    return {
        "report": "SSR240", "title": "รายงานยอดค้างชำระเจ้าหนี้คงเหลือ (AP Outstanding)",
        "total": total, "page": page, "page_size": page_size,
        "data": [
            {
                "status": s(r.STSYM1), "year": r.YARYM1,
                "company": s(r.CMPYM1), "branch": s(r.BRNYM1),
                "vend_no": s(r.VNOYM1), "doc_no": s(r.DNOYM1),
                "doc_type": s(r.DCDYM1),
                "orig_amt": float(r.AMTYM1 or 0), "balance": float(r.BALYM1 or 0),
                "doc_date": fmt_date_n(r.IDTYM1), "due_date": fmt_date_n(r.DDTYM1),
                "dep_code": s(r.DEPYM1), "vend_type": s(r.VTPYM1),
                "po_no": r.POYM1, "chassis_no": s(r.SERYM1),
            }
            for r in rows
        ],
    }


@router.get("/ssr240/export")
def ssr240_export(
    company: str | None = Query(None), branch: str | None = Query(None),
    vend_no: str | None = Query(None), status: str | None = Query(None),
    balance_only: bool = Query(False), db: Session = Depends(get_db),
):
    data = ssr240(company=company, branch=branch, vend_no=vend_no, status=status,
                  balance_only=balance_only, page=1, page_size=5000, db=db)["data"]
    headers = ["สถานะ", "ปี", "บริษัท", "สาขา", "รหัสเจ้าหนี้", "เลขที่เอกสาร",
               "ประเภทเอกสาร", "ยอดเงินต้น", "ยอดคงเหลือ",
               "วันที่เอกสาร", "ครบกำหนด", "แผนก", "ประเภทผู้ขาย", "เลขที่ P.O.", "เลขตัวถัง"]
    rows = [[d["status"],d["year"],d["company"],d["branch"],d["vend_no"],d["doc_no"],
             d["doc_type"],d["orig_amt"],d["balance"],
             d["doc_date"],d["due_date"],d["dep_code"],d["vend_type"],d["po_no"],d["chassis_no"]] for d in data]
    return excel_response(make_excel("SSR240 ยอดค้างชำระเจ้าหนี้", headers, rows), f"SSR240_{ts()}.xlsx")


# ── SSR150: สินค้าและวัตถุดิบคงเหลือ (ทั่วไป) ───────────────────────────────

@router.get("/ssr150", summary="SSR150 — สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (ทั่วไป)")
def ssr150(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "status", "company", "item_no", "thai_name_line1", "eng_name_line1", "unit_name_th1", "std_cost1", "avg_cost1", "price1", "def_whs"
        FROM iszdta.setup_products
        WHERE cal_depreciation = 'N' {where}
        ORDER BY "item_no"
    """
    conditions, params = [], {}
    if status:
        conditions.append('"status" = :status'); params["status"] = status
    if search:
        conditions.append('("item_no" ILIKE :s OR "thai_name_line1" ILIKE :s OR "eng_name_line1" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR150", "title": "รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (สินค้าประเภททั่วไป)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.status), "company": s(r.company), "item_no": s(r.item_no),
                "thai_name": s(r.thai_name_line1), "eng_name": s(r.eng_name_line1),
                "unit": s(r.unit_name_th1), "std_cost": float(r.std_cost1 or 0),
                "avg_cost": float(r.avg_cost1 or 0), "price": float(r.price1 or 0),
                "def_whs": s(r.def_whs)
            }
            for r in rows
        ],
    }


@router.get("/ssr150/export")
def ssr150_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr150(status=status, search=search, db=db)["data"]
    headers = ["สถานะ", "บริษัท", "รหัสสินค้า", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "หน่วยนับ", "ทุนมาตรฐาน", "ทุนเฉลี่ย", "ราคาขาย", "คลังสินค้าหลัก"]
    rows = [[d["status"], d["company"], d["item_no"], d["thai_name"], d["eng_name"], d["unit"], d["std_cost"], d["avg_cost"], d["price"], d["def_whs"]] for d in data]
    return excel_response(make_excel("SSR150 สินค้าทั่วไปคงเหลือเพื่อตรวจนับ", headers, rows), f"SSR150_{ts()}.xlsx")


# ── SSR151: สินค้าและวัตถุดิบคงเหลือ (ทรัพย์สิน) ─────────────────────────────

@router.get("/ssr151", summary="SSR151 — สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (ทรัพย์สิน)")
def ssr151(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    sql = """
        SELECT "status", "company", "item_no", "thai_name_line1", "eng_name_line1", "unit_name_th1", "std_cost1", "avg_cost1", "price1", "def_whs"
        FROM iszdta.setup_products
        WHERE cal_depreciation = 'Y' {where}
        ORDER BY "item_no"
    """
    conditions, params = [], {}
    if status:
        conditions.append('"status" = :status'); params["status"] = status
    if search:
        conditions.append('("item_no" ILIKE :s OR "thai_name_line1" ILIKE :s OR "eng_name_line1" ILIKE :s)'); params["s"] = f"%{search}%"
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    rows = db.execute(text(sql.format(where=where)), params).fetchall()
    return {
        "report": "SSR151", "title": "รายงาน สินค้าและวัตถุดิบคงเหลือ เพื่อตรวจนับสินค้า (สินค้าประเภททรัพย์สิน)",
        "total": len(rows),
        "data": [
            {
                "status": s(r.status), "company": s(r.company), "item_no": s(r.item_no),
                "thai_name": s(r.thai_name_line1), "eng_name": s(r.eng_name_line1),
                "unit": s(r.unit_name_th1), "std_cost": float(r.std_cost1 or 0),
                "avg_cost": float(r.avg_cost1 or 0), "price": float(r.price1 or 0),
                "def_whs": s(r.def_whs)
            }
            for r in rows
        ],
    }


@router.get("/ssr151/export")
def ssr151_export(status: str | None = Query(None), search: str | None = Query(None), db: Session = Depends(get_db)):
    data = ssr151(status=status, search=search, db=db)["data"]
    headers = ["สถานะ", "บริษัท", "รหัสสินค้า", "ชื่อภาษาไทย", "ชื่อภาษาอังกฤษ", "หน่วยนับ", "ทุนมาตรฐาน", "ทุนเฉลี่ย", "ราคาขาย", "คลังสินค้าหลัก"]
    rows = [[d["status"], d["company"], d["item_no"], d["thai_name"], d["eng_name"], d["unit"], d["std_cost"], d["avg_cost"], d["price"], d["def_whs"]] for d in data]
    return excel_response(make_excel("SSR151 สินค้าทรัพย์สินคงเหลือเพื่อตรวจนับ", headers, rows), f"SSR151_{ts()}.xlsx")

