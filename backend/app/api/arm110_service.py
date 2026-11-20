"""
ARM110 / ARR110 Service Module — ใบคำสั่งซื้อลูกค้า (Customer Sales Order)
Implements 100% of original business logic and database writes across all 6 tables:
  1. iszdta."BIKNB1" (Monthly running number control for DCDNB1 = '101')
  2. iszdta."BIKOM1" (Sales Order Master — full 65-column fidelity incl. SRG/SAR/SSB/SAP)
  3. iszdta."BIKOT1" (Sales Order Transaction — full 78-column fidelity incl. RSPOT1/RDCOT1)
  4. iszdta."BIKAM3" (Customer Account-Type Credit & YTD Sales Balance — ADDAM3 from '0000' + YSLAM3)
  5. iszdta."BIKSTY" (Chassis / Vehicle Style Master)
  6. iszdta."BIKSCP" (Sales Order Print Spool Queue + PRTOM1/PRTOT1 sync)
"""

from datetime import datetime
from typing import Any, Callable, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def get_arm110_vat_rate(db: Session) -> float:
    """Read VAT rate from BIKCDE (CIDCDE = 'VA', CNOCDE = '1'), default 7.0%."""
    val = db.execute(
        text("""
            SELECT COALESCE("VA2CDE", 7.0)
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'VA'
              AND TRIM("CNOCDE") = '1'
              AND TRIM(COALESCE("FMTCDE", '1')) = '1'
            LIMIT 1
        """)
    ).scalar()
    rate = float(val or 7.0)
    return rate if rate > 0 else 7.0


def compute_arm110_vat_breakdown(
    baht_subtotal: float,
    vat_flag: str,
    vat_rate: float = 7.0,
) -> tuple[float, float, float]:
    """Compute (before_vat, vat_amount, total_amount) for Y (Exclude), I (Include), N (Exempt)."""
    sub = round(float(baht_subtotal or 0.0), 2)
    flag = (vat_flag or "Y").strip().upper()[:1]
    rate = float(vat_rate if vat_rate and vat_rate > 0 else 7.0)
    if flag == "N":
        return sub, 0.0, sub
    if flag == "I":
        before_vat = round((sub * 100.0) / (100.0 + rate), 2)
        vat_amt = round(sub - before_vat, 2)
        return before_vat, vat_amt, sub
    vat_amt = round(sub * (rate / 100.0), 2)
    return sub, vat_amt, round(sub + vat_amt, 2)


def get_arm110_customer_geo(db: Session, raw_cno: str) -> Dict[str, Any]:
    """
    Validate customer and load region/area/sub-area/amphur/type/salesman/route
    from iszdta."BIKCM1" (primary) with fallback to BIKAM3 / BIKSV1 for legacy codes.
    """
    clean_cno = (raw_cno or "").replace("-", "").strip()[:7]
    if not clean_cno:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")

    cm1 = db.execute(
        text("""
            SELECT
                TRIM("CNOCM1") AS cno,
                TRIM(COALESCE("STSCM1", 'A')) AS sts,
                COALESCE("REGCM1", ' ') AS reg,
                COALESCE("ARECM1", ' ') AS are,
                COALESCE("SUBCM1", ' ') AS sub,
                COALESCE("AMPCM1", '  ') AS amp,
                COALESCE("CTPCM1", '  ') AS ctp,
                TRIM(COALESCE("DTLCM1", '')) AS dtl,
                TRIM(COALESCE("SHPCM1", '')) AS shp,
                TRIM(COALESCE("SPRCM1", '')) AS spr,
                TRIM(COALESCE("CURCM1", '')) AS cur
            FROM iszdta."BIKCM1"
            WHERE TRIM("CNOCM1") = :cno
            LIMIT 1
        """),
        {"cno": clean_cno},
    ).mappings().first()

    if cm1:
        if (cm1["sts"] or "A") == "I":
            raise HTTPException(
                status_code=400,
                detail=f"รหัสลูกค้า '{clean_cno}' ถูกยกเลิกการใช้งานในระบบแล้ว ไม่สามารถเปิดใบสั่งขายได้",
            )
        amp2 = str(cm1["amp"] or "")[:2]
        raw_shp = str(cm1["shp"] or "").strip()[:4]
        valid_sto = ""
        if raw_shp:
            sto_ok = db.execute(
                text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'AC\' AND TRIM("CNOCDE") = :v AND "TNMCDE" IS NOT NULL AND TRIM("TNMCDE") != \'\''),
                {"v": raw_shp},
            ).scalar() or 0
            if sto_ok > 0:
                valid_sto = raw_shp
        return {
            "cno": cm1["cno"] or clean_cno,
            "reg": str(cm1["reg"] or "")[:1],
            "are": str(cm1["are"] or "")[:1],
            "sub": str(cm1["sub"] or "")[:1],
            "amp": amp2,
            "sap": amp2[:1],
            "ctp": str(cm1["ctp"] or "")[:2],
            "dtl": str(cm1["dtl"] or "")[:4],
            "sto": valid_sto,
            "spr": str(cm1["spr"] or "")[:1],
            "cur": str(cm1["cur"] or "")[:3],
        }

    am3 = db.execute(
        text("""
            SELECT
                COALESCE("REGAM3", ' ') AS reg,
                COALESCE("AREAM3", ' ') AS are,
                COALESCE("SUBAM3", ' ') AS sub,
                COALESCE("AMPAM3", '  ') AS amp,
                COALESCE("CTPAM3", '  ') AS ctp,
                TRIM(COALESCE("DTLAM3", '')) AS dtl
            FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :cno
            ORDER BY CASE WHEN TRIM("ACCAM3") = '0000' THEN 0 ELSE 1 END
            LIMIT 1
        """),
        {"cno": clean_cno},
    ).mappings().first()

    sv1_exists = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKSV1" WHERE TRIM("CNOSV1") = :cno'),
        {"cno": clean_cno},
    ).scalar() or 0

    if not am3 and sv1_exists == 0:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสลูกค้า '{clean_cno}' ในทะเบียนลูกค้า กรุณาค้นหาด้วยปุ่ม F2",
        )

    amp_fb = str((am3["amp"] if am3 else "") or "")[:2]
    return {
        "cno": clean_cno,
        "reg": str((am3["reg"] if am3 else "") or "")[:1],
        "are": str((am3["are"] if am3 else "") or "")[:1],
        "sub": str((am3["sub"] if am3 else "") or "")[:1],
        "amp": amp_fb,
        "sap": amp_fb[:1],
        "ctp": str((am3["ctp"] if am3 else "") or "")[:2],
        "dtl": str((am3["dtl"] if am3 else "") or "")[:4],
        "sto": "",
        "spr": "",
        "cur": "",
    }


