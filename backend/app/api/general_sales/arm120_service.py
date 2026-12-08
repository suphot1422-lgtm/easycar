"""
ARM120 / ARR120 Service Module — อนุมัติ / พิมพ์ซ้ำ / ยกเลิกใบคำสั่งซื้อลูกค้า
Implements 100% of AS/400 ARM120 & ARR120 business rules across:
  BIKOM1, BIKOT1, BIKOM2, BIKCM1, BIKPM1, BIKIM1, BIKSTY, BIKAM3, BIKSCP, BIKCDE, BIKSBN.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.general_sales.arm110_service import reverse_arm110_bikam3_on_cancel, upsert_bikscp


def check_arm120_branch_permission(
    db: Session,
    company_code: Optional[str],
    branch_code: Optional[str] = None,
    user_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Validate company ('CM') & branch ('BN') in BIKCDE, plus user branch access in BIKSBN
    matching AS/400 ARM120 RTN001 (lines 244-288).
    """
    cmp_val = (company_code or "").strip()[:2]
    if not cmp_val or cmp_val == "ALL":
        return {"valid": True, "company_code": "ALL", "company_name": "ทุกบริษัท", "branch_code": branch_code or "ALL", "branch_name": "ทุกสาขา"}

    cm_row = db.execute(
        text("""
            SELECT TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM'
              AND TRIM(COALESCE("FMTCDE", '1')) = '1'
              AND TRIM(COALESCE("STSCDE", 'A')) != 'I'
              AND TRIM("CNOCDE") = :cmp
            LIMIT 1
        """),
        {"cmp": cmp_val},
    ).mappings().first()
    if not cm_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท '{cmp_val}' ในระบบ")

    brn_val = (branch_code or "").strip()[:3]
    brn_name = "ทุกสาขา"
    if brn_val and brn_val != "ALL":
        brn2 = brn_val[:2]
        bn_key = f"{cmp_val}{brn2}"
        bn_row = db.execute(
            text("""
                SELECT TRIM(COALESCE("TNMCDE", '')) AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'BN'
                  AND TRIM(COALESCE("FMTCDE", '1')) = '1'
                  AND TRIM(COALESCE("STSCDE", 'A')) != 'I'
                  AND TRIM("CNOCDE") = :bn
                LIMIT 1
            """),
            {"bn": bn_key},
        ).mappings().first()
        if not bn_row:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา '{brn2}' ของบริษัท '{cmp_val}' ในระบบ")
        brn_name = bn_row["name"] or brn2

        active_sbn = db.execute(
            text("""
                SELECT TRIM(COALESCE("USRSBN", '')) AS usr,
                       TRIM(COALESCE("BRNSBN", '')) AS brn
                FROM iszdta."BIKSBN"
                WHERE TRIM(COALESCE("USRSBN", '')) != ''
            """)
        ).mappings().fetchall()
        if active_sbn and user_id and user_id.strip():
            u_clean = user_id.strip().upper()
            user_rows = [r for r in active_sbn if r["usr"].upper() == u_clean]
            if not user_rows:
                raise HTTPException(
                    status_code=400,
                    detail=f"ผู้ใช้งาน '{user_id.strip()}' ไม่มีสิทธิ์เข้าถึงสาขา '{brn2}' ตามสิทธิ์สาขาที่กำหนด",
                )
            allowed_brns = [r["brn"] for r in user_rows if r["brn"]]
            if allowed_brns and brn2 not in allowed_brns:
                raise HTTPException(
                    status_code=400,
                    detail=f"ผู้ใช้งาน '{user_id.strip()}' ไม่มีสิทธิ์ใช้งานสาขา '{brn2}'",
                )
        brn_val = brn2

    return {
        "valid": True,
        "company_code": cmp_val,
        "company_name": cm_row["name"] or cmp_val,
        "branch_code": brn_val or "ALL",
        "branch_name": brn_name,
    }


