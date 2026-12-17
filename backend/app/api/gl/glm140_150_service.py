"""
GL Master Services (Phase 1B):
- GLM140: Maintain Budget Value For Trial Balance (GSKBYY)
- GLM150: Maintain Balance Forward in Trial Balance (GSKTYY) & Accounting Period Dates (GSKDTE)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    company_exists,
    ddmmyy_to_yymmdd,
    ebcdic_order_expr,
    get_account_row,
    load_prefix_name_map,
    make_compact_account_code,
    make_full_account_code,
    normalize_prefix,
    normalize_status,
    normalize_year2,
    org_unit_exists,
    parse_account_parts,
    split_prefix,
    status_text,
    validate_status,
    yymmdd_to_ddmmyy,
)


def _resolve_detail_account_and_prefix(
    db: Session,
    company_code: str,
    prefix_code: str,
    account_code: Optional[str],
    acc_grp: Optional[str] = None,
    acc_subgrp: Optional[str] = None,
    acc_type_code: Optional[str] = None,
    acc_running: Optional[str] = None,
) -> Tuple[str, str, str, str, str, str, Dict[str, Any]]:
    cmp_c = (company_code or "").strip().upper()
    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if not company_exists(db, cmp_c):
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลบริษัทรหัส {cmp_c} ในแผนผังองค์กร")

    pfx = normalize_prefix(prefix_code).upper()
    if not pfx:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสหน่วยงาน/แผนก")
    if len(pfx) > 6:
        raise HTTPException(status_code=400, detail="รหัสหน่วยงาน/แผนกต้องไม่เกิน 6 ตัวอักษร")
    div_c, dep_c, sec_c = split_prefix(pfx)
    if not div_c or not org_unit_exists(db, cmp_c, div_c, dep_c, sec_c):
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสหน่วยงาน/แผนก {pfx} ในบริษัทรหัส {cmp_c}",
        )

    if acc_grp is not None and str(acc_grp).strip():
        agp = str(acc_grp).strip().upper()
        asg = str(acc_subgrp or "").strip().upper()
        atp = str(acc_type_code or "").strip().upper()
        arn = str(acc_running or "").strip().upper()
    else:
        agp, asg, atp, arn = parse_account_parts(account_code)
        agp, asg, atp, arn = agp.upper(), asg.upper(), atp.upper(), arn.upper()

    if not agp:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชี")
    compact_acc = make_compact_account_code(agp, asg, atp, arn)
    if len(compact_acc) < 6:
        raise HTTPException(
            status_code=400,
            detail="กรุณาระบุรหัสบัญชีไม่ต่ำกว่า 6 หลัก",
        )
    if not arn:
        raise HTTPException(
            status_code=400,
            detail="กรุณาระบุรหัสบัญชีย่อย (ระดับ 4) เท่านั้น ไม่สามารถบันทึกในรหัสบัญชีระดับคุมยอดได้",
        )

    acc_row = get_account_row(db, cmp_c, agp, asg, atp, arn)
    if not acc_row:
        full_c = make_full_account_code(agp, asg, atp, arn)
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรหัสบัญชี {full_c} ในบริษัทรหัส {cmp_c}",
        )
    return cmp_c, pfx, agp, asg, atp, arn, acc_row


# ─── GLM140: Budget Value For Trial Balance (GSKBYY) ─────────────────────────
def list_budgets(
    db: Session,
    company_code: str = "99",
    year: int = 26,
    prefix_code: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 2000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    conds = ['TRIM(COALESCE(b."CMPBYY", \'\')) = :cmp', 'b."YARBYY" = :yr']
    params: Dict[str, Any] = {"cmp": cmp_c, "yr": yr2, "limit": limit, "offset": offset}

    norm_pfx = normalize_prefix(prefix_code).upper()
    if norm_pfx and norm_pfx != "ALL":
        conds.append("REPLACE(TRIM(COALESCE(b.\"PFXBYY\", '')), '-', '') = :pfx")
        params["pfx"] = norm_pfx

    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(b.\"STSBYY\"), ''), 'A') = :st")
        params["st"] = st

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM(b."AGPBYY"), '') || '-' || COALESCE(TRIM(b."ASGBYY"), '') || '-' ||
                 COALESCE(TRIM(b."ATPBYY"), '') || '-' || COALESCE(TRIM(b."ARNBYY"), '')) ILIKE :s
                OR (COALESCE(TRIM(b."AGPBYY"), '') || COALESCE(TRIM(b."ASGBYY"), '') ||
                    COALESCE(TRIM(b."ATPBYY"), '') || COALESCE(TRIM(b."ARNBYY"), '')) ILIKE :s_compact
                OR TRIM(COALESCE(b."PFXBYY", '')) ILIKE :s_compact
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    sum_cols = " + ".join(f'COALESCE(b."A{m:02d}BYY", 0)' for m in range(1, 13))
    summary = db.execute(
        text(
            f"""
            SELECT COUNT(*) AS total, COALESCE(SUM({sum_cols}), 0) AS grand_total
            FROM iszdta."GSKBYY" b
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(b."CMPBYY", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND COALESCE(TRIM(b."AGPBYY"), '') = COALESCE(TRIM(a."AGPAC1"), '')
               AND COALESCE(TRIM(b."ASGBYY"), '') = COALESCE(TRIM(a."ASGAC1"), '')
               AND COALESCE(TRIM(b."ATPBYY"), '') = COALESCE(TRIM(a."ATPAC1"), '')
               AND COALESCE(TRIM(b."ARNBYY"), '') = COALESCE(TRIM(a."ARNAC1"), '')
            WHERE {where_sql}
            """
        ),
        params,
    ).mappings().fetchone()
    total = int(summary["total"] or 0) if summary else 0
    grand_total = float(summary["grand_total"] or 0.0) if summary else 0.0

    order_sql = ", ".join(
        [
            ebcdic_order_expr('b."AGPBYY"'),
            ebcdic_order_expr('b."ASGBYY"'),
            ebcdic_order_expr('b."ATPBYY"'),
            ebcdic_order_expr('b."ARNBYY"'),
            ebcdic_order_expr('b."PFXBYY"'),
        ]
    )
    period_select = ", ".join(f'COALESCE(b."A{m:02d}BYY", 0) AS p{m:02d}' for m in range(1, 13))
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(b."STSBYY"), ''), 'A') AS status,
                b."YARBYY" AS year,
                TRIM(COALESCE(b."CMPBYY", '')) AS company_code,
                COALESCE(TRIM(b."AGPBYY"), '') AS acc_grp,
                COALESCE(TRIM(b."ASGBYY"), '') AS acc_subgrp,
                COALESCE(TRIM(b."ATPBYY"), '') AS acc_type_code,
                COALESCE(TRIM(b."ARNBYY"), '') AS acc_running,
                TRIM(COALESCE(b."PFXBYY", '')) AS prefix_code,
                TRIM(COALESCE(b."ACTBYY", a."ACTAC1", 'R')) AS act_code,
                TRIM(COALESCE(b."STTBYY", a."STTAC1", 'B')) AS stt_code,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name,
                {period_select}
            FROM iszdta."GSKBYY" b
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(b."CMPBYY", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND COALESCE(TRIM(b."AGPBYY"), '') = COALESCE(TRIM(a."AGPAC1"), '')
               AND COALESCE(TRIM(b."ASGBYY"), '') = COALESCE(TRIM(a."ASGAC1"), '')
               AND COALESCE(TRIM(b."ATPBYY"), '') = COALESCE(TRIM(a."ATPAC1"), '')
               AND COALESCE(TRIM(b."ARNBYY"), '') = COALESCE(TRIM(a."ARNAC1"), '')
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    pfx_map = load_prefix_name_map(db, cmp_c)
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        compact = make_compact_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        full_c = make_full_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        periods = [float(r[f"p{m:02d}"] or 0) for m in range(1, 13)]
        pfx = r["prefix_code"]
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "year": int(r["year"] or yr2),
                "company_code": r["company_code"],
                "account_code": compact,
                "full_account_code": full_c,
                "acc_grp": r["acc_grp"],
                "acc_subgrp": r["acc_subgrp"],
                "acc_type_code": r["acc_type_code"],
                "acc_running": r["acc_running"],
                "account_name": r["thai_name"] or r["eng_name"] or full_c,
                "prefix_code": pfx,
                "prefix_name": pfx_map.get(pfx, ""),
                "act_code": r["act_code"] or "R",
                "stt_code": r["stt_code"] or "B",
                "periods": periods,
                "total_budget": round(sum(periods), 2),
            }
        )
    return {
        "total": total,
        "year": yr2,
        "company_code": cmp_c,
        "grand_total": round(grand_total, 2),
        "limit": limit,
        "offset": offset,
        "items": items,
    }


def _validate_budget_periods(raw_periods: Any) -> List[int]:
    if not isinstance(raw_periods, list) or len(raw_periods) != 12:
        raise HTTPException(status_code=400, detail="กรุณาระบุค่างบประมาณให้ครบทั้ง 12 งวด")
    out: List[int] = []
    for idx, val in enumerate(raw_periods, start=1):
        try:
            num = float(val if val not in (None, "") else 0)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail=f"ค่างบประมาณงวดที่ {idx} ต้องเป็นตัวเลขเท่านั้น")
        if abs(num) > 999999999:
            raise HTTPException(status_code=400, detail=f"ค่างบประมาณงวดที่ {idx} เกินขอบเขตที่ระบบรองรับ")
        out.append(int(round(num)))
    return out


def _budget_key_exists(
    db: Session,
    yr2: int,
    cmp_c: str,
    agp: str,
    asg: str,
    atp: str,
    arn: str,
    pfx: str,
) -> bool:
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKBYY"
            WHERE "YARBYY" = :yr
              AND TRIM(COALESCE("CMPBYY", '')) = :cmp
              AND COALESCE(TRIM("AGPBYY"), '') = :agp
              AND COALESCE(TRIM("ASGBYY"), '') = :asg
              AND COALESCE(TRIM("ATPBYY"), '') = :atp
              AND COALESCE(TRIM("ARNBYY"), '') = :arn
              AND COALESCE(TRIM("PFXBYY"), '') = :pfx
            """
        ),
        {"yr": yr2, "cmp": cmp_c, "agp": agp, "asg": asg, "atp": atp, "arn": arn, "pfx": pfx},
    ).scalar() or 0
    return cnt > 0


