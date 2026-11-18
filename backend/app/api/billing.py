"""
Customer Billing & General Sales (CUS) API Router
Blueprint: IBM AS/400 Library ISZLIB/CUSSRC & DAYSRC
Programs: ARM110C, ARM120C, ARM130C, ARM140C, ARM150C, ARP110C, BIL120C, BIL130C, BIL140C, BLR210C, BLR220C, BLR260C
Database: PostgreSQL schema iszdta (BIKOM1, BIKOT1, BIKOM2, BIKAM1, BIKAM2, BIKCM1, BIKPM1)
"""
import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.api.arm130_service import (
    list_arm130_pending_orders,
    _write_arm130_records,
    _check_arm130_editable,
    _reverse_arm130_effects,
    _validate_gl_period,
    _parse_strict_dmy_to_ymd,
    enrich_arm130_detail,
)
from app.api.arm140_service import (
    Arm140SaveRequest,
    Arm140CancelRequest,
    list_arm140_employees,
    list_arm140_fixed_assets,
    list_arm140_vehicle_requests,
    lookup_arm140_product_stock,
    list_arm140_invoices,
    get_arm140_invoice_detail,
    create_arm140_invoice,
    update_arm140_invoice,
    cancel_arm140_invoice,
    reprint_arm140_invoice,
)
from app.api.arm150_service import (
    Arm150SaveRequest,
    Arm150CancelRequest,
    get_arm150_options,
    preview_arm150_next_doc_no,
    lookup_arm150_parties,
    lookup_arm150_products,
    lookup_arm150_chassis,
    lookup_arm150_open_invoices,
    get_arm150_reference_invoice_items,
    list_arm150_documents,
    get_arm150_document_detail,
    create_arm150_document,
    update_arm150_document,
    cancel_arm150_document,
    reprint_arm150_document,
)
from app.api.arm110_service import (
    create_arm110_order,
    update_arm110_order,
    mark_arm110_order_printed,
    reverse_arm110_bikam3_on_cancel,
    upsert_bikscp,
    get_arm110_vat_rate,
    compute_arm110_vat_breakdown,
)


router = APIRouter()


def format_as400_date(num_date: Optional[int]) -> str:
    """Format YYMMDD or YYYYMMDD to DD/MM/YY AS/400 standard string"""
    if not num_date or num_date == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        yy, mm, dd = s[0:2], s[2:4], s[4:6]
        return f"{dd}/{mm}/{yy}"
    elif len(s) == 8:
        yyyy, mm, dd = s[0:4], s[4:6], s[6:8]
        return f"{dd}/{mm}/{yyyy[-2:]}"
    return str(num_date)


def parse_date_to_as400_yymmdd(d_str: Optional[Any]) -> int:
    """Parse date string (DD/MM/YY, DD/MM/YYYY, or YYYY-MM-DD) into AS/400 numeric YYMMDD."""
    if not d_str:
        now = datetime.datetime.now()
        return int(now.strftime("%y%m%d"))
    if isinstance(d_str, (int, float, Decimal)):
        return int(d_str)
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY/MM/DD
            yy = parts[0][2:4]
            mm = parts[1].zfill(2)
            dd = parts[2].zfill(2)
            return int(f"{yy}{mm}{dd}")
        else:  # DD/MM/YY or DD/MM/YYYY
            dd = parts[0].zfill(2)
            mm = parts[1].zfill(2)
            yy = parts[2][-2:]
            return int(f"{yy}{mm}{dd}")
    now = datetime.datetime.now()
    return int(now.strftime("%y%m%d"))


# ─── Helper: AS/400 BIKNB1 Monthly Running Number (Rule 2 & Rule 28) ─────────
def _get_next_nb1_number(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_code: str,
    date_str: Optional[Any],
    lock_row: bool = True,
) -> tuple[int, int, int, str]:
    """
    Strictly read next document number from iszdta."BIKNB1" monthly column (N01NB1..N12NB1).
    Rule 2 & Rule 28: Never use SELECT MAX + 1 on transaction tables!
    Uses FOR UPDATE row-level lock during write transactions to prevent duplicate numbers.
    Returns (next_num, month_val, year_val, col_name).
    """
    yymmdd = str(parse_date_to_as400_yymmdd(date_str)).zfill(6)
    year_val = int(yymmdd[0:2]) if yymmdd[0:2].isdigit() else 26
    month_val = int(yymmdd[2:4]) if yymmdd[2:4].isdigit() else 10
    if month_val < 1 or month_val > 12:
        month_val = 10
    col_name = f"N{str(month_val).zfill(2)}NB1"
    for_update_clause = "FOR UPDATE" if lock_row else ""

    sql_nb = text(f"""
        SELECT "{col_name}"
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
        LIMIT 1
        {for_update_clause}
    """)
    curr_num = db.execute(sql_nb, {
        "cmp": (company_code or "99").strip(),
        "brn": (branch_code or "00").strip(),
        "dcd": (doc_code or "101").strip(),
        "yar": year_val,
    }).scalar()

    base_num = month_val * 10000
    if curr_num is not None and int(curr_num) >= base_num:
        next_num = int(curr_num) + 1
    else:
        next_num = base_num + 1

    if lock_row and (doc_code or "").strip() == "101" and (next_num >= 999999 or next_num > base_num + 9999):
        raise HTTPException(
            status_code=400,
            detail=f"เลขที่ใบคำสั่งซื้อลูกค้าประจำเดือน {month_val:02d}/{year_val:02d} เต็มช่วงเลขที่เอกสารแล้ว",
        )

    return next_num, month_val, year_val, col_name


def _update_nb1_number(
    db: Session,
    company_code: str,
    branch_code: str,
    doc_code: str,
    year_val: int,
    col_name: str,
    allocated_num: int,
) -> None:
    """Update the monthly running number column in iszdta.\"BIKNB1\"."""
    sql_upd = text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col_name}" = :num
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :yar
    """)
    res = db.execute(sql_upd, {
        "num": allocated_num,
        "cmp": (company_code or "99").strip(),
        "brn": (branch_code or "00").strip(),
        "dcd": (doc_code or "101").strip(),
        "yar": year_val,
    })
    if res.rowcount == 0:
        sql_ins = text(f"""
            INSERT INTO iszdta."BIKNB1" ("CMPNB1", "BRNNB1", "YARNB1", "DCDNB1", "{col_name}")
            VALUES (:cmp, :brn, :yar, :dcd, :num)
        """)
        db.execute(sql_ins, {
            "cmp": (company_code or "99").strip()[:2],
            "brn": (branch_code or "00").strip()[:2],
            "yar": year_val,
            "dcd": (doc_code or "101").strip()[:3],
            "num": allocated_num,
        })


@router.get("/next-doc-no")
def get_next_billing_doc_no(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    doc_code: str = Query("101"),
    doc_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Preview next document number from iszdta."BIKNB1" monthly column (N01NB1..N12NB1)
    for ARM110C ('101'), ARM130C/ARM140C ('111','112','115','175'), and ARM150C ('151','153','154','131','133','417').
    """
    next_num, month_val, year_val, col_name = _get_next_nb1_number(
        db, company_code, branch_code, doc_code, doc_date, lock_row=False
    )
    return {
        "next_doc_no": next_num,
        "next_doc_no_formatted": str(next_num),
        "next_doc_no_6digit": str(next_num).zfill(6),
        "month": month_val,
        "year": year_val,
        "column": col_name,
        "doc_code": doc_code,
    }