def get_arm120_approval_options(
    db: Session,
    company_code: Optional[str] = "99",
    user_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Get active approver users (BIKCDE 'AP'), active reject reasons (BIKCDE 'RS'),
    available fiscal years from BIKOM1, and user branch restrictions from BIKSBN.
    """
    sql_app = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'AP'
          AND TRIM(COALESCE("FMTCDE", '1')) = '1'
          AND TRIM(COALESCE("STSCDE", 'A')) = 'A'
          AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
          AND "TNMCDE" IS NOT NULL AND TRIM("TNMCDE") != ''
        ORDER BY TRIM("CNOCDE") ASC
    """)
    approvers = [dict(r) for r in db.execute(sql_app).mappings().fetchall()]

    sql_rej = text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'RS'
          AND TRIM(COALESCE("FMTCDE", '1')) = '1'
          AND TRIM(COALESCE("STSCDE", 'A')) = 'A'
          AND "CNOCDE" IS NOT NULL AND LENGTH(TRIM("CNOCDE")) = 2
          AND "TNMCDE" IS NOT NULL AND TRIM("TNMCDE") != ''
        ORDER BY TRIM("CNOCDE") ASC
    """)
    reject_reasons = [dict(r) for r in db.execute(sql_rej).mappings().fetchall()]

    yr_rows = db.execute(
        text("""
            SELECT DISTINCT CAST("YAROM1" AS INTEGER) AS yar
            FROM iszdta."BIKOM1"
            WHERE "YAROM1" IS NOT NULL
              AND TRIM(COALESCE("DCDOM1", '101')) = '101'
            ORDER BY 1 DESC
        """)
    ).fetchall()
    cur_yr = datetime.now().year % 100
    years_set = {int(r[0]) for r in yr_rows if r[0] is not None}
    years_set.add(cur_yr)
    fiscal_years = sorted(years_set, reverse=True)

    sbn_cond = 'WHERE TRIM(COALESCE("USRSBN", \'\')) != \'\''
    sbn_params: Dict[str, Any] = {}
    if user_id and user_id.strip():
        sbn_cond += ' AND UPPER(TRIM("USRSBN")) = :usr'
        sbn_params["usr"] = user_id.strip().upper()
    sbn_rows = db.execute(
        text(f'SELECT TRIM("USRSBN") AS user_id, TRIM(COALESCE("BRNSBN", \'\')) AS branch_code FROM iszdta."BIKSBN" {sbn_cond}'),
        sbn_params,
    ).mappings().fetchall()

    return {
        "approvers": approvers,
        "reject_reasons": reject_reasons,
        "fiscal_years": fiscal_years,
        "branch_restrictions": [dict(r) for r in sbn_rows],
    }


def has_active_bikom2_delivery(
    db: Session,
    cmp_val: str,
    brn_val: str,
    order_no: int,
) -> bool:
    """Check if any active delivery/invoice exists in BIKOM2 referencing this Sales Order."""
    cnt = db.execute(
        text("""
            SELECT COUNT(*)
            FROM iszdta."BIKOM2"
            WHERE "RNOOM2" = :ord
              AND TRIM(COALESCE("RCDOM2", '101')) = '101'
              AND (TRIM(COALESCE("CMPOM2", '')) = :cmp OR TRIM(COALESCE("CMPOM2", '')) = '')
              AND (TRIM(COALESCE("BRNOM2", '')) = :brn OR TRIM(COALESCE("BRNOM2", '')) = '')
              AND ("STSOM2" IS NULL OR TRIM("STSOM2") NOT IN ('I', 'C'))
        """),
        {"ord": int(order_no), "cmp": (cmp_val or "99").strip(), "brn": (brn_val or "00").strip()},
    ).scalar() or 0
    return cnt > 0


def enrich_arm120_order_detail(
    db: Session,
    detail: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Enrich Sales Order detail with:
    - Live BIKIM1 warehouse stock & BIKPM1 STKPM1 control + shortage flag (*IN60 / SF1DSP L816-829)
    - Reject reason description (BIKCDE 'RS')
    - Composite-key BIKOM2 delivery check for exact can_approve / can_cancel / so_status_label
    """
    header = detail.get("header") or {}
    items = detail.get("items") or []
    cmp_val = (header.get("CMPOM1") or "99").strip()[:2]
    brn_val = (header.get("BRNOM1") or "00").strip()[:2]
    ord_no = int(header.get("ORDOM1") or 0)
    ser_hdr = (header.get("SEROM1") or "").strip()[:20]

    prd_codes = list({(it.get("product_code") or "").strip() for it in items if (it.get("product_code") or "").strip()})
    stk_map: Dict[str, str] = {}
    if prd_codes:
        pm_rows = db.execute(
            text("""
                SELECT TRIM("ITNPM1") AS itn, COALESCE(NULLIF(TRIM("STKPM1"), ''), 'Y') AS stk
                FROM iszdta."BIKPM1"
                WHERE TRIM("ITNPM1") = ANY(:prds)
            """),
            {"prds": prd_codes},
        ).mappings().fetchall()
        stk_map = {r["itn"]: r["stk"] for r in pm_rows}

    has_shortage = False
    for it in items:
        prd = (it.get("product_code") or "").strip()
        col = (it.get("color_code") or "").strip()
        whs = (it.get("warehouse") or header.get("WHSOM1") or "MKS").strip()
        cvt = max(1, int(it.get("cvt_qty") or 0))
        bo1 = int(it.get("balance_qty") or 0)
        bo2 = int(it.get("balance_qty2") or 0)
        st_line = (it.get("status") or "A").strip()

        stk_flag = "N" if prd == "KB-500" else stk_map.get(prd, "N")
        it["stock_control"] = stk_flag

        ser_line = (it.get("chassis_no") or "").strip()[:20] or ser_hdr
        im_row = None
        if prd and prd != "KB-500":
            im_row = db.execute(
                text("""
                    SELECT
                        COALESCE(SUM("QT1IM1"), 0) AS qt1,
                        COALESCE(SUM("QT2IM1"), 0) AS qt2,
                        COUNT(*) AS cnt
                    FROM iszdta."BIKIM1"
                    WHERE TRIM(COALESCE("CMPIM1", '')) = :cmp
                      AND TRIM(COALESCE("ITNIM1", '')) = :prd
                      AND TRIM(COALESCE("WHSIM1", '')) = :whs
                      AND (:col = '' OR TRIM(COALESCE("COLIM1", '')) = :col OR TRIM(COALESCE("COLIM1", '')) = '')
                      AND (:ser = '' OR TRIM(COALESCE("SERIM1", '')) = :ser OR TRIM(COALESCE("SERIM1", '')) = '')
                """),
                {"cmp": cmp_val, "prd": prd, "whs": whs, "col": col, "ser": ser_line},
            ).mappings().first()

        found_im = bool(im_row and int(im_row["cnt"] or 0) > 0)
        qt1 = int(round(float(im_row["qt1"] or 0))) if found_im else 0
        qt2 = int(round(float(im_row["qt2"] or 0))) if found_im else 0
        it["stock_found"] = found_im
        it["stock_qty1"] = qt1
        it["stock_qty2"] = qt2

        if stk_flag == "N" or st_line == "I" or (bo1 == 0 and bo2 == 0):
            line_short = False
        elif not found_im:
            line_short = True
        else:
            wbqty = (bo1 * cvt) + bo2
            wiqty = (qt1 * cvt) + qt2
            line_short = wbqty > wiqty

        it["is_stock_shortage"] = line_short
        if line_short:
            has_shortage = True

    rej_code = (header.get("REJOM1") or "").strip()
    rej_name = ""
    if rej_code:
        rej_name = db.execute(
            text("""
                SELECT TRIM(COALESCE("TNMCDE", ''))
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'RS'
                  AND TRIM(COALESCE("FMTCDE", '1')) = '1'
                  AND TRIM("CNOCDE") = :code
                LIMIT 1
            """),
            {"code": rej_code},
        ).scalar() or ""
    header["reject_reason_code"] = rej_code
    header["reject_reason_name"] = rej_name

    is_canc = bool(header.get("is_cancelled"))
    is_app = bool(header.get("is_approved"))
    is_rejected = (not is_canc) and (not is_app) and bool(rej_code)
    has_deliv_m2 = has_active_bikom2_delivery(db, cmp_val, brn_val, ord_no)
    has_shipped = any(
        (it.get("status") or "A") == "A"
        and (int(it.get("order_qty") or 0) != int(it.get("balance_qty") or 0) or int(it.get("qty2") or 0) != int(it.get("balance_qty2") or 0))
        for it in items
    ) or has_deliv_m2

    bal1 = int(header.get("total_balance_qty") or 0)
    bal2 = int(header.get("total_balance_qty2") or 0)
    can_approve = (not is_canc) and (not is_app) and (not has_shipped)
    can_cancel = (not is_canc) and (not has_shipped)
    can_reprint = not is_canc

    if is_canc:
        so_label = "ยกเลิก"
    elif has_shipped and bal1 == 0 and bal2 == 0:
        so_label = "ส่งของแล้ว"
    elif has_shipped:
        so_label = "ส่งบางส่วน"
    elif is_app:
        so_label = "อนุมัติรอส่ง"
    elif is_rejected:
        so_label = "ไม่อนุมัติ"
    else:
        so_label = "รออนุมัติ"

    header["is_rejected"] = is_rejected
    header["has_shipped_line"] = has_shipped
    header["has_stock_shortage"] = has_shortage
    header["can_approve"] = can_approve
    header["can_cancel"] = can_cancel
    header["can_reprint"] = can_reprint
    header["so_status_label"] = so_label

    detail["header"] = header
    detail["can_approve"] = can_approve
    detail["can_cancel"] = can_cancel
    detail["can_reprint"] = can_reprint
    detail["has_stock_shortage"] = has_shortage
    return detail