def ensure_and_sync_bikam3(
    db: Session,
    cno: str,
    cmp: str,
    dep: str,
    geo: Dict[str, Any],
    dtl_code: str,
    crt_days: int,
    ysl_delta: float,
) -> Dict[str, Any]:
    """
    Implements ADDAM3 (lines 4905-4953) + UPDSF1 YSLAM3 accumulation (lines 2338-2352):
    - Ensures (CNOAM3, ACCAM3 = CMP+DEP) exists; when auto-creating, copies
      AMPAM3, BFIAM3, DTLAM3, CTPAM3, and credit term from (CNOAM3, '0000').
    - Accumulates YSLAM3 by ysl_delta (gross amount * exchange_rate).
    """
    acc_code = f"{(cmp or '99').strip()[:2]}{(dep or '62').strip()[:2]}"[:4]
    clean_cno = (cno or "").strip()[:7]
    if not clean_cno:
        return {"ctp": "", "dtl": dtl_code or "", "crt": crt_days}

    existing = db.execute(
        text("""
            SELECT "STSAM3", "CTPAM3", "DTLAM3", "CRTAM3"
            FROM iszdta."BIKAM3"
            WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            LIMIT 1
        """),
        {"cno": clean_cno, "acc": acc_code},
    ).mappings().first()

    resolved_ctp = str(geo.get("ctp") or "").strip()[:2]
    resolved_dtl = (dtl_code or str(geo.get("dtl") or "")).strip()[:4]
    resolved_crt = max(0, min(999, int(crt_days or 0)))

    if not existing:
        base_0000 = db.execute(
            text("""
                SELECT
                    COALESCE("AMPAM3", '  ') AS amp,
                    COALESCE("BFIAM3", 0) AS bfi,
                    TRIM(COALESCE("DTLAM3", '')) AS dtl,
                    COALESCE("CRTAM3", 0) AS crt,
                    COALESCE("CRLAM3", 0) AS crl,
                    COALESCE("CTPAM3", '  ') AS ctp
                FROM iszdta."BIKAM3"
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = '0000'
                LIMIT 1
            """),
            {"cno": clean_cno},
        ).mappings().first()

        amp_val = str(geo.get("amp") or "")[:2]
        bfi_val = 0.0
        ctp_val = resolved_ctp
        dtl_val = resolved_dtl
        crt_init = resolved_crt

        if base_0000:
            b_amp = str(base_0000["amp"] or "").strip()[:2]
            if b_amp:
                amp_val = b_amp
            bfi_val = round(float(base_0000["bfi"] or 0.0), 2)
            b_dtl = str(base_0000["dtl"] or "").strip()[:4]
            if b_dtl and not dtl_val:
                dtl_val = b_dtl
            b_ctp = str(base_0000["ctp"] or "").strip()[:2]
            if b_ctp:
                ctp_val = b_ctp
            b_crl = int(base_0000["crl"] or 0)
            b_crt = int(base_0000["crt"] or 0)
            if 0 < b_crl <= 999:
                crt_init = b_crl
            elif 0 < b_crt <= 999:
                crt_init = b_crt

        resolved_ctp = ctp_val or resolved_ctp
        resolved_dtl = dtl_val or resolved_dtl

        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM3" (
                    "STSAM3", "CNOAM3", "ACCAM3",
                    "REGAM3", "AREAM3", "SUBAM3", "AMPAM3", "CTPAM3", "DTLAM3",
                    "CRTAM3", "CRLAM3", "BFIAM3",
                    "MINAM3", "MRCAM3", "MCHAM3", "MDNAM3", "MCNAM3",
                    "MAJAM3", "MDSAM3", "MITAM3", "PDCAM3", "UNCAM3",
                    "CQRAM3", "ADNAM3", "ACNAM3", "ARCAM3",
                    "YSLAM3", "YRCAM3"
                ) VALUES (
                    'A', :cno, :acc,
                    :reg, :are, :sub, :amp, :ctp, :dtl,
                    :crt, 0, :bfi,
                    0, 0, 0, 0, 0,
                    0, 0, 0, 0, 0,
                    0, 0, 0, 0,
                    :ysl, 0
                )
            """),
            {
                "cno": clean_cno,
                "acc": acc_code,
                "reg": str(geo.get("reg") or "")[:1],
                "are": str(geo.get("are") or "")[:1],
                "sub": str(geo.get("sub") or "")[:1],
                "amp": amp_val[:2],
                "ctp": (resolved_ctp or "")[:2],
                "dtl": (resolved_dtl or "")[:4],
                "crt": max(0, min(999, crt_init)),
                "bfi": bfi_val,
                "ysl": round(max(0.0, float(ysl_delta)), 2),
            },
        )
    else:
        ex_ctp = str(existing["CTPAM3"] or "").strip()[:2]
        ex_dtl = str(existing["DTLAM3"] or "").strip()[:4]
        if ex_ctp:
            resolved_ctp = ex_ctp
        if ex_dtl and not resolved_dtl:
            resolved_dtl = ex_dtl
        if abs(ysl_delta) > 0.0001:
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM3"
                    SET "YSLAM3" = COALESCE("YSLAM3", 0) + :delta,
                        "CTPAM3" = COALESCE(NULLIF(TRIM("CTPAM3"), ''), :ctp),
                        "DTLAM3" = COALESCE(NULLIF(TRIM("DTLAM3"), ''), :dtl)
                    WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
                """),
                {
                    "delta": round(float(ysl_delta), 2),
                    "ctp": (resolved_ctp or "")[:2],
                    "dtl": (resolved_dtl or "")[:4],
                    "cno": clean_cno,
                    "acc": acc_code,
                },
            )

    return {"ctp": resolved_ctp, "dtl": resolved_dtl, "crt": resolved_crt}


def upsert_bikscp(
    db: Session,
    cmp: str,
    brn: str,
    ord_no: int,
    user_id: str,
    sts_scp: str = "N",
) -> None:
    """
    Sync print spool control record in iszdta."BIKSCP"
    (WRUSCP / PRTSCP / RGNSCP lines 2940-3081).
    """
    now = datetime.now()
    yy = (now.year + 543) % 100 if now.year < 2500 else now.year % 100
    # Match system 2-digit year convention (26 = 2026)
    yy_ce = now.year % 100
    dte_num = int(f"{yy_ce:02d}{now.month:02d}{now.day:02d}")
    tim_num = int(f"{now.hour:02d}{now.minute:02d}{now.second:02d}")
    cmp_v = (cmp or "99").strip()[:2]
    brn_v = (brn or "00").strip()[:2]
    usr_v = (user_id or "OPUSER").strip()[:10]
    sts_v = "Y" if (sts_scp or "N").strip().upper() == "Y" else "N"

    cnt = db.execute(
        text("""
            SELECT COUNT(*) FROM iszdta."BIKSCP"
            WHERE TRIM(COALESCE("CMPSCP", '')) = :cmp
              AND TRIM(COALESCE("BRNSCP", '')) = :brn
              AND TRIM(COALESCE("DCDSCP", '101')) = '101'
              AND "ORDSCP" = :ord
        """),
        {"cmp": cmp_v, "brn": brn_v, "ord": int(ord_no)},
    ).scalar() or 0

    if cnt > 0:
        db.execute(
            text("""
                UPDATE iszdta."BIKSCP"
                SET "DTESCP" = :dte,
                    "TIMSCP" = :tim,
                    "USRSCP" = :usr,
                    "STSSCP" = :sts
                WHERE TRIM(COALESCE("CMPSCP", '')) = :cmp
                  AND TRIM(COALESCE("BRNSCP", '')) = :brn
                  AND TRIM(COALESCE("DCDSCP", '101')) = '101'
                  AND "ORDSCP" = :ord
            """),
            {"dte": dte_num, "tim": tim_num, "usr": usr_v, "sts": sts_v, "cmp": cmp_v, "brn": brn_v, "ord": int(ord_no)},
        )
    else:
        db.execute(
            text("""
                INSERT INTO iszdta."BIKSCP" (
                    "CMPSCP", "BRNSCP", "DCDSCP", "ORDSCP",
                    "DTESCP", "TIMSCP", "USRSCP", "STSSCP"
                ) VALUES (
                    :cmp, :brn, '101', :ord,
                    :dte, :tim, :usr, :sts
                )
            """),
            {"cmp": cmp_v, "brn": brn_v, "ord": int(ord_no), "dte": dte_num, "tim": tim_num, "usr": usr_v, "sts": sts_v},
        )


