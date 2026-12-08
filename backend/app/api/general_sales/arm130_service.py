"""
ARM130C / ARR130 Service Engine — บันทึกและพิมพ์ใบส่งสินค้า/ใบกำกับภาษีอ้างใบคำสั่งซื้อ
Blueprint: IBM AS/400 ISZLIB/CUSSRC ARM130, ARM130S, ARR130, ARR130P, ARR130PB (81/81 Subroutines)
Database: PostgreSQL schema iszdta ONLY (READ-ONLY AS/400 Blueprint)
Document Code: '112' (ใบส่งสินค้า), GL Voucher Code: '406', Tax Register Code: '112' (VTYP='1') / '702' (VTYP='2')
"""
import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def _fmt_date(num_date: Optional[Any]) -> str:
    if not num_date or int(num_date) == 0:
        return ""
    s = str(int(num_date)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return str(num_date)


def _parse_strict_dmy_to_ymd(d_str: Optional[Any], label: str) -> int:
    if d_str is None or str(d_str).strip() == "":
        raise HTTPException(status_code=400, detail=f"กรุณาระบุ{label}ให้ถูกต้อง (วว/ดด/ปป)")
    if isinstance(d_str, (int, float, Decimal)) and int(d_str) > 0:
        return int(str(int(d_str)).zfill(6)[-6:])
    s = str(d_str).strip().replace("-", "/").replace(".", "/")
    parts = s.split("/")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise HTTPException(status_code=400, detail=f"รูปแบบ{label}ไม่ถูกต้อง กรุณาระบุเป็น วว/ดด/ปป")
    if len(parts[0]) == 4:
        yyyy, mm, dd = int(parts[0]), int(parts[1]), int(parts[2])
    else:
        dd, mm = int(parts[0]), int(parts[1])
        yr = int(parts[2])
        if len(parts[2]) == 2:
            yyyy = 2000 + yr
        elif yr >= 2400:
            yyyy = yr - 543
        else:
            yyyy = yr
    try:
        dt = datetime.date(yyyy, mm, dd)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"{label}ไม่มีอยู่จริงในปฏิทิน กรุณาตรวจสอบอีกครั้ง")
    return int(f"{str(dt.year)[-2:]}{dt.month:02d}{dt.day:02d}")


def _validate_gl_period(gl_period: Optional[str], idt_ymd: int) -> Tuple[int, int]:
    """AS/400 ARM130 RTN001 + CHK03 (L565-576, L1107-1110): PERD# (MM/YY) must match Invoice Date."""
    s_ymd = str(idt_ymd).zfill(6)
    idt_yy = int(s_ymd[0:2])
    idt_mm = int(s_ymd[2:4])
    if not gl_period or not str(gl_period).strip():
        return idt_mm, idt_yy
    raw = str(gl_period).strip().replace("-", "/")
    if "/" in raw:
        parts = raw.split("/")
        if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
            raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
        mm, yy = int(parts[0]), int(parts[1][-2:])
    elif raw.isdigit() and len(raw) == 4:
        mm, yy = int(raw[0:2]), int(raw[2:4])
    else:
        raise HTTPException(status_code=400, detail="รูปแบบงวดบัญชีไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป")
    if mm < 1 or mm > 12 or yy < 1:
        raise HTTPException(status_code=400, detail="งวดบัญชีต้องมีเดือนอยู่ระหว่าง 01 ถึง 12")
    if mm != idt_mm or yy != idt_yy:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ใบส่งสินค้าต้องอยู่ในงวดบัญชี {mm:02d}/{yy:02d} ที่ระบุไว้",
        )
    return mm, yy


def _split_acc7(acc_raw: Optional[str], default_acc: str = "810100 ") -> Tuple[str, str, str, str]:
    raw = (acc_raw or "").strip()
    if not raw:
        raw = default_acc
    padded = raw.ljust(7)[:7]
    return padded[0:1], padded[1:2], padded[2:4], padded[4:7]


def _resolve_account_name(db: Session, cmp: str, agp: str, asg: str, atp: str, arn: str) -> str:
    row = db.execute(
        text("""
            SELECT TRIM("TNMAC1")
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND "AGPAC1" = :agp AND "ASGAC1" = :asg
              AND "ATPAC1" = :atp AND TRIM("ARNAC1") = :arn
            LIMIT 1
        """),
        {"cmp": cmp, "agp": agp, "asg": asg, "atp": atp, "arn": arn.strip()},
    ).scalar()
    return row or ""


def _resolve_ar_account(db: Session, cmp: str, cno: str) -> Tuple[str, str, str, str, str]:
    """AS/400 ARM130 CHKAM (L3031-3052): Lookup AR Control Account in GSKCM2 by customer range."""
    row = db.execute(
        text("""
            SELECT "ACCCM2"
            FROM iszdta."GSKCM2"
            WHERE TRIM("CMPCM2") = :cmp
              AND TRIM("FCNCM2") <= :cno AND :cno <= TRIM("TCNCM2")
            ORDER BY "LVLCM2" ASC
            LIMIT 1
        """),
        {"cmp": cmp, "cno": cno},
    ).scalar()
    agp, asg, atp, arn = _split_acc7(row, "050100 ")
    return agp, asg, atp, arn, _resolve_account_name(db, cmp, agp, asg, atp, arn)


def _resolve_revenue_account(
    db: Session, cmp: str, cno: str, prd: str, vat_type: str = "1"
) -> Tuple[str, str, str, str, str]:
    """AS/400 ARM130 SCHACT (L6133-6173): Lookup Sales Revenue Account in GSKPM5 (ACCPM5/ACNPM5)."""
    acc_col = 'COALESCE(NULLIF(TRIM("ACNPM5"), \'\'), "ACCPM5")' if str(vat_type).strip() == "2" else '"ACCPM5"'
    row = db.execute(
        text(f"""
            SELECT {acc_col}
            FROM iszdta."GSKPM5"
            WHERE TRIM("CMPPM5") = :cmp
              AND COALESCE(TRIM("STSPM5"), 'A') != 'I'
              AND TRIM("FVNPM5") <= :cno AND :cno <= TRIM("TVNPM5")
              AND TRIM("FTNPM5") <= :prd AND :prd <= TRIM("TTNPM5")
            ORDER BY "LVLPM5" ASC
            LIMIT 1
        """),
        {"cmp": cmp, "cno": cno, "prd": prd},
    ).scalar()
    if not row:
        row = db.execute(
            text(f"""
                SELECT {acc_col}
                FROM iszdta."GSKPM5"
                WHERE TRIM("CMPPM5") = :cmp
                  AND COALESCE(TRIM("STSPM5"), 'A') != 'I'
                ORDER BY "LVLPM5" ASC
                LIMIT 1
            """),
            {"cmp": cmp},
        ).scalar()
    agp, asg, atp, arn = _split_acc7(row, "810100 ")
    return agp, asg, atp, arn, _resolve_account_name(db, cmp, agp, asg, atp, arn)


def _resolve_vat_account(db: Session, cmp: str, vat_type: str) -> Tuple[str, str, str, str, str]:
    """AS/400 ARM130 CHKAM (L3183-3198): Lookup Output VAT Account in BIKCDE ('AV' code '7' or '8')."""
    av_code = "8" if str(vat_type).strip() == "2" else "7"
    va1 = db.execute(
        text("""
            SELECT "VA1CDE"
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'AV' AND TRIM("CNOCDE") = :cno
            LIMIT 1
        """),
        {"cno": av_code},
    ).scalar()
    acc_str = str(int(va1)).zfill(6) if va1 and int(va1) > 0 else ("592000" if av_code == "8" else "542000")
    agp, asg, atp, arn = _split_acc7(acc_str, "542000 ")
    return agp, asg, atp, arn, _resolve_account_name(db, cmp, agp, asg, atp, arn)


def _sync_bikam3_minam3(
    db: Session,
    cno: str,
    cmp: str,
    dep: str,
    geo: Dict[str, str],
    crt: int,
    delta_minam3: float,
    is_cash: bool = False,
) -> None:
    """AS/400 ARM130 ADDAM3 + CHKAM (L2956-2963) + CHKORD (L834-842): Sync MINAM3/MCHAM3 + YSLAM3 in BIKAM3."""
    cno_clean = (cno or "").strip()[:7]
    acc_code = f"{(cmp or '99').strip()[:2]}{(dep or '62').strip()[:2]}"[:4]
    if not cno_clean or not acc_code:
        return
    exists = db.execute(
        text('SELECT 1 FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc LIMIT 1'),
        {"cno": cno_clean, "acc": acc_code},
    ).scalar()
    safe_crt = max(0, min(999, int(crt or 0)))
    delta = round(float(delta_minam3 or 0.0), 2)
    target_col = "MCHAM3" if is_cash else "MINAM3"
    if exists:
        db.execute(
            text(f"""
                UPDATE iszdta."BIKAM3"
                SET "STSAM3" = 'A',
                    "{target_col}" = ROUND(CAST(COALESCE("{target_col}", 0) + :delta AS NUMERIC), 2),
                    "YSLAM3" = GREATEST(0, ROUND(CAST(COALESCE("YSLAM3", 0) + :delta AS NUMERIC), 2))
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            """),
            {"delta": delta, "cno": cno_clean, "acc": acc_code},
        )
    else:
        base_am3 = db.execute(
            text('SELECT "CRTAM3", "CRLAM3" FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = \'0000\' LIMIT 1'),
            {"cno": cno_clean},
        ).mappings().first()
        base_crt = max(0, min(999, int(base_am3["CRTAM3"] or safe_crt))) if base_am3 else safe_crt
        base_crl = max(0, min(999999999, int(base_am3["CRLAM3"] or 0))) if base_am3 else 0
        pos_delta = max(0.0, delta)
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
                    0, :min_amt, 0, :mch_amt, 0, 0,
                    0, 0, 0, 0, 0, 0,
                    0, 0, 0, :ysl_amt, 0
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
                "dtl": (geo.get("dtl") or "")[:4],
                "crt": base_crt,
                "crl": base_crl,
                "min_amt": 0.0 if is_cash else pos_delta,
                "mch_amt": pos_delta if is_cash else 0.0,
                "ysl_amt": pos_delta,
            },
        )