def create_budget(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    yr2 = normalize_year2(payload.get("year"))
    st = validate_status(payload.get("status"))
    periods = _validate_budget_periods(payload.get("periods"))
    cmp_c, pfx, agp, asg, atp, arn, acc_row = _resolve_detail_account_and_prefix(
        db,
        company_code=payload.get("company_code", ""),
        prefix_code=payload.get("prefix_code", ""),
        account_code=payload.get("account_code"),
        acc_grp=payload.get("acc_grp"),
        acc_subgrp=payload.get("acc_subgrp"),
        acc_type_code=payload.get("acc_type_code"),
        acc_running=payload.get("acc_running"),
    )
    if _budget_key_exists(db, yr2, cmp_c, agp, asg, atp, arn, pfx):
        full_c = make_full_account_code(agp, asg, atp, arn)
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลงบประมาณรหัสบัญชี {full_c} แผนก {pfx} ปี {yr2:02d} มีอยู่ในระบบแล้ว",
        )

    params: Dict[str, Any] = {
        "sts": st,
        "cmp": cmp_c,
        "yr": yr2,
        "agp": agp,
        "asg": asg,
        "atp": atp,
        "arn": arn,
        "pfx": pfx,
        "act": acc_row["act_code"] or "R",
        "stt": acc_row["stt_code"] or "B",
    }
    for m in range(1, 13):
        params[f"a{m:02d}"] = periods[m - 1]

    cols = ", ".join(f'"A{m:02d}BYY"' for m in range(1, 13))
    vals = ", ".join(f":a{m:02d}" for m in range(1, 13))
    db.execute(
        text(
            f"""
            INSERT INTO iszdta."GSKBYY" (
                "STSBYY", "CMPBYY", "YARBYY", "AGPBYY", "ASGBYY", "ATPBYY", "ARNBYY",
                "PFXBYY", "ACTBYY", "STTBYY", {cols}
            ) VALUES (
                :sts, :cmp, :yr, :agp, :asg, :atp, :arn,
                :pfx, :act, :stt, {vals}
            )
            """
        ),
        params,
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลงบประมาณเรียบร้อยแล้ว"}


def update_budget(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    yr2 = normalize_year2(payload.get("year"))
    st = validate_status(payload.get("status"))
    periods = _validate_budget_periods(payload.get("periods"))
    cmp_c, pfx, agp, asg, atp, arn, acc_row = _resolve_detail_account_and_prefix(
        db,
        company_code=payload.get("company_code", ""),
        prefix_code=payload.get("prefix_code", ""),
        account_code=payload.get("account_code"),
        acc_grp=payload.get("acc_grp"),
        acc_subgrp=payload.get("acc_subgrp"),
        acc_type_code=payload.get("acc_type_code"),
        acc_running=payload.get("acc_running"),
    )
    if not _budget_key_exists(db, yr2, cmp_c, agp, asg, atp, arn, pfx):
        full_c = make_full_account_code(agp, asg, atp, arn)
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลงบประมาณรหัสบัญชี {full_c} แผนก {pfx} ปี {yr2:02d} ในระบบ",
        )

    params: Dict[str, Any] = {
        "sts": st,
        "cmp": cmp_c,
        "yr": yr2,
        "agp": agp,
        "asg": asg,
        "atp": atp,
        "arn": arn,
        "pfx": pfx,
        "act": acc_row["act_code"] or "R",
        "stt": acc_row["stt_code"] or "B",
    }
    for m in range(1, 13):
        params[f"a{m:02d}"] = periods[m - 1]

    set_periods = ", ".join(f'"A{m:02d}BYY" = :a{m:02d}' for m in range(1, 13))
    db.execute(
        text(
            f"""
            UPDATE iszdta."GSKBYY"
            SET "STSBYY" = :sts,
                "ACTBYY" = :act,
                "STTBYY" = :stt,
                {set_periods}
            WHERE "YARBYY" = :yr
              AND TRIM(COALESCE("CMPBYY", '')) = :cmp
              AND COALESCE(TRIM("AGPBYY"), '') = :agp
              AND COALESCE(TRIM("ASGBYY"), '') = :asg
              AND COALESCE(TRIM("ATPBYY"), '') = :atp
              AND COALESCE(TRIM("ARNBYY"), '') = :arn
              AND COALESCE(TRIM("PFXBYY"), '') = :pfx
            """
        ),
        params,
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลงบประมาณเรียบร้อยแล้ว"}


# ─── GLM150 Part A: Balance Forward in Trial Balance (GSKTYY) ─────────────────
def list_balance_forward(
    db: Session,
    company_code: str = "99",
    year: int = 26,
    prefix_code: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 5000,
    offset: int = 0,
) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    conds = [
        'TRIM(COALESCE(t."CMPTYY", \'\')) = :cmp',
        't."YARTYY" = :yr',
        'COALESCE(TRIM(t."AGPTYY"), \'\') != \'\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_c, "yr": yr2, "limit": limit, "offset": offset}

    norm_pfx = normalize_prefix(prefix_code).upper()
    if norm_pfx and norm_pfx != "ALL":
        conds.append("REPLACE(TRIM(COALESCE(t.\"PFXTYY\", '')), '-', '') = :pfx")
        params["pfx"] = norm_pfx

    if status and status.strip() and status.strip().upper() != "ALL":
        st = validate_status(status)
        conds.append("COALESCE(NULLIF(TRIM(t.\"STSTYY\"), ''), 'A') = :st")
        params["st"] = st

    if search and search.strip():
        raw = search.strip()
        params["s"] = f"%{raw}%"
        params["s_compact"] = f"%{raw.replace('-', '')}%"
        conds.append(
            """(
                (COALESCE(TRIM(t."AGPTYY"), '') || '-' || COALESCE(TRIM(t."ASGTYY"), '') || '-' ||
                 COALESCE(TRIM(t."ATPTYY"), '') || '-' || COALESCE(TRIM(t."ARNTYY"), '')) ILIKE :s
                OR (COALESCE(TRIM(t."AGPTYY"), '') || COALESCE(TRIM(t."ASGTYY"), '') ||
                    COALESCE(TRIM(t."ATPTYY"), '') || COALESCE(TRIM(t."ARNTYY"), '')) ILIKE :s_compact
                OR TRIM(COALESCE(t."PFXTYY", '')) ILIKE :s_compact
                OR TRIM(COALESCE(a."TNMAC1", '')) ILIKE :s
                OR TRIM(COALESCE(a."ENMAC1", '')) ILIKE :s
            )"""
        )

    where_sql = " AND ".join(conds)
    summary = db.execute(
        text(
            f"""
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN COALESCE(t."BFATYY", 0) > 0 THEN t."BFATYY" ELSE 0 END), 0) AS total_debit,
                COALESCE(SUM(CASE WHEN COALESCE(t."BFATYY", 0) < 0 THEN ABS(t."BFATYY") ELSE 0 END), 0) AS total_credit
            FROM iszdta."GSKTYY" t
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(t."CMPTYY", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND COALESCE(TRIM(t."AGPTYY"), '') = COALESCE(TRIM(a."AGPAC1"), '')
               AND COALESCE(TRIM(t."ASGTYY"), '') = COALESCE(TRIM(a."ASGAC1"), '')
               AND COALESCE(TRIM(t."ATPTYY"), '') = COALESCE(TRIM(a."ATPAC1"), '')
               AND COALESCE(TRIM(t."ARNTYY"), '') = COALESCE(TRIM(a."ARNAC1"), '')
            WHERE {where_sql}
            """
        ),
        params,
    ).mappings().fetchone()
    total = int(summary["total"] or 0) if summary else 0
    total_debit = float(summary["total_debit"] or 0.0) if summary else 0.0
    total_credit = float(summary["total_credit"] or 0.0) if summary else 0.0

    order_sql = ", ".join(
        [
            ebcdic_order_expr('t."AGPTYY"'),
            ebcdic_order_expr('t."ASGTYY"'),
            ebcdic_order_expr('t."ATPTYY"'),
            ebcdic_order_expr('t."ARNTYY"'),
            ebcdic_order_expr('t."PFXTYY"'),
        ]
    )
    rows = db.execute(
        text(
            f"""
            SELECT
                COALESCE(NULLIF(TRIM(t."STSTYY"), ''), 'A') AS status,
                t."YARTYY" AS year,
                TRIM(COALESCE(t."CMPTYY", '')) AS company_code,
                COALESCE(TRIM(t."AGPTYY"), '') AS acc_grp,
                COALESCE(TRIM(t."ASGTYY"), '') AS acc_subgrp,
                COALESCE(TRIM(t."ATPTYY"), '') AS acc_type_code,
                COALESCE(TRIM(t."ARNTYY"), '') AS acc_running,
                TRIM(COALESCE(t."PFXTYY", '')) AS prefix_code,
                TRIM(COALESCE(t."ACTTYY", a."ACTAC1", 'R')) AS act_code,
                TRIM(COALESCE(t."STTTYY", a."STTAC1", 'B')) AS stt_code,
                COALESCE(t."BFATYY", 0) AS bf_amount,
                TRIM(COALESCE(a."TNMAC1", '')) AS thai_name,
                TRIM(COALESCE(a."ENMAC1", '')) AS eng_name
            FROM iszdta."GSKTYY" t
            LEFT JOIN iszdta."GSKAC1" a
                ON TRIM(COALESCE(t."CMPTYY", '')) = TRIM(COALESCE(a."CMPAC1", ''))
               AND COALESCE(TRIM(t."AGPTYY"), '') = COALESCE(TRIM(a."AGPAC1"), '')
               AND COALESCE(TRIM(t."ASGTYY"), '') = COALESCE(TRIM(a."ASGAC1"), '')
               AND COALESCE(TRIM(t."ATPTYY"), '') = COALESCE(TRIM(a."ATPAC1"), '')
               AND COALESCE(TRIM(t."ARNTYY"), '') = COALESCE(TRIM(a."ARNAC1"), '')
            WHERE {where_sql}
            ORDER BY {order_sql}
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).mappings().fetchall()

    pfx_map = load_prefix_name_map(db, cmp_c)
    items = []
    for r in rows:
        st = normalize_status(r["status"])
        compact = make_compact_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        full_c = make_full_account_code(r["acc_grp"], r["acc_subgrp"], r["acc_type_code"], r["acc_running"])
        bf = round(float(r["bf_amount"] or 0.0), 2)
        pfx = r["prefix_code"]
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "year": int(r["year"] or yr2),
                "company_code": r["company_code"],
                "account_code": compact,
                "full_account_code": full_c,
                "acc_grp": r["acc_grp"],
                "acc_subgrp": r["acc_subgrp"],
                "acc_type_code": r["acc_type_code"],
                "acc_running": r["acc_running"],
                "account_name": r["thai_name"] or r["eng_name"] or full_c,
                "prefix_code": pfx,
                "prefix_name": pfx_map.get(pfx, ""),
                "act_code": r["act_code"] or "R",
                "stt_code": r["stt_code"] or "B",
                "bf_amount": bf,
                "debit_bf": bf if bf > 0 else 0.0,
                "credit_bf": abs(bf) if bf < 0 else 0.0,
            }
        )
    return {
        "total": total,
        "year": yr2,
        "company_code": cmp_c,
        "total_debit": round(total_debit, 2),
        "total_credit": round(total_credit, 2),
        "limit": limit,
        "offset": offset,
        "items": items,
    }


def _tyy_key_exists(
    db: Session,
    yr2: int,
    cmp_c: str,
    agp: str,
    asg: str,
    atp: str,
    arn: str,
    pfx: str,
) -> bool:
    cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKTYY"
            WHERE "YARTYY" = :yr
              AND TRIM(COALESCE("CMPTYY", '')) = :cmp
              AND COALESCE(TRIM("AGPTYY"), '') = :agp
              AND COALESCE(TRIM("ASGTYY"), '') = :asg
              AND COALESCE(TRIM("ATPTYY"), '') = :atp
              AND COALESCE(TRIM("ARNTYY"), '') = :arn
              AND COALESCE(TRIM("PFXTYY"), '') = :pfx
            """
        ),
        {"yr": yr2, "cmp": cmp_c, "agp": agp, "asg": asg, "atp": atp, "arn": arn, "pfx": pfx},
    ).scalar() or 0
    return cnt > 0


def _parse_bf_amount(raw: Any) -> float:
    try:
        val = float(raw if raw not in (None, "") else 0.0)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="ยอดยกมาต้องเป็นตัวเลขเท่านั้น")
    if abs(val) > 99999999999.99:
        raise HTTPException(status_code=400, detail="ยอดยกมาเกินขอบเขตที่ระบบรองรับ")
    return round(val, 2)


def create_balance_forward(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    yr2 = normalize_year2(payload.get("year"))
    st = validate_status(payload.get("status"))
    bf_amount = _parse_bf_amount(payload.get("bf_amount"))
    cmp_c, pfx, agp, asg, atp, arn, acc_row = _resolve_detail_account_and_prefix(
        db,
        company_code=payload.get("company_code", ""),
        prefix_code=payload.get("prefix_code", ""),
        account_code=payload.get("account_code"),
        acc_grp=payload.get("acc_grp"),
        acc_subgrp=payload.get("acc_subgrp"),
        acc_type_code=payload.get("acc_type_code"),
        acc_running=payload.get("acc_running"),
    )
    if _tyy_key_exists(db, yr2, cmp_c, agp, asg, atp, arn, pfx):
        full_c = make_full_account_code(agp, asg, atp, arn)
        raise HTTPException(
            status_code=400,
            detail=f"ข้อมูลยอดยกมารหัสบัญชี {full_c} แผนก {pfx} ปี {yr2:02d} มีอยู่ในระบบแล้ว",
        )

    db.execute(
        text(
            """
            INSERT INTO iszdta."GSKTYY" (
                "STSTYY", "YARTYY", "CMPTYY", "AGPTYY", "ASGTYY", "ATPTYY", "ARNTYY",
                "PFXTYY", "ACTTYY", "STTTYY",
                "A01TYY", "A02TYY", "A03TYY", "A04TYY", "A05TYY", "A06TYY",
                "A07TYY", "A08TYY", "A09TYY", "A10TYY", "A11TYY", "A12TYY",
                "BFATYY", "GRPTYY"
            ) VALUES (
                :sts, :yr, :cmp, :agp, :asg, :atp, :arn,
                :pfx, :act, :stt,
                0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                :bfa, ''
            )
            """
        ),
        {
            "sts": st,
            "yr": yr2,
            "cmp": cmp_c,
            "agp": agp,
            "asg": asg,
            "atp": atp,
            "arn": arn,
            "pfx": pfx,
            "act": acc_row["act_code"] or "R",
            "stt": acc_row["stt_code"] or "B",
            "bfa": bf_amount,
        },
    )
    db.commit()
    return {"status": "success", "message": "เพิ่มข้อมูลยอดยกมาต้นงวดเรียบร้อยแล้ว"}


def update_balance_forward(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    yr2 = normalize_year2(payload.get("year"))
    st = validate_status(payload.get("status"))
    bf_amount = _parse_bf_amount(payload.get("bf_amount"))
    cmp_c, pfx, agp, asg, atp, arn, acc_row = _resolve_detail_account_and_prefix(
        db,
        company_code=payload.get("company_code", ""),
        prefix_code=payload.get("prefix_code", ""),
        account_code=payload.get("account_code"),
        acc_grp=payload.get("acc_grp"),
        acc_subgrp=payload.get("acc_subgrp"),
        acc_type_code=payload.get("acc_type_code"),
        acc_running=payload.get("acc_running"),
    )
    if not _tyy_key_exists(db, yr2, cmp_c, agp, asg, atp, arn, pfx):
        full_c = make_full_account_code(agp, asg, atp, arn)
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบข้อมูลยอดยกมารหัสบัญชี {full_c} แผนก {pfx} ปี {yr2:02d} ในระบบ",
        )

    db.execute(
        text(
            """
            UPDATE iszdta."GSKTYY"
            SET "STSTYY" = :sts,
                "ACTTYY" = :act,
                "STTTYY" = :stt,
                "BFATYY" = :bfa
            WHERE "YARTYY" = :yr
              AND TRIM(COALESCE("CMPTYY", '')) = :cmp
              AND COALESCE(TRIM("AGPTYY"), '') = :agp
              AND COALESCE(TRIM("ASGTYY"), '') = :asg
              AND COALESCE(TRIM("ATPTYY"), '') = :atp
              AND COALESCE(TRIM("ARNTYY"), '') = :arn
              AND COALESCE(TRIM("PFXTYY"), '') = :pfx
            """
        ),
        {
            "sts": st,
            "yr": yr2,
            "cmp": cmp_c,
            "agp": agp,
            "asg": asg,
            "atp": atp,
            "arn": arn,
            "pfx": pfx,
            "act": acc_row["act_code"] or "R",
            "stt": acc_row["stt_code"] or "B",
            "bfa": bf_amount,
        },
    )
    db.commit()
    return {"status": "success", "message": "แก้ไขข้อมูลยอดยกมาต้นงวดเรียบร้อยแล้ว"}


# ─── GLM150 Part B: Accounting Period Start/End Dates (GSKDTE) ────────────────
def get_period_dates(db: Session, company_code: str = "99", year: int = 26) -> Dict[str, Any]:
    cmp_c = (company_code or "99").strip()
    yr2 = normalize_year2(year)
    rows = db.execute(
        text(
            """
            SELECT * FROM iszdta."GSKDTE"
            WHERE "YARDTE" = :yr
              AND TRIM(COALESCE("CMPDTE", '')) = :cmp
              AND TRIM(COALESCE("SEDDTE", '')) IN ('S', 'E')
            """
        ),
        {"yr": yr2, "cmp": cmp_c},
    ).mappings().fetchall()

    row_s: Optional[Dict[str, Any]] = None
    row_e: Optional[Dict[str, Any]] = None
    for r in rows:
        sed = (r.get("SEDDTE") or "").strip().upper()
        if sed == "S":
            row_s = dict(r)
        elif sed == "E":
            row_e = dict(r)

    exists = bool(row_s or row_e)
    raw_st = (row_s or {}).get("STSDTE") if row_s else (row_e or {}).get("STSDTE")
    st = normalize_status(raw_st)

    periods = []
    for m in range(1, 13):
        col = f"D{m:02d}DTE"
        s_num = int(row_s.get(col) or 0) if row_s else 0
        e_num = int(row_e.get(col) or 0) if row_e else 0
        periods.append(
            {
                "period": m,
                "start_date": yymmdd_to_ddmmyy(s_num),
                "end_date": yymmdd_to_ddmmyy(e_num),
                "start_yymmdd": s_num,
                "end_yymmdd": e_num,
            }
        )

    return {
        "company_code": cmp_c,
        "year": yr2,
        "status": st,
        "status_text": status_text(st),
        "exists": exists,
        "periods": periods,
    }


def _upsert_gskdte_row(
    db: Session,
    yr2: int,
    cmp_c: str,
    sed: str,
    st: str,
    vals: List[int],
) -> None:
    params: Dict[str, Any] = {"yr": yr2, "cmp": cmp_c, "sed": sed, "sts": st}
    for m in range(1, 13):
        params[f"d{m:02d}"] = vals[m - 1]

    exists = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKDTE"
            WHERE "YARDTE" = :yr
              AND TRIM(COALESCE("CMPDTE", '')) = :cmp
              AND TRIM(COALESCE("SEDDTE", '')) = :sed
            """
        ),
        {"yr": yr2, "cmp": cmp_c, "sed": sed},
    ).scalar() or 0

    if exists > 0:
        set_cols = ", ".join(f'"D{m:02d}DTE" = :d{m:02d}' for m in range(1, 13))
        db.execute(
            text(
                f"""
                UPDATE iszdta."GSKDTE"
                SET "STSDTE" = :sts, {set_cols}
                WHERE "YARDTE" = :yr
                  AND TRIM(COALESCE("CMPDTE", '')) = :cmp
                  AND TRIM(COALESCE("SEDDTE", '')) = :sed
                """
            ),
            params,
        )
    else:
        cols = ", ".join(f'"D{m:02d}DTE"' for m in range(1, 13))
        vholders = ", ".join(f":d{m:02d}" for m in range(1, 13))
        db.execute(
            text(
                f"""
                INSERT INTO iszdta."GSKDTE" (
                    "STSDTE", "YARDTE", "CMPDTE", "SEDDTE", {cols}
                ) VALUES (
                    :sts, :yr, :cmp, :sed, {vholders}
                )
                """
            ),
            params,
        )


def save_period_dates(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_c = (payload.get("company_code") or "").strip().upper()
    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    if not company_exists(db, cmp_c):
        raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลบริษัทรหัส {cmp_c} ในแผนผังองค์กร")

    yr2 = normalize_year2(payload.get("year"))
    st = validate_status(payload.get("status"))
    raw_periods = payload.get("periods") or []
    if not isinstance(raw_periods, list) or len(raw_periods) != 12:
        raise HTTPException(status_code=400, detail="กรุณาระบุข้อมูลงวดบัญชีให้ครบทั้ง 12 งวด")

    by_period: Dict[int, Dict[str, Any]] = {}
    for idx, item in enumerate(raw_periods, start=1):
        p_num = int(item.get("period") or idx)
        if p_num < 1 or p_num > 12:
            raise HTTPException(status_code=400, detail="หมายเลขงวดบัญชีต้องอยู่ระหว่าง 1 ถึง 12")
        by_period[p_num] = item
    if len(by_period) != 12:
        raise HTTPException(status_code=400, detail="กรุณาระบุงวดบัญชีให้ครบตั้งแต่งวดที่ 1 ถึง 12 โดยไม่ซ้ำกัน")

    start_vals: List[int] = []
    end_vals: List[int] = []
    for m in range(1, 13):
        item = by_period[m]
        s_yymmdd = ddmmyy_to_yymmdd(item.get("start_date"), f"วันที่เริ่มต้นงวดที่ {m}")
        e_yymmdd = ddmmyy_to_yymmdd(item.get("end_date"), f"วันที่สิ้นสุดงวดที่ {m}")
        if s_yymmdd > 0 and e_yymmdd > 0 and e_yymmdd < s_yymmdd:
            raise HTTPException(
                status_code=400,
                detail=f"วันที่สิ้นสุดงวดที่ {m} ต้องไม่น้อยกว่าวันที่เริ่มต้นงวด",
            )
        start_vals.append(s_yymmdd)
        end_vals.append(e_yymmdd)

    try:
        _upsert_gskdte_row(db, yr2, cmp_c, "S", st, start_vals)
        _upsert_gskdte_row(db, yr2, cmp_c, "E", st, end_vals)
        db.commit()
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise

    result = get_period_dates(db, cmp_c, yr2)
    return {
        "status": "success",
        "message": f"บันทึกวันที่งวดบัญชีปี {yr2:02d} เรียบร้อยแล้ว",
        "data": result,
    }