def _parse_strict_date_yymmdd(d_str: Optional[str], field_label: str) -> int:
    """Validate real calendar date (DD/MM/YY, DD/MM/YYYY, YYYY-MM-DD) and return YYMMDD int."""
    if not d_str or not str(d_str).strip():
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{field_label}ให้ถูกต้อง (วว/ดด/ปป)")
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise HTTPException(status_code=400, detail=f"รูปแบบ{field_label}ไม่ถูกต้อง กรุณาระบุเป็น วว/ดด/ปป")
    if len(parts[0]) == 4:
        yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
    else:
        dd, mm = int(parts[0]), int(parts[1])
        yr_raw = int(parts[2])
        if len(parts[2]) == 2:
            yyyy = 2000 + yr_raw
        elif yr_raw >= 2400:
            yyyy = yr_raw - 543
        else:
            yyyy = yr_raw
    try:
        dt_obj = datetime.date(yyyy, mm, dd)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{field_label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง")
    yy_str = str(dt_obj.year)[-2:]
    return int(f"{yy_str}{dt_obj.month:02d}{dt_obj.day:02d}")


def _validate_txn_month_matches_date(txn_month: Optional[str], odt_yymmdd: int) -> None:
    """AS/400 ARM110 CHK03 (lines 908-913): Order date MM/YY must match SCRN01 transaction month."""
    if not txn_month or not str(txn_month).strip():
        return
    raw = str(txn_month).strip().replace("-", "/")
    parts = raw.split("/")
    if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
        raise HTTPException(status_code=400, detail="รูปแบบประจำเดือนไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
    mm = int(parts[0])
    yy = int(parts[1][-2:])
    if mm < 1 or mm > 12:
        raise HTTPException(status_code=400, detail="ประจำเดือนต้องอยู่ระหว่าง 01 ถึง 12")
    odt_s = str(odt_yymmdd).zfill(6)
    odt_yy = int(odt_s[0:2])
    odt_mm = int(odt_s[2:4])
    if mm != odt_mm or yy != odt_yy:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ใบสั่งขายต้องอยู่ในงวดประจำเดือน {mm:02d}/{yy:02d} ที่ระบุไว้",
        )


def _get_arm110_customer_geo(db: Session, raw_cno: str) -> Dict[str, str]:
    """Fetch customer profile & territory codes from iszdta.\"BIKCM1\" (or BIKSV1 fallback)."""
    cno = (raw_cno or "").replace("-", "").strip()[:7]
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    row = db.execute(
        text("""
            SELECT
                TRIM("CNOCM1") AS cno,
                TRIM(COALESCE("TNMCM1", '')) AS tnm,
                TRIM(COALESCE("REGCM1", '')) AS reg,
                TRIM(COALESCE("ARECM1", '')) AS are,
                TRIM(COALESCE("SUBCM1", '')) AS sub,
                TRIM(COALESCE("AMPCM1", '')) AS amp,
                TRIM(COALESCE("CTPCM1", '')) AS ctp,
                TRIM(COALESCE("CPSCM1", '')) AS cps,
                TRIM(COALESCE("DTLCM1", '')) AS dtl
            FROM iszdta."BIKCM1"
            WHERE TRIM("CNOCM1") = :cno
            LIMIT 1
        """),
        {"cno": cno},
    ).mappings().first()
    if row:
        amp_val = (row["amp"] or "")[:2]
        return {
            "cno": (row["cno"] or cno)[:7],
            "tnm": row["tnm"] or cno,
            "reg": (row["reg"] or "")[:1],
            "are": (row["are"] or "")[:1],
            "sub": (row["sub"] or "")[:1],
            "amp": amp_val,
            "sap": amp_val[:1],
            "ctp": (row["ctp"] or "")[:2],
            "cps": (row["cps"] or "")[:4],
            "dtl": (row["dtl"] or "")[:4],
        }
    sv_row = db.execute(
        text("""
            SELECT TRIM("CNOSV1") AS cno, TRIM(COALESCE("TNMSV1", '')) AS tnm
            FROM iszdta."BIKSV1"
            WHERE TRIM("CNOSV1") = :cno AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            LIMIT 1
        """),
        {"cno": cno},
    ).mappings().first()
    if sv_row:
        return {
            "cno": (sv_row["cno"] or cno)[:7],
            "tnm": sv_row["tnm"] or cno,
            "reg": "",
            "are": "",
            "sub": "",
            "amp": "",
            "sap": "",
            "ctp": "",
            "cps": "",
            "dtl": "",
        }
    raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกค้า {raw_cno.strip()} ในระบบ")


def _ensure_and_sync_bikam3(
    db: Session,
    cno: str,
    cmp: str,
    dep: str,
    geo: Dict[str, str],
    dtl: str,
    crt: int,
    delta_sales_baht: float,
) -> None:
    """
    AS/400 ARM110 ADDAM3 (lines 4904-4954) + UPDSF1 YSLAM3 accumulator (lines 2338-2352).
    Ensures (CNOAM3, ACCAM3=CMP+DEP) exists in iszdta."BIKAM3" and adjusts YSLAM3 by delta_sales_baht.
    """
    cno_clean = (cno or "").strip()[:7]
    acc_code = f"{(cmp or '99').strip()[:2]}{(dep or '62').strip()[:2]}"[:4]
    if not cno_clean or not acc_code:
        return

    existing = db.execute(
        text("""
            SELECT "YSLAM3"
            FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            LIMIT 1
        """),
        {"cno": cno_clean, "acc": acc_code},
    ).mappings().first()

    safe_crt = max(0, min(999, int(crt or 0)))
    delta_val = round(float(delta_sales_baht or 0.0), 2)

    if existing:
        db.execute(
            text("""
                UPDATE iszdta."BIKAM3"
                SET "STSAM3" = 'A',
                    "YSLAM3" = ROUND(CAST(COALESCE("YSLAM3", 0) + :delta AS NUMERIC), 2)
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            """),
            {"delta": delta_val, "cno": cno_clean, "acc": acc_code},
        )
    else:
        base_am3 = db.execute(
            text("""
                SELECT "CRTAM3", "CRLAM3"
                FROM iszdta."BIKAM3"
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = '0000'
                LIMIT 1
            """),
            {"cno": cno_clean},
        ).mappings().first()
        base_crt = int(base_am3["CRTAM3"] or safe_crt) if base_am3 else safe_crt
        base_crt = max(0, min(999, base_crt))
        base_crl = int(base_am3["CRLAM3"] or 0) if base_am3 else 0
        base_crl = max(0, min(999999999, base_crl))
        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM3" (
                    "STSAM3", "CNOAM3", "ACCAM3",
                    "REGAM3", "AREAM3", "SUBAM3", "AMPAM3", "CTPAM3", "DTLAM3",
                    "CRTAM3", "CRLAM3",
                    "BFIAM3", "MINAM3", "MRCAM3", "MCHAM3", "MDNAM3", "MCNAM3",
                    "MAJAM3", "MDSAM3", "MITAM3", "PDCAM3", "UNCAM3", "CQRAM3",
                    "ADNAM3", "ACNAM3", "ARCAM3", "YSLAM3", "YRCAM3"
                ) VALUES (
                    'A', :cno, :acc,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :crt, :crl,
                    0, 0, 0, 0, 0, 0,
                    0, 0, 0, 0, 0, 0,
                    0, 0, 0, :ysl, 0
                )
            """),
            {
                "cno": cno_clean,
                "acc": acc_code,
                "reg": (geo.get("reg") or "")[:1],
                "are": (geo.get("are") or "")[:1],
                "sub": (geo.get("sub") or "")[:1],
                "amp": (geo.get("amp") or "")[:2],
                "ctp": (geo.get("ctp") or "")[:2],
                "dtl": (dtl or geo.get("dtl") or "")[:4],
                "crt": base_crt,
                "crl": base_crl,
                "ysl": max(0.0, delta_val),
            },
        )


def _normalize_arm110_item(
    db: Session,
    it: "CreateOrderItemRequest",
    lst_pct: float,
    default_whs: str,
    line_no: int,
) -> Dict[str, Any]:
    """
    AS/400 ARM110 CHK05 (lines 1844-1998):
    - Validates product code in BIKPM1 (plus promo KB-500) and optional color code in BIKCDE ('IC'/'CL')
    - Normalizes (QO1, QO2) using CVTPM1 (WCVT) when QO2 >= WCVT
    - Cross-calculates UP1 / UP2 when WCVT > 1 and only one price is entered
    - Computes integer production allowance QP1 / QP2
    """
    prd = (it.product_code or "").strip()[:20]
    if not prd:
        raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: กรุณาระบุรหัสสินค้า")

    if prd == "KB-500":
        wcvt = 0
        ut2 = ""
        pm_whs = "MKS"
    else:
        pm_row = db.execute(
            text("""
                SELECT
                    TRIM("ITNPM1") AS itn,
                    COALESCE("CVTPM1", 0) AS cvt,
                    TRIM(COALESCE("UT2PM1", '')) AS ut2,
                    TRIM(COALESCE("WHSPM1", '')) AS whs
                FROM iszdta."BIKPM1"
                WHERE TRIM("ITNPM1") = :prd
                LIMIT 1
            """),
            {"prd": prd},
        ).mappings().first()
        if not pm_row:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: ไม่พบรหัสสินค้า {prd} ในระบบ")
        wcvt = int(pm_row["cvt"] or 0)
        ut2 = pm_row["ut2"] or ""
        pm_whs = pm_row["whs"] or ""

    col_val = (it.color_code or "").strip()[:4]
    if col_val:
        col_ok = db.execute(
            text("""
                SELECT COUNT(*)
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") IN ('IC', 'CL') AND TRIM("CNOCDE") = :col
            """),
            {"col": col_val},
        ).scalar() or 0
        if col_ok == 0:
            raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: ไม่พบรหัสสี {col_val} ในระบบ")

    sts_val = (it.status or "A").strip().upper()[:1]
    if sts_val not in ("A", "I"):
        sts_val = "A"

    qo1 = int(round(float(it.order_qty or 0)))
    qo2 = int(round(float(it.qty2 or 0)))
    if qo1 < 0 or qo2 < 0:
        raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: จำนวนสั่งซื้อต้องไม่ติดลบ")

    if qo2 > 0 and wcvt <= 1 and not ut2:
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {line_no}: สินค้า {prd} ไม่มีหน่วยนับที่ 2 ไม่สามารถระบุจำนวนหน่วยที่ 2 ได้",
        )

    if wcvt > 1 and qo2 >= wcvt:
        qo1 += qo2 // wcvt
        qo2 = qo2 % wcvt

    if sts_val == "A" and qo1 == 0 and qo2 == 0:
        raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: กรุณาระบุจำนวนสั่งซื้อมากกว่า 0")

    up1 = round(float(it.unit_price or 0.0), 2)
    up2 = round(float(it.price2 or 0.0), 3)
    if up1 < 0 or up2 < 0:
        raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: ราคาต่อหน่วยต้องไม่ติดลบ")

    if wcvt > 1:
        if up1 > 0 and up2 == 0:
            up2 = round(up1 / wcvt, 3)
        elif up2 > 0 and up1 == 0:
            up1 = round(up2 * wcvt, 2)

    pdc = round(float(it.discount_pct or 0.0), 1)
    if pdc < 0 or pdc >= 100:
        raise HTTPException(status_code=400, detail=f"บรรทัดที่ {line_no}: ส่วนลด (%) ต้องอยู่ระหว่าง 0.0 ถึง 99.9")

    qp1 = int(round((qo1 * lst_pct) / 100.0))
    qp2 = int(round((qo2 * lst_pct) / 100.0))
    if wcvt > 1 and qp2 >= wcvt:
        qp1 += qp2 // wcvt
        qp2 = qp2 % wcvt

    line_curr_amt = round((qo1 * up1 + qo2 * up2) * (1.0 - pdc / 100.0), 2)
    whs_val = (it.warehouse or default_whs or pm_whs or "W00").strip()[:3]

    return {
        "seq_no": it.seq_no,
        "sts": sts_val,
        "prd": prd,
        "col": col_val or None,
        "qo1": qo1,
        "qo2": qo2,
        "qp1": qp1,
        "qp2": qp2,
        "up1": up1,
        "up2": up2,
        "pdc": pdc,
        "nat": line_curr_amt,
        "whs": whs_val,
        "nte": (it.note or "").strip()[:25] or None,
    }


# ─── Pydantic Models ─────────────────────────────────────────────────────────
class OrderApprovalRequest(BaseModel):
    approved_by: str = "Admin"
    approve_code: Optional[str] = "Y"  # AS400 APP#4: 'Y' or 'N'
    reject_reason: Optional[str] = None  # AS400 REJ#4 (BIKCDE 'RS' code)
    note1: Optional[str] = None  # AS400 NT1#4 (max 30)
    note2: Optional[str] = None  # AS400 NT2#4 (max 30)
    note3: Optional[str] = None  # AS400 NT3#4 (max 30)
    notes: Optional[str] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    fiscal_year: Optional[int] = None


class OrderCancelRequest(BaseModel):
    cancelled_by: str = "Admin"
    reason: Optional[str] = None
    company_code: Optional[str] = None
    branch_code: Optional[str] = None
    fiscal_year: Optional[int] = None


class BatchProcessRequest(BaseModel):
    process_date: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"


class CreateOrderItemRequest(BaseModel):
    seq_no: Optional[int] = None
    product_code: str
    warehouse: str = "MKS"
    order_qty: float = 1.0
    unit_price: float = 0.0
    discount_pct: float = 0.0
    color_code: Optional[str] = None
    qty2: Optional[float] = 0.0
    price2: Optional[float] = 0.0
    note: Optional[str] = None
    status: Optional[str] = "A"


class CreateSalesOrderRequest(BaseModel):
    txn_month: Optional[str] = None  # AS/400 SCRN01 PERD#1 (MM/YY)
    order_date: Optional[str] = None
    etd_date: Optional[str] = None
    eta_date: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"
    department_code: str = "62"
    customer_code: str
    payment_type: Optional[str] = "C"
    credit_days: Optional[int] = 30
    salesman_code: Optional[str] = None
    frame_no: Optional[str] = None
    model_code: Optional[str] = None
    job_description: Optional[str] = None
    delivery_method: Optional[str] = "L"
    route_code: Optional[str] = None
    warehouse: Optional[str] = "W00"
    partial_shipment: Optional[str] = "Y"
    vat_flag: Optional[str] = "Y"  # AS/400 VAT#5 -> PSHOM1 / PSHOT1 ('Y' or 'N')
    product_lost_pct: Optional[float] = 0.0  # AS/400 LST#5 -> LSTOM1 / LSTOT1
    design_sample_no: Optional[int] = 0  # AS/400 RSP#03 -> RSPOT1
    list_price_flag: Optional[str] = "N"
    currency_code: Optional[str] = "BHT"
    exchange_rate: Optional[float] = 1.0
    vat_included: Optional[str] = "E"
    reference_note: Optional[str] = None
    remark1: Optional[str] = None
    remark2: Optional[str] = None
    remark3: Optional[str] = None
    items: List[CreateOrderItemRequest]
    user_id: Optional[str] = "OPUSER"


class UpdateSalesOrderRequest(BaseModel):
    txn_month: Optional[str] = None  # AS/400 SCRN01 PERD#1 (MM/YY)
    order_date: Optional[str] = None
    etd_date: Optional[str] = None
    eta_date: Optional[str] = None
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    customer_code: Optional[str] = None
    department_code: Optional[str] = "62"
    payment_type: Optional[str] = "C"
    credit_days: Optional[int] = 30
    salesman_code: Optional[str] = None
    frame_no: Optional[str] = None
    model_code: Optional[str] = None
    job_description: Optional[str] = None
    delivery_method: Optional[str] = "L"
    route_code: Optional[str] = None
    warehouse: Optional[str] = "W00"
    partial_shipment: Optional[str] = "Y"
    vat_flag: Optional[str] = "Y"
    product_lost_pct: Optional[float] = 0.0
    design_sample_no: Optional[int] = None
    list_price_flag: Optional[str] = "N"
    currency_code: Optional[str] = "BHT"
    exchange_rate: Optional[float] = 1.0
    vat_included: Optional[str] = "E"
    reference_note: Optional[str] = None
    remark1: Optional[str] = None
    remark2: Optional[str] = None
    remark3: Optional[str] = None
    items: List[CreateOrderItemRequest]
    user_id: Optional[str] = "OPUSER"


class CreateInvoiceItemRequest(BaseModel):
    order_no: Optional[int] = None
    seq_no: Optional[int] = 1
    product_code: str
    color_code: Optional[str] = None
    serial_no: Optional[str] = None
    warehouse: str = "MKS"
    order_qty: Optional[float] = None
    shipped_qty: float = 1.0
    shipped_qty2: Optional[float] = 0.0
    unit_price: float = 0.0
    unit_price2: Optional[float] = 0.0
    discount_pct: Optional[float] = 0.0
    carton_from: Optional[int] = 0
    carton_to: Optional[int] = 0
    package_qty: Optional[int] = 0
    net_weight: Optional[float] = 0.0
    gross_weight: Optional[float] = 0.0
    note: Optional[str] = None
    line_remark1: Optional[str] = None
    line_remark2: Optional[str] = None


class CreateInvoiceRequest(BaseModel):
    doc_type: str = "175"  # 111 = ขายสด, 112 = ใบส่งสินค้าอ้างใบสั่งขาย, 115 = ใบส่งสินค้า, 175 = ใบกำกับภาษี/ส่งของ
    doc_no: Optional[str] = None
    company_code: str = "99"
    branch_code: str = "00"
    gl_period: Optional[str] = None
    customer_code: str
    ref_customer_code: Optional[str] = None
    ship_to_customer: Optional[str] = None
    ship_from: Optional[str] = None
    ship_to: Optional[str] = None
    invoice_date: Optional[str] = None
    ship_date: Optional[str] = None
    payment_type: Optional[str] = "C"  # S = สด, C = เชื่อ
    credit_days: int = 30
    department_code: str = "62"
    salesman_code: Optional[str] = None
    delivery_method: str = "L"  # L = รถบรรทุก, S = เรือ, A = เครื่องบิน
    route_code: Optional[str] = None
    warehouse: Optional[str] = "MKS"
    chassis_no: Optional[str] = None
    order_no: Optional[int] = None
    items: List[CreateInvoiceItemRequest]
    vat_status: Optional[str] = "Y"  # Y / N
    vat_type: Optional[str] = "1"  # 1 = ใบกำกับภาษี, 2 = ใบส่งของ
    vat_included: Optional[str] = "E"  # E = แยกนอก, I = รวมใน, N = ไม่มี VAT
    vat_pct: float = 7.0
    vat_override: Optional[float] = None
    currency_code: Optional[str] = "BHT"
    exchange_rate: Optional[float] = 1.0
    remarks: Optional[str] = None
    remark1: Optional[str] = None
    remark2: Optional[str] = None
    remark3: Optional[str] = None
    ref_inv_no: Optional[str] = None
    ref_inv_date: Optional[str] = None
    ref_inv_amount: Optional[float] = 0.0
    installment_no: Optional[int] = 0
    installment_total: Optional[str] = None
    condition_text: Optional[str] = None
    shipping_marks: Optional[List[str]] = None
    user_id: str = "OPUSER"


class UpdateInvoiceRequest(BaseModel):
    company_code: Optional[str] = "99"
    branch_code: Optional[str] = "00"
    gl_period: Optional[str] = None
    customer_code: Optional[str] = None
    ref_customer_code: Optional[str] = None
    ship_to_customer: Optional[str] = None
    ship_from: Optional[str] = None
    ship_to: Optional[str] = None
    invoice_date: Optional[str] = None
    ship_date: Optional[str] = None
    payment_type: Optional[str] = None
    credit_days: Optional[int] = None
    department_code: Optional[str] = None
    salesman_code: Optional[str] = None
    delivery_method: Optional[str] = None
    route_code: Optional[str] = None
    warehouse: Optional[str] = None
    chassis_no: Optional[str] = None
    status: Optional[str] = None
    vat_status: Optional[str] = None
    vat_type: Optional[str] = None
    vat_included: Optional[str] = None
    vat_pct: Optional[float] = None
    vat_override: Optional[float] = None
    remarks: Optional[str] = None
    remark1: Optional[str] = None
    remark2: Optional[str] = None
    remark3: Optional[str] = None
    currency_code: Optional[str] = "BHT"
    exchange_rate: Optional[float] = 1.0
    order_no: Optional[int] = None
    ref_inv_no: Optional[str] = None
    ref_inv_date: Optional[str] = None
    ref_inv_amount: Optional[float] = 0.0
    installment_no: Optional[int] = 0
    installment_total: Optional[str] = None
    condition_text: Optional[str] = None
    shipping_marks: Optional[List[str]] = None
    user_id: Optional[str] = "OPUSER"
    items: Optional[List[CreateInvoiceItemRequest]] = None


class CreateCreditNoteItemRequest(BaseModel):
    seq_no: Optional[int] = 1
    product_code: str
    color_code: Optional[str] = None
    serial_no: Optional[str] = None
    warehouse: Optional[str] = "MKS"
    ref_inv_no: Optional[str] = None
    ref_inv_date: Optional[str] = None
    original_qty: Optional[float] = 1.0
    return_qty: Optional[float] = 1.0
    original_price: Optional[float] = 0.0
    unit_price: Optional[float] = 0.0
    adjust_amount: Optional[float] = 0.0
    note: Optional[str] = None


class InvoiceAllocationRequest(BaseModel):
    invoice_no: str
    invoice_code: Optional[str] = "175"
    invoice_date: Optional[int] = None
    before_balance: float = 0.0
    adjust_amount: float = 0.0


class CreateCreditNoteRequest(BaseModel):
    doc_type: str = "15"  # 15 = Credit Note (ใบลดหนี้), 13 = Debit Note (ใบเพิ่มหนี้)
    action: str = "3"  # 1 = ปรับปรุงราคา/ต้นทุน, 3 = รับคืนสินค้า, 4 = ยกเลิกใบกำกับภาษี
    doc_no: Optional[str] = None
    ref_doc_no: Optional[str] = None  # Reference Sales Invoice No.
    company_code: str = "99"
    branch_code: str = "00"
    customer_code: str
    ref_customer_code: Optional[str] = None
    salesman_code: Optional[str] = None
    chassis_no: Optional[str] = None
    process_date: Optional[str] = None
    period_gl: Optional[str] = None
    credit_days: int = 30
    department_code: str = "62"
    warehouse: str = "MKS"
    vat_status: str = "Y"
    vat_pct: float = 7.0
    vat_type: str = "E"  # I = รวมใน, E = แยกนอก
    reason_code: Optional[str] = None
    note1: Optional[str] = None
    note2: Optional[str] = None
    note3: Optional[str] = None
    items: List[CreateCreditNoteItemRequest]
    allocations: Optional[List[InvoiceAllocationRequest]] = None
    user_id: str = "OPUSER"




# ─── 1. ARM110C / ARM120C / BIL120C / BIL130C: List Customer Sales Orders ───
@router.get("/orders")
def list_sales_orders(
    search: Optional[str] = Query(None, description="Search by Order No, Customer, Product"),
    status: Optional[str] = Query(None, description="ALL, A, I, C, PENDING, APPROVED, CANCELLED, BACKORDER"),
    so_status: Optional[str] = Query(None, description="ALL, EDITABLE, OUTSTANDING, APPROVED, PARTIAL, DELIVERED, CANCELLED"),
    action_mode: Optional[str] = Query(None, description="ALL, APPROVE, REPRINT, CANCEL"),
    company_code: Optional[str] = Query(None, description="Company code filter e.g. 99"),
    branch_code: Optional[str] = Query(None, description="Branch code filter e.g. 00"),
    date_from: Optional[str] = Query(None, description="Start date DD/MM/YY or YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date DD/MM/YY or YYYY-MM-DD"),
    department_code: Optional[str] = Query(None, description="Department code filter"),
    outstanding_only: bool = Query(False, description="Filter only orders with balance qty > 0"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Customer Sales Orders with aggregated item lines (ARM110C / ARM120C / BIL120C / BIL130C).
    Follows AS/400 6-part composite key (YAR, CMP, BRN, DCD='101', ORD, SEQ) on BIKOM1 + BIKOT1.
    """
    conditions = ["TRIM(COALESCE(o.\"DCDOM1\", '101')) = '101'"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(o."CMPOM1") = :cmp_code')
        params["cmp_code"] = company_code.strip()

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('TRIM(o."BRNOM1") = :brn_code')
        params["brn_code"] = branch_code.strip()

    if search and search.strip():
        raw_s = search.strip()
        clean_s = raw_s.replace("-", "")
        stripped_zero_s = raw_s.lstrip("0") or raw_s
        params["s"] = f"%{raw_s}%"
        params["s_clean"] = f"%{clean_s}%"
        params["s_num"] = f"%{stripped_zero_s}%"
        conditions.append("""
            (LPAD(CAST(o."ORDOM1" AS TEXT), 6, '0') ILIKE :s
             OR CAST(o."ORDOM1" AS TEXT) ILIKE :s_num
             OR TRIM(o."CNOOM1") ILIKE :s
             OR REPLACE(TRIM(o."CNOOM1"), '-', '') ILIKE :s_clean
             OR c."TNMCM1" ILIKE :s
             OR s.tnm ILIKE :s
             OR o."PRDOM1" ILIKE :s
             OR ot."PRDOT1" ILIKE :s)
        """)

    if status and status.upper() != "ALL":
        st = status.upper().strip()
        if st == "A":
            conditions.append("(o.\"STSOM1\" IS NULL OR TRIM(o.\"STSOM1\") NOT IN ('I', 'C'))")
        elif st in ("I", "C", "CANCELLED"):
            conditions.append("TRIM(o.\"STSOM1\") IN ('I', 'C')")
        elif st in ("APPROVED", "Y"):
            conditions.append("TRIM(o.\"APPOM1\") = 'Y' AND (o.\"STSOM1\" IS NULL OR TRIM(o.\"STSOM1\") NOT IN ('I', 'C'))")
        elif st in ("PENDING", "N"):
            conditions.append("(o.\"APPOM1\" IS NULL OR TRIM(o.\"APPOM1\") != 'Y') AND (o.\"STSOM1\" IS NULL OR TRIM(o.\"STSOM1\") NOT IN ('I', 'C'))")

    if date_from and date_from.strip():
        try:
            df_num = parse_date_to_as400_yymmdd(date_from)
            conditions.append('o."ODTOM1" >= :date_from_num')
            params["date_from_num"] = df_num
        except Exception:
            pass

    if date_to and date_to.strip():
        try:
            dt_num = parse_date_to_as400_yymmdd(date_to)
            conditions.append('o."ODTOM1" <= :date_to_num')
            params["date_to_num"] = dt_num
        except Exception:
            pass

    if department_code and department_code.strip() and department_code.strip() != "ALL":
        conditions.append('TRIM(o."DEPOM1") = :dep_code')
        params["dep_code"] = department_code.strip()

    where_clause = " AND ".join(conditions)

    doc_filters = ["1=1"]
    if outstanding_only or (status and status.upper() == "BACKORDER"):
        doc_filters.append("(g.total_balance_qty > 0 OR g.total_balance_qty2 > 0) AND g.status = 'A'")

    if so_status and so_status.upper() != "ALL":
        sos = so_status.upper().strip()
        if sos == "EDITABLE":
            doc_filters.append("g.status = 'A' AND g.has_editable_line = TRUE")
        elif sos == "OUTSTANDING":
            doc_filters.append("g.status = 'A' AND (g.total_balance_qty > 0 OR g.total_balance_qty2 > 0)")
        elif sos == "APPROVED":
            doc_filters.append("g.status = 'A' AND g.app_flag = 'Y' AND (g.total_balance_qty > 0 OR g.total_balance_qty2 > 0)")
        elif sos == "PARTIAL":
            doc_filters.append("g.status = 'A' AND g.has_shipped_line = TRUE AND (g.total_balance_qty > 0 OR g.total_balance_qty2 > 0)")
        elif sos in ("DELIVERED", "RECEIVED"):
            doc_filters.append("g.status = 'A' AND g.has_shipped_line = TRUE AND g.total_balance_qty = 0 AND g.total_balance_qty2 = 0")
        elif sos == "CANCELLED":
            doc_filters.append("g.status = 'I'")

    if action_mode and action_mode.upper() != "ALL":
        am = action_mode.upper().strip()
        if am == "APPROVE":
            doc_filters.append("g.status = 'A' AND g.app_flag != 'Y'")
        elif am == "CANCEL":
            doc_filters.append("g.status = 'A' AND g.has_shipped_line = FALSE")
        elif am == "REPRINT":
            doc_filters.append("g.status = 'A'")

    doc_where = " AND ".join(doc_filters)

    cte = f"""
        WITH grouped_orders AS (
            SELECT
                CASE WHEN BOOL_AND(TRIM(COALESCE(o."STSOM1", 'A')) IN ('I', 'C')) THEN 'I' ELSE 'A' END AS status,
                o."YAROM1" AS fiscal_year,
                TRIM(COALESCE(o."CMPOM1", '99')) AS company_code,
                TRIM(COALESCE(o."BRNOM1", '00')) AS branch_code,
                TRIM(COALESCE(o."DCDOM1", '101')) AS doc_code,
                o."ORDOM1" AS order_no,
                MAX(o."ODTOM1") AS order_date,
                MAX(COALESCE(NULLIF(o."ETDOM1", 0), o."ODTOM1")) AS etd_date,
                MAX(TRIM(COALESCE(o."DEPOM1", ''))) AS department_code,
                COALESCE(MAX(TRIM(dp."TNMCDE")), '') AS department_name,
                MAX(TRIM(COALESCE(o."DTLOM1", ''))) AS salesman_code,
                COALESCE(MAX(TRIM(dt."TNMCDE")), '') AS salesman_name,
                MAX(TRIM(o."CNOOM1")) AS customer_code,
                COALESCE(NULLIF(MAX(TRIM(c."TNMCM1")), ''), MAX(s.tnm), MAX(TRIM(o."CNOOM1"))) AS customer_name,
                MAX(COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1"))) AS product_code,
                MAX(COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1"))) AS product_name,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C') THEN COALESCE(o."QO1OM1", ot."QO1OT1", 0) ELSE 0 END), 0) AS total_order_qty,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C') THEN COALESCE(o."QO2OM1", ot."QO2OT1", 0) ELSE 0 END), 0) AS total_order_qty2,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C') THEN COALESCE(o."BO1OM1", ot."BO1OT1", 0) ELSE 0 END), 0) AS total_balance_qty,
                COALESCE(SUM(CASE WHEN TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C') THEN COALESCE(o."BO2OM1", ot."BO2OT1", 0) ELSE 0 END), 0) AS total_balance_qty2,
                BOOL_OR(
                    TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C')
                    AND COALESCE(o."QO1OM1", ot."QO1OT1", 0) = COALESCE(o."BO1OM1", ot."BO1OT1", 0)
                    AND COALESCE(o."QO2OM1", ot."QO2OT1", 0) = COALESCE(o."BO2OM1", ot."BO2OT1", 0)
                ) AS has_editable_line,
                BOOL_OR(
                    TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C')
                    AND (
                        COALESCE(o."QO1OM1", ot."QO1OT1", 0) != COALESCE(o."BO1OM1", ot."BO1OT1", 0)
                        OR COALESCE(o."QO2OM1", ot."QO2OT1", 0) != COALESCE(o."BO2OM1", ot."BO2OT1", 0)
                    )
                ) AS has_shipped_line,
                COALESCE(
                    SUM(
                        CASE
                            WHEN TRIM(COALESCE(o."STSOM1", 'A')) NOT IN ('I', 'C')
                            THEN (
                                (
                                    (
                                        COALESCE(o."QO1OM1", ot."QO1OT1", 0) * COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0)
                                        + COALESCE(o."QO2OM1", ot."QO2OT1", 0) * COALESCE(NULLIF(o."UP2OM1", 0), ot."UP2OT1", 0)
                                    )
                                    * (1.0 - COALESCE(o."PDCOM1", ot."PDCOT1", 0) / 100.0)
                                    + COALESCE(o."QP1OM1", ot."QP1OT1", 0) * COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0)
                                    + COALESCE(o."QP2OM1", ot."QP2OT1", 0) * COALESCE(NULLIF(o."UP2OM1", 0), ot."UP2OT1", 0)
                                )
                                * COALESCE(NULLIF(o."CYROM1", 0), NULLIF(ot."CYROT1", 0), 1.0)
                            )
                            ELSE 0
                        END
                    ),
                    0
                ) AS line_subtotal_active,
                COALESCE(
                    SUM(
                        (
                            (
                                COALESCE(o."QO1OM1", ot."QO1OT1", 0) * COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0)
                                + COALESCE(o."QO2OM1", ot."QO2OT1", 0) * COALESCE(NULLIF(o."UP2OM1", 0), ot."UP2OT1", 0)
                            )
                            * (1.0 - COALESCE(o."PDCOM1", ot."PDCOT1", 0) / 100.0)
                            + COALESCE(o."QP1OM1", ot."QP1OT1", 0) * COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0)
                            + COALESCE(o."QP2OM1", ot."QP2OT1", 0) * COALESCE(NULLIF(o."UP2OM1", 0), ot."UP2OT1", 0)
                        )
                        * COALESCE(NULLIF(o."CYROM1", 0), NULLIF(ot."CYROT1", 0), 1.0)
                    ),
                    0
                ) AS line_subtotal_all,
                COALESCE(NULLIF(MAX(TRIM(o."PSHOM1")), ''), NULLIF(MAX(TRIM(ot."PSHOT1")), ''), 'Y') AS vat_flag,
                COALESCE(MAX(TRIM(o."APPOM1")), 'N') AS app_flag,
                MAX(TRIM(o."REJOM1")) AS reject_reason,
                COALESCE(MAX(TRIM(o."PRTOM1")), 'N') AS print_flag,
                COALESCE(MAX(o."CRTOM1"), 30) AS credit_days,
                COALESCE(NULLIF(MAX(TRIM(o."PTYOM1")), ''), 'C') AS payment_type,
                COALESCE(NULLIF(MAX(TRIM(o."SPROM1")), ''), 'L') AS delivery_method,
                COUNT(*) AS item_count,
                COALESCE(NULLIF(MAX(TRIM(o."RE1OM1")), ''), MAX(TRIM(ot."RE1OT1")), '') AS reference_note,
                COALESCE(NULLIF(MAX(TRIM(o."WHSOM1")), ''), MAX(TRIM(ot."WHSOT1")), 'W00') AS warehouse
            FROM iszdta."BIKOM1" o
            LEFT JOIN iszdta."BIKOT1" ot
              ON o."YAROM1" = ot."YAROT1"
             AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
             AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1")
             AND TRIM(o."DCDOM1") = TRIM(ot."DCDOT1")
             AND o."ORDOM1" = ot."ORDOT1"
             AND o."SEQOM1" = ot."SEQOT1"
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
            LEFT JOIN (
                SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
                FROM iszdta."BIKSV1"
                WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            ) s ON TRIM(o."CNOOM1") = s.cno
            LEFT JOIN iszdta."BIKPM1" p ON COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" dp ON TRIM(dp."CIDCDE") = 'DP' AND TRIM(dp."CNOCDE") = TRIM(o."DEPOM1") AND TRIM(COALESCE(dp."FMTCDE", '1')) = '1'
            LEFT JOIN iszdta."BIKCDE" dt ON TRIM(dt."CIDCDE") = 'DT' AND TRIM(dt."CNOCDE") = TRIM(o."DTLOM1") AND TRIM(COALESCE(dt."FMTCDE", '1')) = '1'
            WHERE {where_clause}
            GROUP BY o."YAROM1", TRIM(COALESCE(o."CMPOM1", '99')), TRIM(COALESCE(o."BRNOM1", '00')), TRIM(COALESCE(o."DCDOM1", '101')), o."ORDOM1"
        )
    """

    vat_rate = get_arm110_vat_rate(db)
    params["vat_mult"] = 1.0 + (vat_rate / 100.0)

    sql_count = text(f"""
        {cte}
        SELECT
            COUNT(*),
            COALESCE(
                SUM(
                    CASE
                        WHEN g.status = 'I' THEN 0
                        WHEN g.vat_flag IN ('N', 'I') THEN ROUND(CAST(g.line_subtotal_active AS NUMERIC), 2)
                        ELSE ROUND(CAST(g.line_subtotal_active * :vat_mult AS NUMERIC), 2)
                    END
                ),
                0
            )
        FROM grouped_orders g
        WHERE {doc_where}
    """)
    cnt_row = db.execute(sql_count, params).fetchone()
    total = int(cnt_row[0]) if cnt_row else 0
    grand_total_amount = float(cnt_row[1]) if cnt_row else 0.0

    sql = text(f"""
        {cte}
        SELECT g.*
        FROM grouped_orders g
        WHERE {doc_where}
        ORDER BY g.order_date DESC, g.order_no DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        st = item["status"] or "A"
        is_app = (item.get("app_flag") or "") == "Y"
        is_canc = st in ("I", "C")
        order_qty = int(item["total_order_qty"] or 0)
        order_qty2 = int(item.get("total_order_qty2") or 0)
        balance_qty = int(item["total_balance_qty"] or 0)
        balance_qty2 = int(item.get("total_balance_qty2") or 0)
        shipped_qty = max(0, order_qty - balance_qty)
        shipped_qty2 = max(0, order_qty2 - balance_qty2)
        has_editable_line = bool(item.get("has_editable_line"))
        has_shipped_line = bool(item.get("has_shipped_line"))

        raw_sub = item["line_subtotal_all"] if is_canc else item["line_subtotal_active"]
        subtotal = round(float(raw_sub or 0.0), 2)
        vat_flag = (item.get("vat_flag") or "Y").strip().upper()[:1]
        if vat_flag not in ("Y", "I", "N"):
            vat_flag = "Y"
        before_vat, vat_amt, after_vat = compute_arm110_vat_breakdown(subtotal, vat_flag, vat_rate)

        item["status_text"] = "ยกเลิก" if is_canc else "ปกติ"
        item["vat_flag"] = vat_flag
        item["order_no_formatted"] = str(int(item["order_no"] or 0)).zfill(6)
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["etd_date_formatted"] = format_as400_date(item.get("etd_date") or item["order_date"])
        item["total_order_qty"] = order_qty
        item["total_order_qty2"] = order_qty2
        item["total_balance_qty"] = balance_qty
        item["total_balance_qty2"] = balance_qty2
        item["shipped_qty"] = shipped_qty
        item["shipped_qty2"] = shipped_qty2
        item["before_vat"] = before_vat
        item["vat_amount"] = vat_amt
        item["total_amount"] = after_vat
        item["item_count"] = int(item["item_count"] or 1)
        item["is_approved"] = is_app
        item["is_cancelled"] = is_canc

        # AS/400 ARM110 & ARM120 exact permission flags:
        item["can_edit"] = (not is_canc) and (has_editable_line or not has_shipped_line)
        item["can_approve"] = (not is_canc) and (not is_app) and (not has_shipped_line)
        item["can_cancel"] = (not is_canc) and (not has_shipped_line)
        item["can_reprint"] = not is_canc

        if is_canc:
            item["so_status_label"] = "ยกเลิก"
        elif has_shipped_line and balance_qty == 0 and balance_qty2 == 0:
            item["so_status_label"] = "ส่งของแล้ว"
        elif has_shipped_line:
            item["so_status_label"] = "ส่งบางส่วน"
        elif is_app:
            item["so_status_label"] = "อนุมัติรอส่ง"
        else:
            item["so_status_label"] = "รออนุมัติ"
        items.append(item)

    return {
        "total": total,
        "total_sales_amount": round(grand_total_amount, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 1.1 ARM130C: List Approved / Pending Sales Orders for Delivery (OM1SFL) ──
@router.get("/orders/pending-delivery")
def list_pending_delivery_orders(
    customer_code: Optional[str] = Query(None, description="Filter by customer code"),
    company_code: Optional[str] = Query("99", description="Filter by company code"),
    branch_code: Optional[str] = Query("00", description="Filter by branch code"),
    include_unapproved: bool = Query(False, description="Include unapproved orders if needed"),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    """
    List Customer Sales Orders with outstanding balances available for delivery billing (ARM130C - OM1SFL).
    Follows AS/400 ARM130 SF1DSP (lines 2012-2016): APPOM1 == 'Y', STSOM1 == 'A', BO1OM1 > 0.
    """
    return list_arm130_pending_orders(
        db=db,
        customer_code=customer_code,
        company_code=company_code,
        branch_code=branch_code,
        include_unapproved=include_unapproved,
        limit=limit,
    )


# ─── 2. ARM110C / ARM120C: Single Sales Order Details with Items & Deliveries ─
@router.get("/orders/{order_no}")
def get_sales_order_details(
    order_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Get detailed customer sales order with line items and delivery history (ARM110C / ARM120C).
    Follows 6-key composite match on (YAROM1, CMPOM1, BRNOM1, DCDOM1='101', ORDOM1, SEQOM1).
    """
    hdr_conds = ["o.\"ORDOM1\" = :ord", "TRIM(COALESCE(o.\"DCDOM1\", '101')) = '101'"]
    hdr_params: Dict[str, Any] = {"ord": order_no}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        hdr_conds.append('TRIM(o."CMPOM1") = :cmp')
        hdr_params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        hdr_conds.append('TRIM(o."BRNOM1") = :brn')
        hdr_params["brn"] = branch_code.strip()
    if fiscal_year is not None:
        hdr_conds.append('o."YAROM1" = :yar')
        hdr_params["yar"] = int(fiscal_year)

    hdr_where = " AND ".join(hdr_conds)

    sql_header = text(f"""
        SELECT
            o.*,
            COALESCE(NULLIF(TRIM(o."CNOOM1"), ''), TRIM(ot."CNOOT1")) AS eff_cno,
            COALESCE(NULLIF(TRIM(o."DEPOM1"), ''), NULLIF(TRIM(ot."DEPOT1"), ''), '62') AS eff_dep,
            COALESCE(NULLIF(TRIM(o."PTYOM1"), ''), NULLIF(TRIM(ot."PTYOT1"), ''), 'C') AS eff_pty,
            COALESCE(o."CRTOM1", ot."CRTOT1", 30) AS eff_crt,
            COALESCE(NULLIF(TRIM(o."DTLOM1"), ''), NULLIF(TRIM(ot."DTLOT1"), ''), '1001') AS eff_dtl,
            COALESCE(NULLIF(TRIM(o."SEROM1"), ''), NULLIF(TRIM(ot."SEROT1"), ''), '') AS eff_ser,
            COALESCE(NULLIF(TRIM(o."STYOM1"), ''), NULLIF(TRIM(ot."STYOT1"), ''), TRIM(sty."SNOSTY"), '') AS eff_sty,
            COALESCE(NULLIF(TRIM(sty."TATSTY"), ''), NULLIF(TRIM(sty."EATSTY"), ''), '') AS eff_job_desc,
            COALESCE(NULLIF(TRIM(o."STOOM1"), ''), NULLIF(TRIM(ot."STOOT1"), ''), NULLIF(TRIM(o."SHPOM1"), ''), NULLIF(TRIM(ot."SHPOT1"), ''), '01') AS eff_sto,
            COALESCE(NULLIF(TRIM(o."SPROM1"), ''), NULLIF(TRIM(ot."SPROT1"), ''), 'L') AS eff_spr,
            COALESCE(NULLIF(TRIM(o."WHSOM1"), ''), NULLIF(TRIM(ot."WHSOT1"), ''), 'W00') AS eff_whs,
            COALESCE(NULLIF(TRIM(o."PSHOM1"), ''), NULLIF(TRIM(ot."PSHOT1"), ''), 'Y') AS eff_psh,
            COALESCE(NULLIF(TRIM(o."CYTOM1"), ''), NULLIF(TRIM(ot."CYTOT1"), ''), 'BHT') AS eff_cyt,
            COALESCE(NULLIF(o."CYROM1", 0), NULLIF(ot."CYROT1", 0), 1.0) AS eff_cyr,
            COALESCE(o."LSTOM1", ot."LSTOT1", 0.0) AS eff_lst,
            COALESCE(NULLIF(TRIM(o."RE1OM1"), ''), NULLIF(TRIM(ot."RE1OT1"), ''), '') AS eff_re1,
            COALESCE(NULLIF(TRIM(o."RE2OM1"), ''), NULLIF(TRIM(ot."RE2OT1"), ''), '') AS eff_re2,
            COALESCE(NULLIF(TRIM(o."RE3OM1"), ''), NULLIF(TRIM(ot."RE3OT1"), ''), '') AS eff_re3,
            COALESCE(NULLIF(o."ETDOM1", 0), NULLIF(ot."ETDOT1", 0), o."ODTOM1") AS eff_etd,
            COALESCE(NULLIF(o."ETAOM1", 0), NULLIF(ot."ETAOT1", 0), 0) AS eff_eta,
            COALESCE(ot."RSPOT1", 0) AS eff_rsp,
            TRIM(COALESCE(ot."RDCOT1", '')) AS eff_rdc,
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, COALESCE(NULLIF(TRIM(o."CNOOM1"), ''), TRIM(ot."CNOOT1"))) AS customer_name,
            TRIM(COALESCE(c."TA1CM1", '')) AS customer_address1,
            TRIM(COALESCE(c."TA2CM1", '')) AS customer_address2
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot
          ON o."YAROM1" = ot."YAROT1"
         AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
         AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1")
         AND TRIM(o."DCDOM1") = TRIM(ot."DCDOT1")
         AND o."ORDOM1" = ot."ORDOT1"
         AND o."SEQOM1" = ot."SEQOT1"
        LEFT JOIN iszdta."BIKCM1" c ON COALESCE(NULLIF(TRIM(o."CNOOM1"), ''), TRIM(ot."CNOOT1")) = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON COALESCE(NULLIF(TRIM(o."CNOOM1"), ''), TRIM(ot."CNOOT1")) = s.cno
        LEFT JOIN iszdta."BIKSTY" sty ON COALESCE(NULLIF(TRIM(o."SEROM1"), ''), TRIM(ot."SEROT1")) = TRIM(sty."SERSTY")
        WHERE {hdr_where}
        ORDER BY o."YAROM1" DESC, o."SEQOM1" ASC
        LIMIT 1
    """)
    header_row = db.execute(sql_header, hdr_params).mappings().first()
    if not header_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}")

    header = dict(header_row)
    yar_val = int(header.get("YAROM1") or 26)
    cmp_val = (header.get("CMPOM1") or "99").strip()
    brn_val = (header.get("BRNOM1") or "00").strip()
    dep_val = (header.get("eff_dep") or "62").strip()

    header["CMPOM1"] = cmp_val
    header["BRNOM1"] = brn_val
    header["YAROM1"] = yar_val
    header["CNOOM1"] = header.get("eff_cno") or header.get("CNOOM1") or ""
    header["DEPOM1"] = dep_val
    header["PTYOM1"] = header.get("eff_pty") or "C"
    header["CRTOM1"] = int(header.get("eff_crt") if header.get("eff_crt") is not None else 30)
    header["DTLOM1"] = header.get("eff_dtl") or "1001"
    header["SEROM1"] = header.get("eff_ser") or ""
    header["STYOM1"] = header.get("eff_sty") or ""
    header["job_description"] = header.get("eff_job_desc") or ""
    header["STOOM1"] = header.get("eff_sto") or "01"
    header["SPROM1"] = header.get("eff_spr") or "L"
    header["WHSOM1"] = header.get("eff_whs") or "W00"
    header["PSHOM1"] = (header.get("eff_psh") or "Y").strip().upper()
    if header["PSHOM1"] not in ("Y", "I", "N"):
        header["PSHOM1"] = "Y"
    header["CYTOM1"] = header.get("eff_cyt") or "BHT"
    header["CYROM1"] = float(header.get("eff_cyr") or 1.0)
    header["LSTOM1"] = float(header.get("eff_lst") or 0.0)
    header["RE1OM1"] = header.get("eff_re1") or ""
    header["RE2OM1"] = header.get("eff_re2") or ""
    header["RE3OM1"] = header.get("eff_re3") or ""

    odt_num = int(header.get("ODTOM1") or 0)
    odt_s = str(odt_num).zfill(6) if odt_num > 0 else ""
    header["txn_month"] = f"{odt_s[2:4]}/{odt_s[0:2]}" if len(odt_s) >= 6 else f"11/{yar_val:02d}"
    header["order_no_formatted"] = str(order_no).zfill(6)
    header["account_type_code"] = f"{cmp_val}{dep_val}"
    header["RSPOT1"] = int(header.get("eff_rsp") or 0)
    header["design_sample_no"] = int(header.get("eff_rsp") or 0)
    header["RDCOT1"] = header.get("eff_rdc") or ""
    header["is_printed"] = (header.get("PRTOM1") or "").strip().upper() == "Y"
    header["order_date_formatted"] = format_as400_date(header.get("ODTOM1"))
    header["etd_date_formatted"] = format_as400_date(header.get("eff_etd") or header.get("ETDOM1") or header.get("ODTOM1"))
    eta_raw = int(header.get("eff_eta") or 0)
    header["eta_date_formatted"] = format_as400_date(eta_raw) if eta_raw > 0 else ""

    cde_rows = db.execute(
        text("""
            SELECT TRIM("CIDCDE") AS cid, TRIM("CNOCDE") AS cno, TRIM(COALESCE("TNMCDE", '')) AS tnm
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1'
              AND (
                (TRIM("CIDCDE") = 'CM' AND TRIM("CNOCDE") = :cmp)
                OR (TRIM("CIDCDE") = 'BN' AND TRIM("CNOCDE") = :bn)
                OR (TRIM("CIDCDE") = 'DP' AND TRIM("CNOCDE") = :dep)
                OR (TRIM("CIDCDE") = 'AT' AND TRIM("CNOCDE") = :at)
                OR (TRIM("CIDCDE") = 'DT' AND TRIM("CNOCDE") = :dtl)
                OR (TRIM("CIDCDE") = 'AC' AND TRIM("CNOCDE") = :sto)
                OR (TRIM("CIDCDE") = 'WH' AND TRIM("CNOCDE") = :whs)
                OR (TRIM("CIDCDE") = 'CU' AND TRIM("CNOCDE") = :cyt)
              )
        """),
        {
            "cmp": cmp_val,
            "bn": f"{cmp_val}{brn_val}",
            "dep": dep_val,
            "at": f"{cmp_val}{dep_val}",
            "dtl": header["DTLOM1"],
            "sto": header["STOOM1"],
            "whs": header["WHSOM1"],
            "cyt": header["CYTOM1"],
        },
    ).mappings().fetchall()
    cde_map = {(r["cid"], r["cno"]): r["tnm"] for r in cde_rows}
    header["company_name"] = cde_map.get(("CM", cmp_val), "")
    header["branch_name"] = cde_map.get(("BN", f"{cmp_val}{brn_val}"), "")
    header["department_name"] = cde_map.get(("DP", dep_val), "")
    header["account_type_name"] = cde_map.get(("AT", f"{cmp_val}{dep_val}"), "")
    header["salesman_name"] = cde_map.get(("DT", header["DTLOM1"]), "")
    header["route_name"] = cde_map.get(("AC", header["STOOM1"]), "")
    header["warehouse_name"] = cde_map.get(("WH", header["WHSOM1"]), "")
    header["currency_name"] = cde_map.get(("CU", header["CYTOM1"]), "บาท")

    # Line items from BIKOM1 joined with BIKOT1, BIKPM1, and Color BIKCDE on exact 6-key composite match
    sql_items = text("""
        SELECT
            COALESCE(o."SEQOM1", ot."SEQOT1", 1) AS seq_no,
            COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) AS product_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) AS product_name,
            TRIM(COALESCE(p."TN2PM1", '')) AS name_th2,
            TRIM(COALESCE(p."EN1PM1", '')) AS name_en,
            TRIM(COALESCE(p."UT1PM1", 'ชิ้น')) AS unit1,
            TRIM(COALESCE(p."UT2PM1", '')) AS unit2,
            COALESCE(p."CVTPM1", 0) AS cvt_qty,
            COALESCE(NULLIF(TRIM(o."COLOM1"), ''), TRIM(ot."COLOT1"), '') AS color_code,
            TRIM(COALESCE(ic."TNMCDE", '')) AS color_name,
            COALESCE(o."QO1OM1", ot."QO1OT1", 0) AS order_qty,
            COALESCE(o."QO2OM1", ot."QO2OT1", 0) AS qty2,
            COALESCE(o."QP1OM1", ot."QP1OT1", 0) AS prod_qty1,
            COALESCE(o."QP2OM1", ot."QP2OT1", 0) AS prod_qty2,
            COALESCE(o."BO1OM1", ot."BO1OT1", 0) AS balance_qty,
            COALESCE(o."BO2OM1", ot."BO2OT1", 0) AS balance_qty2,
            COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0) AS unit_price,
            COALESCE(o."UP2OM1", ot."UP2OT1", 0) AS price2,
            COALESCE(o."PDCOM1", ot."PDCOT1", 0) AS discount_pct,
            (
                (
                    COALESCE(o."QO1OM1", ot."QO1OT1", 0) * COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0)
                    + COALESCE(o."QO2OM1", ot."QO2OT1", 0) * COALESCE(o."UP2OM1", ot."UP2OT1", 0)
                )
                * (1.0 - COALESCE(o."PDCOM1", ot."PDCOT1", 0) / 100.0)
            ) AS total_amount,
            COALESCE(NULLIF(TRIM(o."WHSOM1"), ''), NULLIF(TRIM(ot."WHSOT1"), ''), 'W00') AS warehouse,
            COALESCE(NULLIF(TRIM(o."NTEOM1"), ''), NULLIF(TRIM(ot."NTEOT1"), ''), '') AS ref_note1,
            COALESCE(NULLIF(TRIM(o."RE2OM1"), ''), TRIM(ot."RE2OT1"), '') AS ref_note2,
            CASE WHEN TRIM(o."STSOM1") IN ('I', 'C') THEN 'I' ELSE 'A' END AS status
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot
          ON o."YAROM1" = ot."YAROT1"
         AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
         AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1")
         AND TRIM(o."DCDOM1") = TRIM(ot."DCDOT1")
         AND o."ORDOM1" = ot."ORDOT1"
         AND o."SEQOM1" = ot."SEQOT1"
        LEFT JOIN iszdta."BIKPM1" p ON COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKCDE" ic
          ON TRIM(ic."CIDCDE") = 'IC'
         AND TRIM(ic."CNOCDE") = COALESCE(NULLIF(TRIM(o."COLOM1"), ''), TRIM(ot."COLOT1"))
         AND TRIM(COALESCE(ic."FMTCDE", '1')) = '1'
        WHERE o."YAROM1" = :yar
          AND TRIM(o."CMPOM1") = :cmp
          AND TRIM(o."BRNOM1") = :brn
          AND TRIM(COALESCE(o."DCDOM1", '101')) = '101'
          AND o."ORDOM1" = :ord
        ORDER BY COALESCE(o."SEQOM1", ot."SEQOT1", 1) ASC
    """)
    item_rows = db.execute(
        sql_items,
        {"yar": yar_val, "cmp": cmp_val, "brn": brn_val, "ord": order_no},
    ).mappings().fetchall()

    items = []
    all_lines_cancelled = len(item_rows) > 0 and all((ir["status"] or "A") == "I" for ir in item_rows)
    is_app = (header.get("APPOM1") or "").strip() == "Y"
    is_canc = all_lines_cancelled or (header.get("STSOM1") or "").strip() in ("I", "C") and all_lines_cancelled
    header["is_approved"] = is_app
    header["is_cancelled"] = is_canc
    header["status"] = "I" if is_canc else "A"

    total_curr_val = 0.0
    total_curr_discount = 0.0
    total_order_qty = 0
    total_order_qty2 = 0
    total_prod_qty1 = 0
    total_prod_qty2 = 0
    total_balance_qty = 0
    total_balance_qty2 = 0
    has_editable_line = False
    has_shipped_line = False

    for ir in item_rows:
        it = dict(ir)
        st_line = it["status"] or "A"
        it["order_qty"] = int(round(float(it["order_qty"] or 0)))
        it["qty2"] = int(round(float(it.get("qty2") or 0)))
        it["prod_qty1"] = int(round(float(it.get("prod_qty1") or 0)))
        it["prod_qty2"] = int(round(float(it.get("prod_qty2") or 0)))
        it["balance_qty"] = int(round(float(it["balance_qty"] or 0)))
        it["balance_qty2"] = int(round(float(it.get("balance_qty2") or 0)))
        it["cvt_qty"] = int(it.get("cvt_qty") or 0)
        it["shipped_qty"] = max(0, it["order_qty"] - it["balance_qty"])
        it["shipped_qty2"] = max(0, it["qty2"] - it["balance_qty2"])
        it["unit_price"] = float(it["unit_price"] or 0.0)
        it["price2"] = float(it.get("price2") or 0.0)
        it["discount_pct"] = float(it["discount_pct"] or 0.0)
        it["total_amount"] = round(float(it["total_amount"] or 0.0), 2)

        line_shipped = st_line == "A" and (
            it["order_qty"] != it["balance_qty"] or it["qty2"] != it["balance_qty2"]
        )
        it["is_locked"] = bool(is_canc or line_shipped)

        it["prod_extra_amount"] = round((it["prod_qty1"] * it["unit_price"]) + (it["prod_qty2"] * it["price2"]), 2)
        gross_line = (it["order_qty"] * it["unit_price"]) + (it["qty2"] * it["price2"])
        it["discount_amount"] = round(gross_line * (it["discount_pct"] / 100.0), 2)
        if st_line == "A" or is_canc:
            total_curr_val += it["total_amount"] + it["prod_extra_amount"]
            total_curr_discount += it["discount_amount"]
        if st_line == "A":
            total_order_qty += it["order_qty"]
            total_order_qty2 += it["qty2"]
            total_prod_qty1 += it["prod_qty1"]
            total_prod_qty2 += it["prod_qty2"]
            total_balance_qty += it["balance_qty"]
            total_balance_qty2 += it["balance_qty2"]
            if line_shipped:
                has_shipped_line = True
            else:
                has_editable_line = True

        items.append(it)

    shipped_qty = max(0, total_order_qty - total_balance_qty)

    # Deliveries from BIKOM2
    sql_deliveries = text("""
        SELECT
            m2."DNOOM2" AS delivery_no,
            m2."IDTOM2" AS delivery_date,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            (COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse,
            COALESCE(m2."STSOM2", 'A') AS status
        FROM iszdta."BIKOM2" m2
        WHERE m2."RNOOM2" = :ord AND (m2."STSOM2" IS NULL OR TRIM(m2."STSOM2") != 'I')
        ORDER BY m2."IDTOM2" DESC, m2."DNOOM2" DESC
    """)
    deliv_rows = db.execute(sql_deliveries, {"ord": order_no}).mappings().fetchall()
    deliveries = []
    for dr in deliv_rows:
        d = dict(dr)
        d["delivery_date_formatted"] = format_as400_date(d.get("delivery_date"))
        d["shipped_qty"] = int(d["shipped_qty"] or 0)
        d["unit_price"] = float(d["unit_price"] or 0.0)
        d["total_amount"] = float(d["total_amount"] or 0.0)
        deliveries.append(d)
        if shipped_qty == 0 and d["shipped_qty"] > 0:
            shipped_qty += d["shipped_qty"]

    can_edit = (not is_canc) and (has_editable_line or not has_shipped_line)
    can_approve = (not is_canc) and (not is_app) and (not has_shipped_line)
    can_cancel = (not is_canc) and (not has_shipped_line)
    can_reprint = not is_canc

    header["can_edit"] = can_edit
    header["can_approve"] = can_approve
    header["can_cancel"] = can_cancel
    header["can_reprint"] = can_reprint
    header["total_order_qty"] = total_order_qty
    header["total_order_qty2"] = total_order_qty2
    header["total_prod_qty1"] = total_prod_qty1
    header["total_prod_qty2"] = total_prod_qty2
    header["total_balance_qty"] = total_balance_qty
    header["total_balance_qty2"] = total_balance_qty2
    header["shipped_qty"] = shipped_qty

    exg_rate = float(header.get("CYROM1") or 1.0)
    baht_subtotal = round((total_curr_val * exg_rate) if total_curr_val > 0 else float(header.get("SATOM1") or header.get("NATOM1") or 0), 2)
    vat_flag = (header.get("PSHOM1") or "Y").strip().upper()[:1]
    if vat_flag not in ("Y", "I", "N"):
        vat_flag = "Y"
    vat_rate = get_arm110_vat_rate(db)
    vat_pct = 0.0 if vat_flag == "N" else vat_rate
    before_vat, vat_amount, net_amount = compute_arm110_vat_breakdown(baht_subtotal, vat_flag, vat_rate)
    discount_total = round(total_curr_discount * exg_rate, 2)
    header["status_text"] = "ยกเลิก" if is_canc else "ปกติ"

    return {
        "header": header,
        "items": items,
        "deliveries": deliveries,
        "currency_subtotal": round(total_curr_val, 2),
        "discount_total": discount_total,
        "before_vat": before_vat,
        "vat_pct": vat_pct,
        "vat_amount": vat_amount,
        "total_amount": net_amount,
        "total_order_qty": total_order_qty,
        "total_order_qty2": total_order_qty2,
        "total_prod_qty1": total_prod_qty1,
        "total_prod_qty2": total_prod_qty2,
        "can_edit": can_edit,
        "can_approve": can_approve,
        "can_cancel": can_cancel,
        "can_reprint": can_reprint,
    }


def _upsert_biksty_frame(
    db: Session,
    frame_no: Optional[str],
    model_code: Optional[str],
    job_desc: Optional[str],
    customer_code: str,
    company_code: str,
    department_code: str,
) -> None:
    """
    Sync Frame No. & Model & Job Description into iszdta."BIKSTY"
    following AS/400 ARM110 lines 2310-2335.
    """
    ser = (frame_no or "").strip()[:20]
    if not ser:
        return
    sno = (model_code or "").strip()[:20]
    tat = (job_desc or "").strip()[:40]
    eat = tat[:30]
    cno = (customer_code or "").replace("-", "").strip()[:7]
    acc = f"{(company_code or '99').strip()[:2]}{(department_code or '62').strip()[:2]}"[:4]

    cm_row = db.execute(
        text('SELECT TRIM(COALESCE("TNMCM1", \'\')) AS tnm, TRIM(COALESCE("ENMCM1", \'\')) AS enm FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1'),
        {"cno": cno},
    ).mappings().first()
    tcu = ((cm_row["tnm"] if cm_row else "") or "")[:40]
    ecu = ((cm_row["enm"] if cm_row else "") or tcu)[:30]

    exists = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKSTY" WHERE TRIM("SERSTY") = :ser'),
        {"ser": ser},
    ).scalar() or 0
    if exists > 0:
        db.execute(
            text("""
                UPDATE iszdta."BIKSTY"
                SET "STSSTY" = 'A',
                    "SNOSTY" = COALESCE(NULLIF(:sno, ''), "SNOSTY"),
                    "TATSTY" = COALESCE(NULLIF(:tat, ''), "TATSTY"),
                    "EATSTY" = COALESCE(NULLIF(:eat, ''), "EATSTY"),
                    "CNOSTY" = :cno,
                    "ACCSTY" = :acc,
                    "TCUSTY" = COALESCE(NULLIF(:tcu, ''), "TCUSTY"),
                    "ECUSTY" = COALESCE(NULLIF(:ecu, ''), "ECUSTY")
                WHERE TRIM("SERSTY") = :ser
            """),
            {"ser": ser, "sno": sno, "tat": tat, "eat": eat, "cno": cno, "acc": acc, "tcu": tcu, "ecu": ecu},
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKSTY" (
                    "STSSTY", "SERSTY", "SNOSTY", "TATSTY", "EATSTY",
                    "CNOSTY", "ACCSTY", "TCUSTY", "ECUSTY"
                ) VALUES (
                    'A', :ser, :sno, :tat, :eat,
                    :cno, :acc, :tcu, :ecu
                )
            """),
            {"ser": ser, "sno": sno, "tat": tat, "eat": eat, "cno": cno, "acc": acc, "tcu": tcu, "ecu": ecu},
        )


# ─── 2.1 ARM110C: Create Customer Sales Order ────────────────────────────────
@router.post("/orders")
def create_sales_order(req: CreateSalesOrderRequest, db: Session = Depends(get_db)):
    return create_arm110_order(
        req=req,
        db=db,
        parse_strict_date_fn=_parse_strict_date_yymmdd,
        parse_default_date_fn=parse_date_to_as400_yymmdd,
        validate_txn_month_fn=_validate_txn_month_matches_date,
        get_next_nb1_fn=_get_next_nb1_number,
        update_nb1_fn=_update_nb1_number,
        upsert_biksty_fn=_upsert_biksty_frame,
    )


def _legacy_create_sales_order_unused(req: CreateSalesOrderRequest, db: Session):
    """
    Create Customer Sales Order with both BIKOM1 and BIKOT1 (AS/400 ARM110 UPDSF1),
    auto-provision/accumulate BIKAM3 (ADDAM3 + YSLAM3), sync BIKSTY,
    and allocate Order No strictly from iszdta."BIKNB1" (DCDNB1 = '101').
    """
    if not req.customer_code or not req.customer_code.strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
    if len(req.items) > 50:
        raise HTTPException(status_code=400, detail="รายการสินค้าต่อ 1 ใบคำสั่งซื้อระบุได้สูงสุดไม่เกิน 50 รายการ")

    odt = _parse_strict_date_yymmdd(req.order_date, "วันที่ใบสั่งขาย") if req.order_date else parse_date_to_as400_yymmdd(None)
    _validate_txn_month_matches_date(req.txn_month, odt)
    etd = _parse_strict_date_yymmdd(req.etd_date, "วันกำหนดส่งสินค้า") if req.etd_date else odt
    eta = _parse_strict_date_yymmdd(req.eta_date, "วันกำหนดส่งถึง") if req.eta_date else etd

    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dep = (req.department_code or "62").strip()[:2]
    geo = _get_arm110_customer_geo(db, req.customer_code)
    cno = geo["cno"]

    pty = (req.payment_type or "C").strip().upper()[:1]
    if pty not in ("S", "C"):
        raise HTTPException(status_code=400, detail="เงื่อนไขการชำระเงินต้องเป็น เงินสด หรือ เงินเชื่อ เท่านั้น")
    crt_raw = int(req.credit_days if req.credit_days is not None else (0 if pty == "S" else 30))
    if pty == "S":
        crt_val = 0
    else:
        if crt_raw <= 0 or crt_raw > 365:
            raise HTTPException(status_code=400, detail="กรณีขายเชื่อ กรุณาระบุจำนวนวันเครดิตระหว่าง 1 ถึง 365 วัน")
        crt_val = crt_raw

    spr = (req.delivery_method or "L").strip().upper()[:1]
    if spr not in ("L", "S", "A"):
        spr = "L"
    sto = (req.route_code or "01").strip()[:4] or None
    dtl = (req.salesman_code or geo.get("dtl") or "1001").strip()[:4] or None
    ser = (req.frame_no or "").strip()[:20] or None
    sty = (req.model_code or "").strip()[:20] or None
    psh = (req.vat_flag or req.partial_shipment or "Y").strip().upper()[:1]
    if psh not in ("Y", "N"):
        psh = "Y"
    lst = round(float(req.product_lost_pct if req.product_lost_pct is not None else 0.0), 2)
    if lst < 0 or lst >= 100:
        raise HTTPException(status_code=400, detail="อัตราเผื่อสูญเสีย (%) ต้องอยู่ระหว่าง 0.00 ถึง 99.99")
    cyt = (req.currency_code or "BHT").strip().upper()[:3]
    cyr = round(float(req.exchange_rate or 1.0), 4)
    if cyr <= 0:
        cyr = 1.0
    default_whs = (req.warehouse or "W00").strip()[:3]
    usr = (req.user_id or "OPUSER").strip()[:10]
    re1 = (req.remark1 or req.reference_note or "").strip()[:30] or None
    re2 = (req.remark2 or "").strip()[:30] or None
    re3 = (req.remark3 or "").strip()[:30] or None

    normalized_items = [
        _normalize_arm110_item(db, it, lst, default_whs, idx)
        for idx, it in enumerate(req.items, start=1)
    ]
    if not any(ni["sts"] == "A" for ni in normalized_items):
        raise HTTPException(status_code=400, detail="ต้องมีรายการสินค้าสถานะปกติอย่างน้อย 1 รายการ")

    # Strictly allocate next ORDOM1 from BIKNB1 (DCDNB1 = '101')
    next_ord, _, year_val, col_name = _get_next_nb1_number(db, cmp, brn, "101", req.order_date)
    while (
        db.execute(
            text("""
                SELECT COUNT(*)
                FROM iszdta."BIKOM1"
                WHERE "YAROM1" = :yar
                  AND TRIM("CMPOM1") = :cmp
                  AND TRIM("BRNOM1") = :brn
                  AND TRIM(COALESCE("DCDOM1", '101')) = '101'
                  AND "ORDOM1" = :ord
            """),
            {"yar": year_val, "cmp": cmp, "brn": brn, "ord": next_ord},
        ).scalar()
        or 0
    ) > 0:
        next_ord += 1

    sql_insert_om1 = text("""
        INSERT INTO iszdta."BIKOM1" (
            "STSOM1", "CMPOM1", "BRNOM1", "YAROM1", "DCDOM1", "ORDOM1", "SEQOM1",
            "ODTOM1", "ETAOM1", "ETDOM1", "DEPOM1", "CNOOM1",
            "REGOM1", "AREOM1", "SUBOM1", "AMPOM1", "CTPOM1", "CPSOM1",
            "SRGOM1", "SAROM1", "SSBOM1", "SAPOM1", "EPDOM1",
            "PTYOM1", "CRTOM1", "DTLOM1",
            "SEROM1", "STYOM1", "SPROM1", "SHPOM1", "STOOM1",
            "CYTOM1", "CYROM1", "WHSOM1", "PSHOM1", "LSTOM1",
            "RE1OM1", "RE2OM1", "RE3OM1", "PRCOM1", "PRDOM1", "COLOM1",
            "QO1OM1", "QO2OM1", "QP1OM1", "QP2OM1", "BO1OM1", "BO2OM1", "BP1OM1", "BP2OM1",
            "PDCOM1", "UP1OM1", "UP2OM1",
            "NATOM1", "SATOM1", "NTEOM1", "APPOM1", "PRTOM1", "USROM1"
        ) VALUES (
            :sts, :cmp, :brn, :yar, '101', :ord, :seq,
            :odt, :eta, :etd, :dep, :cno,
            :reg, :are, :sub, :amp, :ctp, :cps,
            :reg, :are, :sub, :sap, 0,
            :pty, :crt, :dtl,
            :ser, :sty, :spr, '', :sto,
            :cyt, :cyr, :whs, :psh, :lst,
            :re1, :re2, :re3, '', :prd, :col,
            :qo1, :qo2, :qp1, :qp2, :bo1, :bo2, :bp1, :bp2,
            :pdc, :up1, :up2,
            :nat, :sat, :nte, 'N', 'N', :usr
        )
    """)

    sql_insert_ot1 = text("""
        INSERT INTO iszdta."BIKOT1" (
            "STSOT1", "YAROT1", "CMPOT1", "BRNOT1", "DCDOT1", "ORDOT1", "SEQOT1",
            "ODTOT1", "ETAOT1", "ETDOT1", "DEPOT1", "CNOOT1",
            "REGOT1", "AREOT1", "SUBOT1", "AMPOT1", "CTPOT1", "CPSOT1",
            "SRGOT1", "SAROT1", "SSBOT1", "SAPOT1", "EPDOT1",
            "PTYOT1", "CRTOT1", "DTLOT1",
            "SEROT1", "STYOT1", "SPROT1", "SHPOT1", "STOOT1",
            "CYTOT1", "CYROT1", "WHSOT1", "PSHOT1", "LSTOT1",
            "RE1OT1", "RE2OT1", "RE3OT1", "PRCOT1", "PRDOT1", "COLOT1",
            "QO1OT1", "QO2OT1", "QP1OT1", "QP2OT1", "BO1OT1", "BO2OT1", "BP1OT1", "BP2OT1",
            "PDCOT1", "UP1OT1", "UP2OT1",
            "NTEOT1", "APPOT1", "PRTOT1", "USROT1"
        ) VALUES (
            :sts, :yar, :cmp, :brn, '101', :ord, :seq,
            :odt, :eta, :etd, :dep, :cno,
            :reg, :are, :sub, :amp, :ctp, :cps,
            :reg, :are, :sub, :sap, 0,
            :pty, :crt, :dtl,
            :ser, :sty, :spr, '', :sto,
            :cyt, :cyr, :whs, :psh, :lst,
            :re1, :re2, :re3, '', :prd, :col,
            :qo1, :qo2, :qp1, :qp2, :bo1, :bo2, :bp1, :bp2,
            :pdc, :up1, :up2,
            :nte, 'N', 'N', :usr
        )
    """)

    active_baht_subtotal = 0.0
    for idx, ni in enumerate(normalized_items, start=1):
        sat_val = round(ni["nat"] * cyr, 2)
        if ni["sts"] == "A":
            active_baht_subtotal += sat_val
        row_params = {
            "sts": ni["sts"],
            "cmp": cmp,
            "brn": brn,
            "yar": year_val,
            "ord": next_ord,
            "seq": idx,
            "odt": odt,
            "eta": eta,
            "etd": etd,
            "dep": dep,
            "cno": cno,
            "reg": geo["reg"],
            "are": geo["are"],
            "sub": geo["sub"],
            "amp": geo["amp"],
            "ctp": geo["ctp"],
            "cps": geo["cps"],
            "sap": geo["sap"],
            "pty": pty,
            "crt": crt_val,
            "dtl": dtl,
            "ser": ser,
            "sty": sty,
            "spr": spr,
            "sto": sto,
            "cyt": cyt,
            "cyr": cyr,
            "whs": ni["whs"],
            "psh": psh,
            "lst": lst,
            "re1": re1,
            "re2": re2,
            "re3": re3,
            "prd": ni["prd"],
            "col": ni["col"],
            "qo1": ni["qo1"],
            "qo2": ni["qo2"],
            "qp1": ni["qp1"],
            "qp2": ni["qp2"],
            "bo1": ni["qo1"] if ni["sts"] == "A" else 0,
            "bo2": ni["qo2"] if ni["sts"] == "A" else 0,
            "bp1": ni["qp1"] if ni["sts"] == "A" else 0,
            "bp2": ni["qp2"] if ni["sts"] == "A" else 0,
            "pdc": ni["pdc"],
            "up1": ni["up1"],
            "up2": ni["up2"],
            "nat": ni["nat"],
            "sat": sat_val,
            "nte": ni["nte"],
            "usr": usr,
        }
        db.execute(sql_insert_om1, row_params)
        db.execute(sql_insert_ot1, row_params)

    # Sync Customer Dept Account & Accumulate Sales Amount in BIKAM3 (ADDAM3 + YSLAM3)
    _ensure_and_sync_bikam3(db, cno, cmp, dep, geo, dtl or "", crt_val, active_baht_subtotal)

    # Sync Frame No. / Model / Job Description to BIKSTY (AS/400 lines 2310-2335)
    if ser:
        _upsert_biksty_frame(db, ser, sty, req.job_description, cno, cmp, dep)

    # Update BIKNB1 monthly running number
    _update_nb1_number(db, cmp, brn, "101", year_val, col_name, next_ord)
    db.commit()

    ord_fmt = str(next_ord).zfill(6)
    vat_amt = round(active_baht_subtotal * 0.07, 2) if psh != "N" else 0.0
    net_total = round(active_baht_subtotal + vat_amt, 2)

    return {
        "success": True,
        "message": f"บันทึกใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} สำเร็จเรียบร้อย",
        "order_no": next_ord,
        "order_no_formatted": ord_fmt,
        "before_vat": round(active_baht_subtotal, 2),
        "vat_amount": vat_amt,
        "total_amount": net_total,
    }


# ─── 2.1.1 ARM110C: Update Customer Sales Order ─────────────────────────────
@router.put("/orders/{order_no}")
def update_sales_order(order_no: int, req: UpdateSalesOrderRequest, db: Session = Depends(get_db)):
    return update_arm110_order(
        order_no=order_no,
        req=req,
        db=db,
        parse_strict_date_fn=_parse_strict_date_yymmdd,
        validate_txn_month_fn=_validate_txn_month_matches_date,
        upsert_biksty_fn=_upsert_biksty_frame,
    )


def _legacy_update_sales_order_unused(order_no: int, req: UpdateSalesOrderRequest, db: Session):
    """
    Update existing Customer Sales Order (BIKOM1 and BIKOT1) following AS/400 ARM110 Change Routine:
    - Blocks editing cancelled orders (STSOM1 in ('I','C'))
    - Preserves shipped/locked lines (QO1 != BO1 or QO2 != BO2) untouched while allowing edits to unshipped lines & adding new lines
    - Adjusts BIKAM3.YSLAM3 by the net Baht sales delta
    """
    hdr_conds = ['"ORDOM1" = :ord', "TRIM(COALESCE(\"DCDOM1\", '101')) = '101'"]
    hdr_params: Dict[str, Any] = {"ord": order_no}
    if req.company_code and req.company_code.strip() and req.company_code.strip() != "ALL":
        hdr_conds.append('TRIM("CMPOM1") = :cmp')
        hdr_params["cmp"] = req.company_code.strip()[:2]
    if req.branch_code and req.branch_code.strip() and req.branch_code.strip() != "ALL":
        hdr_conds.append('TRIM("BRNOM1") = :brn')
        hdr_params["brn"] = req.branch_code.strip()[:2]

    existing_rows = db.execute(
        text(f"""
            SELECT *
            FROM iszdta."BIKOM1"
            WHERE {" AND ".join(hdr_conds)}
            ORDER BY "YAROM1" DESC, "SEQOM1" ASC
        """),
        hdr_params,
    ).mappings().fetchall()

    if not existing_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}")

    first_row = existing_rows[0]
    year_num = int(first_row["YAROM1"] or 26)
    cmp = (first_row["CMPOM1"] or "99").strip()[:2]
    brn = (first_row["BRNOM1"] or "00").strip()[:2]
    old_cno = (first_row["CNOOM1"] or "").strip()[:7]
    old_dep = (first_row["DEPOM1"] or "62").strip()[:2]
    app_flag = (first_row["APPOM1"] or "N").strip()[:1] or "N"

    # Restrict existing_rows to this exact 5-key header
    existing_rows = [
        r for r in existing_rows
        if int(r["YAROM1"] or 0) == year_num
        and (r["CMPOM1"] or "").strip() == cmp
        and (r["BRNOM1"] or "").strip() == brn
    ]

    ord_fmt = str(order_no).zfill(6)
    all_cancelled = all((r["STSOM1"] or "A").strip() in ("I", "C") for r in existing_rows)
    if all_cancelled:
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อเลขที่ {ord_fmt} ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้",
        )

    locked_map: Dict[int, Dict[str, Any]] = {}
    old_baht_subtotal = 0.0
    for r in existing_rows:
        seq_i = int(r["SEQOM1"] or 1)
        st_i = (r["STSOM1"] or "A").strip()
        qo1_i = int(round(float(r["QO1OM1"] or 0)))
        qo2_i = int(round(float(r["QO2OM1"] or 0)))
        bo1_i = int(round(float(r["BO1OM1"] or 0)))
        bo2_i = int(round(float(r["BO2OM1"] or 0)))
        up1_i = float(r["UP1OM1"] or 0.0)
        up2_i = float(r["UP2OM1"] or 0.0)
        pdc_i = float(r["PDCOM1"] or 0.0)
        cyr_i = float(r["CYROM1"] or 1.0) or 1.0
        if st_i not in ("I", "C"):
            old_baht_subtotal += round((qo1_i * up1_i + qo2_i * up2_i) * (1.0 - pdc_i / 100.0) * cyr_i, 2)
            if qo1_i != bo1_i or qo2_i != bo2_i:
                locked_map[seq_i] = dict(r)

    if len(locked_map) == len(existing_rows) and len(req.items) <= len(locked_map):
        # Check if caller is only submitting locked lines without adding new lines
        has_new_unlocked = any((it.seq_no is None or int(it.seq_no) not in locked_map) for it in req.items)
        if not has_new_unlocked:
            raise HTTPException(
                status_code=400,
                detail=f"ใบคำสั่งซื้อเลขที่ {ord_fmt} ส่งของครบทุกรายการแล้ว ไม่สามารถแก้ไขรายการเดิมได้",
            )

    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
    if len(req.items) > 50:
        raise HTTPException(status_code=400, detail="รายการสินค้าต่อ 1 ใบคำสั่งซื้อระบุได้สูงสุดไม่เกิน 50 รายการ")

    odt = _parse_strict_date_yymmdd(req.order_date, "วันที่ใบสั่งขาย") if req.order_date else int(first_row["ODTOM1"] or parse_date_to_as400_yymmdd(None))
    _validate_txn_month_matches_date(req.txn_month, odt)
    etd = _parse_strict_date_yymmdd(req.etd_date, "วันกำหนดส่งสินค้า") if req.etd_date else odt
    eta = _parse_strict_date_yymmdd(req.eta_date, "วันกำหนดส่งถึง") if req.eta_date else etd

    dep = (req.department_code or old_dep or "62").strip()[:2]
    geo = _get_arm110_customer_geo(db, req.customer_code or old_cno)
    cno = geo["cno"]

    pty = (req.payment_type or "C").strip().upper()[:1]
    if pty not in ("S", "C"):
        raise HTTPException(status_code=400, detail="เงื่อนไขการชำระเงินต้องเป็น เงินสด หรือ เงินเชื่อ เท่านั้น")
    crt_raw = int(req.credit_days if req.credit_days is not None else (0 if pty == "S" else 30))
    if pty == "S":
        crt_val = 0
    else:
        if crt_raw <= 0 or crt_raw > 365:
            raise HTTPException(status_code=400, detail="กรณีขายเชื่อ กรุณาระบุจำนวนวันเครดิตระหว่าง 1 ถึง 365 วัน")
        crt_val = crt_raw

    spr = (req.delivery_method or "L").strip().upper()[:1]
    if spr not in ("L", "S", "A"):
        spr = "L"
    sto = (req.route_code or "01").strip()[:4] or None
    dtl = (req.salesman_code or geo.get("dtl") or "1001").strip()[:4] or None
    ser = (req.frame_no or "").strip()[:20] or None
    sty = (req.model_code or "").strip()[:20] or None
    psh = (req.vat_flag or req.partial_shipment or "Y").strip().upper()[:1]
    if psh not in ("Y", "N"):
        psh = "Y"
    lst = round(float(req.product_lost_pct if req.product_lost_pct is not None else 0.0), 2)
    if lst < 0 or lst >= 100:
        raise HTTPException(status_code=400, detail="อัตราเผื่อสูญเสีย (%) ต้องอยู่ระหว่าง 0.00 ถึง 99.99")
    cyt = (req.currency_code or "BHT").strip().upper()[:3]
    cyr = round(float(req.exchange_rate or 1.0), 4)
    if cyr <= 0:
        cyr = 1.0
    default_whs = (req.warehouse or "W00").strip()[:3]
    usr = (req.user_id or "OPUSER").strip()[:10]
    re1 = (req.remark1 or req.reference_note or "").strip()[:30] or None
    re2 = (req.remark2 or "").strip()[:30] or None
    re3 = (req.remark3 or "").strip()[:30] or None

    # Filter out locked seqs from incoming editable list (locked rows remain untouched in DB)
    unlocked_inputs = [
        it for it in req.items
        if it.seq_no is None or int(it.seq_no) not in locked_map
    ]
    normalized_unlocked = [
        _normalize_arm110_item(db, it, lst, default_whs, idx)
        for idx, it in enumerate(unlocked_inputs, start=1)
    ]

    if not locked_map and not any(ni["sts"] == "A" for ni in normalized_unlocked):
        raise HTTPException(status_code=400, detail="ต้องมีรายการสินค้าสถานะปกติอย่างน้อย 1 รายการ")

    # Delete ONLY unlocked lines from BIKOM1 and BIKOT1 on exact 5-key header; keep locked lines untouched!
    if locked_map:
        locked_seqs = sorted(locked_map.keys())
        seq_list_sql = ", ".join(str(int(s)) for s in locked_seqs)
        db.execute(
            text(f"""
                DELETE FROM iszdta."BIKOM1"
                WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
                  AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord
                  AND "SEQOM1" NOT IN ({seq_list_sql})
            """),
            {"yar": year_num, "cmp": cmp, "brn": brn, "ord": order_no},
        )
        db.execute(
            text(f"""
                DELETE FROM iszdta."BIKOT1"
                WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
                  AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord
                  AND "SEQOT1" NOT IN ({seq_list_sql})
            """),
            {"yar": year_num, "cmp": cmp, "brn": brn, "ord": order_no},
        )
        # Sync header remarks/dates onto locked rows without touching their quantities/prices/balances (AS/400 UPDHDR)
        db.execute(
            text(f"""
                UPDATE iszdta."BIKOM1"
                SET "ETDOM1" = :etd, "ETAOM1" = :eta, "RE1OM1" = :re1, "RE2OM1" = :re2, "RE3OM1" = :re3,
                    "SEROM1" = :ser, "STYOM1" = :sty, "USROM1" = :usr
                WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
                  AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord
                  AND "SEQOM1" IN ({seq_list_sql})
            """),
            {"etd": etd, "eta": eta, "re1": re1, "re2": re2, "re3": re3, "ser": ser, "sty": sty, "usr": usr,
             "yar": year_num, "cmp": cmp, "brn": brn, "ord": order_no},
        )
        db.execute(
            text(f"""
                UPDATE iszdta."BIKOT1"
                SET "ETDOT1" = :etd, "ETAOT1" = :eta, "RE1OT1" = :re1, "RE2OT1" = :re2, "RE3OT1" = :re3,
                    "SEROT1" = :ser, "STYOT1" = :sty, "USROT1" = :usr
                WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
                  AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord
                  AND "SEQOT1" IN ({seq_list_sql})
            """),
            {"etd": etd, "eta": eta, "re1": re1, "re2": re2, "re3": re3, "ser": ser, "sty": sty, "usr": usr,
             "yar": year_num, "cmp": cmp, "brn": brn, "ord": order_no},
        )
    else:
        db.execute(
            text("""
                DELETE FROM iszdta."BIKOM1"
                WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
                  AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord
            """),
            {"yar": year_num, "cmp": cmp, "brn": brn, "ord": order_no},
        )
        db.execute(
            text("""
                DELETE FROM iszdta."BIKOT1"
                WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
                  AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord
            """),
            {"yar": year_num, "cmp": cmp, "brn": brn, "ord": order_no},
        )

    sql_insert_om1 = text("""
        INSERT INTO iszdta."BIKOM1" (
            "STSOM1", "CMPOM1", "BRNOM1", "YAROM1", "DCDOM1", "ORDOM1", "SEQOM1",
            "ODTOM1", "ETAOM1", "ETDOM1", "DEPOM1", "CNOOM1",
            "REGOM1", "AREOM1", "SUBOM1", "AMPOM1", "CTPOM1", "CPSOM1",
            "SRGOM1", "SAROM1", "SSBOM1", "SAPOM1", "EPDOM1",
            "PTYOM1", "CRTOM1", "DTLOM1",
            "SEROM1", "STYOM1", "SPROM1", "SHPOM1", "STOOM1",
            "CYTOM1", "CYROM1", "WHSOM1", "PSHOM1", "LSTOM1",
            "RE1OM1", "RE2OM1", "RE3OM1", "PRCOM1", "PRDOM1", "COLOM1",
            "QO1OM1", "QO2OM1", "QP1OM1", "QP2OM1", "BO1OM1", "BO2OM1", "BP1OM1", "BP2OM1",
            "PDCOM1", "UP1OM1", "UP2OM1",
            "NATOM1", "SATOM1", "NTEOM1", "APPOM1", "PRTOM1", "USROM1"
        ) VALUES (
            :sts, :cmp, :brn, :yar, '101', :ord, :seq,
            :odt, :eta, :etd, :dep, :cno,
            :reg, :are, :sub, :amp, :ctp, :cps,
            :reg, :are, :sub, :sap, 0,
            :pty, :crt, :dtl,
            :ser, :sty, :spr, '', :sto,
            :cyt, :cyr, :whs, :psh, :lst,
            :re1, :re2, :re3, '', :prd, :col,
            :qo1, :qo2, :qp1, :qp2, :bo1, :bo2, :bp1, :bp2,
            :pdc, :up1, :up2,
            :nat, :sat, :nte, :app, 'N', :usr
        )
    """)

    sql_insert_ot1 = text("""
        INSERT INTO iszdta."BIKOT1" (
            "STSOT1", "YAROT1", "CMPOT1", "BRNOT1", "DCDOT1", "ORDOT1", "SEQOT1",
            "ODTOT1", "ETAOT1", "ETDOT1", "DEPOT1", "CNOOT1",
            "REGOT1", "AREOT1", "SUBOT1", "AMPOT1", "CTPOT1", "CPSOT1",
            "SRGOT1", "SAROT1", "SSBOT1", "SAPOT1", "EPDOT1",
            "PTYOT1", "CRTOT1", "DTLOT1",
            "SEROT1", "STYOT1", "SPROT1", "SHPOT1", "STOOT1",
            "CYTOT1", "CYROT1", "WHSOT1", "PSHOT1", "LSTOT1",
            "RE1OT1", "RE2OT1", "RE3OT1", "PRCOT1", "PRDOT1", "COLOT1",
            "QO1OT1", "QO2OT1", "QP1OT1", "QP2OT1", "BO1OT1", "BO2OT1", "BP1OT1", "BP2OT1",
            "PDCOT1", "UP1OT1", "UP2OT1",
            "NTEOT1", "APPOT1", "PRTOT1", "USROT1"
        ) VALUES (
            :sts, :yar, :cmp, :brn, '101', :ord, :seq,
            :odt, :eta, :etd, :dep, :cno,
            :reg, :are, :sub, :amp, :ctp, :cps,
            :reg, :are, :sub, :sap, 0,
            :pty, :crt, :dtl,
            :ser, :sty, :spr, '', :sto,
            :cyt, :cyr, :whs, :psh, :lst,
            :re1, :re2, :re3, '', :prd, :col,
            :qo1, :qo2, :qp1, :qp2, :bo1, :bo2, :bp1, :bp2,
            :pdc, :up1, :up2,
            :nte, :app, 'N', :usr
        )
    """)

    new_baht_subtotal = 0.0
    for lr in locked_map.values():
        qo1_l = int(round(float(lr["QO1OM1"] or 0)))
        qo2_l = int(round(float(lr["QO2OM1"] or 0)))
        up1_l = float(lr["UP1OM1"] or 0.0)
        up2_l = float(lr["UP2OM1"] or 0.0)
        pdc_l = float(lr["PDCOM1"] or 0.0)
        cyr_l = float(lr["CYROM1"] or 1.0) or 1.0
        new_baht_subtotal += round((qo1_l * up1_l + qo2_l * up2_l) * (1.0 - pdc_l / 100.0) * cyr_l, 2)

    used_seqs = set(locked_map.keys())
    next_seq = 1
    for ni in normalized_unlocked:
        while next_seq in used_seqs:
            next_seq += 1
        used_seqs.add(next_seq)
        sat_val = round(ni["nat"] * cyr, 2)
        if ni["sts"] == "A":
            new_baht_subtotal += sat_val
        row_params = {
            "sts": ni["sts"],
            "cmp": cmp,
            "brn": brn,
            "yar": year_num,
            "ord": order_no,
            "seq": next_seq,
            "odt": odt,
            "eta": eta,
            "etd": etd,
            "dep": dep,
            "cno": cno,
            "reg": geo["reg"],
            "are": geo["are"],
            "sub": geo["sub"],
            "amp": geo["amp"],
            "ctp": geo["ctp"],
            "cps": geo["cps"],
            "sap": geo["sap"],
            "pty": pty,
            "crt": crt_val,
            "dtl": dtl,
            "ser": ser,
            "sty": sty,
            "spr": spr,
            "sto": sto,
            "cyt": cyt,
            "cyr": cyr,
            "whs": ni["whs"],
            "psh": psh,
            "lst": lst,
            "re1": re1,
            "re2": re2,
            "re3": re3,
            "prd": ni["prd"],
            "col": ni["col"],
            "qo1": ni["qo1"],
            "qo2": ni["qo2"],
            "qp1": ni["qp1"],
            "qp2": ni["qp2"],
            "bo1": ni["qo1"] if ni["sts"] == "A" else 0,
            "bo2": ni["qo2"] if ni["sts"] == "A" else 0,
            "bp1": ni["qp1"] if ni["sts"] == "A" else 0,
            "bp2": ni["qp2"] if ni["sts"] == "A" else 0,
            "pdc": ni["pdc"],
            "up1": ni["up1"],
            "up2": ni["up2"],
            "nat": ni["nat"],
            "sat": sat_val,
            "nte": ni["nte"],
            "app": app_flag,
            "usr": usr,
        }
        db.execute(sql_insert_om1, row_params)
        db.execute(sql_insert_ot1, row_params)
        next_seq += 1

    # Sync BIKAM3 YSLAM3 delta (handle customer/dept change cleanly)
    if old_cno and (old_cno != cno or old_dep != dep):
        old_geo = _get_arm110_customer_geo(db, old_cno)
        _ensure_and_sync_bikam3(db, old_cno, cmp, old_dep, old_geo, dtl or "", crt_val, -old_baht_subtotal)
        _ensure_and_sync_bikam3(db, cno, cmp, dep, geo, dtl or "", crt_val, new_baht_subtotal)
    else:
        _ensure_and_sync_bikam3(db, cno, cmp, dep, geo, dtl or "", crt_val, new_baht_subtotal - old_baht_subtotal)

    # Sync Frame No. / Model / Job Description to BIKSTY (AS/400 lines 2919-2935)
    if ser:
        _upsert_biksty_frame(db, ser, sty, req.job_description, cno, cmp, dep)

    db.commit()

    vat_amt = round(new_baht_subtotal * 0.07, 2) if psh != "N" else 0.0
    net_total = round(new_baht_subtotal + vat_amt, 2)

    return {
        "success": True,
        "message": f"บันทึกการแก้ไขใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} สำเร็จเรียบร้อย",
        "order_no": order_no,
        "order_no_formatted": ord_fmt,
        "before_vat": round(new_baht_subtotal, 2),
        "vat_amount": vat_amt,
        "total_amount": net_total,
    }


# ─── 2.2 Lookups: Customers & Products for F4 Prompts ─────────────────────────
@router.get("/lookups/customers")
def lookup_customers(
    search: Optional[str] = Query(None, description="Search customer by code or name"),
    company_code: Optional[str] = Query("99"),
    department_code: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Lookup customers from BIKCM1 union with distinct BIKSV1 (F4 Prompt SFLCNO).
    Resolves department-specific credit days from BIKAM3 (CMP+DEP -> '0000' -> fallback 30) per AS/400 HDR03.
    """
    cmp_clean = (company_code or "99").strip()[:2]
    dep_clean = (department_code or "62").strip()[:2]
    acc_target = f"{cmp_clean}{dep_clean}"[:4]

    cond = ""
    params: Dict[str, Any] = {"limit": limit, "acc_target": acc_target}
    if search and search.strip():
        raw_q = search.strip()
        clean_q = raw_q.replace("-", "")
        params["s"] = f"%{raw_q}%"
        params["s_clean"] = f"%{clean_q}%"
        cond = "WHERE (customer_code ILIKE :s OR customer_code ILIKE :s_clean OR customer_name ILIKE :s)"

    sql = text(f"""
        SELECT
            customer_code,
            customer_name,
            address1,
            address2,
            address,
            salesman_code,
            currency_code,
            route_code,
            delivery_method,
            credit_days
        FROM (
            SELECT
                TRIM(c."CNOCM1") AS customer_code,
                TRIM(c."TNMCM1") AS customer_name,
                TRIM(COALESCE(c."TA1CM1", '')) AS address1,
                TRIM(COALESCE(c."TA2CM1", '')) AS address2,
                TRIM(CONCAT_WS(' ', NULLIF(TRIM(c."TA1CM1"), ''), NULLIF(TRIM(c."TA2CM1"), ''))) AS address,
                COALESCE(NULLIF(TRIM(c."DTLCM1"), ''), '1001') AS salesman_code,
                COALESCE(NULLIF(TRIM(c."CURCM1"), ''), 'BHT') AS currency_code,
                COALESCE(NULLIF(TRIM(c."SHPCM1"), ''), '01') AS route_code,
                COALESCE(NULLIF(TRIM(c."SPRCM1"), ''), 'L') AS delivery_method,
                COALESCE(
                    (
                        SELECT CAST(am3."CRTAM3" AS INTEGER)
                        FROM iszdta."BIKAM3" am3
                        WHERE TRIM(am3."CNOAM3") = TRIM(c."CNOCM1")
                          AND TRIM(am3."ACCAM3") = :acc_target
                          AND am3."CRTAM3" > 0
                        LIMIT 1
                    ),
                    (
                        SELECT CAST(am3."CRTAM3" AS INTEGER)
                        FROM iszdta."BIKAM3" am3
                        WHERE TRIM(am3."CNOAM3") = TRIM(c."CNOCM1")
                          AND TRIM(am3."ACCAM3") = '0000'
                          AND am3."CRTAM3" > 0
                        LIMIT 1
                    ),
                    (
                        SELECT MAX(CAST(am3."CRTAM3" AS INTEGER))
                        FROM iszdta."BIKAM3" am3
                        WHERE TRIM(am3."CNOAM3") = TRIM(c."CNOCM1")
                          AND am3."CRTAM3" > 0
                    ),
                    30
                ) AS credit_days
            FROM iszdta."BIKCM1" c
            WHERE c."CNOCM1" IS NOT NULL AND TRIM(c."CNOCM1") != ''
              AND TRIM(COALESCE(c."STSCM1", 'A')) != 'I'

            UNION

            SELECT DISTINCT ON (TRIM("CNOSV1"))
                TRIM("CNOSV1") AS customer_code,
                TRIM("TNMSV1") AS customer_name,
                '' AS address1,
                '' AS address2,
                '' AS address,
                '1001' AS salesman_code,
                'BHT' AS currency_code,
                '01' AS route_code,
                'L' AS delivery_method,
                30 AS credit_days
            FROM iszdta."BIKSV1"
            WHERE "CNOSV1" IS NOT NULL AND TRIM("CNOSV1") != ''
              AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
              AND TRIM("CNOSV1") NOT IN (SELECT TRIM("CNOCM1") FROM iszdta."BIKCM1" WHERE "CNOCM1" IS NOT NULL)
        ) combined
        {cond}
        ORDER BY customer_code ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    result = []
    for r in rows:
        d = dict(r)
        cno = d["customer_code"] or ""
        if len(cno) >= 2 and "-" not in cno:
            d["customer_code_formatted"] = f"{cno[0]}-{cno[1:]}"
        else:
            d["customer_code_formatted"] = cno
        crt = int(d.get("credit_days") if d.get("credit_days") is not None else 30)
        if crt > 365:
            crt = 30
        d["credit_days"] = crt
        d["payment_type"] = "S" if crt == 0 else "C"
        result.append(d)
    return result


@router.get("/lookups/arm110-options")
def lookup_arm110_options(
    company_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Master lookup options for ARM110C (AS/400 SCRN01, SCRN03, SCRN05, OT1SFL):
    - companies (CIDCDE = 'CM')
    - branches (CIDCDE = 'BN', 4-char CMP+BRN e.g. '9900')
    - departments (CIDCDE = 'DP')
    - account_types (CIDCDE = 'AT')
    - salesmen (CIDCDE = 'DT')
    - routes (CIDCDE = 'AC')
    - warehouses (CIDCDE = 'WH')
    - currencies (CIDCDE = 'CU')
    - colors (CIDCDE = 'IC')
    - vat_rate (CIDCDE = 'VA' code '1')
    """
    cmp_filter = (company_code or "").strip().upper()[:2]
    sql_cde = text("""
        SELECT
            TRIM("CIDCDE") AS cid,
            TRIM("CNOCDE") AS code,
            TRIM("TNMCDE") AS name,
            COALESCE("VA1CDE", 0) AS val1,
            COALESCE("VA2CDE", 0) AS val2
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") IN ('CM', 'BN', 'DP', 'AT', 'DT', 'AC', 'WH', 'CU', 'IC', 'VA')
          AND TRIM(COALESCE("FMTCDE", '1')) = '1'
          AND TRIM(COALESCE("STSCDE", 'A')) != 'I'
          AND "CNOCDE" IS NOT NULL
          AND TRIM("CNOCDE") != ''
          AND "TNMCDE" IS NOT NULL
          AND TRIM("TNMCDE") != ''
        ORDER BY TRIM("CIDCDE"), TRIM("CNOCDE")
    """)
    rows = db.execute(sql_cde).mappings().fetchall()
    grouped: Dict[str, Any] = {
        "companies": [],
        "branches": [],
        "departments": [],
        "account_types": [],
        "salesmen": [],
        "routes": [],
        "warehouses": [],
        "currencies": [],
        "colors": [],
        "vat_rate": 7.0,
    }
    for r in rows:
        cid = r["cid"]
        code = r["code"]
        name = r["name"] or code
        val1 = float(r["val1"] or 0)
        val2 = float(r["val2"] or 0)
        item = {
            "code": code,
            "name": name,
            "val1": val1,
            "val2": val2,
        }
        if cid == "CM":
            grouped["companies"].append(item)
        elif cid == "BN":
            cmp_part = code[0:2] if len(code) >= 4 else "99"
            brn_part = code[2:4] if len(code) >= 4 else code
            if not cmp_filter or cmp_filter == "AL" or cmp_part == cmp_filter:
                grouped["branches"].append({
                    "code": brn_part,
                    "full_code": code,
                    "company_code": cmp_part,
                    "branch_code": brn_part,
                    "name": name,
                })
        elif cid == "DP":
            grouped["departments"].append(item)
        elif cid == "AT":
            if not cmp_filter or cmp_filter == "AL" or code.startswith(cmp_filter):
                grouped["account_types"].append({
                    **item,
                    "company_code": code[0:2] if len(code) >= 4 else "99",
                })
        elif cid == "DT":
            grouped["salesmen"].append(item)
        elif cid == "AC":
            grouped["routes"].append(item)
        elif cid == "WH":
            grouped["warehouses"].append(item)
        elif cid == "CU":
            grouped["currencies"].append({
                **item,
                "rate": val2 if val2 > 0 else 1.0,
            })
        elif cid == "IC":
            grouped["colors"].append(item)
        elif cid == "VA" and code == "1" and val2 > 0:
            grouped["vat_rate"] = val2

    return grouped


@router.get("/lookups/frames")
def lookup_frames(
    search: Optional[str] = Query(None, description="Search Frame No. or Model in BIKSTY"),
    limit: int = Query(100, ge=1, le=300),
    db: Session = Depends(get_db),
):
    """
    Lookup Frame No. (SERSTY), Model (SNOSTY), and Job Description (TATSTY) from iszdta."BIKSTY" (AS/400 SFLSER)
    """
    cond = ""
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond = 'WHERE ("SERSTY" ILIKE :s OR "SNOSTY" ILIKE :s OR "TATSTY" ILIKE :s OR "TCUSTY" ILIKE :s)'

    sql = text(f"""
        SELECT
            TRIM("SERSTY") AS frame_no,
            TRIM(COALESCE("SNOSTY", '')) AS model_code,
            TRIM(COALESCE(NULLIF(TRIM("TATSTY"), ''), "EATSTY", '')) AS job_description,
            TRIM(COALESCE("CNOSTY", '')) AS customer_code,
            TRIM(COALESCE("TCUSTY", '')) AS customer_name
        FROM iszdta."BIKSTY"
        {cond}
        ORDER BY "SERSTY" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    return [dict(r) for r in rows]


@router.get("/lookups/products")
def lookup_products(
    search: Optional[str] = Query(None, description="Search product by code or name"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Lookup products from BIKPM1 (including promo/rebate items like KB-500) (F4 Prompt SFLPRD).
    Returns unit (#1), unit2 (#2), cvt_qty (CVTPM1), unit_price (UP1PM1), price2 (UP2PM1), discount_pct (PDCPM1).
    """
    cond = ""
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip()}%"
        cond = "WHERE (product_code ILIKE :s OR product_name ILIKE :s OR name_en ILIKE :s)"

    sql = text(f"""
        SELECT
            product_code,
            product_name,
            name_th2,
            name_en,
            unit,
            unit2,
            cvt_qty,
            unit_price,
            price2,
            discount_pct,
            warehouse
        FROM (
            SELECT
                TRIM("ITNPM1") AS product_code,
                TRIM(COALESCE(NULLIF(TRIM("TN1PM1"), ''), NULLIF(TRIM("EN1PM1"), ''), "ITNPM1")) AS product_name,
                TRIM(COALESCE("TN2PM1", '')) AS name_th2,
                TRIM(COALESCE("EN1PM1", '')) AS name_en,
                TRIM(COALESCE(NULLIF(TRIM("UT1PM1"), ''), 'ชิ้น')) AS unit,
                TRIM(COALESCE("UT2PM1", '')) AS unit2,
                COALESCE("CVTPM1", 0) AS cvt_qty,
                COALESCE("UP1PM1", 0.0) AS unit_price,
                COALESCE("UP2PM1", 0.0) AS price2,
                COALESCE("PDCPM1", 0.0) AS discount_pct,
                TRIM(COALESCE(NULLIF(TRIM("WHSPM1"), ''), 'W00')) AS warehouse
            FROM iszdta."BIKPM1"
            WHERE "ITNPM1" IS NOT NULL AND TRIM("ITNPM1") != ''
              AND TRIM(COALESCE("STSPM1", 'A')) != 'I'

            UNION ALL

            SELECT
                'KB-500' AS product_code,
                'ส่วนลดการค้าส่งเสริมการขาย' AS product_name,
                '' AS name_th2,
                'KICKBACK-TIS' AS name_en,
                'รายการ' AS unit,
                '' AS unit2,
                0 AS cvt_qty,
                0.0 AS unit_price,
                0.0 AS price2,
                0.0 AS discount_pct,
                'MKS' AS warehouse
        ) p
        {cond}
        ORDER BY product_code ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["cvt_qty"] = int(d.get("cvt_qty") or 0)
        d["unit_price"] = float(d.get("unit_price") or 0.0)
        d["price2"] = float(d.get("price2") or 0.0)
        d["discount_pct"] = float(d.get("discount_pct") or 0.0)
        out.append(d)
    return out


@router.get("/lookups/departments")
def lookup_departments(db: Session = Depends(get_db)):
    """
    Lookup departments from BIKCDE where CIDCDE = 'DP' (CTLDEP / SFLDEP)
    """
    sql = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DP'
          AND TRIM(COALESCE("FMTCDE", '1')) = '1'
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND "TNMCDE" IS NOT NULL AND TRIM("TNMCDE") != ''
        ORDER BY "CNOCDE" ASC
    """)
    rows = db.execute(sql).mappings().fetchall()
    return [dict(r) for r in rows]


# ─── 3. ARM120C: Approval Options & Approver / Reject Reason Codes ───────────
@router.get("/approval-options")
def get_approval_options(db: Session = Depends(get_db)):
    """
    Get approver users (BIKCDE 'AP') and reject reasons (BIKCDE 'RS') for ARM120C
    """
    sql_app = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'AP'
          AND TRIM(COALESCE("FMTCDE", '')) = '1'
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND "TNMCDE" IS NOT NULL AND TRIM("TNMCDE") != ''
        ORDER BY "CNOCDE"
    """)
    approvers = [dict(r) for r in db.execute(sql_app).mappings().fetchall()]

    sql_rej = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'RS'
          AND TRIM(COALESCE("FMTCDE", '')) = '1'
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND "TNMCDE" IS NOT NULL AND TRIM("TNMCDE") != ''
        ORDER BY "CNOCDE"
    """)
    reject_reasons = [dict(r) for r in db.execute(sql_rej).mappings().fetchall()]

    return {
        "approvers": approvers,
        "reject_reasons": reject_reasons
    }