def _find_target_order_rows(
    db: Session,
    order_no: int,
    company_code: Optional[str],
    branch_code: Optional[str],
    fiscal_year: Optional[int],
) -> tuple[int, str, str, List[Dict[str, Any]]]:
    """Locate target (YAR, CMP, BRN, ORD) order lines matching AS/400 KOM1 composite key."""
    where_clauses = ['"ORDOM1" = :ord', 'TRIM(COALESCE("DCDOM1", \'101\')) = \'101\'']
    q_params: Dict[str, Any] = {"ord": int(order_no)}
    if company_code and company_code.strip() and company_code.strip() != "ALL":
        where_clauses.append('TRIM("CMPOM1") = :cmp')
        q_params["cmp"] = company_code.strip()[:2]
    if branch_code and branch_code.strip() and branch_code.strip() != "ALL":
        where_clauses.append('TRIM("BRNOM1") = :brn')
        q_params["brn"] = branch_code.strip()[:2]
    if fiscal_year is not None:
        where_clauses.append('"YAROM1" = :yar')
        q_params["yar"] = int(fiscal_year)

    sql_rows = text(f"""
        SELECT
            "YAROM1",
            TRIM("CMPOM1") AS cmp,
            TRIM("BRNOM1") AS brn,
            TRIM(COALESCE("STSOM1", 'A')) AS sts,
            TRIM(COALESCE("APPOM1", 'N')) AS app,
            COALESCE("QO1OM1", 0) AS qo1,
            COALESCE("BO1OM1", 0) AS bo1,
            COALESCE("QO2OM1", 0) AS qo2,
            COALESCE("BO2OM1", 0) AS bo2
        FROM iszdta."BIKOM1"
        WHERE {" AND ".join(where_clauses)}
        ORDER BY "YAROM1" DESC, "SEQOM1" ASC
    """)
    rows = [dict(r) for r in db.execute(sql_rows, q_params).mappings().fetchall()]
    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบใบคำสั่งซื้อลูกค้าเลขที่ {str(order_no).zfill(6)}",
        )

    yar_val = int(rows[0]["YAROM1"] or 26)
    cmp_val = rows[0]["cmp"] or "99"
    brn_val = rows[0]["brn"] or "00"
    target_rows = [
        r for r in rows
        if int(r["YAROM1"] or 26) == yar_val and r["cmp"] == cmp_val and r["brn"] == brn_val
    ]
    return yar_val, cmp_val, brn_val, target_rows