def list_arm130_pending_orders(
    db: Session,
    customer_code: Optional[str],
    company_code: Optional[str],
    branch_code: Optional[str],
    include_unapproved: bool,
    limit: int,
) -> List[Dict[str, Any]]:
    """
    AS/400 ARM130 SF1DSP (L1992-2081):
    Reads approved SO lines from BIKOM1 with remaining backorder (BO1OM1 > 0 OR BO2OM1 > 0),
    PRCOM1 != 'P', STSOM1 != 'I', including dual-unit CVTPM1 and live stock in BIKIM1.
    """
    conditions = [
        'o."SEQOM1" > 0',
        '(COALESCE(o."BO1OM1", 0) > 0 OR COALESCE(o."BO2OM1", 0) > 0)',
        '(o."STSOM1" IS NULL OR TRIM(o."STSOM1") NOT IN (\'I\', \'C\'))',
        "COALESCE(TRIM(o.\"PRCOM1\"), '') != 'P'",
    ]
    if not include_unapproved:
        conditions.append('TRIM(o."APPOM1") = \'Y\'')

    params: Dict[str, Any] = {"limit": limit}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        conditions.append('TRIM(o."CMPOM1") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        conditions.append('TRIM(o."BRNOM1") = :brn')
        params["brn"] = branch_code.strip()
    if customer_code and customer_code.strip():
        clean_cno = customer_code.replace("-", "").strip()
        conditions.append('(TRIM(o."CNOOM1") = :cno OR REPLACE(TRIM(o."CNOOM1"), \'-\', \'\') = :cno_clean)')
        params["cno"] = customer_code.strip()
        params["cno_clean"] = clean_cno

    where_sql = " AND ".join(conditions)
    sql = text(f"""
        SELECT
            o."YAROM1" AS fiscal_year,
            COALESCE(NULLIF(TRIM(o."DCDOM1"), ''), '101') AS so_doc_code,
            o."ORDOM1" AS order_no,
            o."ODTOM1" AS order_date,
            o."ETDOM1" AS etd_date,
            o."ETAOM1" AS eta_date,
            TRIM(o."CMPOM1") AS company_code,
            TRIM(o."BRNOM1") AS branch_code,
            TRIM(o."CNOOM1") AS customer_code,
            COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), s.tnm, TRIM(o."CNOOM1")) AS customer_name,
            COALESCE(TRIM(c."ENMCM1"), '') AS customer_eng_name,
            COALESCE(TRIM(c."TA1CM1"), '') AS address1,
            COALESCE(TRIM(c."TA2CM1"), '') AS address2,
            TRIM(o."APPOM1") AS is_approved,
            COALESCE(o."CRTOM1", 30) AS credit_days,
            COALESCE(NULLIF(TRIM(o."PTYOM1"), ''), 'C') AS payment_type,
            COALESCE(NULLIF(TRIM(o."DEPOM1"), ''), '62') AS department_code,
            COALESCE(NULLIF(TRIM(o."SPROM1"), ''), 'L') AS delivery_method,
            COALESCE(NULLIF(TRIM(o."STOOM1"), ''), NULLIF(TRIM(c."SHPCM1"), ''), '01') AS ship_to_code,
            COALESCE(NULLIF(TRIM(o."SHPOM1"), ''), TRIM(o."CNOOM1")) AS ship_to_customer,
            COALESCE(NULLIF(TRIM(o."CYTOM1"), ''), 'BHT') AS currency_code,
            COALESCE(NULLIF(o."CYROM1", 0), 1.0) AS exchange_rate,
            COALESCE(NULLIF(TRIM(o."PSHOM1"), ''), NULLIF(TRIM(ot."PSHOT1"), ''), 'Y') AS vat_flag,
            COALESCE(o."SEQOM1", ot."SEQOT1", 1) AS seq_no,
            COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) AS product_code,
            COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) AS product_name,
            COALESCE(TRIM(p."UT1PM1"), 'ชิ้น') AS unit1_name,
            COALESCE(TRIM(p."UT2PM1"), '') AS unit2_name,
            COALESCE(p."CVTPM1", 0) AS conv_factor,
            COALESCE(TRIM(p."STKPM1"), 'N') AS stock_control,
            COALESCE(NULLIF(TRIM(o."COLOM1"), ''), TRIM(ot."COLOT1"), '') AS color_code,
            COALESCE(NULLIF(TRIM(o."SEROM1"), ''), TRIM(ot."SEROT1"), '') AS serial_no,
            COALESCE(NULLIF(TRIM(o."STYOM1"), ''), NULLIF(TRIM(ot."STYOT1"), ''), TRIM(sty."SNOSTY"), '') AS engine_no,
            COALESCE(TRIM(sty."TATSTY"), '') AS model_desc,
            COALESCE(o."QO1OM1", ot."QO1OT1", 0) AS order_qty,
            COALESCE(o."QO2OM1", ot."QO2OT1", 0) AS order_qty2,
            COALESCE(o."BO1OM1", 0) AS balance_qty,
            COALESCE(o."BO2OM1", 0) AS balance_qty2,
            COALESCE(NULLIF(o."UP1OM1", 0), ot."UP1OT1", 0) AS unit_price,
            COALESCE(NULLIF(o."UP2OM1", 0), ot."UP2OT1", 0) AS unit_price2,
            COALESCE(o."PDCOM1", ot."PDCOT1", 0) AS discount_pct,
            COALESCE(NULLIF(TRIM(o."WHSOM1"), ''), NULLIF(TRIM(ot."WHSOT1"), ''), NULLIF(TRIM(p."WHSPM1"), ''), 'MKS') AS warehouse,
            COALESCE(NULLIF(TRIM(o."RE1OM1"), ''), TRIM(ot."RE1OT1"), '') AS remark1,
            COALESCE(NULLIF(TRIM(o."RE2OM1"), ''), TRIM(ot."RE2OT1"), '') AS remark2,
            COALESCE(NULLIF(TRIM(o."RE3OM1"), ''), TRIM(ot."RE3OT1"), '') AS remark3,
            COALESCE(im1.qt1, 0) AS stock_qty1,
            COALESCE(im1.qt2, 0) AS stock_qty2,
            COALESCE(im1.cnt, 0) AS stock_cnt
        FROM iszdta."BIKOM1" o
        LEFT JOIN iszdta."BIKOT1" ot
            ON o."YAROM1" = ot."YAROT1" AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
           AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1") AND o."ORDOM1" = ot."ORDOT1" AND o."SEQOM1" = ot."SEQOT1"
        LEFT JOIN iszdta."BIKCM1" c ON TRIM(o."CNOOM1") = TRIM(c."CNOCM1")
        LEFT JOIN (
            SELECT DISTINCT ON (TRIM("CNOSV1")) TRIM("CNOSV1") AS cno, TRIM("TNMSV1") AS tnm
            FROM iszdta."BIKSV1"
            WHERE "TNMSV1" IS NOT NULL AND TRIM("TNMSV1") != ''
        ) s ON TRIM(o."CNOOM1") = s.cno
        LEFT JOIN iszdta."BIKPM1" p ON COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1")) = TRIM(p."ITNPM1")
        LEFT JOIN iszdta."BIKSTY" sty ON TRIM(o."SEROM1") != '' AND TRIM(o."SEROM1") = TRIM(sty."SERSTY")
        LEFT JOIN LATERAL (
            SELECT COALESCE(SUM("QT1IM1"), 0) AS qt1, COALESCE(SUM("QT2IM1"), 0) AS qt2, COUNT(*) AS cnt
            FROM iszdta."BIKIM1" i
            WHERE TRIM(COALESCE(i."CMPIM1", '')) = TRIM(COALESCE(o."CMPOM1", ''))
              AND TRIM(COALESCE(i."ITNIM1", '')) = COALESCE(NULLIF(TRIM(o."PRDOM1"), ''), TRIM(ot."PRDOT1"))
              AND TRIM(COALESCE(i."WHSIM1", '')) = COALESCE(NULLIF(TRIM(o."WHSOM1"), ''), NULLIF(TRIM(ot."WHSOT1"), ''), NULLIF(TRIM(p."WHSPM1"), ''), 'MKS')
              AND (COALESCE(NULLIF(TRIM(o."COLOM1"), ''), TRIM(ot."COLOT1"), '') = ''
                   OR TRIM(COALESCE(i."COLIM1", '')) = COALESCE(NULLIF(TRIM(o."COLOM1"), ''), TRIM(ot."COLOT1"), '')
                   OR TRIM(COALESCE(i."COLIM1", '')) = '')
              AND (COALESCE(NULLIF(TRIM(o."SEROM1"), ''), TRIM(ot."SEROT1"), '') = ''
                   OR TRIM(COALESCE(i."SERIM1", '')) = COALESCE(NULLIF(TRIM(o."SEROM1"), ''), TRIM(ot."SEROT1"), '')
                   OR TRIM(COALESCE(i."SERIM1", '')) = '')
        ) im1 ON true
        WHERE {where_sql}
        ORDER BY o."ODTOM1" DESC, o."ORDOM1" DESC, o."SEQOM1" ASC
        LIMIT :limit
    """)
    rows = db.execute(sql, params).mappings().fetchall()
    orders_map: Dict[Tuple[int, int], Dict[str, Any]] = {}
    for r in rows:
        yar = int(r["fiscal_year"] or 26)
        ord_no = int(r["order_no"])
        key = (yar, ord_no)
        if key not in orders_map:
            orders_map[key] = {
                "fiscal_year": yar,
                "so_doc_code": r["so_doc_code"] or "101",
                "order_no": ord_no,
                "order_date": r["order_date"],
                "order_date_formatted": _fmt_date(r["order_date"]),
                "etd_date_formatted": _fmt_date(r.get("etd_date") or r["order_date"]),
                "eta_date_formatted": _fmt_date(r.get("eta_date") or r["order_date"]),
                "company_code": r["company_code"] or "99",
                "branch_code": r["branch_code"] or "00",
                "customer_code": r["customer_code"],
                "customer_name": r["customer_name"],
                "customer_eng_name": r["customer_eng_name"] or "",
                "address1": r["address1"] or "",
                "address2": r["address2"] or "",
                "credit_days": int(r["credit_days"] or 30),
                "payment_type": r["payment_type"] or "C",
                "department_code": r["department_code"] or "62",
                "delivery_method": r["delivery_method"] or "L",
                "ship_to_code": r["ship_to_code"] or "01",
                "ship_to_customer": r["ship_to_customer"] or r["customer_code"],
                "currency_code": r["currency_code"] or "BHT",
                "exchange_rate": float(r["exchange_rate"] or 1.0),
                "vat_flag": r["vat_flag"] or "Y",
                "warehouse": r["warehouse"] or "MKS",
                "remark1": r["remark1"] or "",
                "remark2": r["remark2"] or "",
                "remark3": r["remark3"] or "",
                "note": r["remark1"] or "",
                "is_approved": r["is_approved"] == "Y",
                "items": [],
            }
        bal1 = float(r["balance_qty"] or 0)
        bal2 = float(r["balance_qty2"] or 0)
        up1 = float(r["unit_price"] or 0)
        up2 = float(r["unit_price2"] or 0)
        disc = float(r["discount_pct"] or 0)
        line_amt = round((bal1 * up1 + bal2 * up2) * (1.0 - disc / 100.0), 2)
        prd_c = (r["product_code"] or "").strip()
        stk_ctrl = "N" if prd_c == "KB-500" else (r["stock_control"] or "N")
        found_im = int(r["stock_cnt"] or 0) > 0
        qt1_im = float(r["stock_qty1"] or 0) if found_im else 0.0
        qt2_im = float(r["stock_qty2"] or 0) if found_im else 0.0
        cvt_im = max(1, int(r["conv_factor"] or 0))
        if stk_ctrl == "N" or (bal1 == 0 and bal2 == 0):
            is_shortage = False
        elif not found_im:
            is_shortage = True
        else:
            is_shortage = ((bal1 * cvt_im) + bal2) > ((qt1_im * cvt_im) + qt2_im)
        orders_map[key]["items"].append({
            "fiscal_year": yar,
            "so_doc_code": r["so_doc_code"] or "101",
            "order_no": ord_no,
            "order_date": r["order_date"],
            "order_date_formatted": _fmt_date(r["order_date"]),
            "seq_no": int(r["seq_no"] or 1),
            "product_code": prd_c,
            "product_name": r["product_name"] or "",
            "unit1_name": r["unit1_name"] or "ชิ้น",
            "unit2_name": r["unit2_name"] or "",
            "conv_factor": int(r["conv_factor"] or 0),
            "stock_control": stk_ctrl,
            "stock_qty1": qt1_im,
            "stock_qty2": qt2_im,
            "is_stock_shortage": is_shortage,
            "color_code": r["color_code"] or "",
            "serial_no": r["serial_no"] or "",
            "engine_no": r["engine_no"] or "",
            "model_desc": r["model_desc"] or "",
            "order_qty": float(r["order_qty"] or 0),
            "order_qty2": float(r["order_qty2"] or 0),
            "balance_qty": bal1,
            "balance_qty2": bal2,
            "unit_price": up1,
            "unit_price2": up2,
            "discount_pct": disc,
            "warehouse": r["warehouse"] or "MKS",
            "line_remark1": r["remark1"] or "",
            "line_remark2": r["remark2"] or "",
            "note": r["remark1"] or "",
            "amount": line_amt,
        })
    return list(orders_map.values())


def _check_arm130_editable(db: Session, doc_no_numeric: int, doc_no_str: str) -> Tuple[bool, str]:
    """AS/400 ARM130 CHKORD + AR/VAT/GL lock checks."""
    dno_pad = str(doc_no_numeric).zfill(6)
    am1 = db.execute(
        text("""
            SELECT "STSAM1", "AMTAM1", "BALAM1", "DNOAM1"
            FROM iszdta."BIKAM1"
            WHERE TRIM("DCDAM1") = '112'
              AND (TRIM("DNOAM1") = :dno OR LPAD(TRIM("DNOAM1"), 6, '0') = :dno_pad OR "ORDAM1" = :dno_num)
            LIMIT 1
        """),
        {"dno": doc_no_str, "dno_pad": dno_pad, "dno_num": doc_no_numeric},
    ).mappings().first()
    if am1:
        if (am1["STSAM1"] or "A").strip() in ("I", "C"):
            return False, f"เอกสารเลขที่ {dno_pad} ถูกยกเลิกไปแล้ว"
        amt = float(am1["AMTAM1"] or 0.0)
        bal = float(am1["BALAM1"] or 0.0)
        if abs(amt - bal) >= 0.01:
            return False, f"เอกสารเลขที่ {dno_pad} มีการรับชำระเงินหรือตัดยอดลูกหนี้ไปแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    settled_cnt = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKAM2"
            WHERE (TRIM("RDNAM2") = :dno OR LPAD(TRIM("RDNAM2"), 6, '0') = :dno_pad)
              AND COALESCE(TRIM("STSAM2"), 'A') != 'I'
        """),
        {"dno": doc_no_str, "dno_pad": dno_pad},
    ).scalar() or 0
    if settled_cnt > 0:
        return False, f"เอกสารเลขที่ {dno_pad} มีรายการตัดรับชำระในระบบลูกหนี้แล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    sv1_locked = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKSV1"
            WHERE TRIM("RNOSV1") IN (:rno, :dno_pad)
              AND TRIM(COALESCE("RCDSV1", '112')) IN ('112', '702')
              AND COALESCE(TRIM("STSSV1"), 'A') != 'I'
              AND TRIM(COALESCE("VUPSV1", 'N')) = 'Y'
        """),
        {"rno": f"406/{dno_pad}", "dno_pad": dno_pad},
    ).scalar() or 0
    if sv1_locked > 0:
        return False, f"เอกสารเลขที่ {dno_pad} ยื่นภาษีขายประจำงวดไปแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    gl_locked = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."GSKGT1"
            WHERE TRIM("DCDGT1") = '406' AND "DNOGT1" = :dno_num
              AND TRIM(COALESCE("RCDGT1", '112')) IN ('112', '702')
              AND COALESCE(TRIM("STSGT1"), 'A') != 'I'
              AND TRIM(COALESCE("LNKGT1", 'N')) = 'Y'
        """),
        {"dno_num": doc_no_numeric},
    ).scalar() or 0
    if gl_locked > 0:
        return False, f"เอกสารเลขที่ {dno_pad} โอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้"

    st3_converted = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKST3"
            WHERE TRIM("DCDST3") = '112' AND "DNOST3" = :dno_num
              AND COALESCE(TRIM("STSST3"), 'A') != 'I'
              AND UPPER(COALESCE(TRIM("CNVST3"), '')) IN ('P', 'Y')
        """),
        {"dno_num": doc_no_numeric},
    ).scalar() or 0
    if st3_converted > 0:
        return False, f"เอกสารเลขที่ {dno_pad} โอนเข้าแฟ้มวิเคราะห์ขายแล้ว ไม่สามารถแก้ไขหรือยกเลิกได้ (กรุณาล้างผลการประมวลผลวิเคราะห์ขายก่อน)"

    return True, ""