# ─── 3.1 ARM120C: Approve / Reject Customer Sales Order (SCRN04 - F1) ────────
@router.post("/orders/{order_no}/approve")
def approve_sales_order(order_no: int, req: OrderApprovalRequest, db: Session = Depends(get_db)):
    """
    Approve / Reject Customer Sales Order (ARM120C - SCRN04)
    Follows AS/400 ARM120 line 326: Can only approve if STSOM1 == 'A' and APPOM1 != 'Y'.
    """
    where_clauses = ['"ORDOM1" = :ord', 'TRIM(COALESCE("DCDOM1", \'101\')) = \'101\'']
    q_params: Dict[str, Any] = {"ord": order_no}
    if req.company_code and req.company_code.strip():
        where_clauses.append('TRIM("CMPOM1") = :cmp')
        q_params["cmp"] = req.company_code.strip()[:2]
    if req.branch_code and req.branch_code.strip():
        where_clauses.append('TRIM("BRNOM1") = :brn')
        q_params["brn"] = req.branch_code.strip()[:2]
    if req.fiscal_year is not None:
        where_clauses.append('"YAROM1" = :yar')
        q_params["yar"] = int(req.fiscal_year)

    sql_rows = text(f"""
        SELECT "YAROM1", TRIM("CMPOM1") AS cmp, TRIM("BRNOM1") AS brn,
               TRIM(COALESCE("STSOM1", 'A')) AS sts, TRIM(COALESCE("APPOM1", 'N')) AS app
        FROM iszdta."BIKOM1"
        WHERE {" AND ".join(where_clauses)}
        ORDER BY "YAROM1" DESC, "SEQOM1" ASC
    """)
    rows = db.execute(sql_rows, q_params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}")

    yar_val = int(rows[0]["YAROM1"] or 26)
    cmp_val = rows[0]["cmp"] or "99"
    brn_val = rows[0]["brn"] or "00"
    target_rows = [r for r in rows if int(r["YAROM1"] or 26) == yar_val and r["cmp"] == cmp_val and r["brn"] == brn_val]

    if all(r["sts"] in ("I", "C") for r in target_rows):
        raise HTTPException(status_code=400, detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)} ถูกยกเลิกแล้ว ไม่สามารถอนุมัติได้")

    if any(r["sts"] == "A" and r["app"] == "Y" for r in target_rows):
        raise HTTPException(status_code=400, detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)} ได้รับการอนุมัติไปแล้ว")

    raw_app = (req.approve_code or "").strip().upper()
    if raw_app not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="กรุณาระบุผลการอนุมัติ (อนุมัติ หรือ ไม่อนุมัติ)")
    is_approved = raw_app == "Y"
    app_val = "Y" if is_approved else "N"
    raw_rej = (req.reject_reason or "").strip()
    if is_approved and raw_rej:
        raise HTTPException(status_code=400, detail="กรณีอนุมัติคำสั่งซื้อ ไม่ต้องระบุรหัสเหตุผลไม่อนุมัติ")
    if not is_approved and not raw_rej:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเหตุผลไม่อนุมัติ")
    rej_val = raw_rej[:2] if not is_approved else None
    n1 = req.note1.strip()[:30] if req.note1 and req.note1.strip() else (req.notes.strip()[:30] if req.notes and req.notes.strip() else None)
    n2 = req.note2.strip()[:30] if req.note2 and req.note2.strip() else None
    n3 = req.note3.strip()[:30] if req.note3 and req.note3.strip() else None
    usr = (req.approved_by or "Admin").strip()[:10]

    upd_params = {
        "yar": yar_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "ord": order_no,
        "app_val": app_val,
        "reject_reason": rej_val,
        "note1": n1,
        "note2": n2,
        "note3": n3,
        "user": usr,
    }
    db.execute(text("""
        UPDATE iszdta."BIKOM1"
        SET "APPOM1" = :app_val,
            "REJOM1" = :reject_reason,
            "NT1OM1" = :note1,
            "NT2OM1" = :note2,
            "NT3OM1" = :note3,
            "USROM1" = :user
        WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
          AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord
    """), upd_params)

    db.execute(text("""
        UPDATE iszdta."BIKOT1"
        SET "APPOT1" = :app_val,
            "REJOT1" = :reject_reason,
            "NT1OT1" = :note1,
            "NT2OT1" = :note2,
            "NT3OT1" = :note3,
            "USROT1" = :user
        WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
          AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord
    """), upd_params)
    db.commit()

    return {
        "success": True,
        "message": f"บันทึกการ{'อนุมัติ' if is_approved else 'ไม่อนุมัติ'}ใบคำสั่งซื้อเลขที่ {order_no} เรียบร้อยแล้ว",
        "order_no": order_no,
        "status": "APPROVED" if is_approved else "REJECTED",
    }


