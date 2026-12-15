"""
GLP Closing Services — งานประมวลผลสิ้นเดือนและปิดบัญชีสิ้นปี (System 14 GL)
- GLP120C: โอนยอดสินค้าคงเหลือเข้าบัญชีแยกประเภท (GSKPM4 + BIKIM5 -> GSKTYY)
- GLP420C: โอนบัญชีรายได้และค่าใช้จ่ายเข้าบัญชีกำไร(ขาดทุน)สะสม (GLP422 -> GLP420 -> GLP421)
- GLP430C: โอนเข้ายอดยกมาของปีถัดไป (GLP431 -> GLP430)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.gl.gl_common import (
    get_account_row,
    list_companies,
    lookup_years,
    make_full_account_code,
    normalize_status,
    normalize_year2,
    parse_account_parts,
    status_text,
    yymmdd_to_ddmmyy,
)


def _s(v: Any) -> str:
    return str(v or "").strip()


def _f(v: Any) -> float:
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def get_closing_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp_clean = _s(company_code) or "99"
    companies = [c for c in list_companies(db)["items"] if c["status"] != "I"]
    years = [str(y).zfill(2) for y in lookup_years(db, cmp_clean)["years"]]
    return {
        "company_code": cmp_clean,
        "companies": companies,
        "years": years,
    }


def _parse_month_year(month_year: str) -> Tuple[int, int, str]:
    raw = _s(month_year).replace("-", "/")
    if "/" in raw:
        parts = raw.split("/")
        if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
            raise HTTPException(
                status_code=400,
                detail="รูปแบบเดือน/ปีไม่ถูกต้อง กรุณาระบุในรูปแบบ เดือน/ปี (เช่น 01/26)",
            )
        mm = int(parts[0])
        yy = normalize_year2(parts[1])
    elif len(raw) == 4 and raw.isdigit():
        mm = int(raw[0:2])
        yy = normalize_year2(raw[2:4])
    else:
        raise HTTPException(
            status_code=400,
            detail="รูปแบบเดือน/ปีไม่ถูกต้อง กรุณาระบุในรูปแบบ เดือน/ปี (เช่น 01/26)",
        )
    if not (1 <= mm <= 12):
        raise HTTPException(
            status_code=400,
            detail="เดือนต้องอยู่ระหว่าง 01 ถึง 12",
        )
    return (mm, yy, f"{mm:02d}/{yy:02d}")


def _load_account_name_map(db: Session, cmp_clean: str) -> Dict[str, str]:
    rows = db.execute(
        text(
            'SELECT TRIM(COALESCE("AGPAC1",\'\')) AS agp, '
            'TRIM(COALESCE("ASGAC1",\'\')) AS asg, '
            'TRIM(COALESCE("ATPAC1",\'\')) AS atp, '
            'TRIM(COALESCE("ARNAC1",\'\')) AS arn, '
            'TRIM(COALESCE("TNMAC1",\'\')) AS tnm, '
            'TRIM(COALESCE("ENMAC1",\'\')) AS enm '
            'FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp'
        ),
        {"cmp": cmp_clean},
    ).mappings().fetchall()
    out: Dict[str, str] = {}
    for r in rows:
        compact = f"{r['agp']}{r['asg']}{r['atp']}{r['arn']}"
        out[compact] = r["tnm"] or r["enm"] or compact
    return out


# ─── GLP120C: Transfer Stock On Hand To T/B Master ──────────────────────────
def preview_glp120c(
    db: Session, company_code: str = "99", month_year: str = "01/26"
) -> Dict[str, Any]:
    cmp_clean = _s(company_code) or "99"
    mm, yy, my_fmt = _parse_month_year(month_year)
    cmy_mmyy = mm * 100 + yy
    cmy_yymm = yy * 100 + mm

    acc_names = _load_account_name_map(db, cmp_clean)

    pm4_rows = db.execute(
        text(
            'SELECT COALESCE(NULLIF(TRIM("STSPM4"),\'\'),\'A\') AS status, '
            'CAST(COALESCE("LVLPM4", 0) AS INTEGER) AS level_no, '
            'TRIM(COALESCE("TYPPM4",\'\')) AS item_type, '
            'TRIM(COALESCE("FTNPM4",\'\')) AS from_item, '
            'TRIM(COALESCE("TTNPM4",\'\')) AS to_item, '
            'TRIM(COALESCE("AC1PM4",\'\')) AS acc1, '
            'TRIM(COALESCE("AC2PM4",\'\')) AS acc2 '
            'FROM iszdta."GSKPM4" '
            'WHERE TRIM(COALESCE("CMPPM4",\'\')) = :cmp '
            'ORDER BY "LVLPM4" ASC'
        ),
        {"cmp": cmp_clean},
    ).mappings().fetchall()

    rules: List[Dict[str, Any]] = []
    for r in pm4_rows:
        st = normalize_status(r["status"])
        a1 = r["acc1"]
        a2 = r["acc2"]
        rules.append(
            {
                "status": st,
                "status_text": status_text(st),
                "level_no": r["level_no"],
                "item_type": r["item_type"],
                "from_item": r["from_item"],
                "to_item": r["to_item"],
                "account1_code": a1,
                "account1_name": acc_names.get(a1, ""),
                "account2_code": a2,
                "account2_name": acc_names.get(a2, ""),
            }
        )

    stock_rows = db.execute(
        text(
            'SELECT TRIM(COALESCE("ITNIM5",\'\')) AS item_no, '
            'TRIM(COALESCE("WHSIM5",\'\')) AS warehouse, '
            'COALESCE("QT1IM5", 0) AS qt1, '
            'COALESCE("QT2IM5", 0) AS qt2, '
            'COALESCE("CT1IM5", 0) AS ct1, '
            'COALESCE("CT2IM5", 0) AS ct2 '
            'FROM iszdta."BIKIM5" '
            'WHERE TRIM(COALESCE("CMPIM5",\'\')) = :cmp '
            '  AND COALESCE(NULLIF(TRIM("STSIM5"),\'\'),\'A\') != \'I\' '
            '  AND ("CMYIM5" = :cmy1 OR "CMYIM5" = :cmy2)'
        ),
        {"cmp": cmp_clean, "cmy1": cmy_mmyy, "cmy2": cmy_yymm},
    ).mappings().fetchall()

    total_stock_table = (
        db.execute(text('SELECT COUNT(*) FROM iszdta."BIKIM5"')).scalar() or 0
    )

    has_stock = len(stock_rows) > 0
    active_rules = [r for r in rules if r["status"] != "I"]
    agg_by_acc: Dict[str, Dict[str, Any]] = {}
    tot_ct1 = 0.0
    tot_ct2 = 0.0
    tot_qt1 = 0.0
    tot_qt2 = 0.0

    for sr in stock_rows:
        itn = sr["item_no"]
        ct1 = _f(sr["ct1"])
        ct2 = _f(sr["ct2"])
        amt = round(ct1 + ct2, 2)
        tot_ct1 += ct1
        tot_ct2 += ct2
        tot_qt1 += _f(sr["qt1"])
        tot_qt2 += _f(sr["qt2"])
        matched = None
        for rl in active_rules:
            if rl["from_item"] <= itn <= rl["to_item"]:
                matched = rl
                break
        if not matched and active_rules:
            matched = active_rules[0]
        target_acc = matched["account1_code"] if matched else ""
        if not target_acc:
            continue
        if target_acc not in agg_by_acc:
            agg_by_acc[target_acc] = {
                "account_code": target_acc,
                "account_name": acc_names.get(target_acc, target_acc),
                "item_count": 0,
                "cost1_sum": 0.0,
                "cost2_sum": 0.0,
                "total_amount": 0.0,
            }
        agg_by_acc[target_acc]["item_count"] += 1
        agg_by_acc[target_acc]["cost1_sum"] = round(agg_by_acc[target_acc]["cost1_sum"] + ct1, 2)
        agg_by_acc[target_acc]["cost2_sum"] = round(agg_by_acc[target_acc]["cost2_sum"] + ct2, 2)
        agg_by_acc[target_acc]["total_amount"] = round(agg_by_acc[target_acc]["total_amount"] + amt, 2)

    warning_msg = ""
    if not has_stock:
        warning_msg = (
            f"ไม่พบข้อมูลยอดสินค้าคงเหลือสำหรับบริษัท {cmp_clean} งวด {my_fmt} "
            f"(ข้อมูลคงคลังในระบบมี {int(total_stock_table):,} รายการ) "
            "จึงไม่สามารถดำเนินการโอนยอดสินค้าคงเหลือเข้าสู่งบทดลองได้"
        )

    return {
        "company_code": cmp_clean,
        "month_year": my_fmt,
        "period": mm,
        "year": str(yy).zfill(2),
        "has_stock_data": has_stock,
        "warning_message": warning_msg,
        "rules_count": len(rules),
        "rules": rules,
        "stock_summary": {
            "total_rows": len(stock_rows),
            "table_total_rows": int(total_stock_table),
            "total_qty1": round(tot_qt1, 2),
            "total_qty2": round(tot_qt2, 2),
            "total_cost1": round(tot_ct1, 2),
            "total_cost2": round(tot_ct2, 2),
            "total_amount": round(tot_ct1 + tot_ct2, 2),
        },
        "items": list(agg_by_acc.values()),
        "companies": [c for c in list_companies(db)["items"] if c["status"] != "I"],
    }


def execute_glp120c(
    db: Session, company_code: str = "99", month_year: str = "01/26"
) -> Dict[str, Any]:
    prev = preview_glp120c(db, company_code=company_code, month_year=month_year)
    if not prev["has_stock_data"] or not prev["items"]:
        raise HTTPException(
            status_code=400,
            detail=prev["warning_message"]
            or f"ไม่พบข้อมูลยอดสินค้าคงเหลือสำหรับบริษัท {prev['company_code']} งวด {prev['month_year']} ไม่สามารถดำเนินการโอนยอดได้",
        )

    cmp_clean = prev["company_code"]
    yr_int = int(prev["year"])
    mm = int(prev["period"])
    cur_col = f'"A{mm:02d}TYY"'

    try:
        updated = 0
        inserted = 0
        for row in prev["items"]:
            agp, asg, atp, arn = parse_account_parts(row["account_code"])
            if not agp:
                continue
            amt = round(_f(row["total_amount"]), 2)
            res = db.execute(
                text(
                    f'UPDATE iszdta."GSKTYY" SET {cur_col} = :amt '
                    'WHERE "YARTYY" = :yr AND TRIM("CMPTYY") = :cmp '
                    '  AND TRIM(COALESCE("AGPTYY",\'\')) = :agp '
                    '  AND TRIM(COALESCE("ASGTYY",\'\')) = :asg '
                    '  AND TRIM(COALESCE("ATPTYY",\'\')) = :atp '
                    '  AND TRIM(COALESCE("ARNTYY",\'\')) = :arn '
                    '  AND TRIM(COALESCE("PFXTYY",\'\')) = \'0000\''
                ),
                {
                    "amt": amt,
                    "yr": yr_int,
                    "cmp": cmp_clean,
                    "agp": agp,
                    "asg": asg,
                    "atp": atp,
                    "arn": arn,
                },
            )
            if (res.rowcount or 0) > 0:
                updated += 1
            else:
                ac = get_account_row(db, cmp_clean, agp, asg, atp, arn)
                act = ac["act_code"] if ac else "R"
                stt = ac["stt_code"] if ac else "B"
                ins_params: Dict[str, Any] = {
                    "yr": yr_int,
                    "cmp": cmp_clean,
                    "agp": agp,
                    "asg": asg,
                    "atp": atp,
                    "arn": arn,
                    "act": act,
                    "stt": stt,
                }
                for m in range(1, 13):
                    ins_params[f"a{m:02d}"] = amt if m == mm else 0.0
                db.execute(
                    text(
                        'INSERT INTO iszdta."GSKTYY" ('
                        '"STSTYY","YARTYY","CMPTYY","AGPTYY","ASGTYY","ATPTYY","ARNTYY","PFXTYY",'
                        '"ACTTYY","STTTYY",'
                        '"A01TYY","A02TYY","A03TYY","A04TYY","A05TYY","A06TYY",'
                        '"A07TYY","A08TYY","A09TYY","A10TYY","A11TYY","A12TYY","BFATYY"'
                        ') VALUES ('
                        '\'A\',:yr,:cmp,:agp,:asg,:atp,:arn,\'0000\',:act,:stt,'
                        ':a01,:a02,:a03,:a04,:a05,:a06,:a07,:a08,:a09,:a10,:a11,:a12,0'
                        ')'
                    ),
                    ins_params,
                )
                inserted += 1

        db.commit()
        return {
            "success": True,
            "company_code": cmp_clean,
            "month_year": prev["month_year"],
            "updated_count": updated,
            "inserted_count": inserted,
            "total_amount": prev["stock_summary"]["total_amount"],
            "message": (
                f"โอนยอดสินค้าคงเหลือเข้าสู่งบทดลองสำเร็จ (บริษัท {cmp_clean} งวด {prev['month_year']}) "
                f"— ปรับปรุง {updated:,} บัญชี, เพิ่มใหม่ {inserted:,} บัญชี"
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="เกิดข้อผิดพลาดระหว่างโอนยอดสินค้าคงเหลือ ระบบได้ยกเลิกการเปลี่ยนแปลงทั้งหมดแล้ว",
        )


# ─── GLP420C: Close Revenue & Expense to Retained Earnings ──────────────────
def _get_fiscal_year_bounds(
    db: Session, cmp_clean: str, yr_int: int
) -> Optional[Dict[str, Any]]:
    s_row = db.execute(
        text(
            'SELECT "D01DTE" FROM iszdta."GSKDTE" '
            'WHERE "YARDTE" = :yr AND TRIM("CMPDTE") = :cmp AND TRIM("SEDDTE") = \'S\' LIMIT 1'
        ),
        {"yr": yr_int, "cmp": cmp_clean},
    ).mappings().fetchone()
    e_row = db.execute(
        text(
            'SELECT "D12DTE" FROM iszdta."GSKDTE" '
            'WHERE "YARDTE" = :yr AND TRIM("CMPDTE") = :cmp AND TRIM("SEDDTE") = \'E\' LIMIT 1'
        ),
        {"yr": yr_int, "cmp": cmp_clean},
    ).mappings().fetchone()
    if not s_row or not e_row:
        return None
    sdate = int(_f(s_row["D01DTE"]))
    edate = int(_f(e_row["D12DTE"]))
    if sdate <= 0 or edate <= 0:
        return None
    return {
        "start_date": sdate,
        "start_date_formatted": yymmdd_to_ddmmyy(sdate) or "-",
        "closing_date": edate,
        "closing_date_formatted": yymmdd_to_ddmmyy(edate) or "-",
        "closing_year": edate // 10000,
        "closing_month": (edate // 100) % 100,
    }


def preview_glp420c(
    db: Session,
    company_code: str = "99",
    year: str = "26",
    pl_account: str = "999000",
    retained_account: str = "750000",
) -> Dict[str, Any]:
    cmp_clean = _s(company_code) or "99"
    yr_int = normalize_year2(year)
    pl_raw = _s(pl_account) or "999000"
    ret_raw = _s(retained_account) or "750000"

    pl_parts = parse_account_parts(pl_raw)
    ret_parts = parse_account_parts(ret_raw)
    pl_row = get_account_row(db, cmp_clean, *pl_parts) if pl_parts[0] else None
    ret_row = get_account_row(db, cmp_clean, *ret_parts) if ret_parts[0] else None

    validation_errors: List[str] = []
    if not pl_row:
        validation_errors.append(
            f"ไม่พบรหัสบัญชีกำไร(ขาดทุน) ({pl_raw}) ในผังบัญชีของบริษัท {cmp_clean}"
        )
    if not ret_row:
        validation_errors.append(
            f"ไม่พบรหัสบัญชีกำไร(ขาดทุน)สะสม ({ret_raw}) ในผังบัญชีของบริษัท {cmp_clean}"
        )

    bounds = _get_fiscal_year_bounds(db, cmp_clean, yr_int)
    if not bounds:
        validation_errors.append(
            f"ไม่พบข้อมูลตารางรอบบัญชีสำหรับบริษัท {cmp_clean} ปี {yr_int:02d}"
        )

    rows = db.execute(
        text(
            'SELECT '
            'COALESCE(NULLIF(TRIM(t."STSTYY"),\'\'),\'A\') AS status, '
            'TRIM(COALESCE(t."AGPTYY",\'\')) AS agp, '
            'TRIM(COALESCE(t."ASGTYY",\'\')) AS asg, '
            'TRIM(COALESCE(t."ATPTYY",\'\')) AS atp, '
            'TRIM(COALESCE(t."ARNTYY",\'\')) AS arn, '
            'TRIM(COALESCE(t."PFXTYY",\'\')) AS pfx, '
            'TRIM(COALESCE(a."TNMAC1",\'\')) AS thai_name, '
            'TRIM(COALESCE(a."ENMAC1",\'\')) AS eng_name, '
            'TRIM(COALESCE(a."STTAC1",\'\')) AS stt_code, '
            '(COALESCE(t."A01TYY",0)+COALESCE(t."A02TYY",0)+COALESCE(t."A03TYY",0)+COALESCE(t."A04TYY",0)'
            '+COALESCE(t."A05TYY",0)+COALESCE(t."A06TYY",0)+COALESCE(t."A07TYY",0)+COALESCE(t."A08TYY",0)'
            '+COALESCE(t."A09TYY",0)+COALESCE(t."A10TYY",0)+COALESCE(t."A11TYY",0)+COALESCE(t."A12TYY",0)) AS ytd_amt '
            'FROM iszdta."GSKTYY" t '
            'JOIN iszdta."GSKAC1" a '
            '  ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1") '
            ' AND TRIM(COALESCE(t."AGPTYY",\'\')) = TRIM(COALESCE(a."AGPAC1",\'\')) '
            ' AND TRIM(COALESCE(t."ASGTYY",\'\')) = TRIM(COALESCE(a."ASGAC1",\'\')) '
            ' AND TRIM(COALESCE(t."ATPTYY",\'\')) = TRIM(COALESCE(a."ATPAC1",\'\')) '
            ' AND TRIM(COALESCE(t."ARNTYY",\'\')) = TRIM(COALESCE(a."ARNAC1",\'\')) '
            'WHERE t."YARTYY" = :yr AND TRIM(t."CMPTYY") = :cmp '
            '  AND TRIM(COALESCE(a."STTAC1",\'\')) != \'B\' '
            'ORDER BY t."AGPTYY", t."ASGTYY", t."ATPTYY", t."ARNTYY", t."PFXTYY"'
        ),
        {"yr": yr_int, "cmp": cmp_clean},
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    wpl = 0.0
    for r in rows:
        ytd = round(_f(r["ytd_amt"]), 2)
        if ytd == 0.0:
            continue
        st = normalize_status(r["status"])
        full_acc = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        wpl += ytd
        if ytd > 0:
            tot_dr += ytd
        else:
            tot_cr += abs(ytd)
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "account_code": full_acc,
                "compact_account_code": f"{r['agp']}{r['asg']}{r['atp']}{r['arn']}",
                "account_name": r["thai_name"] or r["eng_name"] or full_acc,
                "prefix_code": r["pfx"] or "0000",
                "stt_code": r["stt_code"] or "P",
                "ytd_amount": ytd,
                "debit_balance": ytd if ytd > 0 else 0.0,
                "credit_balance": abs(ytd) if ytd < 0 else 0.0,
                "closing_dcr": "C" if ytd > 0 else "D",
                "closing_amount": abs(ytd),
            }
        )

    existing_999 = 0
    if bounds:
        existing_999 = int(
            db.execute(
                text(
                    'SELECT COUNT(*) FROM iszdta."GSKGMM" '
                    'WHERE TRIM("CMPGMM") = :cmp '
                    '  AND TRIM(COALESCE("DCDGMM",\'\')) = \'999\' '
                    '  AND "DDTGMM" >= :sdate AND "DDTGMM" <= :edate'
                ),
                {
                    "cmp": cmp_clean,
                    "sdate": bounds["start_date"],
                    "edate": bounds["closing_date"],
                },
            ).scalar()
            or 0
        )

    wpl = round(wpl, 2)
    net_result_type = "PROFIT" if wpl < 0 else ("LOSS" if wpl > 0 else "EVEN")
    net_result_label = (
        "กำไรสุทธิ" if wpl < 0 else ("ขาดทุนสุทธิ" if wpl > 0 else "เท่าทุน")
    )

    return {
        "company_code": cmp_clean,
        "year": f"{yr_int:02d}",
        "pl_account": pl_raw,
        "pl_account_formatted": make_full_account_code(*pl_parts),
        "pl_account_valid": pl_row is not None,
        "pl_account_name": (pl_row["thai_name"] or pl_row["eng_name"]) if pl_row else "",
        "retained_account": ret_raw,
        "retained_account_formatted": make_full_account_code(*ret_parts),
        "retained_account_valid": ret_row is not None,
        "retained_account_name": (ret_row["thai_name"] or ret_row["eng_name"]) if ret_row else "",
        "has_fiscal_calendar": bounds is not None,
        "start_date": bounds["start_date"] if bounds else 0,
        "start_date_formatted": bounds["start_date_formatted"] if bounds else "-",
        "closing_date": bounds["closing_date"] if bounds else 0,
        "closing_date_formatted": bounds["closing_date_formatted"] if bounds else "-",
        "existing_999_count": existing_999,
        "can_execute": len(validation_errors) == 0 and len(items) > 0,
        "validation_errors": validation_errors,
        "summary": {
            "row_count": len(items),
            "total_debit": round(tot_dr, 2),
            "total_credit": round(tot_cr, 2),
            "wpl": wpl,
            "net_profit_loss_amount": round(abs(wpl), 2),
            "net_result_type": net_result_type,
            "net_result_label": net_result_label,
        },
        "items": items,
        "companies": [c for c in list_companies(db)["items"] if c["status"] != "I"],
    }


def execute_glp420c(
    db: Session,
    company_code: str = "99",
    year: str = "26",
    pl_account: str = "999000",
    retained_account: str = "750000",
) -> Dict[str, Any]:
    """
    Execute GLP420C atomically:
      1. GLP422: Delete existing DCDGMM='999' in fiscal window [D01(S)..D12(E)]
      2. GLP420: Write offsetting P&L closing lines + PLACC balancing lines (DCDGMM='999')
      3. GLP421: Write final 2-line transfer PLACC <-> APLAC for net WPL
    """
    prev = preview_glp420c(
        db,
        company_code=company_code,
        year=year,
        pl_account=pl_account,
        retained_account=retained_account,
    )
    if prev["validation_errors"]:
        raise HTTPException(status_code=400, detail=prev["validation_errors"][0])
    if not prev["items"]:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบรายการบัญชีรายได้และค่าใช้จ่ายที่มียอดคงเหลือสำหรับบริษัท {prev['company_code']} ปี {prev['year']}",
        )

    cmp_clean = prev["company_code"]
    yr_int = int(prev["year"])
    bounds = _get_fiscal_year_bounds(db, cmp_clean, yr_int)
    if not bounds:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลตารางรอบบัญชีสำหรับบริษัท {cmp_clean} ปี {yr_int:02d}",
        )

    sdate = bounds["start_date"]
    edate = bounds["closing_date"]
    emm = bounds["closing_month"]
    pl_agp, pl_asg, pl_atp, pl_arn = parse_account_parts(prev["pl_account"])
    ret_agp, ret_asg, ret_atp, ret_arn = parse_account_parts(prev["retained_account"])

    insert_gmm_sql = text(
        'INSERT INTO iszdta."GSKGMM" ('
        '"STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",'
        '"BATGMM","NARGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DDTGMM","PFXGMM",'
        '"DCRGMM","AMTGMM","BNOGMM","USRGMM"'
        ') VALUES ('
        '\'A\',:yar,:cmp,\'00\',:prd,\'999\',:dno,:seq,'
        '0,:nar,:agp,:asg,:atp,:arn,:ddt,:pfx,'
        ':dcr,:amt,0,:usr'
        ')'
    )

    try:
        # Step 1 (GLP422): Clear existing DCDGMM='999' in fiscal window
        res_del = db.execute(
            text(
                'DELETE FROM iszdta."GSKGMM" '
                'WHERE TRIM("CMPGMM") = :cmp '
                '  AND TRIM(COALESCE("DCDGMM",\'\')) = \'999\' '
                '  AND "DDTGMM" >= :sdate AND "DDTGMM" <= :edate'
            ),
            {"cmp": cmp_clean, "sdate": sdate, "edate": edate},
        )
        deleted_999 = int(res_del.rowcount or 0)

        # Step 2 (GLP420): Group by account code (L1 break), emit closing + PLACC balancing lines
        s60 = emm * 10000
        gmm_batch: List[Dict[str, Any]] = []
        grouped: List[Tuple[str, List[Dict[str, Any]]]] = []
        cur_acc: Optional[str] = None
        cur_list: List[Dict[str, Any]] = []
        for it in prev["items"]:
            acc_k = it["compact_account_code"]
            if acc_k != cur_acc:
                if cur_list and cur_acc is not None:
                    grouped.append((cur_acc, cur_list))
                cur_acc = acc_k
                cur_list = [it]
            else:
                cur_list.append(it)
        if cur_list and cur_acc is not None:
            grouped.append((cur_acc, cur_list))

        total_wpl = 0.0
        for acc_k, rows_in_acc in grouped:
            s60 += 1
            wseq = 0
            group_wpl = 0.0
            agp, asg, atp, arn = parse_account_parts(acc_k)
            for it in rows_in_acc:
                ytd = round(_f(it["ytd_amount"]), 2)
                if ytd == 0.0:
                    continue
                wseq += 1
                if wseq > 99:
                    s60 += 1
                    wseq = 1
                group_wpl = round(group_wpl + ytd, 2)
                total_wpl = round(total_wpl + ytd, 2)
                gmm_batch.append(
                    {
                        "yar": yr_int,
                        "cmp": cmp_clean,
                        "prd": emm,
                        "dno": s60,
                        "seq": wseq,
                        "nar": f"ปิดบัญชีรายได้และค่าใช้จ่าย ปี {yr_int:02d}",
                        "agp": agp,
                        "asg": asg,
                        "atp": atp,
                        "arn": arn,
                        "ddt": edate,
                        "pfx": it["prefix_code"] or "0000",
                        "dcr": "C" if ytd >= 0 else "D",
                        "amt": round(abs(ytd), 2),
                        "usr": "GLP420",
                    }
                )
            if group_wpl != 0.0:
                wseq += 1
                if wseq > 99:
                    s60 += 1
                    wseq = 1
                gmm_batch.append(
                    {
                        "yar": yr_int,
                        "cmp": cmp_clean,
                        "prd": emm,
                        "dno": s60,
                        "seq": wseq,
                        "nar": f"โอนเข้าบัญชีกำไร(ขาดทุน) ปี {yr_int:02d}",
                        "agp": pl_agp,
                        "asg": pl_asg,
                        "atp": pl_atp,
                        "arn": pl_arn,
                        "ddt": edate,
                        "pfx": "0000",
                        "dcr": "D" if group_wpl >= 0 else "C",
                        "amt": round(abs(group_wpl), 2),
                        "usr": "GLP420",
                    }
                )

        closing_lines_count = len(gmm_batch)

        # Step 3 (GLP421): Transfer net WPL from PLACC to Retained Earnings (APLAC)
        transfer_lines_count = 0
        transfer_doc_no = 0
        if round(total_wpl, 2) != 0.0:
            transfer_doc_no = s60 + 1
            amt_wpl = round(abs(total_wpl), 2)
            # Line 1: PLACC (WPL >= 0 loss -> Cr PLACC; WPL < 0 profit -> Dr PLACC)
            gmm_batch.append(
                {
                    "yar": yr_int,
                    "cmp": cmp_clean,
                    "prd": emm,
                    "dno": transfer_doc_no,
                    "seq": 1,
                    "nar": f"โอนปิดบัญชีกำไร(ขาดทุน)สุทธิ ปี {yr_int:02d}",
                    "agp": pl_agp,
                    "asg": pl_asg,
                    "atp": pl_atp,
                    "arn": pl_arn,
                    "ddt": edate,
                    "pfx": "0000",
                    "dcr": "C" if total_wpl >= 0 else "D",
                    "amt": amt_wpl,
                    "usr": "GLP421",
                }
            )
            # Line 2: APLAC (WPL >= 0 loss -> Dr APLAC; WPL < 0 profit -> Cr APLAC)
            gmm_batch.append(
                {
                    "yar": yr_int,
                    "cmp": cmp_clean,
                    "prd": emm,
                    "dno": transfer_doc_no,
                    "seq": 2,
                    "nar": f"โอนเข้าบัญชีกำไร(ขาดทุน)สะสม ปี {yr_int:02d}",
                    "agp": ret_agp,
                    "asg": ret_asg,
                    "atp": ret_atp,
                    "arn": ret_arn,
                    "ddt": edate,
                    "pfx": "0000",
                    "dcr": "D" if total_wpl >= 0 else "C",
                    "amt": amt_wpl,
                    "usr": "GLP421",
                }
            )
            transfer_lines_count = 2

        if gmm_batch:
            db.execute(insert_gmm_sql, gmm_batch)

        db.commit()
        net_label = "กำไรสุทธิ" if total_wpl < 0 else ("ขาดทุนสุทธิ" if total_wpl > 0 else "เท่าทุน")
        return {
            "success": True,
            "company_code": cmp_clean,
            "year": f"{yr_int:02d}",
            "closing_date_formatted": bounds["closing_date_formatted"],
            "deleted_999_lines": deleted_999,
            "closing_lines_written": closing_lines_count,
            "transfer_lines_written": transfer_lines_count,
            "total_lines_written": len(gmm_batch),
            "transfer_doc_no": transfer_doc_no,
            "wpl": round(total_wpl, 2),
            "net_profit_loss_amount": round(abs(total_wpl), 2),
            "net_result_label": net_label,
            "message": (
                f"โอนปิดบัญชีรายได้และค่าใช้จ่ายปี {yr_int:02d} สำเร็จ ({net_label} {abs(total_wpl):,.2f} บาท) "
                f"— สร้างรายการปิดบัญชี {len(gmm_batch):,} รายการ "
                "(กรุณารันประมวลผลงบทดลองอีกครั้งก่อนโอนยอดยกมาปีถัดไป)"
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="เกิดข้อผิดพลาดระหว่างโอนปิดบัญชีรายได้และค่าใช้จ่าย ระบบได้ยกเลิกการเปลี่ยนแปลงทั้งหมดแล้ว",
        )


# ─── GLP430C: Carry Forward Balance Sheet to Next Year ──────────────────────
def preview_glp430c(
    db: Session, company_code: str = "99", year: str = "26"
) -> Dict[str, Any]:
    cmp_clean = _s(company_code) or "99"
    yr_int = normalize_year2(year)
    next_yr = (yr_int + 1) % 100

    rows = db.execute(
        text(
            'SELECT '
            'COALESCE(NULLIF(TRIM(t."STSTYY"),\'\'),\'A\') AS status, '
            'TRIM(COALESCE(t."AGPTYY",\'\')) AS agp, '
            'TRIM(COALESCE(t."ASGTYY",\'\')) AS asg, '
            'TRIM(COALESCE(t."ATPTYY",\'\')) AS atp, '
            'TRIM(COALESCE(t."ARNTYY",\'\')) AS arn, '
            'TRIM(COALESCE(t."PFXTYY",\'\')) AS pfx, '
            'TRIM(COALESCE(t."ACTTYY", a."ACTAC1", \'R\')) AS act_code, '
            'TRIM(COALESCE(a."STTAC1", \'B\')) AS stt_code, '
            'TRIM(COALESCE(t."GRPTYY", \'\')) AS grp_code, '
            'TRIM(COALESCE(a."TNMAC1", \'\')) AS thai_name, '
            'TRIM(COALESCE(a."ENMAC1", \'\')) AS eng_name, '
            'COALESCE(t."A12TYY", 0) AS ending_bal '
            'FROM iszdta."GSKTYY" t '
            'JOIN iszdta."GSKAC1" a '
            '  ON TRIM(t."CMPTYY") = TRIM(a."CMPAC1") '
            ' AND TRIM(COALESCE(t."AGPTYY",\'\')) = TRIM(COALESCE(a."AGPAC1",\'\')) '
            ' AND TRIM(COALESCE(t."ASGTYY",\'\')) = TRIM(COALESCE(a."ASGAC1",\'\')) '
            ' AND TRIM(COALESCE(t."ATPTYY",\'\')) = TRIM(COALESCE(a."ATPAC1",\'\')) '
            ' AND TRIM(COALESCE(t."ARNTYY",\'\')) = TRIM(COALESCE(a."ARNAC1",\'\')) '
            'WHERE t."YARTYY" = :yr AND TRIM(t."CMPTYY") = :cmp '
            '  AND TRIM(COALESCE(a."STTAC1",\'\')) = \'B\' '
            '  AND COALESCE(t."A12TYY", 0) != 0 '
            'ORDER BY t."AGPTYY", t."ASGTYY", t."ATPTYY", t."ARNTYY", t."PFXTYY"'
        ),
        {"yr": yr_int, "cmp": cmp_clean},
    ).mappings().fetchall()

    existing_next_cnt = int(
        db.execute(
            text(
                'SELECT COUNT(*) FROM iszdta."GSKTYY" '
                'WHERE "YARTYY" = :nyr AND TRIM("CMPTYY") = :cmp'
            ),
            {"nyr": next_yr, "cmp": cmp_clean},
        ).scalar()
        or 0
    )

    items: List[Dict[str, Any]] = []
    tot_dr = 0.0
    tot_cr = 0.0
    for r in rows:
        bal = round(_f(r["ending_bal"]), 2)
        if bal == 0.0:
            continue
        st = normalize_status(r["status"])
        full_acc = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
        if bal > 0:
            tot_dr += bal
        else:
            tot_cr += abs(bal)
        items.append(
            {
                "status": st,
                "status_text": status_text(st),
                "account_code": full_acc,
                "agp": r["agp"],
                "asg": r["asg"],
                "atp": r["atp"],
                "arn": r["arn"],
                "account_name": r["thai_name"] or r["eng_name"] or full_acc,
                "prefix_code": r["pfx"] or "0000",
                "act_code": r["act_code"] or "R",
                "stt_code": r["stt_code"] or "B",
                "grp_code": r["grp_code"] or "",
                "ending_balance": bal,
                "debit_bf": bal if bal > 0 else 0.0,
                "credit_bf": abs(bal) if bal < 0 else 0.0,
            }
        )

    diff = round(abs(tot_dr - tot_cr), 2)
    return {
        "company_code": cmp_clean,
        "source_year": f"{yr_int:02d}",
        "target_year": f"{next_yr:02d}",
        "existing_next_year_count": existing_next_cnt,
        "can_execute": len(items) > 0,
        "summary": {
            "row_count": len(items),
            "total_debit_bf": round(tot_dr, 2),
            "total_credit_bf": round(tot_cr, 2),
            "diff_amount": diff,
            "is_balanced": diff < 0.01,
        },
        "items": items,
        "companies": [c for c in list_companies(db)["items"] if c["status"] != "I"],
    }


def execute_glp430c(
    db: Session, company_code: str = "99", year: str = "26"
) -> Dict[str, Any]:
    """
    Execute GLP430C atomically:
      1. GLP431: Zero target year (next_year) A01..A12TYY = 0 AND BFATYY = 0
      2. GLP430: Upsert target year GSKTYY rows with BFATYY = source A12TYY (for STTAC1='B', A12TYY != 0)
    """
    prev = preview_glp430c(db, company_code=company_code, year=year)
    if not prev["items"]:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบยอดคงเหลือบัญชีงบดุลสิ้นปีสำหรับบริษัท {prev['company_code']} ปี {prev['source_year']}",
        )

    cmp_clean = prev["company_code"]
    yr_int = int(prev["source_year"])
    next_yr = int(prev["target_year"])

    try:
        # Step 1 (GLP431): Zero ALL period columns AND BFATYY for next_year
        res_zero = db.execute(
            text(
                'UPDATE iszdta."GSKTYY" SET '
                '"A01TYY"=0,"A02TYY"=0,"A03TYY"=0,"A04TYY"=0,"A05TYY"=0,"A06TYY"=0,'
                '"A07TYY"=0,"A08TYY"=0,"A09TYY"=0,"A10TYY"=0,"A11TYY"=0,"A12TYY"=0,'
                '"BFATYY"=0 '
                'WHERE "YARTYY" = :nyr AND TRIM("CMPTYY") = :cmp'
            ),
            {"nyr": next_yr, "cmp": cmp_clean},
        )
        reset_next_rows = int(res_zero.rowcount or 0)

        # Preload existing target-year keys
        existing_rows = db.execute(
            text(
                'SELECT TRIM(COALESCE("AGPTYY",\'\')) AS agp, '
                'TRIM(COALESCE("ASGTYY",\'\')) AS asg, '
                'TRIM(COALESCE("ATPTYY",\'\')) AS atp, '
                'TRIM(COALESCE("ARNTYY",\'\')) AS arn, '
                'TRIM(COALESCE("PFXTYY",\'\')) AS pfx '
                'FROM iszdta."GSKTYY" '
                'WHERE "YARTYY" = :nyr AND TRIM("CMPTYY") = :cmp'
            ),
            {"nyr": next_yr, "cmp": cmp_clean},
        ).mappings().fetchall()
        existing_keys = {
            (r["agp"], r["asg"], r["atp"], r["arn"], r["pfx"]) for r in existing_rows
        }

        upd_batch: List[Dict[str, Any]] = []
        ins_batch: List[Dict[str, Any]] = []
        for it in prev["items"]:
            key = (it["agp"], it["asg"], it["atp"], it["arn"], it["prefix_code"])
            row_p = {
                "nyr": next_yr,
                "cmp": cmp_clean,
                "agp": it["agp"],
                "asg": it["asg"],
                "atp": it["atp"],
                "arn": it["arn"],
                "pfx": it["prefix_code"],
                "act": it["act_code"],
                "stt": it["stt_code"],
                "grp": it["grp_code"],
                "bfa": round(_f(it["ending_balance"]), 2),
            }
            if key in existing_keys:
                upd_batch.append(row_p)
            else:
                ins_batch.append(row_p)
                existing_keys.add(key)

        if upd_batch:
            db.execute(
                text(
                    'UPDATE iszdta."GSKTYY" '
                    'SET "BFATYY" = :bfa, "ACTTYY" = :act, "STTTYY" = :stt, '
                    '    "GRPTYY" = :grp, "STSTYY" = \'A\' '
                    'WHERE "YARTYY" = :nyr AND TRIM("CMPTYY") = :cmp '
                    '  AND TRIM(COALESCE("AGPTYY",\'\')) = :agp '
                    '  AND TRIM(COALESCE("ASGTYY",\'\')) = :asg '
                    '  AND TRIM(COALESCE("ATPTYY",\'\')) = :atp '
                    '  AND TRIM(COALESCE("ARNTYY",\'\')) = :arn '
                    '  AND TRIM(COALESCE("PFXTYY",\'\')) = :pfx'
                ),
                upd_batch,
            )

        if ins_batch:
            db.execute(
                text(
                    'INSERT INTO iszdta."GSKTYY" ('
                    '"STSTYY","YARTYY","CMPTYY","AGPTYY","ASGTYY","ATPTYY","ARNTYY","PFXTYY",'
                    '"ACTTYY","STTTYY",'
                    '"A01TYY","A02TYY","A03TYY","A04TYY","A05TYY","A06TYY",'
                    '"A07TYY","A08TYY","A09TYY","A10TYY","A11TYY","A12TYY","BFATYY","GRPTYY"'
                    ') VALUES ('
                    '\'A\',:nyr,:cmp,:agp,:asg,:atp,:arn,:pfx,:act,:stt,'
                    '0,0,0,0,0,0,0,0,0,0,0,0,:bfa,:grp'
                    ')'
                ),
                ins_batch,
            )

        db.commit()
        return {
            "success": True,
            "company_code": cmp_clean,
            "source_year": f"{yr_int:02d}",
            "target_year": f"{next_yr:02d}",
            "reset_next_year_rows": reset_next_rows,
            "updated_rows": len(upd_batch),
            "inserted_rows": len(ins_batch),
            "total_transferred": len(upd_batch) + len(ins_batch),
            "summary": prev["summary"],
            "message": (
                f"โอนยอดยกมาปี {yr_int:02d} เข้าสู่ปี {next_yr:02d} สำเร็จ (บริษัท {cmp_clean}) "
                f"— โอนทั้งหมด {len(upd_batch) + len(ins_batch):,} รายการ "
                f"(ปรับปรุง {len(upd_batch):,}, เพิ่มใหม่ {len(ins_batch):,})"
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="เกิดข้อผิดพลาดระหว่างโอนยอดยกมาปีถัดไป ระบบได้ยกเลิกการเปลี่ยนแปลงทั้งหมดแล้ว",
        )