def _write_arm130_records(
    db: Session,
    req: Any,
    doc_no_numeric: int,
    idt_ymd: int,
    gl_mm: int,
    gl_yy: int,
    customer_geo: Dict[str, str],
) -> Dict[str, Any]:
    """
    Core AS/400 ARM130 transaction writer (UPDSF1 + UPDSF2 + CHKAM + UPDGT1 + UPDGT2 + ADDAM3).
    Used for both Create and Update (after reversing previous lines).
    """
    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dep = (req.department_code or "62").strip()[:2]
    cno = customer_geo["cno"]
    dno_pad = str(doc_no_numeric).zfill(6)

    # Validate Department in BIKCDE ('DP') — CHK03 L1116-1125
    dep_name = db.execute(
        text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DP\' AND TRIM("CNOCDE") = :dep LIMIT 1'),
        {"dep": dep},
    ).scalar()
    if not dep_name:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {dep} ในระบบ")

    # Validate Currency in BIKCDE ('CU') — CHK04 L1538-1550
    cyt = (req.currency_code or "BHT").strip().upper()[:3] or "BHT"
    cu_row = db.execute(
        text('SELECT "VA2CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CU\' AND TRIM("CNOCDE") = :cyt LIMIT 1'),
        {"cyt": cyt},
    ).mappings().first()
    if not cu_row and cyt != "THB":
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสกุลเงิน {cyt} ในระบบ")
    if cyt == "THB":
        cyt = "BHT"
    cyr = round(float(req.exchange_rate or (cu_row["VA2CDE"] if cu_row and float(cu_row["VA2CDE"] or 0) > 0 else 1.0)), 4)
    if cyr <= 0:
        cyr = 1.0

    # Ship Date (SDT#4) — CHK04 L1598-1608
    sdt_ymd = _parse_strict_dmy_to_ymd(req.ship_date or _fmt_date(idt_ymd), "วันที่จัดส่งสินค้า")

    # Ship To Customer (SHP#4) — CHK04 L1560-1570 (ตรวจทั้ง BIKCM1 และ BIKMAS)
    shp_cno = (getattr(req, "ship_to_customer", None) or req.ref_customer_code or cno).replace("-", "").strip()[:7] or cno
    if shp_cno != cno:
        from app.api.shared.customer_master import resolve_master_customer
        if not resolve_master_customer(db, shp_cno):
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสลูกค้าสถานที่จัดส่ง {shp_cno} ในระบบ")

    sfr_code = (getattr(req, "ship_from", None) or "").strip()[:7]
    sto_code = (getattr(req, "ship_to", None) or req.route_code or "").strip()[:7]
    spr_code = (req.delivery_method or "L").strip().upper()[:1]
    if spr_code not in ("L", "S", "A", "P", "T"):
        spr_code = "L"

    crt_days = max(0, min(999, int(req.credit_days if req.credit_days is not None else 30)))
    try:
        inv_dt = datetime.datetime.strptime(str(idt_ymd).zfill(6), "%y%m%d")
        due_dt = inv_dt + datetime.timedelta(days=crt_days)
        due_ymd = int(due_dt.strftime("%y%m%d"))
    except Exception:
        due_ymd = idt_ymd

    ref_inv_no = (getattr(req, "ref_inv_no", None) or dno_pad).strip()[:15]
    ref_inv_date_raw = getattr(req, "ref_inv_date", None)
    rfd_ymd = _parse_strict_dmy_to_ymd(ref_inv_date_raw, "วันที่เอกสารอ้างอิง") if ref_inv_date_raw and str(ref_inv_date_raw).strip() else idt_ymd
    rfa_amt = round(min(9999999.99, max(0.0, float(getattr(req, "ref_inv_amount", None) or 0.0))), 2)
    iqt_val = max(0, min(9999999, int(getattr(req, "installment_no", None) or 0)))
    iqn_val = (getattr(req, "installment_total", None) or "").strip()[:7]
    cdt_val = (getattr(req, "condition_text", None) or "").strip()[:30]

    vat_flag = "Y" if (req.vat_status or "Y").strip().upper() == "Y" and (req.vat_included or "E") != "N" else "N"
    vat_type = (req.vat_type or "1").strip()[:1]
    if vat_type not in ("1", "2"):
        vat_type = "1"

    # Lookup standard VAT rate from BIKCDE ('VA' code '5' or '1') — CHKOM L1928-1933
    va_rate_db = db.execute(
        text('SELECT "VA2CDE" FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'VA\' AND TRIM("CNOCDE") IN (\'5\', \'1\') AND "VA2CDE" > 0 ORDER BY "CNOCDE" DESC LIMIT 1')
    ).scalar()
    vat_rate = float(va_rate_db) if va_rate_db and float(va_rate_db) > 0 else float(req.vat_pct or 7.0)
    vpc_int = int(round(vat_rate)) if vat_flag == "Y" else 0

    shipping_marks: List[str] = list(getattr(req, "shipping_marks", None) or [])
    while len(shipping_marks) < 11:
        shipping_marks.append("")

    # Process & validate each line item (CHK06 + UPDSF1)
    tot_fc = 0.0
    tot_thb = 0.0
    first_so_no = 0
    first_so_seq = 1
    first_so_date = idt_ymd
    first_so_dcd = "101"
    first_serial = (req.chassis_no or "").strip()[:20]
    first_prd = ""
    nar_text = ""

    processed_lines: List[Dict[str, Any]] = []
    for idx, it in enumerate(req.items, start=1):
        prd = (it.product_code or "").strip()[:20]
        if not prd:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุรหัสสินค้า")
        ord_ref = int(it.order_no or req.order_no or 0)
        seq_ref = int(it.seq_no or idx)
        if ord_ref <= 0:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาเลือกอ้างอิงจากใบคำสั่งซื้อลูกค้าที่อนุมัติแล้ว")

        # Lookup product master BIKPM1
        pm_row = db.execute(
            text("""
                SELECT TRIM("ITNPM1") AS itn, COALESCE("CVTPM1", 0) AS cvt,
                       TRIM(COALESCE("STKPM1", 'N')) AS stk,
                       COALESCE("UC1PM1", 0) AS uc1, COALESCE("UC2PM1", 0) AS uc2,
                       TRIM(COALESCE("TN1PM1", '')) AS tnm
                FROM iszdta."BIKPM1"
                WHERE TRIM("ITNPM1") = :prd
                LIMIT 1
            """),
            {"prd": prd},
        ).mappings().first()
        wcvt = int(pm_row["cvt"] or 0) if pm_row else 0
        eff_cvt = wcvt if wcvt > 1 else 1
        stk_flag = (pm_row["stk"] or "N") if pm_row else "N"
        uc1_val = float(pm_row["uc1"] or 0.0) if pm_row else 0.0
        uc2_val = float(pm_row["uc2"] or 0.0) if pm_row else 0.0

        # Lock & check BIKOM1 backorder line
        om1_row = db.execute(
            text("""
                SELECT "YAROM1", "CMPOM1", "BRNOM1", "DCDOM1", "ORDOM1", "SEQOM1",
                       "ODTOM1", "APPOM1", "STSOM1", "BO1OM1", "BO2OM1", "QO1OM1", "QO2OM1",
                       "UP1OM1", "UP2OM1", "PDCOM1", "SEROM1", "COLOM1", "WHSOM1", "RE1OM1", "RE2OM1"
                FROM iszdta."BIKOM1"
                WHERE "ORDOM1" = :ord AND "SEQOM1" = :seq
                  AND TRIM(COALESCE("CMPOM1", :cmp)) = :cmp
                ORDER BY "YAROM1" DESC
                LIMIT 1
                FOR UPDATE
            """),
            {"ord": ord_ref, "seq": seq_ref, "cmp": cmp},
        ).mappings().first()
        if not om1_row:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ไม่พบใบสั่งขายเลขที่ {ord_ref} ลำดับ {seq_ref} ในระบบ")
        if (om1_row["STSOM1"] or "A").strip() in ("I", "C"):
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ใบสั่งขายเลขที่ {ord_ref} ถูกยกเลิกแล้ว")
        if (om1_row["APPOM1"] or "").strip() != "Y":
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ใบสั่งขายเลขที่ {ord_ref} ยังไม่ได้รับการอนุมัติ ไม่สามารถตัดส่งสินค้าได้")

        bo1_avail = int(round(float(om1_row["BO1OM1"] or 0)))
        bo2_avail = int(round(float(om1_row["BO2OM1"] or 0)))
        avail_base = bo1_avail * eff_cvt + bo2_avail if wcvt > 1 else bo1_avail

        sq1 = int(round(float(it.shipped_qty or 0)))
        sq2 = int(round(float(it.shipped_qty2 or 0)))
        if sq1 < 0 or sq2 < 0:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: จำนวนส่งสินค้าต้องไม่ติดลบ")
        if wcvt > 1:
            ship_base = sq1 * wcvt + sq2
            if ship_base <= 0:
                raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุจำนวนส่งสินค้ามากกว่า 0")
            if ship_base > avail_base:
                raise HTTPException(
                    status_code=400,
                    detail=f"รายการที่ {idx} ({prd}): จำนวนตัดส่งเกินกว่ายอดค้างส่งในใบสั่งขาย #{ord_ref} (ค้างส่ง {bo1_avail} / {bo2_avail})",
                )
            sq1 = ship_base // wcvt
            sq2 = ship_base % wcvt
            rem_base = avail_base - ship_base
            new_bo1 = rem_base // wcvt
            new_bo2 = rem_base % wcvt
        else:
            if sq1 <= 0 and sq2 <= 0:
                raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: กรุณาระบุจำนวนส่งสินค้ามากกว่า 0")
            if sq1 > bo1_avail or sq2 > bo2_avail:
                raise HTTPException(
                    status_code=400,
                    detail=f"รายการที่ {idx} ({prd}): จำนวนตัดส่ง ({sq1}) เกินกว่ายอดค้างส่งในใบสั่งขาย #{ord_ref} (ค้างส่ง {bo1_avail})",
                )
            new_bo1 = bo1_avail - sq1
            new_bo2 = max(0, bo2_avail - sq2)

        whs = ((om1_row["WHSOM1"] or "").strip() or (it.warehouse or "").strip() or (req.warehouse or "").strip() or "MKS")[:3]
        wh_ok = db.execute(
            text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM("CNOCDE") = :wh'),
            {"wh": whs},
        ).scalar() or 0
        if wh_ok == 0:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: ไม่พบรหัสคลังสินค้า {whs} ในระบบ")

        col_val = (it.color_code or om1_row["COLOM1"] or "").strip()[:4]
        ser_val = (it.serial_no or om1_row["SEROM1"] or req.chassis_no or "").strip()[:20]

        # Check & deduct stock in BIKIM1 (CHK06 L2241-2256 & UPDSF1 L2465-2485)
        im1_row = db.execute(
            text("""
                SELECT "ITNIM1", "COLIM1", "SERIM1", "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
                FROM iszdta."BIKIM1"
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                  AND TRIM(COALESCE("COLIM1", '')) = :col
                  AND TRIM(COALESCE("SERIM1", '')) = :ser
                  AND TRIM("WHSIM1") = :whs
                LIMIT 1
                FOR UPDATE
            """),
            {"cmp": cmp, "prd": prd, "col": col_val, "ser": ser_val, "whs": whs},
        ).mappings().first()
        if not im1_row and ser_val:
            im1_row = db.execute(
                text("""
                    SELECT "ITNIM1", "COLIM1", "SERIM1", "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
                    FROM iszdta."BIKIM1"
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                      AND TRIM(COALESCE("COLIM1", '')) = :col
                      AND TRIM(COALESCE("SERIM1", '')) = ''
                      AND TRIM("WHSIM1") = :whs
                    LIMIT 1
                    FOR UPDATE
                """),
                {"cmp": cmp, "prd": prd, "col": col_val, "whs": whs},
            ).mappings().first()

        if stk_flag == "Y":
            if not im1_row:
                raise HTTPException(
                    status_code=400,
                    detail=f"รายการที่ {idx}: ไม่พบยอดสต็อกของสินค้า {prd} ในคลัง {whs} ไม่สามารถตัดจ่ายได้",
                )
            im_q1 = float(im1_row["QT1IM1"] or 0)
            im_q2 = float(im1_row["QT2IM1"] or 0)
            im_base = im_q1 * eff_cvt + im_q2 if wcvt > 1 else im_q1
            req_base = sq1 * eff_cvt + sq2 if wcvt > 1 else sq1
            if req_base > im_base:
                raise HTTPException(
                    status_code=400,
                    detail=f"รายการที่ {idx}: สต็อกสินค้า {prd} ในคลัง {whs} มีไม่เพียงพอ (คงเหลือ {im_q1:g} ต้องการตัด {sq1:g})",
                )

        if im1_row:
            im_q1 = int(round(float(im1_row["QT1IM1"] or 0)))
            im_q2 = int(round(float(im1_row["QT2IM1"] or 0)))
            im_c1 = float(im1_row["CT1IM1"] or 0)
            im_c2 = float(im1_row["CT2IM1"] or 0)
            im_base = im_q1 * eff_cvt + im_q2 if wcvt > 1 else im_q1
            req_base = sq1 * eff_cvt + sq2 if wcvt > 1 else sq1
            rem_base = max(0, im_base - req_base)
            new_im_q1, new_im_q2 = (rem_base // wcvt, rem_base % wcvt) if wcvt > 1 else (max(0, im_q1 - sq1), max(0, im_q2 - sq2))
            if im_base > 0 and (im_c1 + im_c2) > 0:
                uc2_calc = round((im_c1 + im_c2) / im_base, 3)
                uc2_val = uc2_calc if wcvt > 1 else 0.0
                uc1_val = round(uc2_calc * eff_cvt, 2) if wcvt > 1 else round(im_c1 / im_q1, 2)
            cost_deduct1 = round(im_c1 if rem_base == 0 and new_im_q2 == 0 else sq1 * uc1_val, 2)
            cost_deduct2 = round(im_c2 if rem_base == 0 and new_im_q2 == 0 else sq2 * uc2_val, 2)
            db.execute(
                text("""
                    UPDATE iszdta."BIKIM1"
                    SET "QT1IM1" = :nq1, "QT2IM1" = :nq2,
                        "CT1IM1" = CASE WHEN :zero_all = 1 THEN 0 ELSE GREATEST(0, COALESCE("CT1IM1", 0) - :ct1) END,
                        "CT2IM1" = CASE WHEN :zero_all = 1 THEN 0 ELSE GREATEST(0, COALESCE("CT2IM1", 0) - :ct2) END
                    WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
                      AND TRIM(COALESCE("COLIM1", '')) = :col
                      AND TRIM(COALESCE("SERIM1", '')) = :ser_match AND TRIM("WHSIM1") = :whs
                """),
                {"nq1": new_im_q1, "nq2": new_im_q2, "zero_all": 1 if (rem_base == 0 and new_im_q2 == 0) else 0, "ct1": cost_deduct1, "ct2": cost_deduct2, "cmp": cmp, "prd": prd, "col": (im1_row["COLIM1"] or "").strip(), "ser_match": (im1_row["SERIM1"] or "").strip(), "whs": whs},
            )
        else:
            cost_deduct1, cost_deduct2 = round(sq1 * uc1_val, 2), round(sq2 * uc2_val, 2)

        up1 = round(float(it.unit_price if it.unit_price is not None else (om1_row["UP1OM1"] or 0.0)), 2)
        up2 = round(float(it.unit_price2 if it.unit_price2 is not None else (om1_row["UP2OM1"] or 0.0)), 3)
        if wcvt > 1 and up1 > 0 and up2 == 0:
            up2 = round(up1 / wcvt, 3)
        pdc = round(float(it.discount_pct if it.discount_pct is not None else (om1_row["PDCOM1"] or 0.0)), 1)
        dis_factor = 1.0 - (pdc / 100.0)
        line_fc = round((sq1 * up1 + sq2 * up2) * dis_factor, 2)
        line_thb = round(line_fc * cyr, 2)
        tot_fc = round(tot_fc + line_fc, 2)
        tot_thb = round(tot_thb + line_thb, 2)

        rem1 = (getattr(it, "line_remark1", None) or it.note or om1_row["RE1OM1"] or req.remark1 or "").strip()[:30]
        rem2 = (getattr(it, "line_remark2", None) or om1_row["RE2OM1"] or req.remark2 or "").strip()[:30]
        if idx == 1:
            first_so_no = ord_ref
            first_so_seq = seq_ref
            first_so_date = int(om1_row["ODTOM1"] or idt_ymd)
            first_so_dcd = (om1_row["DCDOM1"] or "101").strip()[:3] or "101"
            if ser_val:
                first_serial = ser_val
            first_prd = prd
            nar_text = f"{rem1} {rem2}".strip() or (pm_row["tnm"] if pm_row else prd)

        # Update BIKOM1 & BIKOT1 backorder
        new_prc = "P" if (new_bo1 == 0 and new_bo2 == 0) else "U"
        db.execute(
            text("""
                UPDATE iszdta."BIKOM1"
                SET "BO1OM1" = :bo1, "BO2OM1" = :bo2, "PRCOM1" = :prc, "WHSOM1" = :whs
                WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND "ORDOM1" = :ord AND "SEQOM1" = :seq
            """),
            {
                "bo1": new_bo1,
                "bo2": new_bo2,
                "prc": new_prc,
                "whs": whs,
                "yar": int(om1_row["YAROM1"] or gl_yy),
                "cmp": cmp,
                "ord": ord_ref,
                "seq": seq_ref,
            },
        )
        db.execute(
            text("""
                UPDATE iszdta."BIKOT1"
                SET "BO1OT1" = :bo1, "BO2OT1" = :bo2, "PRCOT1" = :prc, "WHSOT1" = :whs
                WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND "ORDOT1" = :ord AND "SEQOT1" = :seq
            """),
            {"bo1": new_bo1, "bo2": new_bo2, "prc": new_prc, "whs": whs, "yar": int(om1_row["YAROM1"] or gl_yy), "cmp": cmp, "ord": ord_ref, "seq": seq_ref},
        )

        rev_agp, rev_asg, rev_atp, rev_arn, rev_name = _resolve_revenue_account(db, cmp, cno, prd, vat_type)
        processed_lines.append({
            "seq": idx,
            "ord_ref": ord_ref,
            "seq_ref": seq_ref,
            "so_dcd": (om1_row["DCDOM1"] or "101").strip()[:3] or "101",
            "so_date": int(om1_row["ODTOM1"] or idt_ymd),
            "prd": prd,
            "col": col_val or None,
            "ser": ser_val or None,
            "whs": whs,
            "stk": stk_flag,
            "sq1": sq1,
            "sq2": sq2,
            "up1": up1,
            "up2": up2,
            "uc1": uc1_val,
            "uc2": uc2_val,
            "ct1": cost_deduct1,
            "ct2": cost_deduct2,
            "pdc": pdc,
            "line_fc": line_fc,
            "line_thb": line_thb,
            "rem1": rem1,
            "rem2": rem2,
            "rev_acc": (rev_agp, rev_asg, rev_atp, rev_arn, rev_name),
            "carton_from": int(it.carton_from or 0),
            "carton_to": int(it.carton_to or 0),
            "package_qty": int(it.package_qty or 0),
            "net_weight": float(it.net_weight or 0.0),
            "gross_weight": float(it.gross_weight or 0.0),
        })

    # Inherit authoritative VAT mode ('Y'=Exclude, 'I'=Include, 'N'=No VAT) from referenced Customer Order
    so_vat_mode = None
    if first_so_no > 0:
        so_psh = db.execute(
            text("""
                SELECT COALESCE(NULLIF(TRIM(o."PSHOM1"), ''), NULLIF(TRIM(ot."PSHOT1"), ''), '')
                FROM iszdta."BIKOM1" o
                LEFT JOIN iszdta."BIKOT1" ot
                    ON o."YAROM1" = ot."YAROT1" AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
                   AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1") AND o."ORDOM1" = ot."ORDOT1" AND o."SEQOM1" = ot."SEQOT1"
                WHERE o."ORDOM1" = :ord AND TRIM(o."CMPOM1") = :cmp AND TRIM(o."BRNOM1") = :brn
                ORDER BY o."SEQOM1" ASC
                LIMIT 1
            """),
            {"ord": first_so_no, "cmp": cmp, "brn": brn},
        ).scalar()
        if so_psh and str(so_psh).strip().upper() in ("Y", "I", "N"):
            so_vat_mode = str(so_psh).strip().upper()
    if not so_vat_mode:
        req_inc = (req.vat_included or "E").strip().upper()
        req_sts = (req.vat_status or "Y").strip().upper()
        if req_sts == "N" or req_inc == "N":
            so_vat_mode = "N"
        elif req_sts == "I" or req_inc == "I":
            so_vat_mode = "I"
        else:
            so_vat_mode = "Y"
    vat_flag = "N" if so_vat_mode == "N" else "Y"
    vpc_int = int(round(vat_rate)) if vat_flag == "Y" else 0

    # Compute VAT & Net Total (CHKOM L1925-1942)
    if so_vat_mode == "I":
        net_thb = round(tot_thb, 2)
        net_fc = round(tot_fc, 2)
        if req.vat_override is not None and float(req.vat_override) >= 0:
            vat_thb = round(float(req.vat_override), 2)
            vat_fc = round(vat_thb / cyr, 2) if cyr > 0 else vat_thb
        else:
            vat_thb = round(net_thb * (vat_rate / (100.0 + vat_rate)), 2)
            vat_fc = round(net_fc * (vat_rate / (100.0 + vat_rate)), 2)
        base_thb = round(net_thb - vat_thb, 2)
        base_fc = round(net_fc - vat_fc, 2)
    elif so_vat_mode == "Y":
        base_thb = round(tot_thb, 2)
        base_fc = round(tot_fc, 2)
        if req.vat_override is not None and float(req.vat_override) >= 0:
            vat_thb = round(float(req.vat_override), 2)
            vat_fc = round(vat_thb / cyr, 2) if cyr > 0 else vat_thb
        else:
            vat_thb = round(base_thb * (vat_rate / 100.0), 2)
            vat_fc = round(base_fc * (vat_rate / 100.0), 2)
        net_thb = round(base_thb + vat_thb, 2)
        net_fc = round(base_fc + vat_fc, 2)
    else:
        base_thb = round(tot_thb, 2)
        base_fc = round(tot_fc, 2)
        vat_thb = 0.0
        vat_fc = 0.0
        net_thb = base_thb
        net_fc = base_fc
    sv1_rno = f"406/{dno_pad}"

    # Insert BIKOM2, BIKST3, BIKST4, BIKIM2, BIKIT1 per line
    vat_allocated = 0.0
    for i, ln in enumerate(processed_lines):
        if vat_flag == "Y":
            if i == len(processed_lines) - 1:
                ln_vat = round(max(0.0, vat_thb - vat_allocated), 2)
            else:
                ln_vat = round(ln["line_thb"] * (vat_rate / 100.0), 2)
                vat_allocated = round(vat_allocated + ln_vat, 2)
        else:
            ln_vat = 0.0

        agp, asg, atp, arn, _ = ln["rev_acc"]
        has_pack = ln["carton_from"] > 0 or ln["carton_to"] > 0 or ln["package_qty"] > 0 or ln["net_weight"] > 0 or ln["gross_weight"] > 0
        bq1_st3 = 0 if has_pack else ln["sq1"]
        bq2_st3 = 0 if has_pack else ln["sq2"]

        db.execute(
            text("""
                INSERT INTO iszdta."BIKOM2" (
                    "STSOM2", "YAROM2", "CMPOM2", "BRNOM2", "DCDOM2", "DNOOM2", "SEQOM2",
                    "IDTOM2", "RCDOM2", "RNOOM2", "RSQOM2", "RDTOM2", "DEPOM2", "CNOOM2",
                    "REGOM2", "AREOM2", "SUBOM2", "AMPOM2", "CTPOM2", "DTLOM2",
                    "AGPOM2", "ASGOM2", "ATPOM2", "ARNOM2",
                    "INVOM2", "IQTOM2", "IQNOM2", "CDTOM2", "SPROM2", "SDTOM2",
                    "SFROM2", "STOOM2", "SHPOM2", "CRTOM2", "CYTOM2", "CYROM2",
                    "PRDOM2", "COLOM2", "SEROM2", "SQ1OM2", "SQ2OM2", "UP1OM2", "UP2OM2",
                    "PDCOM2", "MOVOM2", "FWHOM2", "VATOM2", "VTPOM2", "VPCOM2"
                ) VALUES (
                    'A', :yar, :cmp, :brn, '112', :dno, :seq,
                    :idt, :rcd, :rno, :rsq, :rdt, :dep, :cno,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :agp, :asg, :atp, :arn,
                    :inv, :iqt, :iqn, :cdt, :spr, :sdt,
                    :sfr, :sto, :shp, :crt, :cyt, :cyr,
                    :prd, :col, :ser, :sq1, :sq2, :up1, :up2,
                    :pdc, '21', :whs, :vat, :vtp, :vpc
                )
            """),
            {
                "yar": gl_yy, "cmp": cmp, "brn": brn, "dno": doc_no_numeric, "seq": ln["seq"],
                "idt": idt_ymd, "rcd": ln["so_dcd"], "rno": ln["ord_ref"], "rsq": ln["seq_ref"], "rdt": ln["so_date"],
                "dep": dep, "cno": cno,
                "reg": customer_geo.get("reg") or None, "are": customer_geo.get("are") or None,
                "sub": customer_geo.get("sub") or None, "amp": customer_geo.get("amp") or None,
                "ctp": customer_geo.get("ctp") or None, "dtl": customer_geo.get("dtl") or None,
                "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "inv": dno_pad, "iqt": iqt_val, "iqn": iqn_val or None, "cdt": cdt_val or None,
                "spr": spr_code, "sdt": sdt_ymd,
                "sfr": sfr_code[:4] or None, "sto": sto_code[:4] or None, "shp": shp_cno,
                "crt": crt_days, "cyt": cyt, "cyr": cyr,
                "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                "sq1": ln["sq1"], "sq2": ln["sq2"], "up1": ln["up1"], "up2": ln["up2"],
                "pdc": ln["pdc"], "whs": ln["whs"],
                "vat": vat_flag, "vtp": vat_type, "vpc": vpc_int,
            },
        )

        s03 = (shipping_marks[0] or req.remark1 or "").strip()[:30]
        s04_hdr = (shipping_marks[1] or req.remark2 or "").strip()[:30]
        s05_hdr = (shipping_marks[2] or req.remark3 or "").strip()[:30]
        db.execute(
            text("""
                INSERT INTO iszdta."BIKST3" (
                    "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", "SEQST3",
                    "IDTST3", "RCDST3", "RNOST3", "RSQST3", "RDTST3", "DEPST3", "CNOST3",
                    "REGST3", "AREST3", "SUBST3", "AMPST3", "CTPST3", "DTLST3",
                    "AGPST3", "ASGST3", "ATPST3", "ARNST3",
                    "INVST3", "IQTST3", "IQNST3", "CDTST3", "SPRST3", "SDTST3",
                    "SFRST3", "STOST3", "SHPST3", "CRTST3", "CYTST3", "CYRST3",
                    "RFNST3", "RFDST3", "RFAST3", "VATST3", "VTEST3", "VPCST3", "VAMST3",
                    "S01ST3", "S02ST3", "S03ST3", "S04ST3", "S05ST3", "S06ST3",
                    "S07ST3", "S08ST3", "S09ST3", "S10ST3", "S11ST3",
                    "PRDST3", "COLST3", "SERST3", "SQ1ST3", "SQ2ST3", "BQ1ST3", "BQ2ST3",
                    "UP1ST3", "UP2ST3", "UC1ST3", "UC2ST3", "PDCST3",
                    "STKST3", "PRTST3", "MOVST3", "FWHST3"
                ) VALUES (
                    'A', :yar, :cmp, :brn, '112', :dno, :seq,
                    :idt, :rcd, :rno, :rsq, :rdt, :dep, :cno,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :agp, :asg, :atp, :arn,
                    :inv, :iqt, :iqn, :cdt, :spr, :sdt,
                    :sfr, :sto, :shp, :crt, :cyt, :cyr,
                    :rfn, :rfd, :rfa, :vat, :vte, :vpc, :vam,
                    :s01, :s02, :s03, :s04, :s05, :s06,
                    :s07, :s08, :s09, :s10, :s11,
                    :prd, :col, :ser, :sq1, :sq2, :bq1, :bq2,
                    :up1, :up2, :uc1, :uc2, :pdc,
                    :stk, 'N', '21', :whs
                )
            """),
            {
                "yar": gl_yy, "cmp": cmp, "brn": brn, "dno": doc_no_numeric, "seq": ln["seq"],
                "idt": idt_ymd, "rcd": ln["so_dcd"], "rno": ln["ord_ref"], "rsq": ln["seq_ref"], "rdt": ln["so_date"],
                "dep": dep, "cno": cno,
                "reg": customer_geo.get("reg") or None, "are": customer_geo.get("are") or None,
                "sub": customer_geo.get("sub") or None, "amp": customer_geo.get("amp") or None,
                "ctp": customer_geo.get("ctp") or None, "dtl": customer_geo.get("dtl") or None,
                "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                "inv": ref_inv_no or dno_pad, "iqt": iqt_val, "iqn": iqn_val or None, "cdt": cdt_val or None,
                "spr": spr_code, "sdt": sdt_ymd,
                "sfr": sfr_code[:7] or None, "sto": sto_code[:7] or None, "shp": shp_cno,
                "crt": crt_days, "cyt": cyt, "cyr": cyr,
                "rfn": sv1_rno, "rfd": rfd_ymd, "rfa": rfa_amt if rfa_amt > 0 else round(ln["line_thb"], 2),
                "vat": vat_flag, "vte": vat_type, "vpc": vpc_int, "vam": min(9999999.99, ln_vat),
                "s01": ln["rem1"] or None, "s02": ln["rem2"] or None, "s03": s03 or None,
                "s04": s04_hdr or None,
                "s05": s05_hdr or None,
                "s06": (shipping_marks[3] or "").strip()[:30] or None,
                "s07": (shipping_marks[4] or "").strip()[:30] or None,
                "s08": (shipping_marks[5] or "").strip()[:30] or None,
                "s09": (shipping_marks[6] or "").strip()[:30] or None,
                "s10": (shipping_marks[7] or "").strip()[:30] or None,
                "s11": (shipping_marks[8] or "").strip()[:30] or None,
                "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                "sq1": ln["sq1"], "sq2": ln["sq2"], "bq1": bq1_st3, "bq2": bq2_st3,
                "up1": ln["up1"], "up2": ln["up2"], "uc1": ln["uc1"], "uc2": ln["uc2"],
                "pdc": ln["pdc"], "stk": ln["stk"], "whs": ln["whs"],
            },
        )

        if has_pack:
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKST4" (
                        "STSST4", "YARST4", "CMPST4", "BRNST4", "DCDST4", "DNOST4", "SEQST4",
                        "IDTST4", "RCDST4", "RNOST4", "RSQST4", "RDTST4",
                        "DEPST4", "CNOST4", "PRDST4", "COLST4", "SERST4",
                        "SQ1ST4", "SQ2ST4", "UP1ST4", "UP2ST4",
                        "CNFST4", "CNTST4", "PKGST4", "NWGST4", "GWGST4", "PQ1ST4", "PQ2ST4"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, '112', :dno, :seq,
                        :idt, '112', :dno, :seq, :idt,
                        :dep, :cno, :prd, :col, :ser,
                        :sq1, :sq2, :up1, :up2,
                        :cnf, :cnt, :pkg, :nwg, :gwg, :sq1, :sq2
                    )
                """),
                {
                    "yar": gl_yy, "cmp": cmp, "brn": brn, "dno": doc_no_numeric, "seq": ln["seq"],
                    "idt": idt_ymd, "dep": dep, "cno": cno,
                    "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                    "sq1": ln["sq1"], "sq2": ln["sq2"], "up1": ln["up1"], "up2": ln["up2"],
                    "cnf": max(0, min(9999999, ln["carton_from"])),
                    "cnt": max(0, min(9999999, ln["carton_to"])),
                    "pkg": max(0, min(999, ln["package_qty"])),
                    "nwg": round(min(999.99, max(0.0, ln["net_weight"])), 2),
                    "gwg": round(min(999.99, max(0.0, ln["gross_weight"])), 2),
                },
            )

        # Inventory Movement Ledger BIKIM2 & BIKIT1 (UPDSF1 L2487-2639)
        line_fc_exact = round((ln["sq1"] * ln["up1"] + ln["sq2"] * ln["up2"]) * (1.0 - ln["pdc"] / 100.0), 2)
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIM2" (
                    "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2",
                    "IDTIM2", "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2",
                    "FWHIM2", "TWHIM2", "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2",
                    "AT1IM2", "AT2IM2", "UC1IM2", "UC2IM2", "UP1IM2", "UP2IM2",
                    "RORIM2", "ORDIM2", "CNOIM2", "CSPIM2", "CCTIM2"
                ) VALUES (
                    'A', :cmp, :brn, :prd, :col, :ser,
                    :idt, '21', '112', :dno, :seq, :dep,
                    :whs, :whs, :sq1, :sq2, :ct1, :ct2,
                    :at1, :at2, :uc1, :uc2, :up1, :up2,
                    :ror, :ord, :cno, :csp, :cct
                )
            """),
            {
                "cmp": cmp, "brn": brn, "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"],
                "idt": idt_ymd, "dno": doc_no_numeric, "seq": ln["seq"], "dep": dep,
                "whs": ln["whs"], "sq1": ln["sq1"], "sq2": ln["sq2"],
                "ct1": ln["ct1"], "ct2": ln["ct2"],
                "at1": round(ln["sq1"] * ln["up1"] * cyr, 2), "at2": round(ln["sq2"] * ln["up2"] * cyr, 2),
                "uc1": ln["uc1"], "uc2": ln["uc2"], "up1": ln["up1"], "up2": ln["up2"],
                "ror": str(ln["ord_ref"])[:6], "ord": str(ln["ord_ref"])[:14], "cno": cno, "csp": shp_cno, "cct": crt_days,
            },
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKIT1" (
                    "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1",
                    "RCDIT1", "RNOIT1", "RSQIT1", "IDTIT1", "DEPIT1",
                    "ITNIT1", "COLIT1", "SERIT1", "MOVIT1", "FWHIT1", "TWHIT1", "STKIT1",
                    "QT1IT1", "QT2IT1", "CYTIT1", "CYRIT1", "CC1IT1", "CC2IT1",
                    "CT1IT1", "CT2IT1", "AT1IT1", "AT2IT1", "UC1IT1", "UC2IT1",
                    "UP1IT1", "UP2IT1", "RORIT1", "ORDIT1", "CNOIT1", "CSPIT1", "CCRIT1", "VATIT1", "VAMIT1", "VPCIT1"
                ) VALUES (
                    'A', :cmp, :brn, '112', :dno, :seq,
                    :rcd, :rno, :rsq, :idt, :dep,
                    :prd, :col, :ser, '21', :whs, :whs, :stk,
                    :sq1, :sq2, :cyt, :cyr, :cc1, :cc2,
                    :ct1, :ct2, :at1, :at2, :uc1, :uc2,
                    :up1, :up2, :ror, :ord_s, :cno, :csp, :ccr, :vat, :vam, :vpc
                )
            """),
            {
                "cmp": cmp, "brn": brn, "dno": doc_no_numeric, "seq": ln["seq"],
                "rcd": ln["so_dcd"], "rno": ln["ord_ref"], "rsq": ln["seq_ref"], "idt": idt_ymd, "dep": dep,
                "prd": ln["prd"], "col": ln["col"], "ser": ln["ser"], "whs": ln["whs"], "stk": ln["stk"],
                "sq1": ln["sq1"], "sq2": ln["sq2"], "cyt": cyt, "cyr": cyr,
                "cc1": min(9999999.99, round(ln["sq1"] * ln["up1"], 2)), "cc2": min(9999999.99, round(ln["sq2"] * ln["up2"], 2)),
                "ct1": ln["ct1"], "ct2": ln["ct2"],
                "at1": line_fc_exact if cyr == 1 else round(ln["sq1"] * ln["up1"] * cyr, 2), "at2": round(ln["sq2"] * ln["up2"] * cyr, 2),
                "uc1": ln["uc1"], "uc2": ln["uc2"], "up1": ln["up1"], "up2": ln["up2"],
                "ror": str(ln["ord_ref"])[:6], "ord_s": str(ln["ord_ref"])[:14], "cno": cno, "csp": shp_cno, "ccr": crt_days,
                "vat": vat_flag, "vam": min(9999999.99, ln_vat), "vpc": vpc_int,
            },
        )

    # Upsert AR Open Item BIKAM1 (CHKAM L2892-2954)
    prc_am1 = "P" if net_thb == 0 else "U"
    db.execute(
        text("""
            INSERT INTO iszdta."BIKAM1" (
                "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "BRNAM1", "DEPAM1",
                "DCDAM1", "DNOAM1", "SEQAM1", "IDTAM1", "DDTAM1", "SDTAM1", "CPDAM1",
                "ATPAM1", "PRCAM1", "CYTAM1", "CYRAM1", "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1",
                "REGAM1", "AREAM1", "SUBAM1", "AMPAM1", "CTPAM1", "DTLAM1",
                "SHPAM1", "CRTAM1", "FLGAM1", "ORDAM1", "INVAM1", "ITPAM1", "SERAM1"
            ) VALUES (
                'A', :yar, :cno, :cmp, :brn, :dep,
                '112', :dno, 0, :idt, :ddt, :sdt, :idt,
                'D', :prc, :cyt, :cyr, :acy, :acy, :amt, :amt,
                :reg, :are, :sub, :amp, :ctp, :dtl,
                :shp, :crt, 'Y', :ord, :inv, :itp, :ser
            )
        """),
        {
            "yar": gl_yy, "cno": cno, "cmp": cmp, "brn": brn, "dep": dep,
            "dno": dno_pad, "idt": idt_ymd, "ddt": due_ymd, "sdt": sdt_ymd,
            "prc": prc_am1, "cyt": cyt, "cyr": cyr, "acy": net_fc, "amt": net_thb,
            "reg": customer_geo.get("reg") or None, "are": customer_geo.get("are") or None,
            "sub": customer_geo.get("sub") or None, "amp": customer_geo.get("amp") or None,
            "ctp": customer_geo.get("ctp") or None, "dtl": customer_geo.get("dtl") or None,
            "shp": shp_cno, "crt": crt_days, "ord": first_so_no or doc_no_numeric,
            "inv": doc_no_numeric, "itp": vat_type, "ser": first_serial or None,
        },
    )

    # Sync BIKAM3 MINAM3
    _sync_bikam3_minam3(db, cno, cmp, dep, customer_geo, crt_days, base_thb, is_cash=(crt_days == 0))

    # Write Sales Tax Register BIKSV1 (CHKAM L3246-3333)
    rcd_sv1 = "702" if vat_type == "2" else "112"
    rev0_agp, rev0_asg, rev0_atp, rev0_arn, _ = processed_lines[0]["rev_acc"]
    db.execute(
        text("""
            INSERT INTO iszdta."BIKSV1" (
                "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1",
                "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "SERSV1", "CNOSV1",
                "REGSV1", "ARESV1", "SUBSV1", "AMPSV1", "CTPSV1", "CPSSV1",
                "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1", "TNMSV1",
                "SDTSV1", "CRTSV1", "TTPSV1", "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
                "PRDSV1", "CYTSV1", "CYRSV1", "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                "VATSV1", "VTESV1", "VPCSV1", "VAMSV1", "VUPSV1", "PRTSV1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dep,
                :rcd, :rno, 1, :idt, :ser, :cno,
                :reg, :are, :sub, :amp, :ctp, :cps,
                :agp, :asg, :atp, :arn, :tnm,
                :sdt, :crt, 'C', :rdc, :rdn, :rse, :rdt, :ddt,
                :prd, 'BHT', 1, :ac1, 0, :at1, 0,
                :vat, :vte, :vpc, :vam, 'N', 'N'
            )
        """),
        {
            "yar": gl_yy, "cmp": cmp, "brn": brn, "dep": dep,
            "rcd": rcd_sv1, "rno": sv1_rno, "idt": idt_ymd, "ser": first_serial or None, "cno": cno,
            "reg": customer_geo.get("reg") or None, "are": customer_geo.get("are") or None,
            "sub": customer_geo.get("sub") or None, "amp": customer_geo.get("amp") or None,
            "ctp": customer_geo.get("ctp") or None, "cps": customer_geo.get("cps") or None,
            "agp": rev0_agp, "asg": rev0_asg, "atp": rev0_atp, "arn": rev0_arn,
            "tnm": (customer_geo.get("tnm") or cno)[:40],
            "sdt": sdt_ymd, "crt": crt_days, "rdc": first_so_dcd, "rdn": first_so_no,
            "rse": first_so_seq, "rdt": first_so_date, "ddt": due_ymd,
            "prd": first_prd[:20], "ac1": base_fc, "at1": base_thb,
            "vat": vat_flag, "vte": "5" if vat_flag == "Y" else None,
            "vpc": vpc_int, "vam": min(9999999.99, vat_thb),
        },
    )

    # Write Double-Entry GL Journal GSKGT1 & GSKGMM (CHKAM + UPDGT1 + UPDGT2: DCD='406')
    now_dt = datetime.datetime.now()
    udt_6 = int(now_dt.strftime("%y%m%d"))
    tim_6 = int(now_dt.strftime("%H%M%S"))
    usr_id = (req.user_id or "OPUSER").strip()[:10]
    pfx_gl = f"{brn}{dep}"[:6]
    nar_60 = (nar_text or f"ขายสินค้าตามใบส่งสินค้า {dno_pad}")[:60]

    ar_agp, ar_asg, ar_atp, ar_arn, _ = _resolve_ar_account(db, cmp, cno)
    gl_entries: List[Tuple[str, str, str, str, str, float, str]] = [
        (ar_agp, ar_asg, ar_atp, ar_arn, "D", net_thb, "N"),
    ]
    # Group revenue credits by account code (UPDGT1 / UPDGT2)
    rev_buckets: Dict[Tuple[str, str, str, str], float] = {}
    if so_vat_mode == "I" and tot_thb > 0:
        allocated_rev = 0.0
        for idx_r, ln in enumerate(processed_lines):
            acc_key = ln["rev_acc"][:4]
            if idx_r == len(processed_lines) - 1:
                ln_rev = round(max(0.0, base_thb - allocated_rev), 2)
            else:
                ln_rev = round(ln["line_thb"] * (base_thb / tot_thb), 2)
                allocated_rev = round(allocated_rev + ln_rev, 2)
            rev_buckets[acc_key] = round(rev_buckets.get(acc_key, 0.0) + ln_rev, 2)
    else:
        for ln in processed_lines:
            acc_key = ln["rev_acc"][:4]
            rev_buckets[acc_key] = round(rev_buckets.get(acc_key, 0.0) + ln["line_thb"], 2)
    for (ragp, rasg, ratp, rarn), ramt in rev_buckets.items():
        if ramt > 0:
            gl_entries.append((ragp, rasg, ratp, rarn, "C", ramt, "N"))

    if vat_flag == "Y" and vat_thb > 0:
        vagp, vasg, vatp, varn, _ = _resolve_vat_account(db, cmp, vat_type)
        gl_entries.append((vagp, vasg, vatp, varn, "C", vat_thb, "Y"))

    for g_seq, (gagp, gasg, gatp, garn, gdcr, gamt, gvat) in enumerate(gl_entries, start=1):
        gl_params = {
            "yar": gl_yy, "cmp": cmp, "brn": brn, "prd": gl_mm,
            "dno": doc_no_numeric, "seq": g_seq, "ddt": idt_ymd,
            "nar": nar_60, "rvc": cno, "rcd": rcd_sv1, "rno": dno_pad,
            "rsq": g_seq, "rdt": idt_ymd, "pfx": pfx_gl,
            "agp": gagp, "asg": gasg, "atp": gatp, "arn": garn,
            "dcr": gdcr, "amt": round(gamt, 2), "vat": gvat,
            "usr": usr_id, "udt": udt_6, "tim": tim_6,
        }
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGT1" (
                    "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
                    "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
                    "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
                    "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd, '406', :dno, :seq,
                    0, :ddt, :nar, :rvc, :rcd, :rno, :rsq, :rdt,
                    :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                    :vat, 'N', :usr, :udt, :tim
                )
            """),
            gl_params,
        )
        db.execute(
            text("""
                INSERT INTO iszdta."GSKGMM" (
                    "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
                    "BATGMM", "DDTGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
                    "PFXGMM", "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DCRGMM", "AMTGMM",
                    "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :prd, '406', :dno, :seq,
                    0, :ddt, :nar, :rvc, :rcd, :rno, :rsq, :rdt,
                    :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                    :vat, 'N', :usr, :udt, :tim
                )
            """),
            gl_params,
        )

    return {
        "doc_no": dno_pad,
        "doc_no_numeric": doc_no_numeric,
        "subtotal": base_thb,
        "vat_amount": vat_thb,
        "total_amount": net_thb,
    }