@router.post("/orders/{order_no}/mark-printed")
def mark_sales_order_printed(
    order_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    user_id: Optional[str] = Query("OPUSER"),
    db: Session = Depends(get_db),
):
    return mark_arm110_order_printed(
        order_no=order_no,
        db=db,
        company_code=company_code,
        branch_code=branch_code,
        fiscal_year=fiscal_year,
        user_id=user_id,
    )


# ─── 3.2 ARM120C: Reprint Customer Sales Order (OM1FLG - F2) ─────────────────
@router.post("/orders/{order_no}/reprint")
def reprint_sales_order(
    order_no: int,
    company_code: Optional[str] = Query(None),
    branch_code: Optional[str] = Query(None),
    fiscal_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Set PRTOM1 = 'N' to flag Customer Sales Order for Reprint (AS/400 ARM120 OM1FLG line 1194).
    """
    where_clauses = ['"ORDOM1" = :ord', 'TRIM(COALESCE("DCDOM1", \'101\')) = \'101\'']
    q_params: Dict[str, Any] = {"ord": order_no}
    if company_code and company_code.strip():
        where_clauses.append('TRIM("CMPOM1") = :cmp')
        q_params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip():
        where_clauses.append('TRIM("BRNOM1") = :brn')
        q_params["brn"] = branch_code.strip()[:2]
    if fiscal_year is not None:
        where_clauses.append('"YAROM1" = :yar')
        q_params["yar"] = int(fiscal_year)

    rows = db.execute(
        text(f'SELECT "YAROM1", TRIM("CMPOM1") AS cmp, TRIM("BRNOM1") AS brn FROM iszdta."BIKOM1" WHERE {" AND ".join(where_clauses)} ORDER BY "YAROM1" DESC LIMIT 1'),
        q_params,
    ).mappings().first()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}")

    upd_key = {"yar": int(rows["YAROM1"] or 26), "cmp": rows["cmp"] or "99", "brn": rows["brn"] or "00", "ord": order_no}
    db.execute(text('UPDATE iszdta."BIKOM1" SET "PRTOM1" = \'N\' WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn AND TRIM(COALESCE("DCDOM1", \'101\')) = \'101\' AND "ORDOM1" = :ord AND TRIM(COALESCE("STSOM1", \'A\')) = \'A\''), upd_key)
    db.execute(text('UPDATE iszdta."BIKOT1" SET "PRTOT1" = \'N\' WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn AND TRIM(COALESCE("DCDOT1", \'101\')) = \'101\' AND "ORDOT1" = :ord AND TRIM(COALESCE("STSOT1", \'A\')) = \'A\''), upd_key)
    upsert_bikscp(db, upd_key["cmp"], upd_key["brn"], order_no, "OPUSER", sts_scp="N")
    db.commit()

    return {
        "success": True,
        "message": f"ตั้งสถานะพิมพ์ซ้ำสำหรับใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)} เรียบร้อยแล้ว",
        "order_no": order_no,
    }


# ─── 4. ARM120C: Cancel Customer Sales Order (FLGOM1 - F4) ───────────────────
@router.post("/orders/{order_no}/cancel")
def cancel_sales_order(order_no: int, req: OrderCancelRequest, db: Session = Depends(get_db)):
    """
    Cancel Customer Sales Order (ARM120C - FLGOM1 line 1240).
    Strictly verifies that no delivery has occurred (BO1OM1 == QO1OM1 and no active BIKOM2).
    """
    where_clauses = ['"ORDOM1" = :ord', 'TRIM(COALESCE("DCDOM1", \'101\')) = \'101\'']
    q_params: Dict[str, Any] = {"ord": order_no}
    if req.company_code and req.company_code.strip():
        where_clauses.append('TRIM("CMPOM1") = :cmp')
        q_params["cmp"] = req.company_code.strip()[:2]
    if req.branch_code and req.branch_code.strip():
        where_clauses.append('TRIM("BRNOM1") = :brn')
        q_params["brn"] = req.branch_code.strip()[:2]
    if req.fiscal_year is not None:
        where_clauses.append('"YAROM1" = :yar')
        q_params["yar"] = int(req.fiscal_year)

    rows = db.execute(text(f"""
        SELECT
            "YAROM1", TRIM("CMPOM1") AS cmp, TRIM("BRNOM1") AS brn,
            TRIM(COALESCE("STSOM1", 'A')) AS sts,
            COALESCE("QO1OM1", 0) AS qo1, COALESCE("BO1OM1", 0) AS bo1,
            COALESCE("QO2OM1", 0) AS qo2, COALESCE("BO2OM1", 0) AS bo2
        FROM iszdta."BIKOM1"
        WHERE {" AND ".join(where_clauses)}
        ORDER BY "YAROM1" DESC, "SEQOM1" ASC
    """), q_params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}")

    yar_val = int(rows[0]["YAROM1"] or 26)
    cmp_val = rows[0]["cmp"] or "99"
    brn_val = rows[0]["brn"] or "00"
    target_rows = [r for r in rows if int(r["YAROM1"] or 26) == yar_val and r["cmp"] == cmp_val and r["brn"] == brn_val]

    if all(r["sts"] in ("I", "C") for r in target_rows):
        raise HTTPException(status_code=400, detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)} ถูกยกเลิกไปแล้ว")

    has_shipped = any(
        r["sts"] == "A" and (float(r["qo1"] or 0) != float(r["bo1"] or 0) or float(r["qo2"] or 0) != float(r["bo2"] or 0))
        for r in target_rows
    )
    deliv_cnt = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKOM2" WHERE "RNOOM2" = :ord AND ("STSOM2" IS NULL OR TRIM("STSOM2") != \'I\')'),
        {"ord": order_no},
    ).scalar() or 0
    if has_shipped or deliv_cnt > 0:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)} ได้ เนื่องจากมีการส่งของหรือออกใบกำกับภาษีไปแล้ว",
        )

    cancel_note = req.reason.strip()[:30] if req.reason and req.reason.strip() else None
    upd_params = {
        "yar": yar_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "ord": order_no,
        "cancel_note": cancel_note,
        "user": (req.cancelled_by or "Admin").strip()[:10],
    }

    reverse_arm110_bikam3_on_cancel(db, yar_val, cmp_val, brn_val, order_no)

    db.execute(text("""
        UPDATE iszdta."BIKOM1"
        SET "STSOM1" = 'I',
            "NT1OM1" = COALESCE(:cancel_note, "NT1OM1"),
            "USROM1" = :user
        WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
          AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord
          AND TRIM(COALESCE("STSOM1", 'A')) = 'A'
    """), upd_params)

    db.execute(text("""
        UPDATE iszdta."BIKOT1"
        SET "STSOT1" = 'I',
            "NT1OT1" = COALESCE(:cancel_note, "NT1OT1"),
            "USROT1" = :user
        WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
          AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord
          AND TRIM(COALESCE("STSOT1", 'A')) = 'A'
    """), upd_params)
    db.commit()

    return {
        "success": True,
        "message": f"ยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)} เรียบร้อยแล้ว",
        "order_no": order_no,
        "status": "CANCELLED",
    }



# ─── 5. ARM130C / ARM140C / ARM150C / BIL140C: List Invoices & Deliveries ───
@router.get("/invoices")
def list_deliveries_and_invoices(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer"),
    doc_type: Optional[str] = Query(None, description="ALL, 111, 112, 115, 125, 175, RETURN"),
    source_mode: Optional[str] = Query(None, description="ALL, SO (ARM130C), DIRECT (ARM140C)"),
    inv_status: Optional[str] = Query(None, description="ALL, EDITABLE, PAID, CANCELLED"),
    status: Optional[str] = Query(None, description="ALL, A, I"),
    date_from: Optional[str] = Query(None, description="Start date DD/MM/YY or YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date DD/MM/YY or YYYY-MM-DD"),
    company_code: Optional[str] = Query(None, description="Company code e.g. 99"),
    branch_code: Optional[str] = Query(None, description="Branch code e.g. 00"),
    department_code: Optional[str] = Query(None, description="Department code e.g. 62"),
    exclude_credit_notes: bool = Query(False, description="Exclude Credit Notes / negative amounts"),
    exclude_service_parts: bool = Query(True, description="Exclude Parts & Service invoices (PATIN, SVTAX, ARADT, and doc code 125)"),
    sort_by: Optional[str] = Query("DATE", description="DATE, DUE_DATE, CUSTOMER"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List General Sales Tax Invoices & Delivery Notes (ARM130C / ARM140C / ARM150C / BIL140C).
    Unifies BIKAM1 + BIKOM2 (SO-referenced deliveries) and computes exact AS/400 CHKORD editability/cancellability.
    """
    params: Dict[str, Any] = {"limit": limit, "offset": offset}
    outer_conditions = ["1=1"]

    if date_from and date_from.strip():
        try:
            df_num = parse_date_to_as400_yymmdd(date_from)
            outer_conditions.append("u.doc_date >= :date_from_num")
            params["date_from_num"] = df_num
        except Exception:
            pass

    if date_to and date_to.strip():
        try:
            dt_num = parse_date_to_as400_yymmdd(date_to)
            outer_conditions.append("u.doc_date <= :date_to_num")
            params["date_to_num"] = dt_num
        except Exception:
            pass

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        outer_conditions.append("(u.company_code = :cmp OR u.company_code = '')")
        params["cmp"] = company_code.strip()

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        outer_conditions.append("(u.branch_code = :brn OR u.branch_code = '')")
        params["brn"] = branch_code.strip()

    if department_code and department_code.strip() and department_code.strip() != "ALL":
        outer_conditions.append("(u.department_code = :dep OR u.department_code = '')")
        params["dep"] = department_code.strip()

    if status and status.upper() != "ALL":
        st_val = status.upper().strip()
        if st_val in ("I", "C"):
            outer_conditions.append("u.status IN ('I', 'C')")
        elif st_val == "A":
            outer_conditions.append("u.status = 'A'")

    if exclude_credit_notes:
        outer_conditions.append(
            "(u.total_amount >= 0 AND u.doc_code NOT IN ('151', '153', '154', '171', '172') AND u.doc_no NOT ILIKE '%CN%')"
        )

    if exclude_service_parts:
        outer_conditions.append(
            "(u.doc_code != '125' AND u.doc_no NOT ILIKE 'PATIN%' AND u.doc_no NOT ILIKE 'SVTAX%' AND u.doc_no NOT ILIKE 'ARADT%')"
        )

    if source_mode and source_mode.upper() != "ALL":
        sm = source_mode.upper().strip()
        if sm == "SO":
            outer_conditions.append("u.ref_order_no > 0")
        elif sm == "DIRECT":
            outer_conditions.append("COALESCE(u.ref_order_no, 0) = 0")

    if doc_type and doc_type.upper() != "ALL":
        dt_up = doc_type.upper().strip()
        if dt_up in ["RETURN", "CREDIT_NOTE"]:
            outer_conditions.append(
                "(u.total_amount < 0 OR u.doc_code IN ('171', '172', '151', '153', '154', '131', '133') OR u.doc_no ILIKE '%CN%' OR u.doc_no ILIKE '%DN%')"
            )
        elif dt_up == "CREDIT_ONLY":
            outer_conditions.append(
                "(u.total_amount < 0 OR u.doc_code IN ('171', '172', '151', '153', '154') OR u.doc_no ILIKE '%CN%')"
            )
        elif dt_up == "DEBIT_ONLY":
            outer_conditions.append("(u.doc_code IN ('131', '133') OR u.doc_no ILIKE '%DN%')")
        else:
            outer_conditions.append("u.doc_code = :dtype")
            params["dtype"] = doc_type.strip()

    if inv_status and inv_status.upper() != "ALL":
        ivs = inv_status.upper().strip()
        if ivs in ("EDITABLE", "OPEN", "UNPAID"):
            outer_conditions.append("u.can_edit = TRUE")
        elif ivs in ("PAID", "SETTLED", "LOCKED"):
            outer_conditions.append("u.can_edit = FALSE")

    if search and search.strip():
        s = f"%{search.strip()}%"
        outer_conditions.append("""
            (u.doc_no ILIKE :s 
             OR u.customer_code ILIKE :s 
             OR COALESCE(u.customer_name, '') ILIKE :s
             OR CAST(u.ref_order_no AS TEXT) ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(outer_conditions)

    order_clause = "u.doc_date DESC, u.doc_no DESC"
    if sort_by == "DUE_DATE":
        order_clause = "u.due_date ASC, u.doc_no DESC"
    elif sort_by == "CUSTOMER":
        order_clause = "u.customer_code ASC, u.doc_date DESC"

    cte_sql = """
    WITH om2_docs AS (
        SELECT 
            CASE WHEN BOOL_OR(TRIM(m2."STSOM2") IN ('I', 'C')) THEN 'I' ELSE 'A' END AS status,
            COALESCE(NULLIF(MAX(TRIM(m2."DCDOM2")), ''), '112') AS doc_code,
            CAST(m2."DNOOM2" AS TEXT) AS doc_no,
            MAX(m2."IDTOM2") AS doc_date,
            MAX(m2."IDTOM2") AS due_date,
            MAX(TRIM(m2."CMPOM2")) AS company_code,
            MAX(TRIM(m2."BRNOM2")) AS branch_code,
            MAX(TRIM(m2."DEPOM2")) AS department_code,
            MAX(TRIM(m2."CNOOM2")) AS customer_code,
            MAX(COALESCE(m2."RNOOM2", 0)) AS ref_order_no,
            MAX(TRIM(m2."FWHOM2")) AS warehouse,
            SUM(
                (COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0) + COALESCE(m2."SQ2OM2", 0) * COALESCE(m2."UP2OM2", 0))
                * (1.0 - COALESCE(m2."PDCOM2", 0) / 100.0)
                * COALESCE(NULLIF(m2."CYROM2", 0), 1.0)
            ) AS before_vat,
            MAX(COALESCE(TRIM(m2."VATOM2"), 'Y')) AS vat_flag
        FROM iszdta."BIKOM2" m2
        WHERE m2."DNOOM2" IS NOT NULL AND COALESCE(m2."RNOOM2", 0) > 0
        GROUP BY m2."DNOOM2"
    ),
    raw_unified AS (
        -- 1. All documents from BIKAM1
        SELECT 
            CASE WHEN TRIM(a."STSAM1") IN ('I', 'C') THEN 'I' ELSE 'A' END AS status,
            TRIM(a."DCDAM1") AS doc_code,
            TRIM(a."DNOAM1") AS doc_no,
            COALESCE(a."IDTAM1", 0) AS doc_date,
            COALESCE(a."DDTAM1", a."IDTAM1", 0) AS due_date,
            COALESCE(TRIM(a."CMPAM1"), '99') AS company_code,
            COALESCE(TRIM(a."BRNAM1"), '00') AS branch_code,
            COALESCE(TRIM(a."DEPAM1"), '62') AS department_code,
            TRIM(a."CNOAM1") AS customer_code,
            COALESCE(
                CASE WHEN TRIM(COALESCE(CAST(a."ORDAM1" AS TEXT), '')) ~ '^[0-9]+$' THEN CAST(TRIM(CAST(a."ORDAM1" AS TEXT)) AS INTEGER) ELSE 0 END,
                om2.ref_order_no,
                0
            ) AS ref_order_no,
            COALESCE(om2.warehouse, st3.whs, 'MKS') AS warehouse,
            COALESCE(a."AMTAM1", 0) AS total_amount,
            COALESCE(a."BALAM1", 0) AS balance_amount,
            COALESCE(TRIM(a."CYTAM1"), 'THB') AS currency_code,
            COALESCE(a."CRTAM1", 30) AS credit_days,
            TRIM(COALESCE(a."SERAM1", '')) AS remarks
        FROM iszdta."BIKAM1" a
        LEFT JOIN om2_docs om2
            ON (om2.doc_no = TRIM(a."DNOAM1") OR LPAD(om2.doc_no, 6, '0') = LPAD(TRIM(a."DNOAM1"), 6, '0'))
           AND om2.customer_code = TRIM(a."CNOAM1")
        LEFT JOIN LATERAL (
            SELECT TRIM("FWHST3") AS whs
            FROM iszdta."BIKST3" s3
            WHERE (CAST(s3."DNOST3" AS TEXT) = TRIM(a."DNOAM1") OR LPAD(CAST(s3."DNOST3" AS TEXT), 6, '0') = LPAD(TRIM(a."DNOAM1"), 6, '0'))
            LIMIT 1
        ) st3 ON true
        WHERE a."DNOAM1" IS NOT NULL AND TRIM(a."DNOAM1") != ''

        UNION ALL

        -- 2. SO-referenced Deliveries in BIKOM2 not yet present in BIKAM1
        SELECT 
            om2.status,
            om2.doc_code,
            om2.doc_no,
            om2.doc_date,
            om2.due_date,
            COALESCE(om2.company_code, '99') AS company_code,
            COALESCE(om2.branch_code, '00') AS branch_code,
            COALESCE(om2.department_code, '62') AS department_code,
            om2.customer_code,
            om2.ref_order_no,
            COALESCE(om2.warehouse, 'MKS') AS warehouse,
            COALESCE(
                sv_om2.tot_sv1,
                CASE WHEN om2.vat_flag = 'Y' THEN ROUND(om2.before_vat * 1.07, 2) ELSE ROUND(om2.before_vat, 2) END
            ) AS total_amount,
            COALESCE(
                sv_om2.tot_sv1,
                CASE WHEN om2.vat_flag = 'Y' THEN ROUND(om2.before_vat * 1.07, 2) ELSE ROUND(om2.before_vat, 2) END
            ) AS balance_amount,
            'THB' AS currency_code,
            30 AS credit_days,
            '' AS remarks
        FROM om2_docs om2
        LEFT JOIN LATERAL (
            SELECT ROUND(COALESCE("AT1SV1", 0) + COALESCE("VAMSV1", 0), 2) AS tot_sv1
            FROM iszdta."BIKSV1" svx
            WHERE TRIM(svx."RNOSV1") = '406/' || LPAD(om2.doc_no, 6, '0')
              AND COALESCE(TRIM(svx."STSSV1"), 'A') != 'I'
            LIMIT 1
        ) sv_om2 ON true
        WHERE NOT EXISTS (
            SELECT 1 FROM iszdta."BIKAM1" a2
            WHERE (TRIM(a2."DNOAM1") = om2.doc_no OR LPAD(TRIM(a2."DNOAM1"), 6, '0') = LPAD(om2.doc_no, 6, '0'))
              AND TRIM(a2."CNOAM1") = om2.customer_code
        )
    ),
    unified_with_names AS (
        SELECT 
            r.*,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
                NULLIF(TRIM(r4."NARRT4"), ''),
                NULLIF(TRIM(s1."TNMSV1"), ''),
                r.customer_code
            ) AS customer_name,
            (
                r.status = 'A'
                AND ABS(r.total_amount - r.balance_amount) < 0.01
                AND NOT EXISTS (
                    SELECT 1 FROM iszdta."BIKAM2" m2
                    WHERE (TRIM(m2."RDNAM2") = r.doc_no OR LPAD(TRIM(m2."RDNAM2"), 6, '0') = LPAD(r.doc_no, 6, '0'))
                      AND COALESCE(TRIM(m2."STSAM2"), 'A') != 'I'
                )
                AND NOT EXISTS (
                    SELECT 1 FROM iszdta."BIKSV1" svl
                    WHERE TRIM(svl."RNOSV1") = '406/' || LPAD(r.doc_no, 6, '0')
                      AND COALESCE(TRIM(svl."STSSV1"), 'A') != 'I'
                      AND TRIM(COALESCE(svl."VUPSV1", 'N')) = 'Y'
                )
                AND NOT EXISTS (
                    SELECT 1 FROM iszdta."GSKGT1" glx
                    WHERE TRIM(glx."DCDGT1") = '406'
                      AND CAST(glx."DNOGT1" AS TEXT) = REGEXP_REPLACE(r.doc_no, '^0+', '')
                      AND COALESCE(TRIM(glx."STSGT1"), 'A') != 'I'
                      AND TRIM(COALESCE(glx."LNKGT1", 'N')) = 'Y'
                )
            ) AS can_edit
        FROM raw_unified r
        LEFT JOIN iszdta."BIKCM1" c ON r.customer_code = TRIM(c."CNOCM1")
        LEFT JOIN LATERAL (
            SELECT "NARRT4" FROM iszdta."BIKRT4" 
            WHERE TRIM("CNORT4") = r.customer_code AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
            ORDER BY "IDTRT4" DESC LIMIT 1
        ) r4 ON true
        LEFT JOIN LATERAL (
            SELECT "TNMSV1" FROM iszdta."BIKSV1" 
            WHERE TRIM("CNOSV1") = r.customer_code AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            ORDER BY "SDTSV1" DESC LIMIT 1
        ) s1 ON true
    )
    """

    sql_count = text(f"""
        {cte_sql}
        SELECT COUNT(*), COALESCE(SUM(u.total_amount), 0), COALESCE(SUM(u.balance_amount), 0)
        FROM unified_with_names u
        WHERE {where_clause}
    """)
    sum_res = db.execute(sql_count, params).fetchone()
    total = int(sum_res[0]) if sum_res else 0
    total_amount = float(sum_res[1]) if sum_res else 0.0
    total_balance = float(sum_res[2]) if sum_res else 0.0

    sql = text(f"""
        {cte_sql}
        SELECT u.*
        FROM unified_with_names u
        WHERE {where_clause}
        ORDER BY {order_clause}
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []

    for r in rows:
        item = dict(r)
        item["doc_date_formatted"] = format_as400_date(item["doc_date"])
        item["due_date_formatted"] = format_as400_date(item["due_date"])
        tot = round(float(item["total_amount"] or 0.0), 2)
        bal = round(float(item["balance_amount"] or 0.0), 2)
        item["total_amount"] = tot
        item["balance_amount"] = bal
        item["paid_amount"] = round(max(0.0, abs(tot) - abs(bal)), 2)
        code = item.get("doc_code") or "175"
        if code in ("112", "125", "175"):
            before_vat = round(tot / 1.07, 2)
            vat_amt = round(tot - before_vat, 2)
        else:
            before_vat = tot
            vat_amt = 0.0
        item["before_vat"] = before_vat
        item["vat_amount"] = vat_amt
        item["order_no"] = item.get("ref_order_no")
        item["can_edit"] = bool(item.get("can_edit"))
        item["can_cancel"] = bool(item.get("can_edit"))
        item["ar_status"] = (
            "CANCELLED"
            if item.get("status") in ("I", "C")
            else ("OPEN" if item["can_edit"] else "SETTLED")
        )
        item["inv_status_label"] = (
            "ยกเลิก"
            if item.get("status") in ("I", "C")
            else ("แก้ไข/ยกเลิกได้" if item["can_edit"] else "รับชำระ/ตัดยอดแล้ว")
        )

        dno = str(item.get("doc_no", "")).upper()
        if code == "111":
            item["doc_name"] = "ใบกำกับภาษีขายสด"
        elif code == "112":
            item["doc_name"] = "ใบส่งสินค้า"
        elif code == "115":
            item["doc_name"] = "ใบส่งสินค้า"
        elif code == "175":
            item["doc_name"] = "ใบกำกับภาษี/ส่งของ"
        elif code == "125":
            item["doc_name"] = "ใบกำกับภาษีขายสด"
        elif code in ["151", "153", "154", "171", "172"] or (tot < 0 and "CN" in dno):
            if code == "151" or "PASCN" in dno:
                item["doc_name"] = "ใบลดหนี้ปรับปรุงราคา (Credit Note)"
            elif code == "153" or "SVCRN" in dno:
                item["doc_name"] = "ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)"
            elif code == "154":
                item["doc_name"] = "ใบลดหนี้ยกเลิกใบกำกับภาษี (Credit Note - Cancel)"
            else:
                item["doc_name"] = "ใบลดหนี้/รับคืน (Credit Note)"
        elif code in ["131", "133"] or (tot > 0 and "DN" in dno):
            item["doc_name"] = "ใบเพิ่มหนี้ (Debit Note)"
        else:
            item["doc_name"] = f"เอกสารรหัส {code}"
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_amount, 2),
        "total_balance": round(total_balance, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 5.2 ARM130C & ARM140C: Single Invoice / Delivery Note Details ───────────
@router.get("/invoices/{doc_no}")
def get_invoice_details(doc_no: str, db: Session = Depends(get_db)):
    """
    Get General Sales Tax Invoice or Delivery Slip details with line items, packing (BIKST4),
    and AS/400 CHKORD editability/cancellability flags (ARM130C / ARM140C).
    """
    sql_header = text("""
        SELECT 
            a.*,
            COALESCE(
                NULLIF(TRIM(c."TNMCM1"), ''),
                NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
                NULLIF(TRIM(r4."NARRT4"), ''),
                NULLIF(TRIM(s1."TNMSV1"), ''),
                TRIM(a."CNOAM1")
            ) AS customer_name,
            TRIM(c."TA1CM1") AS customer_address1,
            TRIM(c."TA2CM1") AS customer_address2
        FROM iszdta."BIKAM1" a
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(a."CNOAM1") = TRIM(c."CNOCM1")
        LEFT JOIN LATERAL (
            SELECT "NARRT4" FROM iszdta."BIKRT4" 
            WHERE TRIM("CNORT4") = TRIM(a."CNOAM1") AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
            ORDER BY "IDTRT4" DESC LIMIT 1
        ) r4 ON true
        LEFT JOIN LATERAL (
            SELECT "TNMSV1" FROM iszdta."BIKSV1" 
            WHERE TRIM("CNOSV1") = TRIM(a."CNOAM1") AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
            ORDER BY "SDTSV1" DESC LIMIT 1
        ) s1 ON true
        WHERE TRIM(a."DNOAM1") = :dno OR LPAD(TRIM(a."DNOAM1"), 6, '0') = LPAD(:dno, 6, '0')
        ORDER BY CASE WHEN TRIM(a."DNOAM1") = :dno THEN 0 ELSE 1 END
        LIMIT 1
    """)
    header_row = db.execute(sql_header, {"dno": doc_no.strip()}).mappings().first()

    if not header_row:
        # Check BIKOM2 (ARM130C SO Delivery Note)
        sql_header_om2 = text("""
            SELECT 
                CAST(m2."DNOOM2" AS TEXT) AS "DNOAM1",
                COALESCE(NULLIF(TRIM(m2."DCDOM2"), ''), '112') AS "DCDAM1",
                COALESCE(TRIM(m2."CMPOM2"), '99') AS "CMPAM1",
                COALESCE(TRIM(m2."BRNOM2"), '00') AS "BRNAM1",
                m2."YAROM2" AS "YARAM1",
                TRIM(m2."CNOOM2") AS "CNOAM1",
                m2."IDTOM2" AS "IDTAM1",
                m2."IDTOM2" AS "DDTAM1",
                COALESCE(TRIM(m2."DEPOM2"), '62') AS "DEPAM1",
                ROUND(SUM(COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) * (CASE WHEN MAX(TRIM(m2."VATOM2")) = 'Y' THEN 1.07 ELSE 1.0 END), 2) AS "AMTAM1",
                ROUND(SUM(COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) * (CASE WHEN MAX(TRIM(m2."VATOM2")) = 'Y' THEN 1.07 ELSE 1.0 END), 2) AS "BALAM1",
                CASE WHEN BOOL_OR(TRIM(m2."STSOM2") IN ('I', 'C')) THEN 'I' ELSE 'A' END AS "STSAM1",
                MAX(m2."RNOOM2") AS "ORDAM1",
                '' AS "SERAM1",
                30 AS "CRTAM1",
                COALESCE(NULLIF(MAX(TRIM(c."TNMCM1")), ''), MAX(TRIM(m2."CNOOM2"))) AS customer_name,
                MAX(TRIM(c."TA1CM1")) AS customer_address1,
                MAX(TRIM(c."TA2CM1")) AS customer_address2
            FROM iszdta."BIKOM2" m2
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
            WHERE CAST(m2."DNOOM2" AS TEXT) = :dno OR LPAD(CAST(m2."DNOOM2" AS TEXT), 6, '0') = LPAD(:dno, 6, '0')
            GROUP BY m2."DNOOM2", m2."DCDOM2", m2."CMPOM2", m2."BRNOM2", m2."YAROM2", m2."CNOOM2", m2."IDTOM2", m2."DEPOM2"
            LIMIT 1
        """)
        header_row = db.execute(sql_header_om2, {"dno": doc_no.strip()}).mappings().first()

    if not header_row:
        # Fallback: Check BIKAM2 (Voucher / Credit Note)
        sql_header_m2 = text("""
            SELECT 
                CAST(m2."DNOAM2" AS TEXT) AS "DNOAM1",
                TRIM(m2."DCDAM2") AS "DCDAM1",
                TRIM(m2."CMPAM2") AS "CMPAM1",
                TRIM(m2."BRNAM2") AS "BRNAM1",
                m2."YARAM2" AS "YARAM1",
                TRIM(m2."CNOAM2") AS "CNOAM1",
                m2."IDTAM2" AS "IDTAM1",
                COALESCE(m2."DDTAM2", m2."IDTAM2") AS "DDTAM1",
                TRIM(COALESCE(m2."DEPAM2", '62')) AS "DEPAM1",
                ABS(COALESCE(m2."AMTAM2", 0)) AS "AMTAM1",
                0.0 AS "BALAM1",
                COALESCE(m2."STSAM2", 'A') AS "STSAM1",
                TRIM(COALESCE(m2."RDNAM2", '')) AS "ORDAM1",
                TRIM(COALESCE(m2."SERAM2", '')) AS "SERAM1",
                COALESCE(
                    NULLIF(TRIM(c."TNMCM1"), ''),
                    NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
                    NULLIF(TRIM(r4."NARRT4"), ''),
                    NULLIF(TRIM(s1."TNMSV1"), ''),
                    TRIM(m2."CNOAM2")
                ) AS customer_name,
                TRIM(c."TA1CM1") AS customer_address1,
                TRIM(c."TA2CM1") AS customer_address2
            FROM iszdta."BIKAM2" m2
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOAM2") = TRIM(c."CNOCM1")
            LEFT JOIN LATERAL (
                SELECT "NARRT4" FROM iszdta."BIKRT4" 
                WHERE TRIM("CNORT4") = TRIM(m2."CNOAM2") AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
                ORDER BY "IDTRT4" DESC LIMIT 1
            ) r4 ON true
            LEFT JOIN LATERAL (
                SELECT "TNMSV1" FROM iszdta."BIKSV1" 
                WHERE TRIM("CNOSV1") = TRIM(m2."CNOAM2") AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
                ORDER BY "SDTSV1" DESC LIMIT 1
            ) s1 ON true
            WHERE CAST(m2."DNOAM2" AS TEXT) = :dno OR LPAD(CAST(m2."DNOAM2" AS TEXT), 6, '0') = LPAD(:dno, 6, '0')
            LIMIT 1
        """)
        header_row = db.execute(sql_header_m2, {"dno": doc_no.strip()}).mappings().first()

    if not header_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {doc_no}")

    header = dict(header_row)
    header["doc_date_formatted"] = format_as400_date(header.get("IDTAM1"))
    header["due_date_formatted"] = format_as400_date(header.get("DDTAM1"))
    tot = float(header.get("AMTAM1") or 0.0)
    bal = float(header.get("BALAM1") or 0.0)
    header["total_amount"] = tot
    header["balance_amount"] = bal
    header["paid_amount"] = round(max(0.0, abs(tot) - abs(bal)), 2)
    st_val = (header.get("STSAM1") or "A").strip()
    is_canc = st_val in ("I", "C")
    header["status"] = "I" if is_canc else "A"

    # Check if settled in BIKAM2
    settled_cnt = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKAM2" WHERE TRIM("RDNAM2") = :dno AND COALESCE(TRIM("STSAM2"), \'A\') != \'I\''),
        {"dno": doc_no.strip()},
    ).scalar() or 0
    can_edit = (not is_canc) and (abs(tot - bal) < 0.01) and (settled_cnt == 0)
    header["can_edit"] = can_edit
    header["can_cancel"] = can_edit

    doc_code = str(header.get("DCDAM1") or "").strip()
    amt = tot
    dno = str(header.get("DNOAM1") or "").upper()
    if doc_code == "111":
        header["doc_name"] = "ใบกำกับภาษีขายสด"
    elif doc_code == "112":
        header["doc_name"] = "ใบส่งสินค้า"
    elif doc_code == "115":
        header["doc_name"] = "ใบส่งสินค้า"
    elif doc_code == "175":
        header["doc_name"] = "ใบกำกับภาษี/ส่งของ"
    elif doc_code in ["151", "153", "154", "171", "172"] or amt < 0 or "CN" in dno:
        if doc_code == "151" or "PASCN" in dno:
            header["doc_name"] = "ใบลดหนี้ปรับปรุงราคา (Credit Note)"
        elif doc_code == "153" or "SVCRN" in dno:
            header["doc_name"] = "ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)"
        elif doc_code == "154":
            header["doc_name"] = "ใบลดหนี้ยกเลิกใบกำกับภาษี (Credit Note - Cancel)"
        else:
            header["doc_name"] = "ใบลดหนี้ (Credit Note)"
    elif doc_code in ["131", "133"] or "DN" in dno:
        header["doc_name"] = "ใบเพิ่มหนี้ (Debit Note)"
    elif doc_code == "125":
        header["doc_name"] = "ใบกำกับภาษีศูนย์บริการ"
    else:
        header["doc_name"] = f"เอกสารรหัส {doc_code}"

    clean_dno = "".join(filter(str.isdigit, doc_no)) or "0"

    # Query line items from BIKOM2
    sql_items = text("""
        SELECT 
            m2."SEQOM2" AS seq_no,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m2."PRDOM2")) AS product_name,
            COALESCE(TRIM(m2."COLOM2"), '') AS color_code,
            COALESCE(TRIM(m2."SEROM2"), '') AS serial_no,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            COALESCE(m2."PDCOM2", 0) AS discount_pct,
            COALESCE(m2."SQ1OM2" * m2."UP1OM2", 0) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse,
            m2."RNOOM2" AS ref_order_no
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m2."PRDOM2") = TRIM(p."ITNPM1")
        WHERE CAST(m2."DNOOM2" AS TEXT) = :dno_clean OR LPAD(CAST(m2."DNOOM2" AS TEXT), 6, '0') = LPAD(:dno, 6, '0')
        ORDER BY m2."SEQOM2" ASC
    """)
    items_rows = db.execute(sql_items, {"dno_clean": clean_dno, "dno": doc_no.strip()}).mappings().fetchall()
    items = []
    for r in items_rows:
        it = dict(r)
        it["shipped_qty"] = float(it["shipped_qty"] or 0)
        it["unit_price"] = float(it["unit_price"] or 0)
        it["discount_pct"] = float(it.get("discount_pct") or 0)
        it["total_amount"] = float(it["total_amount"] or 0)
        items.append(it)

    # 1. Fallback: Query direct stock issue items from BIKST3 (ARM140C Direct Sales)
    if not items:
        sql_st3_items = text("""
            SELECT 
                st3."SEQST3" AS seq_no,
                TRIM(st3."PRDST3") AS product_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(st3."PRDST3")) AS product_name,
                COALESCE(TRIM(st3."COLST3"), '') AS color_code,
                COALESCE(TRIM(st3."SERST3"), '') AS serial_no,
                COALESCE(st3."SQ1ST3", 1) AS shipped_qty,
                COALESCE(st3."UP1ST3", 0) AS unit_price,
                COALESCE(st3."PDCST3", 0) AS discount_pct,
                COALESCE(st3."SQ1ST3" * st3."UP1ST3", 0) AS total_amount,
                TRIM(st3."FWHST3") AS warehouse,
                st3."RNOST3" AS ref_order_no
            FROM iszdta."BIKST3" st3
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(st3."PRDST3") = TRIM(p."ITNPM1")
            WHERE CAST(st3."DNOST3" AS TEXT) = :dno_clean OR LPAD(CAST(st3."DNOST3" AS TEXT), 6, '0') = LPAD(:dno, 6, '0')
            ORDER BY st3."SEQST3" ASC
        """)
        st3_rows = db.execute(sql_st3_items, {"dno_clean": clean_dno, "dno": doc_no.strip()}).mappings().fetchall()
        for r in st3_rows:
            it = dict(r)
            it["shipped_qty"] = float(it["shipped_qty"] or 0)
            it["unit_price"] = float(it["unit_price"] or 0)
            it["discount_pct"] = float(it.get("discount_pct") or 0)
            it["total_amount"] = float(it["total_amount"] or 0)
            items.append(it)

    # 2. Fallback if no items in BIKOM2 or BIKST3 yet, check referenced SO
    if not items and header.get("ORDAM1"):
        ref_str = str(header["ORDAM1"]).strip()
        if ref_str.isdigit() and int(ref_str) > 0:
            ord_no = int(ref_str)
            sql_so_items = text("""
                SELECT 
                    o."SEQOM1" AS seq_no,
                    TRIM(o."PRDOM1") AS product_code,
                    COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(o."PRDOM1")) AS product_name,
                    COALESCE(TRIM(o."COLOM1"), '') AS color_code,
                    COALESCE(TRIM(o."SEROM1"), '') AS serial_no,
                    COALESCE(o."QO1OM1", 1) AS shipped_qty,
                    COALESCE(o."UP1OM1", 0) AS unit_price,
                    COALESCE(o."PDCOM1", 0) AS discount_pct,
                    COALESCE(o."QO1OM1" * o."UP1OM1", 0) AS total_amount,
                    TRIM(o."WHSOM1") AS warehouse,
                    o."ORDOM1" AS ref_order_no
                FROM iszdta."BIKOM1" o
                LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM1") = TRIM(p."ITNPM1")
                WHERE o."ORDOM1" = :ord
                ORDER BY o."SEQOM1" ASC
            """)
            fallback_rows = db.execute(sql_so_items, {"ord": ord_no}).mappings().fetchall()
            for r in fallback_rows:
                it = dict(r)
                it["shipped_qty"] = float(it["shipped_qty"] or 0)
                it["unit_price"] = float(it["unit_price"] or 0)
                it["discount_pct"] = float(it.get("discount_pct") or 0)
                it["total_amount"] = float(it["total_amount"] or 0)
                items.append(it)

    # 3. Fallback to single row matching total amount if still empty
    if not items:
        is_tax = doc_code in ["111", "112", "125", "175"]
        base_price = round(header["total_amount"] / 1.07, 2) if is_tax else header["total_amount"]
        items.append({
            "seq_no": 1,
            "product_code": "GEN-SALES",
            "product_name": header.get("doc_name") or "สินค้าและบริการทั่วไป",
            "color_code": "",
            "serial_no": "",
            "shipped_qty": 1.0,
            "unit_price": base_price,
            "discount_pct": 0.0,
            "total_amount": base_price,
            "warehouse": "MKS",
            "ref_order_no": header.get("ORDAM1") or 0,
        })

    # Query packing / carton rows from BIKST4 if present
    sql_st4 = text("""
        SELECT "SEQST4" AS seq_no, "CNFST4" AS carton_from, "CNTST4" AS carton_to,
               "PKGST4" AS package_qty, "NWGST4" AS net_weight, "GWGST4" AS gross_weight
        FROM iszdta."BIKST4"
        WHERE CAST("DNOST4" AS TEXT) = :dno_clean
        ORDER BY "SEQST4" ASC
    """)
    packing_rows = [dict(r) for r in db.execute(sql_st4, {"dno_clean": clean_dno}).mappings().fetchall()]

    subtotal = round(sum(i["total_amount"] for i in items), 2)
    is_tax_doc = doc_code in ["111", "112", "125", "175"]
    vat_amt = round(subtotal * 0.07, 2) if is_tax_doc else 0.0
    net_total = round(subtotal + vat_amt, 2) if is_tax_doc else subtotal

    base_resp = {
        "header": header,
        "items": items,
        "packing": packing_rows,
        "subtotal": subtotal,
        "vat_amount": vat_amt,
        "net_total": net_total,
        "can_edit": can_edit,
        "can_cancel": can_edit,
    }
    if doc_code == "112":
        has_om2 = db.execute(
            text('SELECT 1 FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = \'112\' AND CAST("DNOOM2" AS TEXT) = :d LIMIT 1'),
            {"d": clean_dno},
        ).scalar()
        if has_om2:
            return enrich_arm130_detail(db, doc_no, base_resp)
        return get_arm140_invoice_detail(db, doc_no, "112")
    return base_resp