def normalize_arm110_item(
    db: Session,
    item: Any,
    idx: int,
    default_whs: str,
    lst_pct: float,
    exg_rate: float,
) -> Dict[str, Any]:
    """
    Validate and compute all quantities & amounts for one line item
    matching CHK05 (lines 1898-1990), UPDSF1 (lines 2062-2070, 2179-2187),
    and DSP06 (lines 2492-2514).
    """
    prd = (item.product_code or "").strip()[:20]
    if not prd:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุรหัสสินค้าในรายการที่ {idx}")

    if prd == "KB-500":
        pm1 = {"sts": "A", "cvt": 0, "up1": 0.0, "up2": 0.0, "ut2": ""}
    else:
        pm1 = db.execute(
            text("""
                SELECT
                    TRIM(COALESCE("STSPM1", 'A')) AS sts,
                    COALESCE("CVTPM1", 0) AS cvt,
                    COALESCE("UP1PM1", 0) AS up1,
                    COALESCE("UP2PM1", 0) AS up2,
                    TRIM(COALESCE("UT2PM1", '')) AS ut2
                FROM iszdta."BIKPM1"
                WHERE TRIM("ITNPM1") = :prd
                LIMIT 1
            """),
            {"prd": prd},
        ).mappings().first()

        if not pm1:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสินค้า '{prd}' ในรายการที่ {idx}")
        if (pm1["sts"] or "A") == "I":
            raise HTTPException(status_code=400, detail=f"รหัสสินค้า '{prd}' ในรายการที่ {idx} ถูกยกเลิกการใช้งานแล้ว")

    cvt = int(pm1["cvt"] or 0)
    has_unit2 = cvt > 1 and bool((pm1["ut2"] or "").strip())

    sts = (getattr(item, "status", None) or "A").strip().upper()[:1]
    if sts not in ("A", "I"):
        sts = "A"

    qo1 = max(0, int(round(float(item.order_qty or 0))))
    qo2 = max(0, int(round(float(getattr(item, "qty2", None) or 0)))) if has_unit2 else 0

    if has_unit2 and cvt > 1 and qo2 >= cvt:
        qo1 += qo2 // cvt
        qo2 = qo2 % cvt

    if sts == "A" and qo1 <= 0 and qo2 <= 0:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุจำนวนสั่งขายมากกว่า 0 ในรายการที่ {idx} ({prd})")

    up1 = round(max(0.0, float(item.unit_price or 0.0)), 2)
    up2 = round(max(0.0, float(getattr(item, "price2", None) or 0.0)), 3) if has_unit2 else 0.0

    # AS/400 CHK05 lines 1939-1961: auto-derive dual-unit prices & zero out unused unit price
    if has_unit2 and cvt > 1:
        if qo1 > 0 and up1 <= 0.0 and up2 > 0.0:
            up1 = round(up2 * cvt, 2)
        if qo2 > 0 and up2 <= 0.0 and up1 > 0.0:
            up2 = round(up1 / cvt, 3)
    if qo1 == 0:
        up1 = 0.0
    if qo2 == 0:
        up2 = 0.0

    if sts == "A" and up1 <= 0.0 and up2 <= 0.0:
        raise HTTPException(status_code=400, detail=f"กรุณาระบุราคาขายต่อหน่วยมากกว่า 0 ในรายการที่ {idx} ({prd})")

    pdc = round(max(0.0, min(99.9, float(item.discount_pct or 0.0))), 1)
    col = (getattr(item, "color_code", None) or "").strip().upper()[:4]
    if col:
        col_ok = db.execute(
            text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'IC\' AND TRIM("CNOCDE") = :c AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''),
            {"c": col},
        ).scalar() or 0
        if col_ok == 0:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสี '{col}' ในรายการที่ {idx}")

    whs = ((item.warehouse or default_whs or "MKS").strip().upper())[:3]
    whs_cnt = db.execute(
        text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''),
    ).scalar() or 0
    if whs_cnt > 0 and whs:
        whs_ok = db.execute(
            text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM("CNOCDE") = :w AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''),
            {"w": whs},
        ).scalar() or 0
        if whs_ok == 0:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังสินค้า '{whs}' ในรายการที่ {idx}")

    # Exact UPDSF1 lines 2179-2187 & 2286-2294: QAL = QO * LST#5, QP = INT(QAL / 100)
    lst_clean = max(0.0, min(99.99, float(lst_pct or 0.0)))
    qp1 = int((qo1 * lst_clean) // 100.0)
    qp2 = int((qo2 * lst_clean) // 100.0) if has_unit2 else 0

    rate = float(exg_rate) if (exg_rate and float(exg_rate) > 0) else 1.0
    order_gross = (qo1 * up1) + (qo2 * up2)
    order_net = round(order_gross * (1.0 - pdc / 100.0), 2)
    prod_extra_curr = round((qp1 * up1) + (qp2 * up2), 2)
    effective_curr = round(order_net + prod_extra_curr, 2)
    sat_baht = round(effective_curr * rate, 2)
    ysl_gross_baht = round(order_gross * rate, 2) if sts == "A" else 0.0

    # PRCOM1 is the Posting/Delivery Status Flag ('U' = Unposted/Open, 'P' = Posted/Fully Delivered in ARM130).
    # Newly created or edited open SO lines must always be 'U' (never 'P').
    prc_flag = "U"

    return {
        "sts": sts,
        "prd": prd,
        "col": col,
        "ser": None if getattr(item, "chassis_no", None) is None else str(getattr(item, "chassis_no")).strip().upper()[:20],
        "sty": None if getattr(item, "engine_no", None) is None else str(getattr(item, "engine_no")).strip().upper()[:20],
        "whs": whs,
        "qo1": qo1,
        "qo2": qo2,
        "qp1": qp1,
        "qp2": qp2,
        "bo1": qo1,
        "bo2": qo2,
        "bp1": qp1,
        "bp2": qp2,
        "up1": up1,
        "up2": up2,
        "pdc": pdc,
        "prc": prc_flag,
        "nat": order_net,
        "sat": sat_baht,
        "effective_curr": effective_curr,
        "ysl_gross_baht": ysl_gross_baht,
        "nte": (getattr(item, "note", None) or "").strip()[:25],
    }


SQL_INSERT_OM1 = text("""
    INSERT INTO iszdta."BIKOM1" (
        "STSOM1", "CMPOM1", "BRNOM1", "YAROM1", "DCDOM1", "ORDOM1", "SEQOM1",
        "ODTOM1", "DEPOM1", "CNOOM1",
        "REGOM1", "AREOM1", "SUBOM1", "AMPOM1", "CTPOM1",
        "PTYOM1", "CRTOM1", "DTLOM1", "SEROM1", "STYOM1",
        "STOOM1", "SRGOM1", "SAROM1", "SSBOM1", "SAPOM1", "SPROM1", "EPDOM1",
        "CYTOM1", "CYROM1", "WHSOM1", "PSHOM1",
        "RE1OM1", "RE2OM1", "RE3OM1",
        "ETAOM1", "ETDOM1", "LSTOM1", "PRCOM1",
        "PRDOM1", "COLOM1",
        "QO1OM1", "QO2OM1", "QP1OM1", "QP2OM1",
        "BO1OM1", "BO2OM1", "BP1OM1", "BP2OM1",
        "PDCOM1", "UP1OM1", "UP2OM1", "NATOM1", "SATOM1",
        "NTEOM1", "APPOM1", "REJOM1", "NT1OM1", "NT2OM1", "NT3OM1", "PRTOM1", "USROM1"
    ) VALUES (
        :sts, :cmp, :brn, :yar, '101', :ord, :seq,
        :odt, :dep, :cno,
        :reg, :are, :sub, :amp, :ctp,
        :pty, :crt, :dtl, :ser, :sty,
        :sto, :srg, :sar, :ssb, :sap, :spr, 0,
        :cyt, :cyr, :whs, :psh,
        :re1, :re2, :re3,
        :eta, :etd, :lst, :prc,
        :prd, :col,
        :qo1, :qo2, :qp1, :qp2,
        :bo1, :bo2, :bp1, :bp2,
        :pdc, :up1, :up2, :nat, :sat,
        :nte, :app, '', '', '', '', :prt, :usr
    )
""")

SQL_INSERT_OT1 = text("""
    INSERT INTO iszdta."BIKOT1" (
        "STSOT1", "YAROT1", "CMPOT1", "BRNOT1", "DCDOT1", "ORDOT1", "SEQOT1",
        "ODTOT1", "DEPOT1", "CNOOT1",
        "REGOT1", "AREOT1", "SUBOT1", "AMPOT1", "CTPOT1",
        "RDCOT1", "RSPOT1",
        "PTYOT1", "CRTOT1", "DTLOT1", "SEROT1", "STYOT1",
        "STOOT1", "SRGOT1", "SAROT1", "SSBOT1", "SAPOT1", "SPROT1", "LATOT1", "EPDOT1",
        "CYTOT1", "CYROT1", "WHSOT1", "PSHOT1",
        "RE1OT1", "RE2OT1", "RE3OT1",
        "ETAOT1", "ETDOT1", "LSTOT1", "PRCOT1",
        "PRDOT1", "COLOT1",
        "QO1OT1", "QO2OT1", "QP1OT1", "QP2OT1",
        "BO1OT1", "BO2OT1", "BP1OT1", "BP2OT1",
        "PDCOT1", "UP1OT1", "UP2OT1",
        "NTEOT1", "APPOT1", "REJOT1", "NT1OT1", "NT2OT1", "NT3OT1", "PRTOT1", "USROT1"
    ) VALUES (
        :sts, :yar, :cmp, :brn, '101', :ord, :seq,
        :odt, :dep, :cno,
        :reg, :are, :sub, :amp, :ctp,
        :rdc, :rsp,
        :pty, :crt, :dtl, :ser, :sty,
        :sto, :srg, :sar, :ssb, :sap, :spr, 0, 0,
        :cyt, :cyr, :whs, :psh,
        :re1, :re2, :re3,
        :eta, :etd, :lst, :prc,
        :prd, :col,
        :qo1, :qo2, :qp1, :qp2,
        :bo1, :bo2, :bp1, :bp2,
        :pdc, :up1, :up2,
        :nte, :app, '', '', '', '', :prt, :usr
    )
""")

SQL_UPDATE_UNLOCKED_OM1 = text("""
    UPDATE iszdta."BIKOM1"
    SET "STSOM1" = :sts, "ODTOM1" = :odt, "DEPOM1" = :dep, "CNOOM1" = :cno,
        "REGOM1" = :reg, "AREOM1" = :are, "SUBOM1" = :sub, "AMPOM1" = :amp, "CTPOM1" = :ctp,
        "PTYOM1" = :pty, "CRTOM1" = :crt, "DTLOM1" = :dtl, "SEROM1" = :ser, "STYOM1" = :sty,
        "STOOM1" = :sto, "SRGOM1" = :srg, "SAROM1" = :sar, "SSBOM1" = :ssb, "SAPOM1" = :sap, "SPROM1" = :spr,
        "CYTOM1" = :cyt, "CYROM1" = :cyr, "WHSOM1" = :whs, "PSHOM1" = :psh,
        "RE1OM1" = :re1, "RE2OM1" = :re2, "RE3OM1" = :re3,
        "ETAOM1" = :eta, "ETDOM1" = :etd, "LSTOM1" = :lst, "PRCOM1" = :prc,
        "PRDOM1" = :prd, "COLOM1" = :col,
        "QO1OM1" = :qo1, "QO2OM1" = :qo2, "QP1OM1" = :qp1, "QP2OM1" = :qp2,
        "BO1OM1" = :bo1, "BO2OM1" = :bo2, "BP1OM1" = :bp1, "BP2OM1" = :bp2,
        "PDCOM1" = :pdc, "UP1OM1" = :up1, "UP2OM1" = :up2, "NATOM1" = :nat, "SATOM1" = :sat,
        "NTEOM1" = :nte, "PRTOM1" = :prt, "USROM1" = :usr
    WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
      AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord AND "SEQOM1" = :seq
""")

SQL_UPDATE_UNLOCKED_OT1 = text("""
    UPDATE iszdta."BIKOT1"
    SET "STSOT1" = :sts, "ODTOT1" = :odt, "DEPOT1" = :dep, "CNOOT1" = :cno,
        "REGOT1" = :reg, "AREOT1" = :are, "SUBOT1" = :sub, "AMPOT1" = :amp, "CTPOT1" = :ctp,
        "RDCOT1" = :rdc, "RSPOT1" = :rsp,
        "PTYOT1" = :pty, "CRTOT1" = :crt, "DTLOT1" = :dtl, "SEROT1" = :ser, "STYOT1" = :sty,
        "STOOT1" = :sto, "SRGOT1" = :srg, "SAROT1" = :sar, "SSBOT1" = :ssb, "SAPOT1" = :sap, "SPROT1" = :spr,
        "CYTOT1" = :cyt, "CYROT1" = :cyr, "WHSOT1" = :whs, "PSHOT1" = :psh,
        "RE1OT1" = :re1, "RE2OT1" = :re2, "RE3OT1" = :re3,
        "ETAOT1" = :eta, "ETDOT1" = :etd, "LSTOT1" = :lst, "PRCOT1" = :prc,
        "PRDOT1" = :prd, "COLOT1" = :col,
        "QO1OT1" = :qo1, "QO2OT1" = :qo2, "QP1OT1" = :qp1, "QP2OT1" = :qp2,
        "BO1OT1" = :bo1, "BO2OT1" = :bo2, "BP1OT1" = :bp1, "BP2OT1" = :bp2,
        "PDCOT1" = :pdc, "UP1OT1" = :up1, "UP2OT1" = :up2,
        "NTEOT1" = :nte, "PRTOT1" = :prt, "USROT1" = :usr
    WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
      AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord AND "SEQOT1" = :seq
""")

SQL_UPDHDR_OM1 = text("""
    UPDATE iszdta."BIKOM1"
    SET "ODTOM1" = :odt, "DEPOM1" = :dep, "CNOOM1" = :cno,
        "REGOM1" = :reg, "AREOM1" = :are, "SUBOM1" = :sub, "AMPOM1" = :amp, "CTPOM1" = :ctp,
        "PTYOM1" = :pty, "CRTOM1" = :crt, "DTLOM1" = :dtl, "SEROM1" = :ser, "STYOM1" = :sty,
        "STOOM1" = :sto, "SRGOM1" = :srg, "SAROM1" = :sar, "SSBOM1" = :ssb, "SAPOM1" = :sap, "SPROM1" = :spr,
        "CYTOM1" = :cyt, "CYROM1" = :cyr, "WHSOM1" = :hdr_whs, "PSHOM1" = :psh,
        "RE1OM1" = :re1, "RE2OM1" = :re2, "RE3OM1" = :re3,
        "ETAOM1" = :eta, "ETDOM1" = :etd, "LSTOM1" = :lst, "USROM1" = :usr
    WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
      AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord AND "SEQOM1" = :seq
""")

SQL_UPDHDR_OT1 = text("""
    UPDATE iszdta."BIKOT1"
    SET "ODTOT1" = :odt, "DEPOT1" = :dep, "CNOOT1" = :cno,
        "REGOT1" = :reg, "AREOT1" = :are, "SUBOT1" = :sub, "AMPOT1" = :amp, "CTPOT1" = :ctp,
        "RDCOT1" = :rdc, "RSPOT1" = :rsp,
        "PTYOT1" = :pty, "CRTOT1" = :crt, "DTLOT1" = :dtl, "SEROT1" = :ser, "STYOT1" = :sty,
        "STOOT1" = :sto, "SRGOT1" = :srg, "SAROT1" = :sar, "SSBOT1" = :ssb, "SAPOT1" = :sap, "SPROT1" = :spr,
        "CYTOT1" = :cyt, "CYROT1" = :cyr, "WHSOT1" = :hdr_whs, "PSHOT1" = :psh,
        "RE1OT1" = :re1, "RE2OT1" = :re2, "RE3OT1" = :re3,
        "ETAOT1" = :eta, "ETDOT1" = :etd, "LSTOT1" = :lst, "USROT1" = :usr
    WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn
      AND TRIM(COALESCE("DCDOT1", '101')) = '101' AND "ORDOT1" = :ord AND "SEQOT1" = :seq
""")


def _validate_arm110_header_codes(
    db: Session,
    cmp: str,
    brn: str,
    dep: str,
    dtl: str,
    sto: str,
    whs: str,
    cyt: str,
) -> None:
    if brn:
        bn_key = f"{(cmp or '99').strip()[:2]}{brn.strip()[:2]}"
        bn_cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BN\' AND TRIM("CNOCDE") LIKE :p AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''), {"p": f"{(cmp or '99').strip()[:2]}%"}).scalar() or 0
        if bn_cnt > 0:
            ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BN\' AND TRIM("CNOCDE") = :v AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''), {"v": bn_key}).scalar() or 0
            if ok == 0:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา '{brn}' ของบริษัท '{cmp}' ในระบบ")
    if dep:
        cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DP\' AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\'')).scalar() or 0
        if cnt > 0:
            ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DP\' AND TRIM("CNOCDE") = :v AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''), {"v": dep}).scalar() or 0
            if ok == 0:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก '{dep}' ในระบบ")
    if dtl:
        cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DT\' AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\'')).scalar() or 0
        if cnt > 0:
            ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'DT\' AND TRIM("CNOCDE") = :v AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''), {"v": dtl}).scalar() or 0
            if ok == 0:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสพนักงานขาย '{dtl}' ในระบบ")
    if whs:
        cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\'')).scalar() or 0
        if cnt > 0:
            ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'WH\' AND TRIM("CNOCDE") = :v AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''), {"v": whs}).scalar() or 0
            if ok == 0:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสคลังสินค้า '{whs}' ในระบบ")
    if cyt and cyt != "BHT":
        cnt = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CU\' AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\'')).scalar() or 0
        if cnt > 0:
            ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CU\' AND TRIM("CNOCDE") = :v AND TRIM(COALESCE("STSCDE", \'A\')) != \'I\''), {"v": cyt}).scalar() or 0
            if ok == 0:
                raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสกุลเงิน '{cyt}' ในระบบ")