def approve_arm120_order(order_no: int, req: Any, db: Session) -> Dict[str, Any]:
    """
    Approve / Reject Customer Sales Order (ARM120 RTN002 L326 -> CHK04 L631 -> UPDSF1 L672).
    """
    ord_fmt = str(order_no).zfill(6)
    yar_val, cmp_val, brn_val, target_rows = _find_target_order_rows(
        db, order_no, req.company_code, req.branch_code, req.fiscal_year
    )
    check_arm120_branch_permission(db, cmp_val, brn_val, getattr(req, "user_id", None))

    if all(r["sts"] in ("I", "C") for r in target_rows):
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ถูกยกเลิกแล้ว ไม่สามารถพิจารณาอนุมัติได้",
        )
    if any(r["sts"] == "A" and r["app"] == "Y" for r in target_rows):
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ได้รับการอนุมัติไปแล้ว ไม่สามารถอนุมัติซ้ำได้",
        )

    has_shipped = any(
        r["sts"] == "A"
        and (float(r["qo1"] or 0) != float(r["bo1"] or 0) or float(r["qo2"] or 0) != float(r["bo2"] or 0))
        for r in target_rows
    ) or has_active_bikom2_delivery(db, cmp_val, brn_val, order_no)
    if has_shipped:
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} มีการส่งของหรือออกใบกำกับภาษีไปแล้ว ไม่สามารถอนุมัติได้",
        )

    raw_app = (req.approve_code or "").strip().upper()
    if raw_app not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="กรุณาระบุผลการอนุมัติ (อนุมัติ หรือ ไม่อนุมัติ)")

    is_approved = raw_app == "Y"
    app_val = "Y" if is_approved else "N"
    raw_rej = (req.reject_reason or "").strip()

    if is_approved and raw_rej:
        raise HTTPException(status_code=400, detail="กรณีอนุมัติคำสั่งซื้อ ห้ามระบุรหัสเหตุผลไม่อนุมัติ")

    rej_val = ""
    rej_name = ""
    if not is_approved:
        if not raw_rej:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสเหตุผลไม่อนุมัติ")
        rs_row = db.execute(
            text("""
                SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
                FROM iszdta."BIKCDE"
                WHERE TRIM("CIDCDE") = 'RS'
                  AND TRIM(COALESCE("FMTCDE", '1')) = '1'
                  AND TRIM(COALESCE("STSCDE", 'A')) = 'A'
                  AND LENGTH(TRIM("CNOCDE")) = 2
                  AND TRIM("CNOCDE") = :code
                LIMIT 1
            """),
            {"code": raw_rej},
        ).mappings().first()
        if not rs_row:
            raise HTTPException(
                status_code=400,
                detail=f"ไม่พบรหัสเหตุผลไม่อนุมัติ '{raw_rej}' ที่ใช้งานอยู่ในระบบ",
            )
        rej_val = rs_row["code"][:2]
        rej_name = rs_row["name"] or rej_val

    n1 = req.note1.strip()[:30] if req.note1 and req.note1.strip() else (req.notes.strip()[:30] if getattr(req, "notes", None) and req.notes.strip() else "")
    n2 = req.note2.strip()[:30] if req.note2 and req.note2.strip() else ""
    n3 = req.note3.strip()[:30] if req.note3 and req.note3.strip() else ""
    usr = (req.approved_by or "Admin").strip()[:10]

    upd_params = {
        "yar": yar_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "ord": int(order_no),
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
        "message": f"บันทึกการ{'อนุมัติ' if is_approved else 'ไม่อนุมัติ'}ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} เรียบร้อยแล้ว",
        "order_no": int(order_no),
        "status": "APPROVED" if is_approved else "REJECTED",
        "reject_reason": rej_val or None,
        "reject_reason_name": rej_name or None,
    }