# ─── 5.3 ARM130C & ARM140C: Create New Sales Invoice / Delivery Note ──────────
@router.post("/invoices")
def create_sales_invoice(req: CreateInvoiceRequest, db: Session = Depends(get_db)):
    """
    Create General Sales Tax Invoice or Delivery Note (ARM130C - referencing SO, ARM140C - direct sales).
    Strictly allocates document number from iszdta."BIKNB1" monthly columns (Rule 2 & Rule 28)
    and updates BIKAM1, BIKOM2, BIKST3, BIKST4, BIKOM1 (BO1OM1, PRCOM1), and BIKOT1 (BO1OT1).
    """
    doc_type = (req.doc_type or "175").strip()
    if doc_type not in ["111", "112", "115", "125", "175"]:
        doc_type = "175"

    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dep = (req.department_code or "62").strip()[:2]
    cno = (req.customer_code or "").strip()[:10]
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    if doc_type == "112":
        idt_ymd = _parse_strict_dmy_to_ymd(req.invoice_date, "วันที่ใบส่งสินค้า")
        gl_mm, gl_yy = _validate_gl_period(req.gl_period, idt_ymd)
        customer_geo = _get_arm110_customer_geo(db, req.customer_code)
        next_nb_num, _, year_val, col_name = _get_next_nb1_number(db, cmp, brn, "112", req.invoice_date, lock_row=True)
        while (
            db.execute(
                text("""
                    SELECT COUNT(*) FROM (
                        SELECT 1 FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = '112' AND "DNOOM2" = :num
                        UNION ALL
                        SELECT 1 FROM iszdta."BIKAM1" WHERE TRIM("DCDAM1") = '112' AND (TRIM("DNOAM1") = :dno OR TRIM("DNOAM1") = :dno_pad)
                    ) q
                """),
                {"num": next_nb_num, "dno": str(next_nb_num), "dno_pad": str(next_nb_num).zfill(6)},
            ).scalar()
            or 0
        ) > 0:
            next_nb_num += 1
        res = _write_arm130_records(db, req, next_nb_num, idt_ymd, gl_mm, gl_yy, customer_geo)
        _update_nb1_number(db, cmp, brn, "112", year_val, col_name, next_nb_num)
        db.commit()
        return {
            "success": True,
            "message": f"บันทึกใบส่งสินค้าเลขที่ {res['doc_no']} สำเร็จเรียบร้อย",
            "doc_no": res["doc_no"],
            "doc_type": "112",
            "subtotal": res["subtotal"],
            "vat_amount": res["vat_amount"],
            "total_amount": res["total_amount"],
        }

    # Allocate document number strictly from BIKNB1
    next_nb_num, _, year_val, col_name = _get_next_nb1_number(db, cmp, brn, doc_type, req.invoice_date)
    if req.doc_no and req.doc_no.strip():
        doc_no = req.doc_no.strip()
        try:
            doc_no_numeric = int("".join(filter(str.isdigit, doc_no)))
        except Exception:
            doc_no_numeric = next_nb_num
    else:
        while (
            db.execute(
                text('SELECT COUNT(*) FROM iszdta."BIKAM1" WHERE TRIM("DNOAM1") = :dno OR TRIM("DNOAM1") = :dno_pad'),
                {"dno": str(next_nb_num), "dno_pad": str(next_nb_num).zfill(6)},
            ).scalar()
            or 0
        ) > 0:
            next_nb_num += 1
        doc_no_numeric = next_nb_num
        doc_no = str(next_nb_num).zfill(6)

    date_num = parse_date_to_as400_yymmdd(req.invoice_date)

    try:
        inv_dt = datetime.datetime.strptime(str(date_num).zfill(6), "%y%m%d")
        due_dt = inv_dt + datetime.timedelta(days=int(req.credit_days or 30))
        due_date_num = int(due_dt.strftime("%y%m%d"))
    except Exception:
        due_date_num = date_num

    subtotal = 0.0
    for it in req.items:
        disc = float(it.discount_pct or 0.0)
        subtotal += float(it.shipped_qty or 0) * float(it.unit_price or 0) * (1.0 - disc / 100.0)
    subtotal = round(subtotal, 2)

    has_vat = (req.vat_status or "Y") == "Y" and (req.vat_included or "E") != "N" and doc_type in ["111", "112", "125", "175"]
    if has_vat:
        if req.vat_override is not None and req.vat_override >= 0:
            vat_amount = round(float(req.vat_override), 2)
            total_amount = round(subtotal + vat_amount, 2) if (req.vat_included or "E") != "I" else subtotal
        elif (req.vat_included or "E") == "I":
            vat_amount = round(subtotal * (req.vat_pct / (100.0 + req.vat_pct)), 2)
            total_amount = subtotal
        else:
            vat_amount = round(subtotal * (req.vat_pct / 100.0), 2)
            total_amount = round(subtotal + vat_amount, 2)
    else:
        vat_amount = 0.0
        total_amount = subtotal

    first_order_no = req.order_no or next((it.order_no for it in req.items if it.order_no), 0) or 0
    note_str = " ".join(filter(None, [req.remark1, req.remark2, req.remark3, req.remarks])).strip()

    # 1. Insert Header BIKAM1
    sql_am1 = text("""
        INSERT INTO iszdta."BIKAM1" (
            "CMPAM1", "BRNAM1", "YARAM1", "CNOAM1", "DCDAM1", "DNOAM1", 
            "SEQAM1", "AMTAM1", "BALAM1", "IDTAM1", "DDTAM1", "CYTAM1", 
            "STSAM1", "DEPAM1", "CRTAM1", "ORDAM1", "SERAM1"
        ) VALUES (
            :cmp, :brn, :yar, :cno, :dcd, :dno,
            1, :amt, :amt, :idate, :ddate, :cyt,
            'A', :dep, :crt, :ord, :ser
        )
    """)
    db.execute(sql_am1, {
        "cmp": cmp,
        "brn": brn,
        "yar": year_val,
        "cno": cno,
        "dcd": doc_type,
        "dno": doc_no,
        "amt": total_amount,
        "idate": date_num,
        "ddate": due_date_num,
        "cyt": (req.currency_code or "THB")[:3],
        "dep": dep,
        "crt": int(req.credit_days or 30),
        "ord": first_order_no,
        "ser": (req.chassis_no or note_str or "")[:20] or None,
    })

    # 2. Insert Items into BIKOM2, BIKST3, BIKST4, and decrement BIKOM1 & BIKOT1
    for idx, item in enumerate(req.items, start=1):
        ord_ref = item.order_no or req.order_no or 0
        seq_ref = item.seq_no or idx
        whs_val = (item.warehouse or req.warehouse or "MKS").strip()[:5]
        col_val = (item.color_code or "").strip()[:4] or None
        ser_val = (item.serial_no or req.chassis_no or "").strip()[:20] or None
        disc_val = float(item.discount_pct or 0.0)
        item_amt = round(float(item.shipped_qty or 0) * float(item.unit_price or 0) * (1.0 - disc_val / 100.0), 2)
        item_vat = round(item_amt * (req.vat_pct / 100.0), 2) if has_vat else 0.0

        sql_om2 = text("""
            INSERT INTO iszdta."BIKOM2" (
                "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", 
                "SEQOM2", "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", 
                "DEPOM2", "CNOOM2", "PRDOM2", "COLOM2", "SEROM2", "SQ1OM2", "UP1OM2",
                "PDCOM2", "FWHOM2", "SPROM2", "VATOM2", "VPCOM2", "INVOM2"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dcd, :dno,
                :seq, :idate, '101', :rno, :rsq, :idate,
                :dep, :cno, :prd, :col, :ser, :sqty, :upr,
                :pdc, :whs, :sp, :vat, :vp, :inv
            )
        """)
        db.execute(sql_om2, {
            "yar": year_val,
            "cmp": cmp,
            "brn": brn,
            "dcd": doc_type,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "rno": ord_ref,
            "rsq": seq_ref,
            "dep": dep,
            "cno": cno,
            "prd": item.product_code.strip()[:20],
            "col": col_val,
            "ser": ser_val,
            "sqty": float(item.shipped_qty or 0),
            "upr": float(item.unit_price or 0),
            "pdc": disc_val,
            "whs": whs_val,
            "sp": (req.delivery_method or "L")[:1],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
            "inv": doc_no,
        })

        sql_st3 = text("""
            INSERT INTO iszdta."BIKST3" (
                "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", 
                "SEQST3", "IDTST3", "DEPST3", "CNOST3", "PRDST3", "COLST3", "SERST3",
                "SQ1ST3", "BQ1ST3", "UP1ST3", "PDCST3", "FWHST3", "VATST3", "VPCST3", "VAMST3", "RNOST3", "INVST3"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dcd, :dno,
                :seq, :idate, :dep, :cno, :prd, :col, :ser,
                :sqty, :sqty, :upr, :pdc, :whs, :vat, :vp, :vam, :rno, :inv
            )
        """)
        db.execute(sql_st3, {
            "yar": year_val,
            "cmp": cmp,
            "brn": brn,
            "dcd": doc_type,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "dep": dep,
            "cno": cno,
            "prd": item.product_code.strip()[:20],
            "col": col_val,
            "ser": ser_val,
            "sqty": float(item.shipped_qty or 0),
            "upr": float(item.unit_price or 0),
            "pdc": disc_val,
            "whs": whs_val,
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
            "vam": item_vat,
            "rno": ord_ref,
            "inv": doc_no,
        })

        # Insert packing/carton detail into BIKST4 if provided
        if (item.carton_from or 0) > 0 or (item.carton_to or 0) > 0 or (item.package_qty or 0) > 0 or (item.net_weight or 0) > 0:
            db.execute(text("""
                INSERT INTO iszdta."BIKST4" (
                    "STSST4", "YARST4", "CMPST4", "BRNST4", "DCDST4", "DNOST4", "SEQST4",
                    "IDTST4", "DEPST4", "CNOST4", "PRDST4", "SQ1ST4", "UP1ST4",
                    "CNFST4", "CNTST4", "PKGST4", "NWGST4", "GWGST4"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
                    :idate, :dep, :cno, :prd, :sqty, :upr,
                    :cnf, :cnt, :pkg, :nwg, :gwg
                )
            """), {
                "yar": year_val,
                "cmp": cmp,
                "brn": brn,
                "dcd": doc_type,
                "dno": doc_no_numeric,
                "seq": idx,
                "idate": date_num,
                "dep": dep,
                "cno": cno,
                "prd": item.product_code.strip()[:20],
                "sqty": float(item.shipped_qty or 0),
                "upr": float(item.unit_price or 0),
                "cnf": int(item.carton_from or 0),
                "cnt": int(item.carton_to or 0),
                "pkg": int(item.package_qty or 0),
                "nwg": float(item.net_weight or 0.0),
                "gwg": float(item.gross_weight or 0.0),
            })

        # Decrement remaining balance on BIKOM1 (authoritative in AS/400 ARM130 UPDSF1) AND BIKOT1
        if ord_ref and int(ord_ref) > 0:
            db.execute(text("""
                UPDATE iszdta."BIKOM1"
                SET "BO1OM1" = GREATEST(0, COALESCE("BO1OM1", "QO1OM1", 0) - :sqty),
                    "PRCOM1" = CASE WHEN GREATEST(0, COALESCE("BO1OM1", "QO1OM1", 0) - :sqty) = 0 THEN 'P' ELSE '' END
                WHERE "ORDOM1" = :ord AND "SEQOM1" = :seq
            """), {
                "ord": int(ord_ref),
                "seq": int(seq_ref),
                "sqty": float(item.shipped_qty or 0),
            })
            db.execute(text("""
                UPDATE iszdta."BIKOT1"
                SET "BO1OT1" = GREATEST(0, COALESCE("BO1OT1", "QO1OT1", 0) - :sqty),
                    "PRCOT1" = CASE WHEN GREATEST(0, COALESCE("BO1OT1", "QO1OT1", 0) - :sqty) = 0 THEN 'P' ELSE '' END
                WHERE "ORDOT1" = :ord AND "SEQOT1" = :seq
            """), {
                "ord": int(ord_ref),
                "seq": int(seq_ref),
                "sqty": float(item.shipped_qty or 0),
            })

    # Update BIKNB1 monthly running number
    _update_nb1_number(db, cmp, brn, doc_type, year_val, col_name, doc_no_numeric)
    db.commit()

    doc_titles = {
        "111": "ใบกำกับภาษีขายสด",
        "112": "ใบส่งของ/ใบกำกับภาษี (อ้างใบสั่งขาย)",
        "115": "ใบส่งสินค้า",
        "125": "ใบกำกับภาษีขายสด",
        "175": "ใบกำกับภาษี/ส่งของ",
    }
    doc_label = doc_titles.get(doc_type, "ใบกำกับภาษี")

    return {
        "success": True,
        "message": f"บันทึกเอกสาร {doc_label} เลขที่ {doc_no} สำเร็จเรียบร้อย",
        "doc_no": doc_no,
        "doc_type": doc_type,
        "total_amount": total_amount,
    }