def _reverse_arm130_effects(db: Session, doc_no_numeric: int, delete_rows: bool = False) -> List[int]:
    """
    Reverses SO backorders (BIKOM1/BIKOT1), stock on hand (BIKIM1), and BIKAM3 MINAM3
    for an existing ARM130 document ('112'), then either marks STS='I' (Cancel CHKORD)
    or deletes old child rows (before Update).
    """
    dno_pad = str(doc_no_numeric).zfill(6)
    restored_orders: List[int] = []

    om2_rows = db.execute(
        text("""
            SELECT "YAROM2", "CMPOM2", "BRNOM2", "DEPOM2", "CNOOM2",
                   "RNOOM2", "RSQOM2", "PRDOM2", "COLOM2", "SEROM2", "FWHOM2",
                   "SQ1OM2", "SQ2OM2", "UP1OM2", "UP2OM2", "PDCOM2", "CYROM2", "STSOM2"
            FROM iszdta."BIKOM2"
            WHERE TRIM("DCDOM2") = '112' AND "DNOOM2" = :dno
        """),
        {"dno": doc_no_numeric},
    ).mappings().fetchall()

    tot_thb_rev = 0.0
    cno_val, cmp_val, dep_val = "", "99", "62"

    for r in om2_rows:
        if (r["STSOM2"] or "A").strip() in ("I", "C"):
            continue
        cno_val = (r["CNOOM2"] or "").strip()
        cmp_val = (r["CMPOM2"] or "99").strip()
        dep_val = (r["DEPOM2"] or "62").strip()
        prd = (r["PRDOM2"] or "").strip()
        sq1 = int(round(float(r["SQ1OM2"] or 0)))
        sq2 = int(round(float(r["SQ2OM2"] or 0)))
        up1 = float(r["UP1OM2"] or 0.0)
        up2 = float(r["UP2OM2"] or 0.0)
        pdc = float(r["PDCOM2"] or 0.0)
        cyr = float(r["CYROM2"] or 1.0) or 1.0
        tot_thb_rev = round(tot_thb_rev + (sq1 * up1 + sq2 * up2) * (1.0 - pdc / 100.0) * cyr, 2)

        rno = int(r["RNOOM2"] or 0)
        rsq = int(r["RSQOM2"] or 1)
        if rno > 0 and (sq1 > 0 or sq2 > 0):
            wcvt = int(
                db.execute(
                    text('SELECT COALESCE("CVTPM1", 0) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :prd LIMIT 1'),
                    {"prd": prd},
                ).scalar()
                or 0
            )
            om1_cur = db.execute(
                text("""
                    SELECT "YAROM1", "BO1OM1", "BO2OM1", "QO1OM1", "QO2OM1"
                    FROM iszdta."BIKOM1"
                    WHERE "ORDOM1" = :rno AND "SEQOM1" = :rsq AND TRIM("CMPOM1") = :cmp
                    ORDER BY "YAROM1" DESC LIMIT 1 FOR UPDATE
                """),
                {"rno": rno, "rsq": rsq, "cmp": cmp_val},
            ).mappings().first()
            if om1_cur:
                cur_b1 = int(round(float(om1_cur["BO1OM1"] or 0)))
                cur_b2 = int(round(float(om1_cur["BO2OM1"] or 0)))
                max_q1 = int(round(float(om1_cur["QO1OM1"] or 999999)))
                max_q2 = int(round(float(om1_cur["QO2OM1"] or 0)))
                if wcvt > 1:
                    new_base = min(max_q1 * wcvt + max_q2, (cur_b1 + sq1) * wcvt + (cur_b2 + sq2))
                    rest_b1, rest_b2 = new_base // wcvt, new_base % wcvt
                else:
                    rest_b1 = min(max_q1, cur_b1 + sq1)
                    rest_b2 = min(max_q2, cur_b2 + sq2) if max_q2 > 0 else (cur_b2 + sq2)
                prc_new = "P" if (rest_b1 == 0 and rest_b2 == 0) else "U"
                db.execute(
                    text("""
                        UPDATE iszdta."BIKOM1"
                        SET "BO1OM1" = :b1, "BO2OM1" = :b2, "PRCOM1" = :prc
                        WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND "ORDOM1" = :rno AND "SEQOM1" = :rsq
                    """),
                    {"b1": rest_b1, "b2": rest_b2, "prc": prc_new, "yar": om1_cur["YAROM1"], "cmp": cmp_val, "rno": rno, "rsq": rsq},
                )
                db.execute(
                    text('UPDATE iszdta."BIKOT1" SET "BO1OT1" = :b1, "BO2OT1" = :b2, "PRCOT1" = :prc WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND "ORDOT1" = :rno AND "SEQOT1" = :rsq'),
                    {"b1": rest_b1, "b2": rest_b2, "prc": prc_new, "yar": om1_cur["YAROM1"], "cmp": cmp_val, "rno": rno, "rsq": rsq},
                )
                if rno not in restored_orders:
                    restored_orders.append(rno)

    # Restore BIKIM1 stock from BIKIM2 rows of this document (CHKORD L769-784)
    im2_rows = db.execute(
        text("""
            SELECT "CMPIM2", "ITNIM2", "COLIM2", "SERIM2", "FWHIM2",
                   "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2", "STSIM2"
            FROM iszdta."BIKIM2"
            WHERE TRIM("DCDIM2") = '112' AND "DNOIM2" = :dno
        """),
        {"dno": doc_no_numeric},
    ).mappings().fetchall()
    for im2 in im2_rows:
        if (im2["STSIM2"] or "A").strip() in ("I", "C"):
            continue
        im_cmp = (im2["CMPIM2"] or "99").strip()
        im_prd = (im2["ITNIM2"] or "").strip()
        im_col = (im2["COLIM2"] or "").strip()
        im_ser = (im2["SERIM2"] or "").strip()
        im_whs = (im2["FWHIM2"] or "MKS").strip()
        wcvt = int(db.execute(text('SELECT COALESCE("CVTPM1", 0) FROM iszdta."BIKPM1" WHERE TRIM("ITNPM1") = :p LIMIT 1'), {"p": im_prd}).scalar() or 0)
        im1_t = db.execute(
            text('SELECT "SERIM1", "QT1IM1", "QT2IM1" FROM iszdta."BIKIM1" WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd AND TRIM(COALESCE("COLIM1", \'\')) = :col AND TRIM(COALESCE("SERIM1", \'\')) IN (:ser, \'\') AND TRIM("WHSIM1") = :whs ORDER BY CASE WHEN TRIM(COALESCE("SERIM1", \'\')) = :ser THEN 0 ELSE 1 END LIMIT 1 FOR UPDATE'),
            {"cmp": im_cmp, "prd": im_prd, "col": im_col, "ser": im_ser, "whs": im_whs},
        ).mappings().first()
        if not im1_t:
            continue
        rq1 = int(round(float(im1_t["QT1IM1"] or 0))) + int(round(float(im2["QT1IM2"] or 0)))
        rq2 = int(round(float(im1_t["QT2IM1"] or 0))) + int(round(float(im2["QT2IM2"] or 0)))
        if wcvt > 1:
            tot_b = rq1 * wcvt + rq2
            rq1, rq2 = tot_b // wcvt, tot_b % wcvt
        db.execute(
            text('UPDATE iszdta."BIKIM1" SET "QT1IM1" = :q1, "QT2IM1" = :q2, "CT1IM1" = COALESCE("CT1IM1", 0) + :c1, "CT2IM1" = COALESCE("CT2IM1", 0) + :c2 WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd AND TRIM(COALESCE("COLIM1", \'\')) = :col AND TRIM(COALESCE("SERIM1", \'\')) = :ser_m AND TRIM("WHSIM1") = :whs'),
            {"q1": rq1, "q2": rq2, "c1": float(im2["CT1IM2"] or 0), "c2": float(im2["CT2IM2"] or 0), "cmp": im_cmp, "prd": im_prd, "col": im_col, "ser_m": (im1_t["SERIM1"] or "").strip(), "whs": im_whs},
        )

    if cno_val and tot_thb_rev > 0:
        _sync_bikam3_minam3(db, cno_val, cmp_val, dep_val, {}, 30, -tot_thb_rev)

    sv1_rno = f"406/{dno_pad}"
    if delete_rows:
        db.execute(text('DELETE FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = \'112\' AND "DNOOM2" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('DELETE FROM iszdta."BIKST3" WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('DELETE FROM iszdta."BIKST4" WHERE TRIM("DCDST4") = \'112\' AND "DNOST4" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('DELETE FROM iszdta."BIKIM2" WHERE TRIM("DCDIM2") = \'112\' AND "DNOIM2" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('DELETE FROM iszdta."BIKIT1" WHERE TRIM("DCDIT1") = \'112\' AND "DNOIT1" = :dno'), {"dno": doc_no_numeric})
        db.execute(
            text('DELETE FROM iszdta."BIKAM1" WHERE TRIM("DCDAM1") = \'112\' AND (TRIM("DNOAM1") = :dno_s OR LPAD(TRIM("DNOAM1"), 6, \'0\') = :dno_pad)'),
            {"dno_s": str(doc_no_numeric), "dno_pad": dno_pad},
        )
        db.execute(
            text('DELETE FROM iszdta."BIKSV1" WHERE TRIM("RNOSV1") IN (:rno, :dno_pad) AND TRIM(COALESCE("RCDSV1", \'112\')) IN (\'112\', \'702\') AND (CAST(:cno AS TEXT) IS NULL OR TRIM("CNOSV1") = CAST(:cno AS TEXT))'),
            {"rno": sv1_rno, "dno_pad": dno_pad, "cno": cno_val or None},
        )
        db.execute(
            text('DELETE FROM iszdta."GSKGT1" WHERE TRIM("DCDGT1") = \'406\' AND "DNOGT1" = :dno AND TRIM(COALESCE("RCDGT1", \'112\')) IN (\'112\', \'702\') AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGT1") = CAST(:cno AS TEXT))'),
            {"dno": doc_no_numeric, "cno": cno_val or None},
        )
        db.execute(
            text('DELETE FROM iszdta."GSKGMM" WHERE TRIM("DCDGMM") = \'406\' AND "DNOGMM" = :dno AND TRIM(COALESCE("RCDGMM", \'112\')) IN (\'112\', \'702\') AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGMM") = CAST(:cno AS TEXT))'),
            {"dno": doc_no_numeric, "cno": cno_val or None},
        )
    else:
        db.execute(text('UPDATE iszdta."BIKOM2" SET "STSOM2" = \'I\' WHERE TRIM("DCDOM2") = \'112\' AND "DNOOM2" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('UPDATE iszdta."BIKST3" SET "STSST3" = \'I\' WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('UPDATE iszdta."BIKST4" SET "STSST4" = \'I\' WHERE TRIM("DCDST4") = \'112\' AND "DNOST4" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('UPDATE iszdta."BIKIM2" SET "STSIM2" = \'I\' WHERE TRIM("DCDIM2") = \'112\' AND "DNOIM2" = :dno'), {"dno": doc_no_numeric})
        db.execute(text('UPDATE iszdta."BIKIT1" SET "STSIT1" = \'I\' WHERE TRIM("DCDIT1") = \'112\' AND "DNOIT1" = :dno'), {"dno": doc_no_numeric})
        db.execute(
            text('UPDATE iszdta."BIKAM1" SET "STSAM1" = \'I\', "BALAM1" = 0 WHERE TRIM("DCDAM1") = \'112\' AND (TRIM("DNOAM1") = :dno_s OR LPAD(TRIM("DNOAM1"), 6, \'0\') = :dno_pad)'),
            {"dno_s": str(doc_no_numeric), "dno_pad": dno_pad},
        )
        db.execute(
            text('UPDATE iszdta."BIKSV1" SET "STSSV1" = \'I\' WHERE TRIM("RNOSV1") IN (:rno, :dno_pad) AND TRIM(COALESCE("RCDSV1", \'112\')) IN (\'112\', \'702\') AND (CAST(:cno AS TEXT) IS NULL OR TRIM("CNOSV1") = CAST(:cno AS TEXT))'),
            {"rno": sv1_rno, "dno_pad": dno_pad, "cno": cno_val or None},
        )
        db.execute(
            text('UPDATE iszdta."GSKGT1" SET "STSGT1" = \'I\' WHERE TRIM("DCDGT1") = \'406\' AND "DNOGT1" = :dno AND TRIM(COALESCE("RCDGT1", \'112\')) IN (\'112\', \'702\') AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGT1") = CAST(:cno AS TEXT))'),
            {"dno": doc_no_numeric, "cno": cno_val or None},
        )
        db.execute(
            text('UPDATE iszdta."GSKGMM" SET "STSGMM" = \'I\' WHERE TRIM("DCDGMM") = \'406\' AND "DNOGMM" = :dno AND TRIM(COALESCE("RCDGMM", \'112\')) IN (\'112\', \'702\') AND (CAST(:cno AS TEXT) IS NULL OR TRIM("RVCGMM") = CAST(:cno AS TEXT))'),
            {"dno": doc_no_numeric, "cno": cno_val or None},
        )

    return restored_orders


def enrich_arm130_detail(db: Session, doc_no_str: str, base_resp: Dict[str, Any]) -> Dict[str, Any]:
    """Enrich GET /invoices/{doc_no} with 100% of AS/400 ARM130 SCRN01-SCRN11, BIKSV1, GSKGT1 & ARR130 fields."""
    clean_digits = "".join(filter(str.isdigit, doc_no_str))
    if not clean_digits:
        return base_resp
    dno_num = int(clean_digits)
    dno_pad = str(dno_num).zfill(6)

    om2_hdr = db.execute(
        text('SELECT * FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = \'112\' AND "DNOOM2" = :dno ORDER BY "SEQOM2" ASC LIMIT 1'),
        {"dno": dno_num},
    ).mappings().first()
    st3_marks_row = db.execute(
        text('SELECT * FROM iszdta."BIKST3" WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno AND "SEQST3" = 0 LIMIT 1'),
        {"dno": dno_num},
    ).mappings().first()
    st3_hdr = db.execute(
        text('SELECT * FROM iszdta."BIKST3" WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno AND "SEQST3" > 0 ORDER BY "SEQST3" ASC LIMIT 1'),
        {"dno": dno_num},
    ).mappings().first() or st3_marks_row
    hdr_cmp = (base_resp["header"].get("CMPAM1") or (om2_hdr["CMPOM2"] if om2_hdr else "99") or "99").strip()
    hdr_brn = (base_resp["header"].get("BRNAM1") or (om2_hdr["BRNOM2"] if om2_hdr else "00") or "00").strip()
    hdr_cno = (base_resp["header"].get("CNOAM1") or (om2_hdr["CNOOM2"] if om2_hdr else "") or "").strip()
    hdr_is_cancel = 1 if (base_resp["header"].get("STSAM1") or (st3_hdr["STSST3"] if st3_hdr else "A") or "A").strip() in ("I", "C") else 0
    sv1_row = db.execute(
        text("""
            SELECT * FROM iszdta."BIKSV1"
            WHERE TRIM("RNOSV1") IN (:rno, :dno_pad)
              AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND TRIM(COALESCE("RCDSV1", '112')) IN ('112', '702')
              AND (CAST(:cno AS TEXT) IS NULL OR TRIM("CNOSV1") = CAST(:cno AS TEXT))
              AND ((:is_cancel = 1 AND COALESCE(TRIM("STSSV1"), 'A') = 'I')
                   OR (:is_cancel = 0 AND COALESCE(TRIM("STSSV1"), 'A') != 'I'))
            ORDER BY CASE WHEN TRIM(COALESCE("RDCSV1", '')) = '101' THEN 0 ELSE 1 END
            LIMIT 1
        """),
        {"rno": f"406/{dno_pad}", "dno_pad": dno_pad, "cmp": hdr_cmp, "brn": hdr_brn, "cno": hdr_cno or None, "is_cancel": hdr_is_cancel},
    ).mappings().first()

    if not om2_hdr and not st3_hdr:
        return base_resp

    hdr = base_resp["header"]
    cno = (hdr.get("CNOAM1") or (om2_hdr["CNOOM2"] if om2_hdr else "") or "").strip()
    cmp = (hdr.get("CMPAM1") or (om2_hdr["CMPOM2"] if om2_hdr else "99") or "99").strip()
    brn = (hdr.get("BRNAM1") or (om2_hdr["BRNOM2"] if om2_hdr else "00") or "00").strip()
    dep = (hdr.get("DEPAM1") or (om2_hdr["DEPOM2"] if om2_hdr else "62") or "62").strip()
    idt = int(hdr.get("IDTAM1") or (om2_hdr["IDTOM2"] if om2_hdr else 0) or 0)
    idt_s = str(idt).zfill(6) if idt > 0 else "260101"
    gl_period = f"{idt_s[2:4]}/{idt_s[0:2]}"

    # Customer English name & Tax ID / Branch + Account Type & Currency (ARR130 L121-243)
    cm1 = db.execute(
        text('SELECT TRIM(COALESCE("ENMCM1", \'\')) AS enm, TRIM(COALESCE("TA1CM1", \'\')) AS a1, TRIM(COALESCE("TA2CM1", \'\')) AS a2 FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1'),
        {"cno": cno},
    ).mappings().first()
    am3_0000 = db.execute(
        text('SELECT "BFIAM3", "AMPAM3", "DTLAM3", "CRLAM3" FROM iszdta."BIKAM3" WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = \'0000\' LIMIT 1'),
        {"cno": cno},
    ).mappings().first()
    tax_id, cust_branch_label, ind_name, reg_addr = "", "สำนักงานใหญ่", "", ""
    if cno.startswith("1"):
        mas = db.execute(
            text(
                'SELECT TRIM(COALESCE("FNMMAS"::text, \'\')) AS f, TRIM(COALESCE("LNMMAS"::text, \'\')) AS l, '
                'TRIM(COALESCE("DA1MAS"::text, \'\')) AS da1, TRIM(COALESCE("DA2MAS"::text, \'\')) AS da2, '
                'TRIM(COALESCE("DZPMAS"::text, \'\')) AS dzp, TRIM(COALESCE("DTLMAS"::text, \'\')) AS dtl, '
                'TRIM(COALESCE("RA1MAS"::text, \'\')) AS ra1, TRIM(COALESCE("RA2MAS"::text, \'\')) AS ra2, '
                'TRIM(COALESCE("RZPMAS"::text, \'\')) AS rzp, TRIM(COALESCE("RTLMAS"::text, \'\')) AS rtl '
                'FROM iszdta."BIKMAS" '
                'WHERE TRIM(CAST("EPNMAS" AS TEXT)) = :cno '
                '   OR (\'1\' || LPAD(TRIM(CAST("EPNMAS" AS TEXT)), 6, \'0\')) = :cno '
                '   OR (TRIM(COALESCE("ETYMAS"::text, \'\')) || TRIM(CAST("EPNMAS" AS TEXT))) = :cno '
                'LIMIT 1'
            ),
            {"cno": cno},
        ).mappings().first()
        eci = db.execute(
            text(
                'SELECT TRIM(COALESCE("CDNECI"::text, \'\')) FROM iszdta."BIKECI" '
                'WHERE (TRIM(CAST("EPNECI" AS TEXT)) = :cno '
                '   OR (\'1\' || LPAD(TRIM(CAST("EPNECI" AS TEXT)), 6, \'0\')) = :cno '
                '   OR (TRIM(COALESCE("ETYECI"::text, \'\')) || TRIM(CAST("EPNECI" AS TEXT))) = :cno) '
                'AND TRIM("CDCECI") = \'001\' LIMIT 1'
            ),
            {"cno": cno},
        ).scalar()
        tax_id = eci or ""
        if mas:
            ind_name = f"{mas['f']} {mas['l']}".strip()
            reg_addr = " ".join(x for x in [mas["ra1"], mas["ra2"], mas["rzp"], f"โทร. {mas['rtl']}" if mas["rtl"] else ""] if x)
    if not tax_id and am3_0000:
        cand = f"{str(am3_0000['DTLAM3'] or '').strip()}{str(int(am3_0000['CRLAM3'] or 0)) if am3_0000['CRLAM3'] else ''}".strip()
        if cand and cand not in ("00000000", "0"):
            tax_id = cand
        bfi = int(am3_0000["BFIAM3"] or 0)
        if bfi > 0:
            cust_branch_label = f"สาขาที่ {bfi:05d}"
    at_name = db.execute(text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'AT\' AND TRIM("CNOCDE") = :at LIMIT 1'), {"at": f"{cmp}{dep}"}).scalar() or ""

    shp_cno = (
        (st3_hdr["SHPST3"] if st3_hdr else None)
        or (om2_hdr["SHPOM2"] if om2_hdr else None)
        or hdr.get("SHPAM1")
        or cno
    ).strip()
    shp_name = db.execute(
        text('SELECT TRIM("TNMCM1") FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1'),
        {"cno": shp_cno},
    ).scalar() or hdr.get("customer_name") or shp_cno

    sfr_code = ((st3_hdr["SFRST3"] if st3_hdr else None) or (om2_hdr["SFROM2"] if om2_hdr else None) or "").strip()
    sto_code = ((st3_hdr["STOST3"] if st3_hdr else None) or (om2_hdr["STOOM2"] if om2_hdr else None) or "").strip()
    sdt_val = int((st3_hdr["SDTST3"] if st3_hdr else 0) or (om2_hdr["SDTOM2"] if om2_hdr else 0) or idt)
    rfd_val = int((st3_hdr["RFDST3"] if st3_hdr else 0) or idt)
    vte_val = ((st3_hdr["VTEST3"] if st3_hdr else None) or (om2_hdr["VTPOM2"] if om2_hdr else None) or hdr.get("ITPAM1") or ("2" if sv1_row and (sv1_row["RCDSV1"] or "").strip() == "702" else "1")).strip() or "1"
    vat_flag = ((st3_hdr["VATST3"] if st3_hdr else None) or (om2_hdr["VATOM2"] if om2_hdr else None) or (sv1_row["VATSV1"] if sv1_row else "Y") or "Y").strip() or "Y"
    ref_ord_for_vat = int((om2_hdr["RNOOM2"] if om2_hdr else 0) or hdr.get("ORDAM1") or 0)
    if vat_flag == "Y" and ref_ord_for_vat > 0:
        so_psh_row = db.execute(
            text('SELECT COALESCE(NULLIF(TRIM("PSHOM1"), \'\'), \'\') FROM iszdta."BIKOM1" WHERE "ORDOM1" = :ord AND TRIM("CMPOM1") = :cmp LIMIT 1'),
            {"ord": ref_ord_for_vat, "cmp": cmp},
        ).scalar()
        if so_psh_row and str(so_psh_row).strip().upper() == "I":
            vat_flag = "I"

    marks_src = st3_hdr or st3_marks_row
    shipping_marks = [
        ((marks_src[f"S{k:02d}ST3"] if marks_src and f"S{k:02d}ST3" in marks_src else "") or "").strip()
        for k in range(3, 12)
    ]
    rem1_hdr, rem2_hdr, rem3_hdr = shipping_marks[0], shipping_marks[1], shipping_marks[2]
    cyt_code = ((st3_hdr["CYTST3"] if st3_hdr else None) or (om2_hdr["CYTOM2"] if om2_hdr else None) or hdr.get("CYTAM1") or "BHT").strip()
    cyt_name = db.execute(text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CU\' AND TRIM("CNOCDE") = :c LIMIT 1'), {"c": cyt_code}).scalar() or cyt_code

    hdr.update({
        "DCDAM1": "112", "doc_name": "ใบส่งสินค้า", "gl_period": gl_period,
        "customer_name": hdr.get("customer_name") or ind_name or cno,
        "customer_eng_name": cm1["enm"] if cm1 else "",
        "customer_address1": hdr.get("customer_address1") or (cm1["a1"] if cm1 else ""),
        "customer_address2": hdr.get("customer_address2") or (cm1["a2"] if cm1 else ""),
        "customer_reg_address": reg_addr,
        "customer_tax_id": tax_id, "customer_branch_label": cust_branch_label,
        "account_type_code": f"{cmp}-{dep}", "account_type_name": at_name,
        "currency_name": cyt_name,
        "ref_inv_no": ((st3_hdr["INVST3"] if st3_hdr else None) or (om2_hdr["INVOM2"] if om2_hdr else None) or dno_pad).strip(),
        "ref_inv_date_formatted": _fmt_date(rfd_val),
        "ref_inv_amount": float(st3_hdr["RFAST3"] or 0.0) if st3_hdr else 0.0,
        "installment_no": int((st3_hdr["IQTST3"] if st3_hdr else 0) or (om2_hdr["IQTOM2"] if om2_hdr else 0) or 0),
        "installment_total": ((st3_hdr["IQNST3"] if st3_hdr else None) or (om2_hdr["IQNOM2"] if om2_hdr else None) or "").strip(),
        "condition_text": ((st3_hdr["CDTST3"] if st3_hdr else None) or (om2_hdr["CDTOM2"] if om2_hdr else None) or "").strip(),
        "delivery_method": ((st3_hdr["SPRST3"] if st3_hdr else None) or (om2_hdr["SPROM2"] if om2_hdr else None) or "L").strip() or "L",
        "ship_date_formatted": _fmt_date(sdt_val),
        "ship_from": sfr_code,
        "ship_to": sto_code,
        "ship_to_customer": shp_cno,
        "ship_to_customer_name": shp_name,
        "credit_days": int((st3_hdr["CRTST3"] if st3_hdr else None) or (om2_hdr["CRTOM2"] if om2_hdr else None) or hdr.get("CRTAM1") or 30),
        "currency_code": ((st3_hdr["CYTST3"] if st3_hdr else None) or (om2_hdr["CYTOM2"] if om2_hdr else None) or hdr.get("CYTAM1") or "BHT").strip(),
        "exchange_rate": float((st3_hdr["CYRST3"] if st3_hdr else None) or (om2_hdr["CYROM2"] if om2_hdr else None) or hdr.get("CYRAM1") or 1.0),
        "vat_status": vat_flag,
        "vat_type": vte_val,
        "remark1": rem1_hdr,
        "remark2": rem2_hdr,
        "remark3": rem3_hdr,
        "shipping_marks": shipping_marks,
        "is_printed": bool(st3_hdr and (st3_hdr["PRTST3"] or "").strip() == "Y"),
    })

    # Enrich line items with dual-unit SQ2OM2, UP2OM2, RSQOM2, S01ST3, S02ST3, unit names & CVTPM1
    om2_lines = db.execute(
        text("""
            SELECT
                m2."SEQOM2" AS seq_no,
                m2."RNOOM2" AS ref_order_no,
                m2."RSQOM2" AS ref_order_seq,
                m2."RDTOM2" AS ref_order_date,
                TRIM(m2."PRDOM2") AS product_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(m2."PRDOM2")) AS product_name,
                COALESCE(TRIM(p."UT1PM1"), 'ชิ้น') AS unit1_name,
                COALESCE(TRIM(p."UT2PM1"), '') AS unit2_name,
                COALESCE(p."CVTPM1", 0) AS conv_factor,
                COALESCE(TRIM(p."STKPM1"), 'N') AS stock_control,
                COALESCE(TRIM(m2."COLOM2"), '') AS color_code,
                COALESCE(TRIM(m2."SEROM2"), '') AS serial_no,
                COALESCE(NULLIF(TRIM(o1."STYOM1"), ''), TRIM(sty."SNOSTY"), '') AS engine_no,
                COALESCE(m2."SQ1OM2", 0) AS shipped_qty,
                COALESCE(m2."SQ2OM2", 0) AS shipped_qty2,
                COALESCE(m2."UP1OM2", 0) AS unit_price,
                COALESCE(m2."UP2OM2", 0) AS unit_price2,
                COALESCE(m2."PDCOM2", 0) AS discount_pct,
                TRIM(COALESCE(m2."FWHOM2", 'MKS')) AS warehouse,
                COALESCE(TRIM(s3."S01ST3"), '') AS line_remark1,
                COALESCE(TRIM(s3."S02ST3"), '') AS line_remark2,
                COALESCE(o1."QO1OM1", 0) AS order_qty,
                COALESCE(o1."QO2OM1", 0) AS order_qty2,
                COALESCE(o1."BO1OM1", 0) AS current_bo1,
                COALESCE(o1."BO2OM1", 0) AS current_bo2,
                COALESCE(im1.qt1, 0) AS stock_qty1,
                COALESCE(im1.qt2, 0) AS stock_qty2
            FROM iszdta."BIKOM2" m2
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(m2."PRDOM2") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKST3" s3
                ON s3."DNOST3" = m2."DNOOM2" AND s3."SEQST3" = m2."SEQOM2" AND TRIM(s3."DCDST3") = '112'
            LEFT JOIN iszdta."BIKOM1" o1
                ON o1."ORDOM1" = m2."RNOOM2" AND o1."SEQOM1" = m2."RSQOM2" AND TRIM(o1."CMPOM1") = TRIM(m2."CMPOM2")
            LEFT JOIN iszdta."BIKSTY" sty
                ON TRIM(m2."SEROM2") != '' AND TRIM(m2."SEROM2") = TRIM(sty."SERSTY")
            LEFT JOIN LATERAL (
                SELECT COALESCE(SUM("QT1IM1"), 0) AS qt1, COALESCE(SUM("QT2IM1"), 0) AS qt2
                FROM iszdta."BIKIM1" i
                WHERE TRIM(i."CMPIM1") = TRIM(m2."CMPOM2") AND TRIM(i."ITNIM1") = TRIM(m2."PRDOM2")
                  AND TRIM(i."WHSIM1") = TRIM(COALESCE(m2."FWHOM2", 'MKS'))
            ) im1 ON true
            WHERE TRIM(m2."DCDOM2") = '112' AND m2."DNOOM2" = :dno
            ORDER BY m2."SEQOM2" ASC
        """),
        {"dno": dno_num},
    ).mappings().fetchall()

    if om2_lines:
        cyr_h = float(hdr.get("exchange_rate") or 1.0) or 1.0
        enriched_items = []
        for r in om2_lines:
            sq1 = float(r["shipped_qty"] or 0)
            sq2 = float(r["shipped_qty2"] or 0)
            up1 = float(r["unit_price"] or 0)
            up2 = float(r["unit_price2"] or 0)
            pdc = float(r["discount_pct"] or 0)
            cvt = int(r["conv_factor"] or 0)
            bo1, bo2 = float(r["current_bo1"] or 0), float(r["current_bo2"] or 0)
            if cvt > 1:
                m_base = (int(round(sq1)) + int(round(bo1))) * cvt + int(round(sq2)) + int(round(bo2))
                max_e1, max_e2 = m_base // cvt, m_base % cvt
            else:
                max_e1, max_e2 = sq1 + bo1, sq2 + bo2
            amt_thb = round((sq1 * up1 + sq2 * up2) * (1.0 - pdc / 100.0) * cyr_h, 2)
            enriched_items.append({
                "seq_no": int(r["seq_no"] or 1), "ref_order_no": int(r["ref_order_no"] or 0),
                "ref_order_seq": int(r["ref_order_seq"] or 1), "ref_order_date_formatted": _fmt_date(r["ref_order_date"]),
                "product_code": r["product_code"] or "", "product_name": r["product_name"] or "",
                "unit1_name": r["unit1_name"] or "ชิ้น", "unit2_name": r["unit2_name"] or "",
                "conv_factor": cvt, "stock_control": r["stock_control"] or "N",
                "stock_qty1": float(r["stock_qty1"] or 0), "stock_qty2": float(r["stock_qty2"] or 0),
                "color_code": r["color_code"] or "", "serial_no": r["serial_no"] or "",
                "engine_no": r["engine_no"] or "",
                "order_qty": float(r["order_qty"] or 0), "order_qty2": float(r["order_qty2"] or 0),
                "shipped_qty": sq1, "shipped_qty2": sq2, "unit_price": up1, "unit_price2": up2,
                "discount_pct": pdc, "total_amount": amt_thb, "warehouse": r["warehouse"] or "MKS",
                "line_remark1": r["line_remark1"] or "", "line_remark2": r["line_remark2"] or "",
                "current_bo1": bo1, "current_bo2": bo2,
                "max_editable_qty1": max_e1, "max_editable_qty2": max_e2,
            })
        base_resp["items"] = enriched_items

    gross_lines = round(sum(float(i["total_amount"] or 0) for i in base_resp["items"]), 2)
    if vat_flag == "I":
        net_total = gross_lines
        vat_amt = round(float(sv1_row["VAMSV1"]), 2) if sv1_row and sv1_row["VAMSV1"] is not None else round(net_total * 7.0 / 107.0, 2)
        subtotal = round(net_total - vat_amt, 2)
    elif vat_flag == "Y":
        subtotal = gross_lines
        vat_amt = round(float(sv1_row["VAMSV1"]), 2) if sv1_row and sv1_row["VAMSV1"] is not None else round(subtotal * 0.07, 2)
        net_total = round(subtotal + vat_amt, 2)
    else:
        subtotal = gross_lines
        vat_amt = 0.0
        net_total = subtotal
    base_resp["subtotal"] = subtotal
    base_resp["vat_amount"] = vat_amt
    base_resp["net_total"] = net_total
    hdr["total_amount"] = net_total

    # Check precise ARM130 edit/cancel eligibility
    ok_edit, lock_reason = _check_arm130_editable(db, dno_num, doc_no_str)
    if hdr.get("status") in ("I", "C"):
        ok_edit = False
    base_resp["can_edit"] = ok_edit
    base_resp["can_cancel"] = ok_edit
    hdr["can_edit"] = ok_edit
    hdr["can_cancel"] = ok_edit
    hdr["lock_reason"] = lock_reason

    # Fetch GL Journal entries from GSKGT1 ('406') scoped strictly to this 112 document
    doc_is_cancel = 1 if (hdr.get("STSAM1") or (st3_hdr["STSST3"] if st3_hdr else "A") or "A").strip() in ("I", "C") else 0
    gl_rows = db.execute(
        text("""
            SELECT
                g."SEQGT1" AS seq_no,
                g."AGPGT1" || g."ASGGT1" || g."ATPGT1" || TRIM(g."ARNGT1") AS account_code,
                COALESCE(TRIM(ac."TNMAC1"), '') AS account_name,
                TRIM(g."PFXGT1") AS prefix_code,
                TRIM(g."DCRGT1") AS dcr,
                TRIM(g."DCRGT1") AS dr_cr,
                COALESCE(g."AMTGT1", 0) AS amount,
                TRIM(COALESCE(g."NARGT1", '')) AS narration,
                TRIM(COALESCE(g."LNKGT1", 'N')) AS is_posted,
                TRIM(COALESCE(g."STSGT1", 'A')) AS status
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" ac
                ON TRIM(ac."CMPAC1") = TRIM(g."CMPGT1")
               AND ac."AGPAC1" = g."AGPGT1" AND ac."ASGAC1" = g."ASGGT1"
               AND ac."ATPAC1" = g."ATPGT1" AND TRIM(ac."ARNAC1") = TRIM(g."ARNGT1")
            WHERE TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
              AND TRIM(g."DCDGT1") = '406' AND g."DNOGT1" = :dno
              AND TRIM(COALESCE(g."RCDGT1", '112')) IN ('112', '702')
              AND (CAST(:cno AS TEXT) IS NULL OR TRIM(COALESCE(g."RVCGT1", '')) = CAST(:cno AS TEXT))
              AND (CAST(:idt AS INTEGER) IS NULL OR g."DDTGT1" = CAST(:idt AS INTEGER))
              AND ((:is_cancel = 1 AND COALESCE(TRIM(g."STSGT1"), 'A') = 'I')
                   OR (:is_cancel = 0 AND COALESCE(TRIM(g."STSGT1"), 'A') != 'I'))
            ORDER BY g."SEQGT1" ASC
        """),
        {"cmp": cmp, "brn": brn, "dno": dno_num, "cno": cno or None, "idt": idt if idt > 0 else None, "is_cancel": doc_is_cancel},
    ).mappings().fetchall()
    base_resp["gl_entries"] = [
        {
            **dict(gr),
            "amount": float(gr["amount"] or 0.0),
        }
        for gr in gl_rows
    ]
    base_resp["tax_record"] = (
        {
            "tax_doc_code": (sv1_row["RCDSV1"] or "").strip(),
            "tax_doc_no": (sv1_row["RNOSV1"] or "").strip(),
            "tax_date_formatted": _fmt_date(sv1_row["RDVSV1"]),
            "base_amount": float(sv1_row["AT1SV1"] or 0.0),
            "vat_amount": float(sv1_row["VAMSV1"] or 0.0),
            "is_posted": (sv1_row["VUPSV1"] or "N").strip() == "Y",
        }
        if sv1_row
        else None
    )
    return base_resp