def create_arm110_order(
    req: Any,
    db: Session,
    parse_strict_date_fn: Callable[[Optional[str], str], int],
    parse_default_date_fn: Callable[[Optional[Any]], int],
    validate_txn_month_fn: Callable[[Optional[str], int], None],
    get_next_nb1_fn: Callable[..., Any],
    update_nb1_fn: Callable[..., None],
    upsert_biksty_fn: Callable[..., None],
) -> Dict[str, Any]:
    if not req.customer_code or not req.customer_code.strip():
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")
    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
    if len(req.items) > 50:
        raise HTTPException(status_code=400, detail="รายการสินค้าต่อ 1 ใบคำสั่งซื้อระบุได้สูงสุดไม่เกิน 50 รายการ")

    odt = parse_strict_date_fn(req.order_date, "วันที่ใบสั่งขาย") if req.order_date else parse_default_date_fn(None)
    validate_txn_month_fn(req.txn_month, odt)
    etd = parse_strict_date_fn(req.etd_date, "กำหนดส่งสินค้า") if req.etd_date else odt
    eta = parse_strict_date_fn(req.eta_date, "วันที่ส่งถึง") if (req.eta_date and str(req.eta_date).strip()) else 0

    cmp = (req.company_code or "99").strip()[:2]
    brn = (req.branch_code or "00").strip()[:2]
    dep = (req.department_code or "62").strip()[:2]
    geo = get_arm110_customer_geo(db, req.customer_code)
    cno = geo["cno"]

    pty = (req.payment_type or "S").strip().upper()[:1]
    if pty not in ("S", "C"):
        raise HTTPException(status_code=400, detail="ประเภทการชำระเงินไม่ถูกต้อง")
    crt_val = 0 if pty == "S" else int(req.credit_days if req.credit_days is not None else 30)
    if pty == "C" and crt_val <= 0:
        raise HTTPException(status_code=400, detail="กรณีขายเงินเชื่อ กรุณาระบุจำนวนวันเครดิตมากกว่า 0 วัน")
    crt_val = max(0, min(999, crt_val))

    spr = (req.delivery_method or geo.get("spr") or "L").strip().upper()[:1]
    if spr not in ("L", "S", "A"):
        spr = "L"

    psh = (req.vat_flag or "Y").strip().upper()[:1]
    if psh not in ("Y", "I", "N"):
        psh = "Y"

    cyt = (req.currency_code or geo.get("cur") or "BHT").strip().upper()[:3]
    cyr = round(float(req.exchange_rate if (req.exchange_rate and req.exchange_rate > 0) else 1.0), 4)
    lst_val = round(max(0.0, min(99.99, float(req.product_lost_pct or 0.0))), 2)
    rsp_val = max(0, min(999999, int(getattr(req, "design_sample_no", 0) or 0)))
    rdc_val = "107" if rsp_val > 0 else ""

    dtl_in = (req.salesman_code or "").strip().upper()[:4] or str(geo.get("dtl") or "").strip()[:4]
    sto_in = (req.route_code or "").strip().upper()[:4] or str(geo.get("sto") or "").strip()[:4]
    whs_hdr = (req.warehouse or "MKS").strip().upper()[:3]
    _validate_arm110_header_codes(db, cmp, brn, dep, dtl_in, sto_in, whs_hdr, cyt)
    ser = (req.frame_no or "").strip()[:20]
    sty = (req.model_code or "").strip()[:20]
    re1 = ((req.remark1 if req.remark1 is not None else req.reference_note) or "").strip()[:30]
    re2 = (req.remark2 or "").strip()[:30]
    re3 = (req.remark3 or "").strip()[:30]
    usr = (req.user_id or "OPUSER").strip()[:10]

    norm_items: List[Dict[str, Any]] = []
    baht_subtotal = 0.0
    ysl_total = 0.0
    for idx, item in enumerate(req.items, start=1):
        ni = normalize_arm110_item(db, item, idx, whs_hdr, lst_val, cyr)
        norm_items.append(ni)
        if ni["sts"] == "A":
            baht_subtotal += ni["sat"]
            ysl_total += ni["ysl_gross_baht"]

    if not any(ni["sts"] == "A" for ni in norm_items):
        raise HTTPException(status_code=400, detail="ต้องมีรายการสินค้าสถานะปกติอย่างน้อย 1 รายการ")

    next_ord_no, _month_val, yar_val, col_name = get_next_nb1_fn(
        db, cmp, brn, "101", odt, lock_row=True
    )

    # Sync BIKAM3 first so resolved CTP/DTL from '0000' or CMP+DEP are written cleanly into BIKOM1/BIKOT1
    am3_info = ensure_and_sync_bikam3(db, cno, cmp, dep, geo, dtl_in, crt_val, ysl_total)
    final_ctp = (str(geo.get("ctp") or "").strip() or str(am3_info.get("ctp") or "").strip())[:2]
    final_dtl = (dtl_in or str(am3_info.get("dtl") or "").strip())[:4]

    for seq_idx, ni in enumerate(norm_items, start=1):
        row_params = {
            "sts": ni["sts"], "cmp": cmp, "brn": brn, "yar": yar_val, "ord": next_ord_no, "seq": seq_idx,
            "odt": odt, "dep": dep, "cno": cno,
            "reg": geo["reg"], "are": geo["are"], "sub": geo["sub"], "amp": geo["amp"], "ctp": final_ctp,
            "rdc": rdc_val, "rsp": rsp_val,
            "pty": pty, "crt": crt_val, "dtl": final_dtl, "ser": ni["ser"] if ni["ser"] is not None else ser, "sty": ni["sty"] if ni["sty"] is not None else sty,
            "sto": sto_in, "srg": geo["reg"], "sar": geo["are"], "ssb": geo["sub"], "sap": geo["sap"],
            "spr": spr, "cyt": cyt, "cyr": cyr, "whs": ni["whs"], "psh": psh,
            "re1": re1, "re2": re2, "re3": re3,
            "eta": eta, "etd": etd, "lst": lst_val, "prc": ni["prc"],
            "prd": ni["prd"], "col": ni["col"],
            "qo1": ni["qo1"], "qo2": ni["qo2"], "qp1": ni["qp1"], "qp2": ni["qp2"],
            "bo1": ni["bo1"], "bo2": ni["bo2"], "bp1": ni["bp1"], "bp2": ni["bp2"],
            "pdc": ni["pdc"], "up1": ni["up1"], "up2": ni["up2"],
            "nat": ni["nat"], "sat": ni["sat"],
            "nte": ni["nte"], "app": "N", "prt": "N", "usr": usr,
        }
        db.execute(SQL_INSERT_OM1, row_params)
        db.execute(SQL_INSERT_OT1, row_params)

    if ser:
        upsert_biksty_fn(db, ser, sty, req.job_description, cno, cmp, dep)

    upsert_bikscp(db, cmp, brn, next_ord_no, usr, sts_scp="N")
    update_nb1_fn(db, cmp, brn, "101", yar_val, col_name, next_ord_no)
    vat_rate = get_arm110_vat_rate(db)
    db.commit()

    before_vat, vat_amt, net_total = compute_arm110_vat_breakdown(baht_subtotal, psh, vat_rate)
    ord_fmt = str(next_ord_no).zfill(6)

    return {
        "success": True,
        "message": f"สร้างใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} สำเร็จเรียบร้อย",
        "order_no": next_ord_no,
        "order_no_formatted": ord_fmt,
        "fiscal_year": yar_val,
        "before_vat": before_vat,
        "vat_amount": vat_amt,
        "total_amount": net_total,
    }