# ─── 5.4 ARM130C & ARM140C: Update Existing Sales Invoice / Delivery Note ─────
@router.put("/invoices/{doc_no}")
def update_sales_invoice(doc_no: str, req: UpdateInvoiceRequest, db: Session = Depends(get_db)):
    """
    Update General Sales Tax Invoice or Delivery Note (ARM130C / ARM140C).
    Strictly blocks editing if document has been paid/settled (BALAM1 != AMTAM1) or cancelled.
    """
    clean_digits = "".join(filter(str.isdigit, doc_no)) or "0"
    dno_num_112 = int(clean_digits) if clean_digits.isdigit() else 0
    om2_112 = db.execute(
        text('SELECT "CNOOM2", "IDTOM2", "CMPOM2", "BRNOM2", "DEPOM2" FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = \'112\' AND "DNOOM2" = :dno LIMIT 1'),
        {"dno": dno_num_112},
    ).mappings().first() if dno_num_112 > 0 else None

    sql_check = text("""
        SELECT * FROM iszdta."BIKAM1"
        WHERE TRIM("DNOAM1") = :dno OR LPAD(TRIM("DNOAM1"), 6, '0') = LPAD(:dno, 6, '0')
        ORDER BY CASE WHEN TRIM("DNOAM1") = :dno THEN 0 ELSE 1 END
        LIMIT 1
    """)
    existing = db.execute(sql_check, {"dno": doc_no.strip()}).mappings().first()

    if om2_112:
        ok, lock_msg = _check_arm130_editable(db, dno_num_112, doc_no.strip())
        if not ok:
            raise HTTPException(status_code=400, detail=lock_msg)
        if not req.items or len(req.items) == 0:
            raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
        cno_eff = (req.customer_code or (om2_112["CNOOM2"] if om2_112 else existing["CNOAM1"]) or "").strip()
        idt_ymd = _parse_strict_dmy_to_ymd(req.invoice_date, "วันที่ใบส่งสินค้า") if req.invoice_date else int((om2_112["IDTOM2"] if om2_112 else existing["IDTAM1"]) or 260101)
        gl_mm, gl_yy = _validate_gl_period(req.gl_period, idt_ymd)
        customer_geo = _get_arm110_customer_geo(db, cno_eff)
        req.customer_code = cno_eff
        _reverse_arm130_effects(db, dno_num_112, delete_rows=True)
        res = _write_arm130_records(db, req, dno_num_112, idt_ymd, gl_mm, gl_yy, customer_geo)
        db.commit()
        return {
            "success": True,
            "message": f"บันทึกการแก้ไขใบส่งสินค้าเลขที่ {res['doc_no']} สำเร็จเรียบร้อย",
            "doc_no": res["doc_no"],
            "subtotal": res["subtotal"],
            "vat_amount": res["vat_amount"],
            "total_amount": res["total_amount"],
        }

    if not existing:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารเลขที่ {doc_no}")

    if (existing.get("STSAM1") or "A").strip() in ("I", "C"):
        raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {doc_no} ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้")

    amt_orig = float(existing.get("AMTAM1") or 0.0)
    bal_orig = float(existing.get("BALAM1") or 0.0)
    settled_cnt = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKAM2" WHERE TRIM("RDNAM2") = :dno AND COALESCE(TRIM("STSAM2"), \'A\') != \'I\''),
        {"dno": doc_no.strip()},
    ).scalar() or 0
    if abs(amt_orig - bal_orig) >= 0.01 or settled_cnt > 0:
        raise HTTPException(
            status_code=400,
            detail=f"เอกสารเลขที่ {doc_no} มีการรับชำระเงินหรือตัดใบลดหนี้/เพิ่มหนี้แล้ว ไม่สามารถแก้ไขได้",
        )

    actual_dno = (existing.get("DNOAM1") or doc_no).strip()
    updates = []
    params: Dict[str, Any] = {"dno": actual_dno}

    if req.customer_code is not None:
        updates.append('"CNOAM1" = :cno')
        params["cno"] = req.customer_code.strip()[:10]

    if req.department_code is not None:
        updates.append('"DEPAM1" = :dep')
        params["dep"] = req.department_code.strip()[:2]

    if req.credit_days is not None:
        updates.append('"CRTAM1" = :crt')
        params["crt"] = req.credit_days

    if req.status is not None:
        updates.append('"STSAM1" = :sts')
        params["sts"] = req.status.strip()[:1]

    if req.invoice_date is not None:
        date_num = parse_date_to_as400_yymmdd(req.invoice_date)
        updates.append('"IDTAM1" = :idate')
        params["idate"] = date_num

        crt = req.credit_days if req.credit_days is not None else (existing.get("CRTAM1") or 30)
        try:
            inv_dt = datetime.datetime.strptime(str(date_num).zfill(6), "%y%m%d")
            due_dt = inv_dt + datetime.timedelta(days=crt)
            params["ddate"] = int(due_dt.strftime("%y%m%d"))
            updates.append('"DDTAM1" = :ddate')
        except Exception:
            pass

    if req.items is not None and len(req.items) > 0:
        doc_type = (existing.get("DCDAM1") or "175").strip()
        has_vat = doc_type in ["111", "112", "125", "175"] and (req.vat_status or "Y") != "N"
        subtotal = round(
            sum(
                float(it.shipped_qty or 0)
                * float(it.unit_price or 0)
                * (1.0 - float(it.discount_pct or 0.0) / 100.0)
                for it in req.items
            ),
            2,
        )
        vat_amt = (
            round(float(req.vat_override), 2)
            if (req.vat_override is not None and req.vat_override >= 0 and has_vat)
            else (round(subtotal * 0.07, 2) if has_vat else 0.0)
        )
        total_amount = round(subtotal + vat_amt, 2) if has_vat else subtotal

        updates.append('"AMTAM1" = :amt')
        updates.append('"BALAM1" = :amt')
        params["amt"] = total_amount

        try:
            doc_no_numeric = int("".join(filter(str.isdigit, actual_dno)))
        except Exception:
            doc_no_numeric = 1

        db.execute(text('DELETE FROM iszdta."BIKOM2" WHERE "DNOOM2" = :dno_num'), {"dno_num": doc_no_numeric})
        db.execute(text('DELETE FROM iszdta."BIKST3" WHERE "DNOST3" = :dno_num'), {"dno_num": doc_no_numeric})
        db.execute(text('DELETE FROM iszdta."BIKST4" WHERE "DNOST4" = :dno_num'), {"dno_num": doc_no_numeric})

        idate = params.get("idate", existing.get("IDTAM1") or 260101)
        cno = params.get("cno", existing.get("CNOAM1") or "")
        dep = params.get("dep", existing.get("DEPAM1") or "62")
        cmp = (existing.get("CMPAM1") or "99").strip()[:2]
        brn = (existing.get("BRNAM1") or "00").strip()[:2]
        deliv_method = (req.delivery_method or "L")[:1]

        for idx, item in enumerate(req.items, start=1):
            whs_val = (item.warehouse or req.warehouse or "MKS").strip()[:5]
            col_val = (item.color_code or "").strip()[:4] or None
            ser_val = (item.serial_no or req.chassis_no or "").strip()[:20] or None
            disc_val = float(item.discount_pct or 0.0)
            item_amt = round(float(item.shipped_qty or 0) * float(item.unit_price or 0) * (1.0 - disc_val / 100.0), 2)
            item_vat = round(item_amt * 0.07, 2) if has_vat else 0.0

            db.execute(text("""
                INSERT INTO iszdta."BIKOM2" (
                    "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", 
                    "SEQOM2", "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", 
                    "DEPOM2", "CNOOM2", "PRDOM2", "COLOM2", "SEROM2", "SQ1OM2", "UP1OM2",
                    "PDCOM2", "FWHOM2", "SPROM2", "VATOM2", "VPCOM2", "INVOM2"
                ) VALUES (
                    'A', 26, :cmp, :brn, :dcd, :dno,
                    :seq, :idate, '101', :rno, :rsq, :idate,
                    :dep, :cno, :prd, :col, :ser, :sqty, :upr,
                    :pdc, :whs, :sp, :vat, :vp, :inv
                )
            """), {
                "cmp": cmp,
                "brn": brn,
                "dcd": doc_type,
                "dno": doc_no_numeric,
                "seq": idx,
                "idate": idate,
                "rno": item.order_no or 0,
                "rsq": item.seq_no or idx,
                "dep": dep[:2],
                "cno": cno[:10],
                "prd": item.product_code[:20],
                "col": col_val,
                "ser": ser_val,
                "sqty": float(item.shipped_qty or 0),
                "upr": float(item.unit_price or 0),
                "pdc": disc_val,
                "whs": whs_val,
                "sp": deliv_method,
                "vat": "Y" if has_vat else "N",
                "vp": 7.0 if has_vat else 0.0,
                "inv": actual_dno,
            })

            db.execute(text("""
                INSERT INTO iszdta."BIKST3" (
                    "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", 
                    "SEQST3", "IDTST3", "DEPST3", "CNOST3", "PRDST3", "COLST3", "SERST3",
                    "SQ1ST3", "BQ1ST3", "UP1ST3", "PDCST3", "FWHST3", "VATST3", "VPCST3", "VAMST3", "RNOST3", "INVST3"
                ) VALUES (
                    'A', 26, :cmp, :brn, :dcd, :dno,
                    :seq, :idate, :dep, :cno, :prd, :col, :ser,
                    :sqty, :sqty, :upr, :pdc, :whs, :vat, :vp, :vam, :rno, :inv
                )
            """), {
                "cmp": cmp,
                "brn": brn,
                "dcd": doc_type,
                "dno": doc_no_numeric,
                "seq": idx,
                "idate": idate,
                "dep": dep[:2],
                "cno": cno[:10],
                "prd": item.product_code[:20],
                "col": col_val,
                "ser": ser_val,
                "sqty": float(item.shipped_qty or 0),
                "upr": float(item.unit_price or 0),
                "pdc": disc_val,
                "whs": whs_val,
                "vat": "Y" if has_vat else "N",
                "vp": 7.0 if has_vat else 0.0,
                "vam": item_vat,
                "rno": item.order_no or 0,
                "inv": actual_dno,
            })

    if updates:
        sql_update_am1 = text(f"""
            UPDATE iszdta."BIKAM1"
            SET {', '.join(updates)}
            WHERE TRIM("DNOAM1") = :dno
        """)
        db.execute(sql_update_am1, params)

    db.commit()

    return {
        "success": True,
        "message": f"บันทึกการแก้ไขเอกสารเลขที่ {actual_dno} สำเร็จเรียบร้อย",
        "doc_no": actual_dno,
    }


# ─── 5.4.1 ARM130C & ARM140C: Cancel Sales Invoice / Delivery Note (CHKORD) ──
@router.post("/invoices/{doc_no}/cancel")
def cancel_sales_invoice(doc_no: str, req: OrderCancelRequest, db: Session = Depends(get_db)):
    """
    Cancel General Sales Delivery Note / Tax Invoice (AS/400 ARM130 / ARM140 CHKORD lines 719-891).
    1. Verifies BALAM1 == AMTAM1 (not yet paid or settled in BIKAM2).
    2. Restores Sales Order balance (BO1OM1 += SQ1OM2, PRCOM1 = 'U') in BIKOM1 and BIKOT1.
    3. Sets status = 'I' in BIKAM1, BIKOM2, BIKST3, BIKST4, BIKSV1.
    """
    clean_dno = "".join(filter(str.isdigit, doc_no)) or "0"
    dno_numeric = int(clean_dno) if clean_dno.isdigit() else 0

    om2_chk = db.execute(
        text('SELECT "STSOM2" FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = \'112\' AND "DNOOM2" = :dno LIMIT 1'),
        {"dno": dno_numeric},
    ).mappings().first() if dno_numeric > 0 else None

    sql_am1 = text("""
        SELECT "DCDAM1", "DNOAM1", "STSAM1", "AMTAM1", "BALAM1", "ORDAM1"
        FROM iszdta."BIKAM1"
        WHERE TRIM("DNOAM1") = :dno OR LPAD(TRIM("DNOAM1"), 6, '0') = LPAD(:dno, 6, '0')
        ORDER BY CASE WHEN TRIM("DNOAM1") = :dno THEN 0 ELSE 1 END
        LIMIT 1
    """)
    am1_row = db.execute(sql_am1, {"dno": doc_no.strip()}).mappings().first()

    if not om2_chk and am1_row and (am1_row["DCDAM1"] or "").strip() in ("112", "111"):
        st3_non_so = db.execute(
            text('SELECT 1 FROM iszdta."BIKST3" WHERE TRIM("DCDST3") = :dcd AND "DNOST3" = :dno AND COALESCE("RNOST3", 0) = 0 LIMIT 1'),
            {"dcd": (am1_row["DCDAM1"] or "").strip(), "dno": dno_numeric},
        ).scalar()
        if st3_non_so:
            return cancel_arm140_invoice(db, doc_no, (am1_row["DCDAM1"] or "").strip())

    if om2_chk:
        if (om2_chk["STSOM2"] or "A").strip() in ("I", "C"):
            raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {str(dno_numeric).zfill(6)} ถูกยกเลิกไปแล้ว")
        ok, lock_msg = _check_arm130_editable(db, dno_numeric, doc_no.strip())
        if not ok:
            raise HTTPException(status_code=400, detail=lock_msg)
        restored_orders = _reverse_arm130_effects(db, dno_numeric, delete_rows=False)
        db.commit()
        so_txt = f" (คืนยอดค้างส่งใบสั่งขาย {', '.join(str(x) for x in restored_orders)})" if restored_orders else ""
        return {
            "success": True,
            "message": f"ยกเลิกใบส่งสินค้าเลขที่ {str(dno_numeric).zfill(6)} เรียบร้อยแล้ว{so_txt}",
            "doc_no": str(dno_numeric).zfill(6),
            "restored_orders": restored_orders,
        }

    if am1_row:
        if (am1_row["STSAM1"] or "A").strip() in ("I", "C"):
            raise HTTPException(status_code=400, detail=f"เอกสารเลขที่ {doc_no} ถูกยกเลิกไปแล้ว")
        amt = float(am1_row["AMTAM1"] or 0.0)
        bal = float(am1_row["BALAM1"] or 0.0)
        settled_cnt = db.execute(
            text('SELECT COUNT(*) FROM iszdta."BIKAM2" WHERE TRIM("RDNAM2") = :dno AND COALESCE(TRIM("STSAM2"), \'A\') != \'I\''),
            {"dno": (am1_row["DNOAM1"] or doc_no).strip()},
        ).scalar() or 0
        if abs(amt - bal) >= 0.01 or settled_cnt > 0:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่สามารถยกเลิกเอกสารเลขที่ {doc_no} ได้ เนื่องจากมีการรับชำระเงินหรือตัดใบลดหนี้/เพิ่มหนี้ไปแล้ว",
            )

    # Restore Sales Order balances from BIKOM2 lines
    om2_lines = db.execute(text("""
        SELECT "RNOOM2", "RSQOM2", "SQ1OM2", "STSOM2"
        FROM iszdta."BIKOM2"
        WHERE "DNOOM2" = :dno_num AND COALESCE(TRIM("STSOM2"), 'A') NOT IN ('I', 'C')
    """), {"dno_num": dno_numeric}).mappings().fetchall()

    restored_orders = []
    for line in om2_lines:
        rno = int(line["RNOOM2"] or 0)
        rsq = int(line["RSQOM2"] or 1)
        sqty = float(line["SQ1OM2"] or 0)
        if rno > 0 and sqty > 0:
            db.execute(text("""
                UPDATE iszdta."BIKOM1"
                SET "BO1OM1" = LEAST(COALESCE("QO1OM1", 999999), COALESCE("BO1OM1", 0) + :sqty),
                    "PRCOM1" = ''
                WHERE "ORDOM1" = :rno AND "SEQOM1" = :rsq
            """), {"rno": rno, "rsq": rsq, "sqty": sqty})
            db.execute(text("""
                UPDATE iszdta."BIKOT1"
                SET "BO1OT1" = LEAST(COALESCE("QO1OT1", 999999), COALESCE("BO1OT1", 0) + :sqty),
                    "PRCOT1" = ''
                WHERE "ORDOT1" = :rno AND "SEQOT1" = :rsq
            """), {"rno": rno, "rsq": rsq, "sqty": sqty})
            if rno not in restored_orders:
                restored_orders.append(rno)

    # Mark BIKAM1, BIKOM2, BIKST3, BIKST4, BIKSV1 as Inactive ('I')
    db.execute(text("""
        UPDATE iszdta."BIKAM1"
        SET "STSAM1" = 'I', "BALAM1" = 0
        WHERE TRIM("DNOAM1") = :dno OR LPAD(TRIM("DNOAM1"), 6, '0') = LPAD(:dno, 6, '0')
    """), {"dno": doc_no.strip()})

    db.execute(text('UPDATE iszdta."BIKOM2" SET "STSOM2" = \'I\' WHERE "DNOOM2" = :dno_num'), {"dno_num": dno_numeric})
    db.execute(text('UPDATE iszdta."BIKST3" SET "STSST3" = \'I\' WHERE "DNOST3" = :dno_num'), {"dno_num": dno_numeric})
    db.execute(text('UPDATE iszdta."BIKST4" SET "STSST4" = \'I\' WHERE "DNOST4" = :dno_num'), {"dno_num": dno_numeric})
    db.execute(text('UPDATE iszdta."BIKSV1" SET "STSSV1" = \'I\' WHERE TRIM("RNOSV1") = :dno OR LPAD(TRIM("RNOSV1"), 6, \'0\') = LPAD(:dno, 6, \'0\')'), {"dno": doc_no.strip()})

    db.commit()

    return {
        "success": True,
        "message": f"ยกเลิกเอกสารเลขที่ {doc_no} และคืนยอดค้างส่งใบสั่งขาย {restored_orders if restored_orders else ''} เรียบร้อยแล้ว",
        "doc_no": doc_no,
        "restored_orders": restored_orders,
    }


@router.post("/invoices/{doc_no}/mark-printed")
def mark_invoice_printed(doc_no: str, db: Session = Depends(get_db)):
    """AS/400 ARR130 (L305 MOVE 'Y' PRTST3): Mark Delivery Note / Tax Invoice as printed."""
    clean_dno = "".join(filter(str.isdigit, doc_no)) or "0"
    dno_numeric = int(clean_dno) if clean_dno.isdigit() else 0
    dno_pad = str(dno_numeric).zfill(6)
    if dno_numeric > 0:
        db.execute(
            text('UPDATE iszdta."BIKST3" SET "PRTST3" = \'Y\' WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno'),
            {"dno": dno_numeric},
        )
        db.execute(
            text('UPDATE iszdta."BIKSV1" SET "PRTSV1" = \'Y\' WHERE TRIM("RNOSV1") = :rno'),
            {"rno": f"406/{dno_pad}"},
        )
        db.commit()
    return {"success": True, "doc_no": dno_pad, "is_printed": True}