def _process_arm130_spool(
    db: Session, user_id: str, cmp: str, brn: str, doc_no_numeric: int, is_reprint: bool = False
) -> str:
    """AS/400 ARM130 ST3PRT + WRUSPP + PRTSPP (ARR130) + RGNSPP spool print flow."""
    dno_pad = str(doc_no_numeric).zfill(6)
    usr = (user_id or "OPUSER").strip()[:10]
    cmp_c = (cmp or "99").strip()[:2]
    brn_c = (brn or "00").strip()[:2]
    now_dt = datetime.datetime.now()
    if is_reprint:
        db.execute(text('UPDATE iszdta."BIKST3" SET "PRTST3" = \'N\' WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno AND COALESCE(TRIM("STSST3"), \'A\') = \'A\''), {"dno": doc_no_numeric})
    db.execute(text('DELETE FROM iszdta."BIKSPP" WHERE TRIM("USRSPP") = :usr AND TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn AND "ORDSPP" = :dno'), {"usr": usr, "cmp": cmp_c, "brn": brn_c, "dno": doc_no_numeric})
    db.execute(
        text('INSERT INTO iszdta."BIKSPP" ("CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP") VALUES (:cmp, :brn, \'112\', :dno, :dte, :tim, :usr, :sts)'),
        {"cmp": cmp_c, "brn": brn_c, "dno": doc_no_numeric, "dte": int(now_dt.strftime("%y%m%d")), "tim": int(now_dt.strftime("%H%M%S")), "usr": usr, "sts": "Y" if is_reprint else "N"},
    )
    db.execute(text('UPDATE iszdta."BIKST3" SET "PRTST3" = \'Y\' WHERE TRIM("DCDST3") = \'112\' AND "DNOST3" = :dno AND COALESCE(TRIM("STSST3"), \'A\') = \'A\''), {"dno": doc_no_numeric})
    db.execute(text('UPDATE iszdta."BIKSV1" SET "PRTSV1" = \'Y\' WHERE TRIM("RNOSV1") IN (:rno, :dno_pad)'), {"rno": f"406/{dno_pad}", "dno_pad": dno_pad})
    db.execute(text('DELETE FROM iszdta."BIKSPP" WHERE TRIM("USRSPP") = :usr AND TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn AND "ORDSPP" = :dno'), {"usr": usr, "cmp": cmp_c, "brn": brn_c, "dno": doc_no_numeric})
    return dno_pad