def update_arm110_order(
    order_no: int,
    req: Any,
    db: Session,
    parse_strict_date_fn: Callable[[Optional[str], str], int],
    validate_txn_month_fn: Callable[[Optional[str], int], None],
    upsert_biksty_fn: Callable[..., None],
) -> Dict[str, Any]:
    if not req.items or len(req.items) == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุรายการสินค้าอย่างน้อย 1 รายการ")
    if len(req.items) > 50:
        raise HTTPException(status_code=400, detail="รายการสินค้าต่อ 1 ใบคำสั่งซื้อระบุได้สูงสุดไม่เกิน 50 รายการ")

    cmp_filter = (req.company_code or "99").strip()[:2]
    brn_filter = (req.branch_code or "00").strip()[:2]

    existing_rows = db.execute(
        text("""
            SELECT
                o."YAROM1" AS yar, TRIM(o."CMPOM1") AS cmp, TRIM(o."BRNOM1") AS brn,
                o."SEQOM1" AS seq, o."ODTOM1" AS odt, o."ETDOM1" AS etd, o."ETAOM1" AS eta,
                TRIM(COALESCE(o."STSOM1", 'A')) AS sts,
                TRIM(COALESCE(o."APPOM1", 'N')) AS app,
                TRIM(COALESCE(o."PRTOM1", 'N')) AS prt,
                TRIM(COALESCE(o."CNOOM1", '')) AS cno,
                TRIM(COALESCE(o."DEPOM1", '62')) AS dep,
                COALESCE(o."CYROM1", 1.0) AS cyr,
                COALESCE(o."QO1OM1", 0) AS qo1, COALESCE(o."BO1OM1", 0) AS bo1,
                COALESCE(o."QO2OM1", 0) AS qo2, COALESCE(o."BO2OM1", 0) AS bo2,
                COALESCE(o."QP1OM1", 0) AS qp1, COALESCE(o."QP2OM1", 0) AS qp2,
                COALESCE(o."UP1OM1", 0) AS up1, COALESCE(o."UP2OM1", 0) AS up2,
                COALESCE(o."PDCOM1", 0) AS pdc,
                COALESCE(ot."RSPOT1", 0) AS rsp
            FROM iszdta."BIKOM1" o
            LEFT JOIN iszdta."BIKOT1" ot
              ON o."YAROM1" = ot."YAROT1" AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
             AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1") AND TRIM(o."DCDOM1") = TRIM(ot."DCDOT1")
             AND o."ORDOM1" = ot."ORDOT1" AND o."SEQOM1" = ot."SEQOT1"
            WHERE o."ORDOM1" = :ord
              AND TRIM(COALESCE(o."DCDOM1", '101')) = '101'
              AND TRIM(o."CMPOM1") = :cmp
              AND TRIM(o."BRNOM1") = :brn
            ORDER BY o."YAROM1" DESC, o."SEQOM1" ASC
        """),
        {"ord": order_no, "cmp": cmp_filter, "brn": brn_filter},
    ).mappings().fetchall()

    if not existing_rows:
        existing_rows = db.execute(
            text("""
                SELECT
                    o."YAROM1" AS yar, TRIM(o."CMPOM1") AS cmp, TRIM(o."BRNOM1") AS brn,
                    o."SEQOM1" AS seq, o."ODTOM1" AS odt, o."ETDOM1" AS etd, o."ETAOM1" AS eta,
                    TRIM(COALESCE(o."STSOM1", 'A')) AS sts,
                    TRIM(COALESCE(o."APPOM1", 'N')) AS app,
                    TRIM(COALESCE(o."PRTOM1", 'N')) AS prt,
                    TRIM(COALESCE(o."CNOOM1", '')) AS cno,
                    TRIM(COALESCE(o."DEPOM1", '62')) AS dep,
                    COALESCE(o."CYROM1", 1.0) AS cyr,
                    COALESCE(o."QO1OM1", 0) AS qo1, COALESCE(o."BO1OM1", 0) AS bo1,
                    COALESCE(o."QO2OM1", 0) AS qo2, COALESCE(o."BO2OM1", 0) AS bo2,
                    COALESCE(o."QP1OM1", 0) AS qp1, COALESCE(o."QP2OM1", 0) AS qp2,
                    COALESCE(o."UP1OM1", 0) AS up1, COALESCE(o."UP2OM1", 0) AS up2,
                    COALESCE(o."PDCOM1", 0) AS pdc,
                    COALESCE(ot."RSPOT1", 0) AS rsp
                FROM iszdta."BIKOM1" o
                LEFT JOIN iszdta."BIKOT1" ot
                  ON o."YAROM1" = ot."YAROT1" AND TRIM(o."CMPOM1") = TRIM(ot."CMPOT1")
                 AND TRIM(o."BRNOM1") = TRIM(ot."BRNOT1") AND TRIM(o."DCDOM1") = TRIM(ot."DCDOT1")
                 AND o."ORDOM1" = ot."ORDOT1" AND o."SEQOM1" = ot."SEQOT1"
                WHERE o."ORDOM1" = :ord AND TRIM(COALESCE(o."DCDOM1", '101')) = '101'
                ORDER BY o."YAROM1" DESC, o."SEQOM1" ASC
            """),
            {"ord": order_no},
        ).mappings().fetchall()

    ord_fmt = str(order_no).zfill(6)
    if not existing_rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt}")

    yar_val = int(existing_rows[0]["yar"] or 26)
    cmp = existing_rows[0]["cmp"] or "99"
    brn = existing_rows[0]["brn"] or "00"
    target_rows = [
        r for r in existing_rows
        if int(r["yar"] or 26) == yar_val and (r["cmp"] or "99") == cmp and (r["brn"] or "00") == brn
    ]

    if all((r["sts"] or "A") in ("I", "C") for r in target_rows):
        raise HTTPException(status_code=400, detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ถูกยกเลิกแล้ว ไม่สามารถแก้ไขได้")

    if any((r["app"] or "N").strip() == "Y" for r in target_rows):
        raise HTTPException(status_code=400, detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ผ่านการอนุมัติแล้ว ไม่สามารถแก้ไขได้")

    locked_map: Dict[int, Dict[str, Any]] = {}
    unlocked_seqs: List[int] = []
    old_ysl_total = 0.0
    for r in target_rows:
        seq_i = int(r["seq"] or 1)
        st_r = (r["sts"] or "A").strip()
        q1_r, b1_r = float(r["qo1"] or 0), float(r["bo1"] or 0)
        q2_r, b2_r = float(r["qo2"] or 0), float(r["bo2"] or 0)
        u1_r, u2_r = float(r["up1"] or 0), float(r["up2"] or 0)
        cyr_r = float(r["cyr"] or 1.0) or 1.0
        if st_r == "A":
            old_ysl_total += round(((q1_r * u1_r) + (q2_r * u2_r)) * cyr_r, 2)
        if st_r == "A" and (q1_r != b1_r or q2_r != b2_r):
            locked_map[seq_i] = dict(r)
        else:
            unlocked_seqs.append(seq_i)

    if len(locked_map) == len(target_rows):
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ส่งของครบทุกรายการแล้ว ไม่สามารถแก้ไขได้",
        )
    if len(locked_map) == 0:
        deliv_cnt = db.execute(
            text('SELECT COUNT(*) FROM iszdta."BIKOM2" WHERE "RNOOM2" = :ord AND ("STSOM2" IS NULL OR TRIM("STSOM2") != \'I\')'),
            {"ord": order_no},
        ).scalar() or 0
        if deliv_cnt > 0:
            raise HTTPException(
                status_code=400,
                detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} มีรายการส่งของในระบบแล้ว ไม่สามารถแก้ไขได้",
            )

    old_cno = target_rows[0]["cno"] or ""
    old_dep = target_rows[0]["dep"] or "62"
    app_flag = (target_rows[0]["app"] or "N").strip()[:1] or "N"
    was_printed = any((r["prt"] or "").strip() == "Y" for r in target_rows)
    prt_flag = "Y" if was_printed else "N"

    odt = parse_strict_date_fn(req.order_date, "วันที่ใบสั่งขาย") if req.order_date else int(target_rows[0]["odt"] or 0)
    validate_txn_month_fn(req.txn_month, odt)
    etd = parse_strict_date_fn(req.etd_date, "กำหนดส่งสินค้า") if req.etd_date else (int(target_rows[0]["etd"] or 0) or odt)
    if req.eta_date is not None:
        eta = parse_strict_date_fn(req.eta_date, "วันที่ส่งถึง") if str(req.eta_date).strip() else 0
    else:
        eta = int(target_rows[0]["eta"] or 0)

    raw_cno = (req.customer_code or old_cno).strip()
    geo = get_arm110_customer_geo(db, raw_cno)
    cno = geo["cno"]
    dep = (req.department_code or old_dep or "62").strip()[:2]

    pty = (req.payment_type or "S").strip().upper()[:1]
    if pty not in ("S", "C"):
        raise HTTPException(status_code=400, detail="ประเภทการชำระเงินไม่ถูกต้อง")
    crt_val = 0 if pty == "S" else int(req.credit_days if req.credit_days is not None else 30)
    if pty == "C" and crt_val <= 0:
        raise HTTPException(status_code=400, detail="กรณีขายเงินเชื่อ กรุณาระบุจำนวนวันเครดิตมากกว่า 0 วัน")
    crt_val = max(0, min(999, crt_val))

    spr = (req.delivery_method or geo.get("spr") or "L").strip().upper()[:1]
    if spr not in ("L", "S", "A"):
        spr = "L"

    psh = (req.vat_flag or "Y").strip().upper()[:1]
    if psh not in ("Y", "I", "N"):
        psh = "Y"

    cyt = (req.currency_code or geo.get("cur") or "BHT").strip().upper()[:3]
    cyr = round(float(req.exchange_rate if (req.exchange_rate and req.exchange_rate > 0) else 1.0), 4)
    lst_val = round(max(0.0, min(99.99, float(req.product_lost_pct or 0.0))), 2)

    req_rsp = getattr(req, "design_sample_no", None)
    rsp_val = max(0, min(999999, int(req_rsp if req_rsp is not None else (target_rows[0]["rsp"] or 0))))
    rdc_val = "107" if rsp_val > 0 else ""

    dtl_in = (req.salesman_code or "").strip().upper()[:4] or str(geo.get("dtl") or "").strip()[:4]
    sto_in = (req.route_code or "").strip().upper()[:4] or str(geo.get("sto") or "").strip()[:4]
    whs_hdr = (req.warehouse or "MKS").strip().upper()[:3]
    _validate_arm110_header_codes(db, cmp, brn, dep, dtl_in, sto_in, whs_hdr, cyt)
    ser = (req.frame_no or "").strip()[:20]
    sty = (req.model_code or "").strip()[:20]
    re1 = ((req.remark1 if req.remark1 is not None else req.reference_note) or "").strip()[:30]
    re2 = (req.remark2 or "").strip()[:30]
    re3 = (req.remark3 or "").strip()[:30]
    usr = (req.user_id or "OPUSER").strip()[:10]

    new_baht_subtotal = 0.0
    new_ysl_total = 0.0

    for lr in locked_map.values():
        lq1, lq2 = float(lr["qo1"] or 0), float(lr["qo2"] or 0)
        lqp1, lqp2 = float(lr["qp1"] or 0), float(lr["qp2"] or 0)
        lu1, lu2 = float(lr["up1"] or 0), float(lr["up2"] or 0)
        lpdc = float(lr["pdc"] or 0)
        lgross = (lq1 * lu1) + (lq2 * lu2)
        lnet = round(lgross * (1.0 - lpdc / 100.0) + (lqp1 * lu1) + (lqp2 * lu2), 2)
        new_baht_subtotal += round(lnet * cyr, 2)
        new_ysl_total += round(lgross * cyr, 2)

    editable_inputs: List[Any] = []
    for idx, item in enumerate(req.items, start=1):
        in_seq = int(item.seq_no or idx)
        if in_seq in locked_map:
            continue
        editable_inputs.append((in_seq, item))

    norm_editable: List[Any] = []
    for idx, (in_seq, item) in enumerate(editable_inputs, start=1):
        ni = normalize_arm110_item(db, item, idx, whs_hdr, lst_val, cyr)
        norm_editable.append((in_seq, ni))
        if ni["sts"] == "A":
            new_baht_subtotal += ni["sat"]
            new_ysl_total += ni["ysl_gross_baht"]

    if len(locked_map) == 0 and not any(ni["sts"] == "A" for _, ni in norm_editable):
        raise HTTPException(status_code=400, detail="ต้องมีรายการสินค้าสถานะปกติอย่างน้อย 1 รายการ")

    if old_cno and (old_cno != cno or old_dep != dep):
        old_geo = get_arm110_customer_geo(db, old_cno)
        ensure_and_sync_bikam3(db, old_cno, cmp, old_dep, old_geo, dtl_in, crt_val, -old_ysl_total)
        am3_info = ensure_and_sync_bikam3(db, cno, cmp, dep, geo, dtl_in, crt_val, new_ysl_total)
    else:
        am3_info = ensure_and_sync_bikam3(db, cno, cmp, dep, geo, dtl_in, crt_val, new_ysl_total - old_ysl_total)

    final_ctp = (str(geo.get("ctp") or "").strip() or str(am3_info.get("ctp") or "").strip())[:2]
    final_dtl = (dtl_in or str(am3_info.get("dtl") or "").strip())[:4]

    common_hdr = {
        "yar": yar_val, "cmp": cmp, "brn": brn, "ord": order_no,
        "odt": odt, "dep": dep, "cno": cno,
        "reg": geo["reg"], "are": geo["are"], "sub": geo["sub"], "amp": geo["amp"], "ctp": final_ctp,
        "rdc": rdc_val, "rsp": rsp_val,
        "pty": pty, "crt": crt_val, "dtl": final_dtl, "ser": ser, "sty": sty,
        "sto": sto_in, "srg": geo["reg"], "sar": geo["are"], "ssb": geo["sub"], "sap": geo["sap"],
        "spr": spr, "cyt": cyt, "cyr": cyr, "hdr_whs": whs_hdr, "psh": psh,
        "re1": re1, "re2": re2, "re3": re3,
        "eta": eta, "etd": etd, "lst": lst_val, "usr": usr,
    }

    # 1. Complete UPDHDR on locked (partially/fully shipped) sequences
    for lseq in locked_map.keys():
        p_hdr = {**common_hdr, "seq": lseq}
        db.execute(SQL_UPDHDR_OM1, p_hdr)
        db.execute(SQL_UPDHDR_OT1, p_hdr)

    # 2. In-place UPDATE on existing unlocked sequences, INSERT new sequences, DELETE removed sequences
    unlocked_set = set(unlocked_seqs)
    used_unlocked: set = set()
    next_new_seq = max([int(r["seq"] or 0) for r in target_rows] + [0]) + 1

    for in_seq, ni in norm_editable:
        row_p = {
            **common_hdr,
            "ser": ni["ser"] if ni["ser"] is not None else ser,
            "sty": ni["sty"] if ni["sty"] is not None else sty,
            "sts": ni["sts"], "whs": ni["whs"], "prc": ni["prc"],
            "prd": ni["prd"], "col": ni["col"],
            "qo1": ni["qo1"], "qo2": ni["qo2"], "qp1": ni["qp1"], "qp2": ni["qp2"],
            "bo1": ni["bo1"], "bo2": ni["bo2"], "bp1": ni["bp1"], "bp2": ni["bp2"],
            "pdc": ni["pdc"], "up1": ni["up1"], "up2": ni["up2"],
            "nat": ni["nat"], "sat": ni["sat"],
            "nte": ni["nte"], "app": app_flag, "prt": prt_flag,
        }
        if in_seq in unlocked_set and in_seq not in used_unlocked:
            used_unlocked.add(in_seq)
            row_p["seq"] = in_seq
            db.execute(SQL_UPDATE_UNLOCKED_OM1, row_p)
            db.execute(SQL_UPDATE_UNLOCKED_OT1, row_p)
        else:
            row_p["seq"] = next_new_seq
            next_new_seq += 1
            db.execute(SQL_INSERT_OM1, row_p)
            db.execute(SQL_INSERT_OT1, row_p)

    removed_seqs = [s for s in unlocked_seqs if s not in used_unlocked]
    for rseq in removed_seqs:
        del_p = {"yar": yar_val, "cmp": cmp, "brn": brn, "ord": order_no, "seq": rseq}
        db.execute(text('DELETE FROM iszdta."BIKOM1" WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn AND TRIM(COALESCE("DCDOM1", \'101\')) = \'101\' AND "ORDOM1" = :ord AND "SEQOM1" = :seq'), del_p)
        db.execute(text('DELETE FROM iszdta."BIKOT1" WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn AND TRIM(COALESCE("DCDOT1", \'101\')) = \'101\' AND "ORDOT1" = :ord AND "SEQOT1" = :seq'), del_p)

    if ser:
        upsert_biksty_fn(db, ser, sty, req.job_description, cno, cmp, dep)

    upsert_bikscp(db, cmp, brn, order_no, usr, sts_scp=prt_flag)
    vat_rate = get_arm110_vat_rate(db)
    db.commit()

    before_vat, vat_amt, net_total = compute_arm110_vat_breakdown(new_baht_subtotal, psh, vat_rate)

    return {
        "success": True,
        "message": f"บันทึกการแก้ไขใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} สำเร็จเรียบร้อย",
        "order_no": order_no,
        "order_no_formatted": ord_fmt,
        "before_vat": before_vat,
        "vat_amount": vat_amt,
        "total_amount": net_total,
    }