# ─── 5.4.2 ARM150C: Customer Open Tax Invoices for SCRDA2 Allocation ─────────
@router.get("/customer-open-invoices")
def get_customer_open_invoices(
    customer_code: str = Query(..., description="Customer code (CNOAM1)"),
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    """
    Get Customer's Open Tax Invoices from BIKAM1 (BALAM1 > 0, STSAM1 = 'A')
    for AS/400 ARM150 SCRDA2 Subfile (Before Balance -> Adjust Amount -> After Balance).
    """
    sql = text("""
        SELECT 
            TRIM(a."DCDAM1") AS doc_code,
            TRIM(a."DNOAM1") AS doc_no,
            a."IDTAM1" AS doc_date,
            a."DDTAM1" AS due_date,
            TRIM(a."CNOAM1") AS customer_code,
            TRIM(a."DEPAM1") AS department_code,
            COALESCE(a."AMTAM1", 0) AS original_amount,
            COALESCE(a."BALAM1", 0) AS before_balance
        FROM iszdta."BIKAM1" a
        WHERE TRIM(a."CNOAM1") = :cno
          AND COALESCE(TRIM(a."STSAM1"), 'A') = 'A'
          AND COALESCE(a."BALAM1", 0) > 0
          AND TRIM(a."DCDAM1") NOT IN ('151', '153', '154', '171', '172')
        ORDER BY a."IDTAM1" DESC, a."DNOAM1" DESC
        LIMIT :limit
    """)
    rows = db.execute(sql, {"cno": customer_code.strip(), "limit": limit}).mappings().fetchall()
    result = []
    for r in rows:
        it = dict(r)
        it["doc_date_formatted"] = format_as400_date(it["doc_date"])
        it["due_date_formatted"] = format_as400_date(it["due_date"])
        it["original_amount"] = round(float(it["original_amount"] or 0.0), 2)
        it["before_balance"] = round(float(it["before_balance"] or 0.0), 2)
        result.append(it)
    return result


# ─── 5.4 ARM150C: List Debit / Credit Notes ─────────────────────────────────
@router.get("/credit-notes")
def list_credit_notes(
    search: Optional[str] = Query(None, description="Search by Doc No, Customer, or Ref Invoice"),
    doc_type: Optional[str] = Query("ALL", description="ALL, CREDIT_ONLY, DEBIT_ONLY, RETURN"),
    cn_status: Optional[str] = Query("ALL", description="ALL, EDITABLE, SETTLED, CANCELLED"),
    status: Optional[str] = Query("ALL", description="ALL, A, I"),
    date_from: Optional[str] = Query(None, description="Start date DD/MM/YY or YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="End date DD/MM/YY or YYYY-MM-DD"),
    company_code: Optional[str] = Query("99", description="Company code"),
    branch_code: Optional[str] = Query("00", description="Branch code"),
    department_code: Optional[str] = Query(None, description="Department code"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    List Credit Notes & Debit Notes from BIKAM2 & BIKAM1 (ARM150C / AS400 ARM150)
    """
    params: Dict[str, Any] = {
        "limit": limit,
        "offset": offset,
    }

    cond_m2 = []
    cond_m1 = []

    if date_from and date_from.strip():
        try:
            df_num = parse_date_to_as400_yymmdd(date_from)
            cond_m2.append('m2."DDTAM2" >= :df_num')
            cond_m1.append('m1."IDTAM1" >= :df_num')
            params["df_num"] = df_num
        except Exception:
            pass

    if date_to and date_to.strip():
        try:
            dt_num = parse_date_to_as400_yymmdd(date_to)
            cond_m2.append('m2."DDTAM2" <= :dt_num')
            cond_m1.append('m1."IDTAM1" <= :dt_num')
            params["dt_num"] = dt_num
        except Exception:
            pass

    if company_code and company_code.strip() and company_code.strip() != "ALL":
        params["cmp"] = company_code.strip()
        cond_m2.append('TRIM(m2."CMPAM2") = :cmp')
        cond_m1.append('TRIM(m1."CMPAM1") = :cmp')

    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        params["brn"] = branch_code.strip()
        cond_m2.append('TRIM(m2."BRNAM2") = :brn')
        cond_m1.append('TRIM(m1."BRNAM1") = :brn')

    if department_code and department_code.strip() and department_code.strip() != "ALL":
        params["dep"] = department_code.strip()
        cond_m2.append('TRIM(m2."DEPAM2") = :dep')
        cond_m1.append('TRIM(m1."DEPAM1") = :dep')

    where_m2 = ("WHERE " + " AND ".join(cond_m2)) if cond_m2 else ""
    where_m1_base = ("WHERE " + " AND ".join(cond_m1) + " AND ") if cond_m1 else "WHERE "
    where_m1 = (
        where_m1_base
        + "(m1.\"AMTAM1\" < 0 OR m1.\"DCDAM1\" IN ('151', '153', '154', '131', '133', '171', '172') OR m1.\"DNOAM1\" ILIKE '%CN%' OR m1.\"DNOAM1\" ILIKE '%DN%') "
        + 'AND NOT EXISTS (SELECT 1 FROM iszdta."BIKAM2" m2 WHERE CAST(m2."DNOAM2" AS TEXT) = TRIM(m1."DNOAM1") AND m2."CMPAM2" = m1."CMPAM1")'
    )

    where_clauses = []
    if doc_type and doc_type.upper() in ["CREDIT_ONLY", "RETURN"]:
        where_clauses.append("(u.action_type = 'C' OR u.doc_type_group = 'CREDIT_NOTE')")
    elif doc_type and doc_type.upper() == "DEBIT_ONLY":
        where_clauses.append("(u.action_type = 'D' OR u.doc_type_group = 'DEBIT_NOTE')")

    if status and status.upper() != "ALL":
        st_v = status.upper().strip()
        if st_v in ("I", "C"):
            where_clauses.append("u.status IN ('I', 'C')")
        elif st_v == "A":
            where_clauses.append("u.status = 'A'")

    if cn_status and cn_status.upper() != "ALL":
        cns = cn_status.upper().strip()
        if cns in ("EDITABLE", "ACTIVE"):
            where_clauses.append("u.status = 'A'")
        elif cns in ("CANCELLED", "LOCKED"):
            where_clauses.append("u.status IN ('I', 'C')")

    if search and search.strip():
        s = f"%{search.strip()}%"
        params["s"] = s
        where_clauses.append("""
            (u.doc_no ILIKE :s 
             OR u.customer_code ILIKE :s 
             OR u.ref_doc_no ILIKE :s 
             OR c."TNMCM1" ILIKE :s 
             OR r4."NARRT4" ILIKE :s 
             OR s1."TNMSV1" ILIKE :s)
        """)

    filter_sql = (" AND " + " AND ".join(where_clauses)) if where_clauses else ""

    sql = f"""
    WITH unified_cn AS (
        -- 1. BIKAM2 (Voucher / Credit Note references to sales invoices - grouped 1 row per doc_no)
        SELECT 
            CAST(m2."DNOAM2" AS TEXT) AS doc_no,
            TRIM(m2."DCDAM2") AS doc_code,
            CASE 
                WHEN MAX(m2."ATPAM2") = 'D' OR TRIM(m2."DCDAM2") IN ('131', '133') THEN 'DEBIT_NOTE'
                ELSE 'CREDIT_NOTE'
            END AS doc_type_group,
            CASE 
                WHEN TRIM(m2."DCDAM2") = '151' THEN 'ใบลดหนี้ปรับปรุงราคา (Credit Note)'
                WHEN TRIM(m2."DCDAM2") = '153' THEN 'ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)'
                WHEN TRIM(m2."DCDAM2") = '154' THEN 'ใบลดหนี้ยกเลิกใบกำกับภาษี'
                WHEN TRIM(m2."DCDAM2") IN ('131', '133') THEN 'ใบเพิ่มหนี้ (Debit Note)'
                WHEN TRIM(m2."DCDAM2") = '171' THEN 'ใบลดหนี้/รับคืนอ้างอิงใบส่งของ (Credit Note)'
                ELSE 'ใบลดหนี้ (Credit Note)'
            END AS doc_name,
            MAX(m2."IDTAM2") AS doc_date_num,
            MAX(COALESCE(m2."DDTAM2", m2."IDTAM2")) AS due_date_num,
            MAX(TRIM(m2."CNOAM2")) AS customer_code,
            STRING_AGG(DISTINCT NULLIF(TRIM(COALESCE(m2."RDNAM2", '')), ''), ', ') AS ref_doc_no,
            MAX(TRIM(COALESCE(m2."RDCAM2", ''))) AS ref_doc_code,
            MAX(TRIM(COALESCE(m2."DEPAM2", '62'))) AS department_code,
            TRIM(m2."CMPAM2") AS company_code,
            TRIM(m2."BRNAM2") AS branch_code,
            SUM(ABS(COALESCE(m2."AMTAM2", 0))) AS total_amount,
            0.0 AS balance_amount,
            MAX(COALESCE(m2."ATPAM2", 'C')) AS action_type,
            CASE WHEN MAX(TRIM(m2."STSAM2")) IN ('I', 'C') THEN 'I' ELSE 'A' END AS status,
            MAX(TRIM(COALESCE(m2."SERAM2", ''))) AS notes
        FROM iszdta."BIKAM2" m2
        {where_m2}
        GROUP BY CAST(m2."DNOAM2" AS TEXT), TRIM(m2."DCDAM2"), TRIM(m2."CMPAM2"), TRIM(m2."BRNAM2")

        UNION ALL

        -- 2. BIKAM1 (Credit Notes / Debit Notes directly recorded in AR Master)
        SELECT 
            TRIM(m1."DNOAM1") AS doc_no,
            TRIM(m1."DCDAM1") AS doc_code,
            CASE 
                WHEN m1."DCDAM1" IN ('131', '133') OR m1."DNOAM1" ILIKE '%DN%' THEN 'DEBIT_NOTE'
                ELSE 'CREDIT_NOTE'
            END AS doc_type_group,
            CASE 
                WHEN m1."DCDAM1" = '151' OR m1."DNOAM1" ILIKE '%PASCN%' THEN 'ใบลดหนี้ปรับปรุงราคา (Credit Note)'
                WHEN m1."DCDAM1" = '153' OR m1."DNOAM1" ILIKE '%SVCRN%' THEN 'ใบลดหนี้รับคืนสินค้า/บริการ (Credit Note)'
                WHEN m1."DCDAM1" = '154' THEN 'ใบลดหนี้ยกเลิกใบกำกับภาษี'
                WHEN m1."DCDAM1" IN ('131', '133') OR m1."DNOAM1" ILIKE '%DN%' THEN 'ใบเพิ่มหนี้ (Debit Note)'
                ELSE 'ใบลดหนี้ (Credit Note)'
            END AS doc_name,
            m1."IDTAM1" AS doc_date_num,
            COALESCE(m1."DDTAM1", m1."IDTAM1") AS due_date_num,
            TRIM(m1."CNOAM1") AS customer_code,
            TRIM(COALESCE(m1."SERAM1", '')) AS ref_doc_no,
            '' AS ref_doc_code,
            TRIM(COALESCE(m1."DEPAM1", '62')) AS department_code,
            TRIM(m1."CMPAM1") AS company_code,
            TRIM(m1."BRNAM1") AS branch_code,
            ABS(COALESCE(m1."AMTAM1", 0)) AS total_amount,
            ABS(COALESCE(m1."BALAM1", 0)) AS balance_amount,
            CASE 
                WHEN m1."DCDAM1" IN ('131', '133') OR m1."DNOAM1" ILIKE '%DN%' THEN 'D'
                ELSE 'C'
            END AS action_type,
            CASE WHEN TRIM(m1."STSAM1") IN ('I', 'C') THEN 'I' ELSE 'A' END AS status,
            TRIM(COALESCE(m1."SERAM1", '')) AS notes
        FROM iszdta."BIKAM1" m1
        {where_m1}
    )
    SELECT 
        u.*,
        COALESCE(
            NULLIF(TRIM(c."TNMCM1"), ''),
            NULLIF(TRIM(SUBSTRING(r4."NARRT4" FROM '(นาย.*|นางสาว.*|น\\.ส\\..*|นาง.*|บจก\\..*|บริษัท.*|หจก\\..*|MR\\..*|MS\\..*)')), ''),
            NULLIF(TRIM(r4."NARRT4"), ''),
            NULLIF(TRIM(s1."TNMSV1"), ''),
            u.customer_code
        ) AS customer_name
    FROM unified_cn u
    LEFT JOIN iszdta."BIKCM1" c ON u.customer_code = TRIM(c."CNOCM1")
    LEFT JOIN LATERAL (
        SELECT "NARRT4" FROM iszdta."BIKRT4" 
        WHERE TRIM("CNORT4") = u.customer_code AND "NARRT4" IS NOT NULL AND TRIM("NARRT4") != ''
        ORDER BY "IDTRT4" DESC LIMIT 1
    ) r4 ON true
    LEFT JOIN LATERAL (
        SELECT "TNMSV1" FROM iszdta."BIKSV1" 
        WHERE TRIM("CNOSV1") = u.customer_code AND "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ORDER BY "SDTSV1" DESC LIMIT 1
    ) s1 ON true
    WHERE 1=1 {filter_sql}
    ORDER BY u.doc_date_num DESC, u.doc_no DESC
    LIMIT :limit OFFSET :offset
    """

    rows = db.execute(text(sql), params).mappings().fetchall()

    items = []
    for r in rows:
        tot = round(float(r["total_amount"] or 0.0), 2)
        before_vat = round(tot / 1.07, 2)
        vat_amt = round(tot - before_vat, 2)
        st = r["status"] or "A"
        items.append({
            "status": st,
            "doc_code": r["doc_code"],
            "doc_no": r["doc_no"],
            "doc_date": int(r["doc_date_num"] or 0),
            "due_date": int(r["due_date_num"] or 0),
            "customer_code": r["customer_code"],
            "customer_name": r["customer_name"] or r["customer_code"],
            "before_vat": before_vat,
            "vat_amount": vat_amt,
            "total_amount": tot,
            "balance_amount": float(r["balance_amount"] or 0.0),
            "department_code": r["department_code"],
            "currency_code": "THB",
            "doc_date_formatted": format_as400_date(r["doc_date_num"]),
            "due_date_formatted": format_as400_date(r["due_date_num"]),
            "doc_name": r["doc_name"],
            "ref_doc_no": r["ref_doc_no"],
            "ref_doc_code": r["ref_doc_code"],
            "action_type": r["action_type"],
            "notes": r["notes"],
            "can_cancel": st == "A",
        })

    return {
        "items": items,
        "total": len(items),
        "limit": limit,
        "offset": offset,
    }


@router.get("/credit-notes/{doc_no}")
def get_credit_note_details(
    doc_no: str,
    db: Session = Depends(get_db),
):
    """
    Get detailed Credit / Debit Note header, line items (BIKOM2), and allocated invoices (BIKAM2) for ARM150C.
    """
    dno_clean = doc_no.strip()
    dno_num = int(dno_clean) if dno_clean.isdigit() else -1

    # 1. Fetch Allocations from BIKAM2
    sql_alloc = text("""
        SELECT
            CAST(m2."DNOAM2" AS TEXT) AS doc_no,
            TRIM(m2."DCDAM2") AS doc_code,
            m2."IDTAM2" AS doc_date,
            COALESCE(m2."DDTAM2", m2."IDTAM2") AS due_date,
            TRIM(m2."CNOAM2") AS customer_code,
            TRIM(COALESCE(m2."RDNAM2", '')) AS invoice_no,
            TRIM(COALESCE(m2."RDCAM2", '')) AS invoice_code,
            m2."RDTAM2" AS invoice_date,
            ABS(COALESCE(m2."AMTAM2", 0)) AS adjust_amount,
            COALESCE(m2."ATPAM2", 'C') AS action_type,
            TRIM(COALESCE(m2."DEPAM2", '62')) AS department_code,
            TRIM(COALESCE(m2."CMPAM2", '99')) AS company_code,
            TRIM(COALESCE(m2."BRNAM2", '00')) AS branch_code,
            TRIM(COALESCE(m2."STSAM2", 'A')) AS status,
            TRIM(COALESCE(m2."SERAM2", '')) AS notes,
            COALESCE(m1."AMTAM1", 0) AS inv_total_amount,
            COALESCE(m1."BALAM1", 0) AS inv_current_balance
        FROM iszdta."BIKAM2" m2
        LEFT JOIN iszdta."BIKAM1" m1 ON TRIM(m1."DNOAM1") = TRIM(m2."RDNAM2")
        WHERE CAST(m2."DNOAM2" AS TEXT) = :dno
        ORDER BY m2."RDNAM2" ASC
    """)
    alloc_rows = db.execute(sql_alloc, {"dno": dno_clean}).mappings().fetchall()

    # 2. Fetch Line Items from BIKOM2
    sql_items = text("""
        SELECT
            o2."SEQOM2" AS seq_no,
            TRIM(o2."PRDOM2") AS product_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), TRIM(o2."PRDOM2")) AS product_name,
            TRIM(COALESCE(o2."COLOM2", '')) AS color_code,
            TRIM(COALESCE(o2."WHSOM2", 'MKS')) AS warehouse,
            TRIM(COALESCE(o2."RNOOM2"::TEXT, '')) AS ref_inv_no,
            o2."RDTOM2" AS ref_inv_date,
            ABS(COALESCE(o2."SQ1OM2", 1)) AS return_qty,
            ABS(COALESCE(o2."UP1OM2", 0)) AS unit_price,
            ABS(COALESCE(o2."NATOM2", 0)) AS adjust_amount,
            TRIM(COALESCE(o2."NTEOM2", '')) AS note,
            TRIM(COALESCE(o2."STSOM2", 'A')) AS status,
            TRIM(COALESCE(o2."DCDOM2", '153')) AS doc_code,
            o2."IDTOM2" AS doc_date,
            TRIM(COALESCE(o2."CNOOM2", '')) AS customer_code,
            TRIM(COALESCE(o2."DEPOM2", '62')) AS department_code,
            TRIM(COALESCE(o2."CMPOM2", '99')) AS company_code,
            TRIM(COALESCE(o2."BRNOM2", '00')) AS branch_code,
            TRIM(COALESCE(o2."RSNOM2", '')) AS reason_code,
            TRIM(COALESCE(o2."RE1OM2", '')) AS note1,
            TRIM(COALESCE(o2."RE2OM2", '')) AS note2,
            TRIM(COALESCE(o2."RE3OM2", '')) AS note3
        FROM iszdta."BIKOM2" o2
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o2."PRDOM2") = TRIM(p."ITNPM1")
        WHERE o2."DNOOM2" = :dno_num
        ORDER BY o2."SEQOM2" ASC
    """)
    item_rows = db.execute(sql_items, {"dno_num": dno_num}).mappings().fetchall() if dno_num > 0 else []

    # 3. Also check BIKAM1 if not in BIKAM2
    sql_m1 = text("""
        SELECT
            TRIM(m1."DNOAM1") AS doc_no,
            TRIM(m1."DCDAM1") AS doc_code,
            m1."IDTAM1" AS doc_date,
            COALESCE(m1."DDTAM1", m1."IDTAM1") AS due_date,
            TRIM(m1."CNOAM1") AS customer_code,
            TRIM(COALESCE(m1."SERAM1", '')) AS ref_doc_no,
            TRIM(COALESCE(m1."DEPAM1", '62')) AS department_code,
            TRIM(COALESCE(m1."CMPAM1", '99')) AS company_code,
            TRIM(COALESCE(m1."BRNAM1", '00')) AS branch_code,
            ABS(COALESCE(m1."AMTAM1", 0)) AS total_amount,
            ABS(COALESCE(m1."BALAM1", 0)) AS balance_amount,
            TRIM(COALESCE(m1."STSAM1", 'A')) AS status
        FROM iszdta."BIKAM1" m1
        WHERE TRIM(m1."DNOAM1") = :dno
        LIMIT 1
    """)
    m1_row = db.execute(sql_m1, {"dno": dno_clean}).mappings().first()

    if not alloc_rows and not item_rows and not m1_row:
        raise HTTPException(status_code=404, detail=f"ไม่พบเอกสารใบลดหนี้/เพิ่มหนี้เลขที่ {doc_no}")

    first_alloc = alloc_rows[0] if alloc_rows else None
    first_item = item_rows[0] if item_rows else None

    cno = (
        (first_alloc["customer_code"] if first_alloc else None)
        or (first_item["customer_code"] if first_item else None)
        or (m1_row["customer_code"] if m1_row else "")
    )
    cust_name = cno
    if cno:
        cn_row = db.execute(
            text('SELECT TRIM("TNMCM1") FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1'),
            {"cno": cno},
        ).scalar()
        if cn_row:
            cust_name = cn_row

    doc_code = (
        (first_alloc["doc_code"] if first_alloc else None)
        or (first_item["doc_code"] if first_item else None)
        or (m1_row["doc_code"] if m1_row else "153")
    )
    doc_date = (
        (first_alloc["doc_date"] if first_alloc else None)
        or (first_item["doc_date"] if first_item else None)
        or (m1_row["doc_date"] if m1_row else 261031)
    )
    status = (
        (first_alloc["status"] if first_alloc else None)
        or (first_item["status"] if first_item else None)
        or (m1_row["status"] if m1_row else "A")
    )
    st_norm = "I" if status in ("I", "C") else "A"

    allocations = []
    total_alloc = 0.0
    for a in alloc_rows:
        adj = round(float(a["adjust_amount"] or 0.0), 2)
        total_alloc += adj
        curr_bal = round(float(a["inv_current_balance"] or 0.0), 2)
        before_bal = round(curr_bal + adj, 2) if st_norm == "A" else curr_bal
        allocations.append({
            "invoice_no": a["invoice_no"],
            "invoice_code": a["invoice_code"] or "175",
            "invoice_date": a["invoice_date"],
            "invoice_date_formatted": format_as400_date(a["invoice_date"]),
            "before_balance": before_bal,
            "adjust_amount": adj,
            "after_balance": curr_bal,
        })

    items_list = []
    total_items = 0.0
    for it in item_rows:
        amt = round(float(it["adjust_amount"] or 0.0), 2)
        total_items += amt
        items_list.append({
            "seq_no": int(it["seq_no"] or 1),
            "product_code": it["product_code"],
            "product_name": it["product_name"],
            "color_code": it["color_code"],
            "warehouse": it["warehouse"],
            "ref_inv_no": it["ref_inv_no"],
            "ref_inv_date": it["ref_inv_date"],
            "ref_inv_date_formatted": format_as400_date(it["ref_inv_date"]),
            "return_qty": float(it["return_qty"] or 1.0),
            "unit_price": float(it["unit_price"] or 0.0),
            "adjust_amount": amt,
            "note": it["note"],
        })

    if not items_list and allocations:
        for idx, al in enumerate(allocations, start=1):
            items_list.append({
                "seq_no": idx,
                "product_code": "CN-ADJ",
                "product_name": f"ปรับปรุงยอดตามใบกำกับ {al['invoice_no']}",
                "color_code": "",
                "warehouse": "MKS",
                "ref_inv_no": al["invoice_no"],
                "ref_inv_date": al["invoice_date"],
                "ref_inv_date_formatted": al["invoice_date_formatted"],
                "return_qty": 1.0,
                "unit_price": al["adjust_amount"],
                "adjust_amount": al["adjust_amount"],
                "note": first_alloc["notes"] if first_alloc else "",
            })

    tot_amt = round(
        total_alloc if total_alloc > 0 else (total_items if total_items > 0 else float(m1_row["total_amount"] if m1_row else 0.0)),
        2,
    )
    before_vat = round(tot_amt / 1.07, 2)
    vat_amt = round(tot_amt - before_vat, 2)

    return {
        "doc_no": dno_clean,
        "doc_code": doc_code,
        "doc_date": doc_date,
        "doc_date_formatted": format_as400_date(doc_date),
        "company_code": (first_alloc["company_code"] if first_alloc else (first_item["company_code"] if first_item else "99")),
        "branch_code": (first_alloc["branch_code"] if first_alloc else (first_item["branch_code"] if first_item else "00")),
        "department_code": (first_alloc["department_code"] if first_alloc else (first_item["department_code"] if first_item else "62")),
        "customer_code": cno,
        "customer_name": cust_name,
        "status": st_norm,
        "can_cancel": st_norm == "A",
        "reason_code": first_item["reason_code"] if first_item else "",
        "note1": first_item["note1"] if first_item else (first_alloc["notes"] if first_alloc else ""),
        "note2": first_item["note2"] if first_item else "",
        "note3": first_item["note3"] if first_item else "",
        "before_vat": before_vat,
        "vat_amount": vat_amt,
        "total_amount": tot_amt,
        "items": items_list,
        "allocations": allocations,
    }


# ─── 5.5 ARM150C: Create Debit / Credit Note ─────────────────────────────────
@router.post("/credit-notes")
def create_credit_note(
    req: CreateCreditNoteRequest,
    db: Session = Depends(get_db),
):
    """
    Create Debit / Credit Note by Sales Invoice (ARM150C / AS400 ARM150 - BIKAM1, BIKAM2, BIKOM2, BIKST3).
    Strictly allocates document number from iszdta."BIKNB1" monthly columns (Rule 2 & Rule 28)
    and supports multi-invoice balance allocations (SCRDA2).
    """
    if not req.customer_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")

    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")

    dtype = (req.doc_type or "15").strip()
    action = (req.action or "3").strip()
    doc_code = f"{dtype}{action}"
    if doc_code not in ("151", "153", "154", "131", "133"):
        doc_code = "153" if dtype == "15" else "131"

    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dep = (req.department_code or "62").strip()[:2]
    cno = req.customer_code.strip()[:10]

    # Strictly allocate next document number from BIKNB1
    next_nb_num, _, year_val, col_name = _get_next_nb1_number(db, cmp, brn, doc_code, req.process_date)
    if req.doc_no and req.doc_no.strip():
        doc_no = req.doc_no.strip()
        try:
            doc_no_numeric = int("".join(filter(str.isdigit, doc_no)))
        except Exception:
            doc_no_numeric = next_nb_num
    else:
        while (
            db.execute(
                text('SELECT COUNT(*) FROM iszdta."BIKAM1" WHERE TRIM("DNOAM1") = :dno'),
                {"dno": str(next_nb_num)},
            ).scalar()
            or 0
        ) > 0:
            next_nb_num += 1
        doc_no_numeric = next_nb_num
        doc_no = str(next_nb_num)

    date_num = parse_date_to_as400_yymmdd(req.process_date)

    try:
        inv_dt = datetime.datetime.strptime(str(date_num).zfill(6), "%y%m%d")
        due_dt = inv_dt + datetime.timedelta(days=req.credit_days)
        due_date_num = int(due_dt.strftime("%y%m%d"))
    except Exception:
        due_date_num = date_num

    subtotal = 0.0
    for it in req.items:
        amt = (
            float(it.adjust_amount)
            if it.adjust_amount and float(it.adjust_amount) > 0
            else (float(it.return_qty or 1.0) * float(it.unit_price or 0.0))
        )
        subtotal += amt

    has_vat = req.vat_status == "Y"
    if has_vat:
        if req.vat_type == "I":
            vat_amount = round(subtotal * (req.vat_pct / (100.0 + req.vat_pct)), 2)
            pre_vat = subtotal - vat_amount
            total_net = subtotal
        else:
            vat_amount = round(subtotal * (req.vat_pct / 100.0), 2)
            pre_vat = subtotal
            total_net = subtotal + vat_amount
    else:
        vat_amount = 0.0
        pre_vat = subtotal
        total_net = subtotal

    is_credit_note = dtype == "15"
    signed_amt = -abs(total_net) if is_credit_note else abs(total_net)

    full_notes = " ".join(filter(None, [req.note1, req.note2, req.note3])).strip()
    primary_ref_inv = (
        req.ref_doc_no
        or (req.allocations[0].invoice_no if req.allocations and len(req.allocations) > 0 else None)
        or (req.items[0].ref_inv_no if req.items and req.items[0].ref_inv_no else None)
        or ""
    ).strip()

    # 1. Insert Header BIKAM1
    sql_am1 = text("""
        INSERT INTO iszdta."BIKAM1" (
            "CMPAM1", "BRNAM1", "YARAM1", "CNOAM1", "DCDAM1", "DNOAM1", 
            "SEQAM1", "AMTAM1", "BALAM1", "IDTAM1", "DDTAM1", "CYTAM1", 
            "STSAM1", "DEPAM1", "CRTAM1", "ORDAM1", "SERAM1"
        ) VALUES (
            :cmp, :brn, :yar, :cno, :dcd, :dno,
            1, :amt, :bal, :idate, :ddate, 'THB',
            'A', :dep, :crt, 0, :ref_doc
        )
    """)
    db.execute(sql_am1, {
        "cmp": cmp,
        "brn": brn,
        "yar": year_val,
        "cno": cno,
        "dcd": doc_code,
        "dno": doc_no,
        "amt": round(signed_amt, 2),
        "bal": round(signed_amt, 2),
        "idate": date_num,
        "ddate": due_date_num,
        "dep": dep,
        "crt": req.credit_days,
        "ref_doc": (primary_ref_inv or full_notes or "")[:20],
    })

    # 2. Insert Items into BIKOM2 and BIKST3
    for idx, item in enumerate(req.items, start=1):
        item_qty = float(item.return_qty or 1.0)
        item_upr = float(item.unit_price or 0.0)
        item_amt = (
            float(item.adjust_amount)
            if item.adjust_amount and float(item.adjust_amount) > 0
            else (item_qty * item_upr)
        )
        item_vat = round(item_amt * (req.vat_pct / 100.0), 2) if has_vat else 0.0
        item_ref = item.ref_inv_no or primary_ref_inv or "0"
        rno_num = int("".join(filter(str.isdigit, item_ref)) or 0)

        db.execute(text("""
            INSERT INTO iszdta."BIKOM2" (
                "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", 
                "SEQOM2", "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", 
                "DEPOM2", "CNOOM2", "PRDOM2", "COLOM2", "SEROM2", "SQ1OM2", "UP1OM2", "FWHOM2", 
                "SPROM2", "VATOM2", "VPCOM2", "INVOM2"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dcd, :dno,
                :seq, :idate, '101', :rno, :rsq, :idate,
                :dep, :cno, :prd, :col, :ser, :sqty, :upr, :whs,
                'L', :vat, :vp, :inv
            )
        """), {
            "yar": year_val,
            "cmp": cmp,
            "brn": brn,
            "dcd": doc_code,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "rno": rno_num,
            "rsq": item.seq_no or idx,
            "dep": dep,
            "cno": cno,
            "prd": item.product_code[:20],
            "col": (item.color_code or "")[:4] or None,
            "ser": (item.serial_no or req.chassis_no or "")[:20] or None,
            "sqty": item_qty,
            "upr": item_upr,
            "whs": (item.warehouse or req.warehouse or "MKS")[:5],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
            "inv": item_ref[:20],
        })

        db.execute(text("""
            INSERT INTO iszdta."BIKST3" (
                "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", 
                "SEQST3", "IDTST3", "DEPST3", "CNOST3", "PRDST3", "COLST3", "SERST3", "SQ1ST3", 
                "UP1ST3", "FWHST3", "VATST3", "VPCST3", "VAMST3", "RNOST3", "INVST3"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dcd, :dno,
                :seq, :idate, :dep, :cno, :prd, :col, :ser, :sqty,
                :upr, :whs, :vat, :vp, :vam, :rno, :inv
            )
        """), {
            "yar": year_val,
            "cmp": cmp,
            "brn": brn,
            "dcd": doc_code,
            "dno": doc_no_numeric,
            "seq": idx,
            "idate": date_num,
            "dep": dep,
            "cno": cno,
            "prd": item.product_code[:20],
            "col": (item.color_code or "")[:4] or None,
            "ser": (item.serial_no or req.chassis_no or "")[:20] or None,
            "sqty": item_qty,
            "upr": item_upr,
            "whs": (item.warehouse or req.warehouse or "MKS")[:5],
            "vat": "Y" if has_vat else "N",
            "vp": req.vat_pct if has_vat else 0.0,
            "vam": item_vat,
            "rno": rno_num,
            "inv": item_ref[:20],
        })

    # 3. Process SCRDA2 Invoice Allocations (or single ref_doc_no fallback)
    alloc_list: List[InvoiceAllocationRequest] = []
    if req.allocations and len(req.allocations) > 0:
        alloc_list = [a for a in req.allocations if a.invoice_no and float(a.adjust_amount or 0) > 0]
    elif primary_ref_inv:
        alloc_list = [
            InvoiceAllocationRequest(
                invoice_no=primary_ref_inv,
                invoice_code="175",
                invoice_date=date_num,
                before_balance=abs(total_net),
                adjust_amount=abs(total_net),
            )
        ]

    for a_idx, alloc in enumerate(alloc_list, start=1):
        adj_val = round(abs(float(alloc.adjust_amount or 0)), 2)
        inv_no_str = alloc.invoice_no.strip()
        try:
            db.execute(text("""
                INSERT INTO iszdta."BIKAM2" (
                    "CMPAM2", "BRNAM2", "YARAM2", "RDCAM2", "RDNAM2", "RSQAM2",
                    "CNOAM2", "RDTAM2", "IDTAM2", "DCDAM2", "DNOAM2", "SEQAM2",
                    "AMTAM2", "ACYAM2", "STSAM2", "ATPAM2", "DEPAM2", "SERAM2"
                ) VALUES (
                    :cmp, :brn, :yar, :rdc, :rdn, :seq,
                    :cno, :rdt, :idate, :dcd, :dno_num, :seq,
                    :amt, :amt, 'A', :atp, :dep, :note
                )
            """), {
                "cmp": cmp,
                "brn": brn,
                "yar": year_val,
                "rdc": (alloc.invoice_code or "175")[:3],
                "rdn": inv_no_str[:15],
                "seq": a_idx,
                "cno": cno,
                "rdt": alloc.invoice_date or date_num,
                "idate": date_num,
                "dcd": doc_code,
                "dno_num": doc_no_numeric,
                "amt": adj_val,
                "atp": "C" if is_credit_note else "D",
                "dep": dep,
                "note": (full_notes or primary_ref_inv)[:20],
            })
        except Exception as e_am2:
            print("Note: BIKAM2 insertion skipped:", e_am2)

        if is_credit_note:
            db.execute(text("""
                UPDATE iszdta."BIKAM1"
                SET "BALAM1" = GREATEST(0, COALESCE("BALAM1", 0) - :adj)
                WHERE TRIM("DNOAM1") = :ref_doc OR LPAD(TRIM("DNOAM1"), 6, '0') = LPAD(:ref_doc, 6, '0')
            """), {"adj": adj_val, "ref_doc": inv_no_str})
        else:
            db.execute(text("""
                UPDATE iszdta."BIKAM1"
                SET "BALAM1" = COALESCE("BALAM1", 0) + :adj
                WHERE TRIM("DNOAM1") = :ref_doc OR LPAD(TRIM("DNOAM1"), 6, '0') = LPAD(:ref_doc, 6, '0')
            """), {"adj": adj_val, "ref_doc": inv_no_str})

    # Update BIKNB1 monthly running number
    _update_nb1_number(db, cmp, brn, doc_code, year_val, col_name, doc_no_numeric)
    db.commit()

    return {
        "success": True,
        "message": f"บันทึก{'ใบลดหนี้' if is_credit_note else 'ใบเพิ่มหนี้'}เลขที่ {doc_no} สำเร็จเรียบร้อย",
        "doc_no": doc_no,
        "doc_code": doc_code,
        "total_amount": round(total_net, 2),
        "signed_amount": round(signed_amt, 2),
    }


# ─── 5.6 ARM150C: Cancel Debit / Credit Note ─────────────────────────────────
@router.post("/credit-notes/{doc_no}/cancel")
def cancel_credit_note(doc_no: str, req: OrderCancelRequest, db: Session = Depends(get_db)):
    """
    Cancel Credit / Debit Note (ARM150C) and restore referenced invoice balances in BIKAM1.
    """
    clean_dno = "".join(filter(str.isdigit, doc_no)) or "0"
    dno_numeric = int(clean_dno) if clean_dno.isdigit() else 0

    # Find any allocations in BIKAM2 to reverse
    allocs = db.execute(text("""
        SELECT "RDNAM2", "AMTAM2", "ATPAM2", "STSAM2"
        FROM iszdta."BIKAM2"
        WHERE (CAST("DNOAM2" AS TEXT) = :dno OR "DNOAM2" = :dno_num)
          AND COALESCE(TRIM("STSAM2"), 'A') NOT IN ('I', 'C')
    """), {"dno": doc_no.strip(), "dno_num": dno_numeric}).mappings().fetchall()

    for a in allocs:
        rdn = (a["RDNAM2"] or "").strip()
        amt = float(a["AMTAM2"] or 0.0)
        atp = (a["ATPAM2"] or "C").strip()
        if rdn and amt > 0:
            if atp == "C":
                db.execute(text("""
                    UPDATE iszdta."BIKAM1"
                    SET "BALAM1" = LEAST(COALESCE("AMTAM1", 999999999), COALESCE("BALAM1", 0) + :amt)
                    WHERE TRIM("DNOAM1") = :rdn
                """), {"amt": amt, "rdn": rdn})
            else:
                db.execute(text("""
                    UPDATE iszdta."BIKAM1"
                    SET "BALAM1" = GREATEST(0, COALESCE("BALAM1", 0) - :amt)
                    WHERE TRIM("DNOAM1") = :rdn
                """), {"amt": amt, "rdn": rdn})

    db.execute(text('UPDATE iszdta."BIKAM2" SET "STSAM2" = \'I\' WHERE CAST("DNOAM2" AS TEXT) = :dno OR "DNOAM2" = :dno_num'), {"dno": doc_no.strip(), "dno_num": dno_numeric})
    db.execute(text('UPDATE iszdta."BIKAM1" SET "STSAM1" = \'I\', "BALAM1" = 0 WHERE TRIM("DNOAM1") = :dno'), {"dno": doc_no.strip()})
    db.execute(text('UPDATE iszdta."BIKOM2" SET "STSOM2" = \'I\' WHERE "DNOOM2" = :dno_num'), {"dno_num": dno_numeric})
    db.execute(text('UPDATE iszdta."BIKST3" SET "STSST3" = \'I\' WHERE "DNOST3" = :dno_num'), {"dno_num": dno_numeric})
    db.commit()

    return {
        "success": True,
        "message": f"ยกเลิกใบลดหนี้/เพิ่มหนี้เลขที่ {doc_no} และคืนยอดคงเหลือใบกำกับภาษีเรียบร้อยแล้ว",
        "doc_no": doc_no,
    }




# ─── 6. BLR210C: Outstanding Sales Orders Report ─────────────────────────────
@router.get("/reports/outstanding-orders")
def get_outstanding_orders(
    search: Optional[str] = Query(None),
    sort_by: Optional[str] = Query("ORDER", description="ORDER, CUSTOMER, JOB"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Outstanding Customer Orders Report (BLR210C)
    """
    return list_sales_orders(
        search=search,
        status="ALL",
        outstanding_only=True,
        limit=limit,
        offset=offset,
        db=db
    )


# ─── 7. BLR220C: Delivery Status by Customer Orders ──────────────────────────
@router.get("/reports/delivery-by-order")
def get_delivery_by_order(
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Delivery Tracking by Customer Sales Order (BLR220C - BIKOM2 + BIKOM1)
    """
    conditions = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if search:
        s = f"%{search.strip()}%"
        conditions.append("""
            (CAST(m2."DNOOM2" AS TEXT) ILIKE :s 
             OR CAST(m2."RNOOM2" AS TEXT) ILIKE :s 
             OR m2."CNOOM2" ILIKE :s 
             OR c."TNMCM1" ILIKE :s
             OR s.tnm ILIKE :s)
        """)
        params["s"] = s

    where_clause = " AND ".join(conditions)

    sql_count = text(f"""
        SELECT COUNT(*)
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(m2."CNOOM2") = s.cno
        WHERE {where_clause}
    """)
    total = db.execute(sql_count, params).scalar() or 0

    sql = text(f"""
        SELECT 
            m2."DNOOM2" AS delivery_no,
            m2."IDTOM2" AS delivery_date,
            m2."RNOOM2" AS order_no,
            m2."RDTOM2" AS order_date,
            TRIM(m2."CNOOM2") AS customer_code,
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(m2."CNOOM2")) AS customer_name,
            TRIM(m2."PRDOM2") AS product_code,
            COALESCE(TRIM(p."TN1PM1"), TRIM(m2."PRDOM2")) AS product_name,
            COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
            COALESCE(m2."UP1OM2", 0) AS unit_price,
            (COALESCE(m2."SQ1OM2", 0) * COALESCE(m2."UP1OM2", 0)) AS total_amount,
            TRIM(m2."FWHOM2") AS warehouse,
            TRIM(m2."SPROM2") AS delivery_method
        FROM iszdta."BIKOM2" m2
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(m2."CNOOM2") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(m2."CNOOM2") = s.cno
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(m2."PRDOM2") = TRIM(p."ITNPM1")
        WHERE {where_clause}
        ORDER BY m2."IDTOM2" DESC, m2."DNOOM2" DESC
        LIMIT :limit OFFSET :offset
    """)

    rows = db.execute(sql, params).mappings().fetchall()
    items = []
    total_val = 0.0

    for r in rows:
        item = dict(r)
        item["delivery_date_formatted"] = format_as400_date(item["delivery_date"])
        item["order_date_formatted"] = format_as400_date(item["order_date"])
        item["shipped_qty"] = int(item["shipped_qty"])
        item["unit_price"] = float(item["unit_price"])
        item["total_amount"] = float(item["total_amount"])
        total_val += item["total_amount"]
        items.append(item)

    return {
        "total": total,
        "total_amount": round(total_val, 2),
        "items": items,
        "limit": limit,
        "offset": offset,
    }


# ─── 8. BLR260C: Profit & Loss by Job Report ─────────────────────────────────
@router.get("/reports/profit-loss-by-job")
def get_profit_loss_by_job(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    """
    Profit & Loss by Job Report (BLR260C)
    """
    sql = text("""
        SELECT 
            o."ORDOM1" AS job_no,
            o."ODTOM1" AS job_date,
            TRIM(o."CNOOM1") AS customer_code,
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(o."CNOOM1")) AS customer_name,
            COALESCE(SUM(ot."QO1OT1"), 0) AS order_qty,
            MAX(COALESCE(ot."UP1OT1", 0)) AS unit_price,
            COALESCE(SUM(ot."QO1OT1" * ot."UP1OT1"), 0) AS revenue_amount,
            COALESCE(SUM(ot."QO1OT1" * (ot."UP1OT1" * 0.78)), 0) AS estimated_cost,
            COALESCE(SUM(ot."QO1OT1" * (ot."UP1OT1" * 0.22)), 0) AS gross_profit,
            22.0 AS profit_margin_pct
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot ON o."ORDOM1" = ot."ORDOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(o."CNOOM1") = s.cno
        GROUP BY o."ORDOM1", o."ODTOM1", o."CNOOM1", c."TNMCM1", s.tnm
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC
        LIMIT :limit OFFSET :offset
    """)
    rows = db.execute(sql, {"limit": limit, "offset": offset}).mappings().fetchall()
    items = []
    total_rev = 0.0
    total_cost = 0.0
    total_prof = 0.0

    for r in rows:
        item = dict(r)
        item["job_date_formatted"] = format_as400_date(item["job_date"])
        item["order_qty"] = int(item.get("order_qty", 0))
        item["unit_price"] = float(item.get("unit_price", 0.0))
        item["revenue_amount"] = float(item["revenue_amount"])
        item["estimated_cost"] = float(item["estimated_cost"])
        item["gross_profit"] = float(item["gross_profit"])
        item["profit_margin_pct"] = float(item["profit_margin_pct"])
        total_rev += item["revenue_amount"]
        total_cost += item["estimated_cost"]
        total_prof += item["gross_profit"]
        items.append(item)

    return {
        "total": len(items),
        "total_revenue": round(total_rev, 2),
        "total_cost": round(total_cost, 2),
        "total_profit": round(total_prof, 2),
        "items": items,
    }


# ─── 9. ARP110C: Batch Post Sales Transactions to Sales Analysis ─────────────

@router.get("/arp110c/status")
def get_arp110c_status(
    company_code: str = Query("99"),
    branch_code: str = Query("00"),
    db: Session = Depends(get_db)
):
    """
    Get ARP110C status: counts of pending BIKST3 transactions and processed BIKSM1 master records
    """
    sql_pending = text("""
        SELECT 
            COUNT(*), 
            COALESCE(SUM(COALESCE("SQ1ST3", 1) * COALESCE("UP1ST3", 0)), 0)
        FROM iszdta."BIKST3"
        WHERE "CMPST3" = :cmp 
          AND ("CNVST3" IS NULL OR "CNVST3" != 'Y')
    """)
    p_cnt, p_amt = db.execute(sql_pending, {"cmp": company_code}).first() or (0, 0)

    sql_processed = text("""
        SELECT 
            COUNT(*),
            COALESCE(SUM(
                COALESCE("S01SM1", 0) + COALESCE("S02SM1", 0) + COALESCE("S03SM1", 0) + 
                COALESCE("S04SM1", 0) + COALESCE("S05SM1", 0) + COALESCE("S06SM1", 0) + 
                COALESCE("S07SM1", 0) + COALESCE("S08SM1", 0) + COALESCE("S09SM1", 0) + 
                COALESCE("S10SM1", 0) + COALESCE("S11SM1", 0) + COALESCE("S12SM1", 0)
            ), 0)
        FROM iszdta."BIKSM1"
        WHERE "CMPSM1" = :cmp
    """)
    try:
        proc_cnt, proc_amt = db.execute(sql_processed, {"cmp": company_code}).first() or (0, 0)
    except Exception:
        proc_cnt, proc_amt = 0, 0

    return {
        "pending_count": int(p_cnt),
        "pending_amount": float(p_amt),
        "processed_count": int(proc_cnt),
        "processed_amount": float(proc_amt),
        "last_processed_date": "26/01/26",
        "company_code": company_code,
        "company_name": "บ.ระยองอีซูซุเซลส์ จก.",
        "branch_code": branch_code,
        "branch_name": "สำนักงานใหญ่",
        "status_code": "READY" if p_cnt > 0 else "UP_TO_DATE",
        "status_text": "พร้อมประมวลผลนำส่งข้อมูล" if p_cnt > 0 else "ข้อมูลเป็นปัจจุบันแล้ว",
    }


@router.get("/arp110c/pending")
def get_arp110c_pending(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """
    Get pending sales transactions from BIKST3 ready for sales analysis posting
    """
    query_str = """
    SELECT 
        s."CMPST3" as company_code,
        s."BRNST3" as branch_code,
        s."YARST3" as fiscal_year,
        s."DNOST3" as doc_no,
        s."DCDST3" as doc_code,
        s."SEQST3" as seq_no,
        s."IDTST3" as doc_date_raw,
        s."CNOST3" as customer_code,
        COALESCE(TRIM(c."TNMCM1"), TRIM(s."CNOST3")) as customer_name,
        TRIM(s."PRDST3") as product_code,
        COALESCE(TRIM(p."TN1PM1"), TRIM(s."PRDST3")) as product_name,
        TRIM(s."SERST3") as chassis_no,
        COALESCE(s."SQ1ST3", 0) as qty,
        COALESCE(s."UP1ST3", 0) as unit_price,
        (COALESCE(s."SQ1ST3", 0) * COALESCE(s."UP1ST3", 0)) as total_amount,
        COALESCE(s."UC1ST3", 0) as unit_cost,
        (COALESCE(s."SQ1ST3", 0) * COALESCE(s."UC1ST3", 0)) as total_cost,
        COALESCE(s."CNVST3", 'P') as transfer_status
    FROM iszdta."BIKST3" s
    LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(s."CNOST3")
    LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(s."PRDST3")
    WHERE s."CMPST3" = :cmp
      AND (s."CNVST3" IS NULL OR s."CNVST3" != 'Y')
    """
    params = {"cmp": company_code}
    if branch_code and branch_code != "ALL":
        query_str += ' AND s."BRNST3" = :brn'
        params["brn"] = branch_code

    if search:
        query_str += """ AND (
            CAST(s."DNOST3" AS TEXT) LIKE :srch
            OR s."CNOST3" LIKE :srch
            OR c."TNMCM1" ILIKE :srch
            OR s."PRDST3" ILIKE :srch
            OR p."TN1PM1" ILIKE :srch
            OR s."SERST3" ILIKE :srch
        )"""
        params["srch"] = f"%{search.strip()}%"

    query_str += ' ORDER BY s."DNOST3" ASC, s."SEQST3" ASC'

    rows = db.execute(text(query_str), params).mappings().all()
    items = []
    tot_amt = 0
    for r in rows:
        d = dict(r)
        raw = d.get("doc_date_raw")
        if raw:
            raw_s = str(int(raw)).zfill(6)
            yy, mm, dd = raw_s[:2], raw_s[2:4], raw_s[4:6]
            d["doc_date_formatted"] = f"{dd}/{mm}/{yy}"
        else:
            d["doc_date_formatted"] = "-"
        d["doc_no"] = int(d["doc_no"])
        d["fiscal_year"] = int(d["fiscal_year"]) if d["fiscal_year"] is not None else 26
        d["qty"] = float(d["qty"])
        d["unit_price"] = float(d["unit_price"])
        d["total_amount"] = float(d["total_amount"])
        d["unit_cost"] = float(d["unit_cost"])
        d["total_cost"] = float(d["total_cost"])
        d["key"] = f"{d['company_code']}-{d['branch_code']}-{d['doc_no']}-{d['seq_no']}"
        tot_amt += d["total_amount"]
        items.append(d)

    return {
        "items": items,
        "total": len(items),
        "total_amount": round(tot_amt, 2)
    }


@router.get("/arp110c/processed")
def get_arp110c_processed(
    company_code: str = Query("99"),
    branch_code: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(50),
    offset: int = Query(0),
    db: Session = Depends(get_db)
):
    """
    Get processed sales analysis records from BIKSM1
    """
    query_str = """
    SELECT 
        m."CMPSM1" as company_code,
        m."BRNSM1" as branch_code,
        m."YARSM1" as fiscal_year,
        m."CRMSM1" as latest_month,
        TRIM(m."CNOSM1") as customer_code,
        COALESCE(TRIM(c."TNMCM1"), TRIM(m."CNOSM1")) as customer_name,
        TRIM(m."ITNSM1") as product_code,
        COALESCE(TRIM(p."TN1PM1"), TRIM(m."ITNSM1")) as product_name,
        TRIM(m."SERSM1") as chassis_no,
        COALESCE(
            COALESCE(m."Q01SM1", 0) + COALESCE(m."Q02SM1", 0) + COALESCE(m."Q03SM1", 0) + 
            COALESCE(m."Q04SM1", 0) + COALESCE(m."Q05SM1", 0) + COALESCE(m."Q06SM1", 0) + 
            COALESCE(m."Q07SM1", 0) + COALESCE(m."Q08SM1", 0) + COALESCE(m."Q09SM1", 0) + 
            COALESCE(m."Q10SM1", 0) + COALESCE(m."Q11SM1", 0) + COALESCE(m."Q12SM1", 0), 0
        ) as total_qty,
        COALESCE(
            COALESCE(m."S01SM1", 0) + COALESCE(m."S02SM1", 0) + COALESCE(m."S03SM1", 0) + 
            COALESCE(m."S04SM1", 0) + COALESCE(m."S05SM1", 0) + COALESCE(m."S06SM1", 0) + 
            COALESCE(m."S07SM1", 0) + COALESCE(m."S08SM1", 0) + COALESCE(m."S09SM1", 0) + 
            COALESCE(m."S10SM1", 0) + COALESCE(m."S11SM1", 0) + COALESCE(m."S12SM1", 0), 0
        ) as total_sales,
        COALESCE(
            COALESCE(m."T01SM1", 0) + COALESCE(m."T02SM1", 0) + COALESCE(m."T03SM1", 0) + 
            COALESCE(m."T04SM1", 0) + COALESCE(m."T05SM1", 0) + COALESCE(m."T06SM1", 0) + 
            COALESCE(m."T07SM1", 0) + COALESCE(m."T08SM1", 0) + COALESCE(m."T09SM1", 0) + 
            COALESCE(m."T10SM1", 0) + COALESCE(m."T11SM1", 0) + COALESCE(m."T12SM1", 0), 0
        ) as total_cost,
        m."STSSM1" as status
    FROM iszdta."BIKSM1" m
    LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(m."CNOSM1")
    LEFT JOIN iszdta."BIKPM1" p ON TRIM(p."ITNPM1") = TRIM(m."ITNSM1")
    WHERE m."CMPSM1" = :cmp
    """
    params = {"cmp": company_code}
    if branch_code and branch_code != "ALL":
        query_str += ' AND m."BRNSM1" = :brn'
        params["brn"] = branch_code

    if search:
        query_str += """ AND (
            m."CNOSM1" LIKE :srch
            OR c."TNMCM1" ILIKE :srch
            OR m."ITNSM1" ILIKE :srch
            OR p."TN1PM1" ILIKE :srch
            OR m."SERSM1" ILIKE :srch
        )"""
        params["srch"] = f"%{search.strip()}%"

    query_str += ' ORDER BY m."ITNSM1" ASC, m."CNOSM1" ASC'

    rows = db.execute(text(query_str), params).mappings().all()
    items = []
    tot_amt = 0
    for r in rows:
        d = dict(r)
        d["total_qty"] = float(d["total_qty"])
        d["total_sales"] = float(d["total_sales"])
        d["total_cost"] = float(d["total_cost"])
        d["gross_profit"] = round(d["total_sales"] - d["total_cost"], 2)
        tot_amt += d["total_sales"]
        items.append(d)

    return {
        "items": items[offset : offset + limit],
        "total": len(items),
        "total_amount": round(tot_amt, 2)
    }


@router.post("/process-sales-to-analysis")
@router.post("/arp110c/execute")
def execute_arp110c_batch(req: BatchProcessRequest, db: Session = Depends(get_db)):
    """
    Execute ARP110C: Post Sales Transactions from BIKST3 to Sales Analysis BIKSM1
    """
    company_code = req.company_code or "99"
    branch_code = req.branch_code or "00"

    # Select all pending records from BIKST3
    sql_st3 = text("""
        SELECT *
        FROM iszdta."BIKST3"
        WHERE "CMPST3" = :cmp
          AND ("CNVST3" IS NULL OR "CNVST3" != 'Y')
    """)
    pending_records = db.execute(sql_st3, {"cmp": company_code}).mappings().all()
    count = len(pending_records)
    total_sales = 0

    for rec in pending_records:
        yy = int(rec.get("YARST3") or 26)
        raw_date = str(int(rec.get("IDTST3") or 260101)).zfill(6)
        mm = int(raw_date[2:4])
        qty = float(rec.get("SQ1ST3") or 1)
        up = float(rec.get("UP1ST3") or 0)
        uc = float(rec.get("UC1ST3") or 0)
        sales = qty * up
        cost = qty * uc
        total_sales += sales

        q_col = f"Q{mm:02d}SM1"
        s_col = f"S{mm:02d}SM1"
        t_col = f"T{mm:02d}SM1"

        # Check if record exists in BIKSM1
        sql_check = text("""
            SELECT "CMPSM1" FROM iszdta."BIKSM1"
            WHERE "CMPSM1" = :cmp AND "BRNSM1" = :brn AND TRIM("CNOSM1") = :cno
              AND TRIM("ITNSM1") = :itn AND TRIM("SERSM1") = :ser AND "YARSM1" = :yy
        """)
        exists = db.execute(sql_check, {
            "cmp": rec["CMPST3"],
            "brn": rec["BRNST3"],
            "cno": (rec.get("CNOST3") or "").strip(),
            "itn": (rec.get("PRDST3") or "").strip(),
            "ser": (rec.get("SERST3") or "").strip(),
            "yy": yy,
        }).scalar()

        if exists:
            sql_upd = text(f"""
                UPDATE iszdta."BIKSM1"
                SET "{q_col}" = COALESCE("{q_col}", 0) + :qty,
                    "{s_col}" = COALESCE("{s_col}", 0) + :sales,
                    "{t_col}" = COALESCE("{t_col}", 0) + :cost,
                    "CRMSM1" = :mm
                WHERE "CMPSM1" = :cmp AND "BRNSM1" = :brn AND TRIM("CNOSM1") = :cno
                  AND TRIM("ITNSM1") = :itn AND TRIM("SERSM1") = :ser AND "YARSM1" = :yy
            """)
            db.execute(sql_upd, {
                "qty": qty, "sales": sales, "cost": cost, "mm": mm,
                "cmp": rec["CMPST3"], "brn": rec["BRNST3"],
                "cno": (rec.get("CNOST3") or "").strip(),
                "itn": (rec.get("PRDST3") or "").strip(),
                "ser": (rec.get("SERST3") or "").strip(),
                "yy": yy,
            })
        else:
            sql_ins = text(f"""
                INSERT INTO iszdta."BIKSM1" (
                    "CMPSM1", "BRNSM1", "CNOSM1", "ITNSM1", "SERSM1", "YARSM1", "CRMSM1",
                    "{q_col}", "{s_col}", "{t_col}", "STSSM1"
                ) VALUES (
                    :cmp, :brn, :cno, :itn, :ser, :yy, :mm,
                    :qty, :sales, :cost, 'A'
                )
            """)
            db.execute(sql_ins, {
                "cmp": rec["CMPST3"], "brn": rec["BRNST3"],
                "cno": (rec.get("CNOST3") or "").strip(),
                "itn": (rec.get("PRDST3") or "").strip(),
                "ser": (rec.get("SERST3") or "").strip(),
                "yy": yy, "mm": mm,
                "qty": qty, "sales": sales, "cost": cost,
            })

    # Mark records in BIKST3 as transferred ('Y')
    sql_mark = text("""
        UPDATE iszdta."BIKST3"
        SET "CNVST3" = 'Y'
        WHERE "CMPST3" = :cmp
          AND ("CNVST3" IS NULL OR "CNVST3" != 'Y')
    """)
    db.execute(sql_mark, {"cmp": company_code})
    db.commit()

    return {
        "success": True,
        "message": f"ประมวลผลนำส่งข้อมูลการขายเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (ARP110C) สำเร็จเรียบร้อย",
        "processed_records": count,
        "total_amount": round(total_sales, 2),
        "company_code": company_code,
        "branch_code": branch_code,
        "batch_status": "COMPLETED",
    }


@router.post("/arp110c/reset")
def reset_arp110c_batch(req: BatchProcessRequest, db: Session = Depends(get_db)):
    """
    Reset ARP110C: Reset CNVST3 to 'P' on BIKST3 and clear BIKSM1 (matching CLRPFM in CL)
    """
    company_code = req.company_code or "99"
    # Reset BIKST3
    db.execute(text('UPDATE iszdta."BIKST3" SET "CNVST3" = \'P\' WHERE "CMPST3" = :cmp'), {"cmp": company_code})
    # Clear BIKSM1
    db.execute(text('DELETE FROM iszdta."BIKSM1" WHERE "CMPSM1" = :cmp'), {"cmp": company_code})
    db.commit()

    return {
        "success": True,
        "message": "รีเซ็ตสถานะการโอนข้อมูลการขาย (BIKST3) และล้างแฟ้มวิเคราะห์ (BIKSM1) เรียบร้อยแล้ว",
        "company_code": company_code,
        "batch_status": "RESET_DONE"
    }



# ─── ARM140C / ARR140: Direct Non-SO Delivery & Tax Invoice Endpoints ────────
@router.get("/arm140/lookups/employees")
def api_arm140_employees(
    company_code: str = Query("99"), q: Optional[str] = Query(None), limit: int = Query(100), db: Session = Depends(get_db)
):
    return {"records": list_arm140_employees(db, company_code, q, limit)}


@router.get("/arm140/lookups/fixed-assets")
def api_arm140_fixed_assets(
    company_code: str = Query("99"), branch_code: str = Query("00"),
    q: Optional[str] = Query(None), limit: int = Query(100), db: Session = Depends(get_db),
):
    return {"records": list_arm140_fixed_assets(db, company_code, branch_code, q, limit)}


@router.get("/arm140/lookups/vehicle-requests")
def api_arm140_vehicle_requests(
    company_code: str = Query("99"), branch_code: str = Query("00"),
    q: Optional[str] = Query(None), limit: int = Query(80), db: Session = Depends(get_db),
):
    return {"records": list_arm140_vehicle_requests(db, company_code, branch_code, q, limit)}


@router.get("/arm140/lookups/product-stock")
def api_arm140_product_stock(
    company_code: str = Query("99"), warehouse: str = Query("SLS"),
    q: Optional[str] = Query(None), limit: int = Query(100), db: Session = Depends(get_db),
):
    return {"records": lookup_arm140_product_stock(db, company_code, warehouse, q, limit)}


@router.get("/arm140/invoices")
def api_arm140_list_invoices(
    company_code: Optional[str] = Query("99"),
    branch_code: Optional[str] = Query("00"),
    department_code: Optional[str] = Query(None),
    doc_type: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    payment_status: Optional[str] = Query(None),
    include_cancelled: bool = Query(True),
    q: Optional[str] = Query(None),
    limit: int = Query(500),
    db: Session = Depends(get_db),
):
    return list_arm140_invoices(
        db, company_code, branch_code, department_code, doc_type,
        date_from, date_to, payment_status, include_cancelled, q, limit,
    )


@router.get("/arm140/invoices/{doc_no}")
def api_arm140_get_invoice(doc_no: str, doc_type: Optional[str] = Query(None), db: Session = Depends(get_db)):
    return get_arm140_invoice_detail(db, doc_no, doc_type)


@router.post("/arm140/invoices")
def api_arm140_create_invoice(req: Arm140SaveRequest, db: Session = Depends(get_db)):
    return create_arm140_invoice(db, req)


@router.put("/arm140/invoices/{doc_no}")
def api_arm140_update_invoice(doc_no: str, req: Arm140SaveRequest, db: Session = Depends(get_db)):
    return update_arm140_invoice(db, doc_no, req)


@router.post("/arm140/invoices/{doc_no}/cancel")
def api_arm140_cancel_invoice(
    doc_no: str, req: Optional[Arm140CancelRequest] = None, doc_type: Optional[str] = Query(None), db: Session = Depends(get_db)
):
    return cancel_arm140_invoice(db, doc_no, doc_type)


@router.post("/arm140/invoices/{doc_no}/reprint")
def api_arm140_reprint_invoice(doc_no: str, db: Session = Depends(get_db)):
    return reprint_arm140_invoice(db, doc_no)


# ─── ARM150 / ARM151: Credit Note & Debit Note Endpoints ──────────────────────
@router.get("/arm150/options")
def api_arm150_options(company_code: str = Query("99"), branch_code: str = Query("00"), db: Session = Depends(get_db)):
    return get_arm150_options(db, company_code, branch_code)


@router.get("/arm150/next-doc-no")
def api_arm150_next_doc_no(
    company_code: str = Query("99"), branch_code: str = Query("00"), doc_date: str = Query(...), db: Session = Depends(get_db)
):
    return preview_arm150_next_doc_no(db, company_code, branch_code, doc_date)


@router.get("/arm150/lookups/parties")
def api_arm150_parties(
    company_code: str = Query("99"), customer_type: str = Query("2"),
    q: Optional[str] = Query(None), limit: int = Query(100), db: Session = Depends(get_db),
):
    return {"records": lookup_arm150_parties(db, company_code, customer_type, q, limit)}


@router.get("/arm150/lookups/products")
def api_arm150_products(
    company_code: str = Query("99"), warehouse_code: str = Query(""),
    q: Optional[str] = Query(None), search_by: str = Query("all"), limit: int = Query(100), db: Session = Depends(get_db),
):
    return {"records": lookup_arm150_products(db, company_code, warehouse_code, q, search_by, limit)}


@router.get("/arm150/lookups/chassis")
def api_arm150_chassis(
    company_code: str = Query("99"), branch_code: str = Query("00"),
    q: Optional[str] = Query(None), search_by: str = Query("all"), limit: int = Query(80), db: Session = Depends(get_db),
):
    return {"records": lookup_arm150_chassis(db, company_code, branch_code, q, search_by, limit)}


@router.get("/arm150/lookups/open-invoices")
def api_arm150_open_invoices(
    company_code: str = Query("99"), branch_code: str = Query("00"),
    customer_code: Optional[str] = Query(None), chassis_no: Optional[str] = Query(None),
    editing_doc_no: Optional[str] = Query(None), editing_doc_code: Optional[str] = Query(None),
    q: Optional[str] = Query(None), include_settled: bool = Query(False), limit: int = Query(100),
    db: Session = Depends(get_db),
):
    return {
        "records": lookup_arm150_open_invoices(
            db, company_code, branch_code, customer_code, chassis_no,
            editing_doc_no, editing_doc_code, q, include_settled, limit,
        )
    }


@router.get("/arm150/lookups/invoice-items")
def api_arm150_invoice_items(
    company_code: str = Query("99"), branch_code: str = Query("00"),
    invoice_doc_code: str = Query("112"), invoice_no: str = Query(...), db: Session = Depends(get_db),
):
    return get_arm150_reference_invoice_items(db, company_code, branch_code, invoice_doc_code, invoice_no)


@router.get("/arm150/documents")
def api_arm150_list_documents(
    company_code: Optional[str] = Query("99"), branch_code: Optional[str] = Query("00"),
    department_code: Optional[str] = Query(None), doc_code: Optional[str] = Query(None),
    doc_group: Optional[str] = Query(None), date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None), status_filter: Optional[str] = Query(None),
    q: Optional[str] = Query(None), limit: int = Query(500), db: Session = Depends(get_db),
):
    return list_arm150_documents(
        db, company_code, branch_code, department_code, doc_code, doc_group, date_from, date_to, status_filter, q, limit
    )


@router.get("/arm150/documents/{doc_no}")
def api_arm150_get_document(
    doc_no: str, company_code: str = Query("99"), branch_code: str = Query("00"),
    doc_code: Optional[str] = Query(None), year: Optional[int] = Query(None), db: Session = Depends(get_db),
):
    return get_arm150_document_detail(db, doc_no, company_code, branch_code, doc_code, year)


@router.post("/arm150/documents")
def api_arm150_create_document(req: Arm150SaveRequest, db: Session = Depends(get_db)):
    return create_arm150_document(db, req)


@router.put("/arm150/documents/{doc_no}")
def api_arm150_update_document(doc_no: str, req: Arm150SaveRequest, db: Session = Depends(get_db)):
    return update_arm150_document(db, doc_no, req)


@router.post("/arm150/documents/{doc_no}/cancel")
def api_arm150_cancel_document(
    doc_no: str, req: Optional[Arm150CancelRequest] = None,
    company_code: str = Query("99"), branch_code: str = Query("00"),
    doc_code: Optional[str] = Query(None), year: Optional[int] = Query(None), db: Session = Depends(get_db),
):
    return cancel_arm150_document(db, doc_no, req, company_code, branch_code, doc_code, year)


@router.post("/arm150/documents/{doc_no}/reprint")
def api_arm150_reprint_document(
    doc_no: str, company_code: str = Query("99"), branch_code: str = Query("00"),
    doc_code: Optional[str] = Query(None), year: Optional[int] = Query(None),
    mark_printed: bool = Query(True), db: Session = Depends(get_db),
):
    return reprint_arm150_document(db, doc_no, company_code, branch_code, doc_code, year, mark_printed)