def reprint_arm120_order(
    order_no: int,
    db: Session,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    fiscal_year: Optional[int] = None,
    user_id: Optional[str] = "OPUSER",
) -> Dict[str, Any]:
    """
    Set PRTOM1 = 'N' & PRTOT1 = 'N' and queue BIKSCP = 'N' for Reprint (AS/400 ARM120 OM1FLG L1194).
    """
    ord_fmt = str(order_no).zfill(6)
    yar_val, cmp_val, brn_val, target_rows = _find_target_order_rows(
        db, order_no, company_code, branch_code, fiscal_year
    )
    if all(r["sts"] in ("I", "C") for r in target_rows):
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ถูกยกเลิกแล้ว ไม่สามารถพิมพ์ซ้ำได้",
        )

    upd_key = {"yar": yar_val, "cmp": cmp_val, "brn": brn_val, "ord": int(order_no)}
    db.execute(text('UPDATE iszdta."BIKOM1" SET "PRTOM1" = \'N\' WHERE "YAROM1" = :yar AND TRIM("CMPOM1") = :cmp AND TRIM("BRNOM1") = :brn AND TRIM(COALESCE("DCDOM1", \'101\')) = \'101\' AND "ORDOM1" = :ord AND TRIM(COALESCE("STSOM1", \'A\')) = \'A\''), upd_key)
    db.execute(text('UPDATE iszdta."BIKOT1" SET "PRTOT1" = \'N\' WHERE "YAROT1" = :yar AND TRIM("CMPOT1") = :cmp AND TRIM("BRNOT1") = :brn AND TRIM(COALESCE("DCDOT1", \'101\')) = \'101\' AND "ORDOT1" = :ord AND TRIM(COALESCE("STSOT1", \'A\')) = \'A\''), upd_key)
    upsert_bikscp(db, cmp_val, brn_val, int(order_no), user_id or "OPUSER", sts_scp="N")
    db.commit()

    return {
        "success": True,
        "message": f"ตั้งสถานะพิมพ์ซ้ำสำหรับใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} เรียบร้อยแล้ว",
        "order_no": int(order_no),
    }