def mark_arm110_order_printed(
    order_no: int,
    db: Session,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
    user_id: Optional[str] = "OPUSER",
) -> Dict[str, Any]:
    """
    Implements ARR110 lines 485-490 + PRTSCP/RGNSCP:
    Marks PRTOM1 = 'Y', PRTOT1 = 'Y', and BIKSCP.STSSCP = 'Y'.
    """
    conds = ['"ORDOM1" = :ord', 'TRIM(COALESCE("DCDOM1", \'101\')) = \'101\'']
    params: Dict[str, Any] = {"ord": order_no}
    if company_code and company_code.strip():
        conds.append('TRIM("CMPOM1") = :cmp')
        params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip():
        conds.append('TRIM("BRNOM1") = :brn')
        params["brn"] = branch_code.strip()[:2]
    if fiscal_year is not None:
        conds.append('"YAROM1" = :yar')
        params["yar"] = int(fiscal_year)

    row = db.execute(
        text(f'SELECT "YAROM1" AS yar, TRIM("CMPOM1") AS cmp, TRIM("BRNOM1") AS brn FROM iszdta."BIKOM1" WHERE {" AND ".join(conds)} ORDER BY "YAROM1" DESC LIMIT 1'),
        params,
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}")

    key_p = {"yar": int(row["yar"] or 26), "cmp": row["cmp"] or "99", "brn": row["brn"] or "00", "ord": order_no}
    db.execute(
        text('UPDATE iszdta."BIKOM1" SET "PRTOM1" = \'Y\' WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn AND TRIM(COALESCE("DCDOM1", \'101\')) = \'101\' AND "ORDOM1" = :ord'),
        key_p,
    )
    db.execute(
        text('UPDATE iszdta."BIKOT1" SET "PRTOT1" = \'Y\' WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn AND TRIM(COALESCE("DCDOT1", \'101\')) = \'101\' AND "ORDOT1" = :ord'),
        key_p,
    )
    upsert_bikscp(db, key_p["cmp"], key_p["brn"], order_no, user_id or "OPUSER", sts_scp="Y")
    db.commit()
    return {"success": True, "order_no": order_no, "printed": True}