def reprint_arm130_invoice(
    db: Session, doc_no: str, company_code: Optional[str] = None, branch_code: Optional[str] = None, user_id: str = "OPUSER"
) -> Dict[str, Any]:
    """AS/400 ARM130 RTN009 (SCRN14 -> ST3PRT -> WRUSPP -> PRTSPP -> RGNSPP): Reprint 112 invoice."""
    clean_dno = "".join(filter(str.isdigit, doc_no)) or "0"
    dno_numeric = int(clean_dno) if clean_dno.isdigit() else 0
    row = db.execute(text('SELECT "CMPOM2", "BRNOM2", "STSOM2" FROM iszdta."BIKOM2" WHERE TRIM("DCDOM2") = \'112\' AND "DNOOM2" = :dno ORDER BY "SEQOM2" ASC LIMIT 1'), {"dno": dno_numeric}).mappings().first() if dno_numeric > 0 else None
    if not row or (row["STSOM2"] or "A").strip() in ("I", "C"):
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบส่งสินค้าเลขที่ {doc_no} ที่ใช้งานอยู่สำหรับพิมพ์ซ้ำ")
    dno_pad = _process_arm130_spool(db, user_id, company_code or row["CMPOM2"] or "99", branch_code or row["BRNOM2"] or "00", dno_numeric, is_reprint=True)
    db.commit()
    return {"success": True, "message": f"พิมพ์ใบส่งสินค้าซ้ำเลขที่ {dno_pad} เรียบร้อยแล้ว", "doc_no": dno_pad, "is_printed": True}