def cancel_arm120_order(order_no: int, req: Any, db: Session) -> Dict[str, Any]:
    """
    Cancel Customer Sales Order (ARM120 FLGOM1 L1202-1245):
    - Strictly blocks if any line has QO != BO or active BIKOM2 delivery exists
    - Reverses BIKAM3.YSLAM3, releases BIKSTY reservation, clears BIKSCP queue
    - Sets STSOM1 = 'I' & STSOT1 = 'I'
    """
    ord_fmt = str(order_no).zfill(6)
    yar_val, cmp_val, brn_val, target_rows = _find_target_order_rows(
        db, order_no, req.company_code, req.branch_code, req.fiscal_year
    )
    check_arm120_branch_permission(db, cmp_val, brn_val, getattr(req, "user_id", None))

    if all(r["sts"] in ("I", "C") for r in target_rows):
        raise HTTPException(
            status_code=400,
            detail=f"ใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ถูกยกเลิกไปแล้ว",
        )

    has_shipped = any(
        r["sts"] == "A"
        and (float(r["qo1"] or 0) != float(r["bo1"] or 0) or float(r["qo2"] or 0) != float(r["bo2"] or 0))
        for r in target_rows
    ) or has_active_bikom2_delivery(db, cmp_val, brn_val, order_no)
    if has_shipped:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่สามารถยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} ได้ เนื่องจากมีการส่งของหรือออกใบกำกับภาษีไปแล้ว",
        )

    cancel_note = req.reason.strip()[:30] if req.reason and req.reason.strip() else None
    upd_params = {
        "yar": yar_val,
        "cmp": cmp_val,
        "brn": brn_val,
        "ord": int(order_no),
        "cancel_note": cancel_note,
        "user": (req.cancelled_by or "Admin").strip()[:10],
    }

    reverse_arm110_bikam3_on_cancel(db, yar_val, cmp_val, brn_val, int(order_no))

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
        "message": f"ยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ {ord_fmt} เรียบร้อยแล้ว",
        "order_no": int(order_no),
        "status": "CANCELLED",
    }