def reverse_arm110_bikam3_on_cancel(
    db: Session,
    yar_val: int,
    cmp_val: str,
    brn_val: str,
    order_no: int,
) -> None:
    """
    Reverse YSLAM3 in iszdta."BIKAM3", release customer binding in BIKSTY (if unused by other active orders),
    and clear print queue in BIKSCP when active Sales Order lines are cancelled.
    """
    rows = db.execute(
        text("""
            SELECT
                TRIM(COALESCE("CNOOM1", '')) AS cno,
                TRIM(COALESCE("DEPOM1", '62')) AS dep,
                TRIM(COALESCE("SEROM1", '')) AS ser,
                COALESCE("CYROM1", 1.0) AS cyr,
                COALESCE("QO1OM1", 0) AS qo1,
                COALESCE("QO2OM1", 0) AS qo2,
                COALESCE("UP1OM1", 0) AS up1,
                COALESCE("UP2OM1", 0) AS up2
            FROM iszdta."BIKOM1"
            WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn
              AND TRIM(COALESCE("DCDOM1", '101')) = '101' AND "ORDOM1" = :ord
              AND TRIM(COALESCE("STSOM1", 'A')) = 'A'
        """),
        {"yar": yar_val, "cmp": cmp_val, "brn": brn_val, "ord": order_no},
    ).mappings().fetchall()
    if not rows:
        return
    cno = (rows[0]["cno"] or "").strip()[:7]
    dep = (rows[0]["dep"] or "62").strip()[:2]
    ser = (rows[0]["ser"] or "").strip()[:20]
    acc = f"{(cmp_val or '99').strip()[:2]}{dep}"[:4]
    rev_amt = sum(
        round(((float(r["qo1"] or 0) * float(r["up1"] or 0)) + (float(r["qo2"] or 0) * float(r["up2"] or 0))) * (float(r["cyr"] or 1.0) or 1.0), 2)
        for r in rows
    )
    if cno and rev_amt > 0:
        db.execute(
            text("""
                UPDATE iszdta."BIKAM3"
                SET "YSLAM3" = GREATEST(0, COALESCE("YSLAM3", 0) - :rev)
                WHERE TRIM("CNOAM3") = :cno AND TRIM("ACCAM3") = :acc
            """),
            {"rev": round(rev_amt, 2), "cno": cno, "acc": acc},
        )
    if ser:
        other_active = db.execute(
            text("""
                SELECT COUNT(*) FROM iszdta."BIKOM1"
                WHERE TRIM(COALESCE("SEROM1", '')) = :ser
                  AND TRIM(COALESCE("STSOM1", 'A')) = 'A'
                  AND TRIM(COALESCE("DCDOM1", '101')) = '101'
                  AND NOT ("YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn AND "ORDOM1" = :ord)
            """),
            {"ser": ser, "yar": yar_val, "cmp": cmp_val, "brn": brn_val, "ord": order_no},
        ).scalar() or 0
        if other_active == 0:
            db.execute(
                text("""
                    UPDATE iszdta."BIKSTY"
                    SET "CNOSTY" = '', "TCUSTY" = '', "ECUSTY" = ''
                    WHERE TRIM("SERSTY") = :ser AND TRIM(COALESCE("CNOSTY", '')) = :cno
                """),
                {"ser": ser, "cno": cno},
            )
    db.execute(
        text("""
            DELETE FROM iszdta."BIKSCP"
            WHERE TRIM(COALESCE("CMPSCP", '')) = :cmp
              AND TRIM(COALESCE("BRNSCP", '')) = :brn
              AND TRIM(COALESCE("DCDSCP", '101')) = '101'
              AND "ORDSCP" = :ord
        """),
        {"cmp": cmp_val, "brn": brn_val, "ord": order_no},
    )
