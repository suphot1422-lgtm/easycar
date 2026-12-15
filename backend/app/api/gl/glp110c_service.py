"""
GLP110C Full 5-Stage Service — ประมวลผลข้อมูลระบบบัญชีแยกประเภทลงงบทดลอง (รอบบัญชี)
อ้างอิงลำดับการทำงาน GLP110CB:
  1. GLP111: ล้างรายการยอดยกมา (DCDGMM ว่าง) ใน GSKGMM ช่วงรอบบัญชี [D01(S)..D12(E)]
  2. GLP112: (เฉพาะเมื่อ reup='Y') ล้างรายการปิดบัญชี (DCDGMM='999') ใน GSKGMM ช่วงรอบบัญชี
  3. GLP110: ล้างยอดรายงวด A01TYY..A12TYY = 0 ใน GSKTYY (คงยอดยกมาต้นปี BFATYY ไว้ครบถ้วน)
  4. Loop period = 1..end_period:
     - GLP410: สร้างรายการยอดยกมาต้นงวด (DCDGMM ว่าง) ใน GSKGMM สำหรับบัญชีงบดุล (STTAC1='B')
     - GLP310: รวมรายการเคลื่อนไหวที่ใช้งานได้ใน GSKGMM ช่วง [D{p}(S)..D{p}(E)] อัปเดต/เพิ่มใน GSKTYY.A{p:02d}TYY
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.gl.gl_common import (
    list_companies,
    make_full_account_code,
    normalize_status,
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


def _fmt_yymmdd(val: Any) -> str:
    return yymmdd_to_ddmmyy(val) or "-"


def get_glp110_options(db: Session) -> Dict[str, Any]:
    org_companies = list_companies(db)["items"]
    companies = [
        {"code": c["code"], "name": c["name"], "thai_name": c["thai_name"]}
        for c in org_companies
        if c["status"] != "I"
    ]
    years = [
        int(r["yar"])
        for r in db.execute(
            text(
                'SELECT DISTINCT CAST("YARDTE" AS INTEGER) AS yar '
                'FROM iszdta."GSKDTE" WHERE "YARDTE" IS NOT NULL '
                'ORDER BY yar DESC'
            )
        ).mappings().fetchall()
    ]
    if not years:
        years = [26, 25]
    return {
        "companies": companies,
        "years": [str(y).zfill(2) for y in years],
        "default_reup": "N",
    }


def _resolve_fiscal_window(
    db: Session, company_code: str, year_2d: int, end_period: int
) -> Dict[str, Any]:
    """
    Resolve fiscal year & 12-period start/end date table from iszdta."GSKDTE".
    1. Try GLP111 GETCUR scan (SEDDTE='E', CMPDTE=cmp, first row where YMD < D01..D12DTE).
    2. Fallback to exact YARDTE = year_2d AND CMPDTE = cmp (for non-calendar FYs like cmp 11/77).
    """
    cmp_clean = _s(company_code) or "99"
    if not (1 <= end_period <= 12):
        raise HTTPException(
            status_code=400, detail="งวดสิ้นสุดต้องอยู่ระหว่าง 01 ถึง 12"
        )
    ymd = year_2d * 10000 + end_period * 100 + 1

    cols_sql = (
        'CAST("YARDTE" AS INTEGER) AS yar, TRIM("CMPDTE") AS cmp, '
        '"D01DTE","D02DTE","D03DTE","D04DTE","D05DTE","D06DTE",'
        '"D07DTE","D08DTE","D09DTE","D10DTE","D11DTE","D12DTE"'
    )
    e_rows = db.execute(
        text(
            f'SELECT {cols_sql} FROM iszdta."GSKDTE" '
            'WHERE TRIM("SEDDTE") = \'E\' AND TRIM("CMPDTE") = :cmp '
            'ORDER BY "YARDTE" ASC'
        ),
        {"cmp": cmp_clean},
    ).mappings().fetchall()

    matched_e = None
    for r in e_rows:
        for i in range(1, 13):
            col_val = int(_f(r[f"D{i:02d}DTE"]))
            if col_val > 0 and ymd < col_val:
                matched_e = r
                break
        if matched_e:
            break

    if not matched_e:
        for r in e_rows:
            if int(r["yar"]) == year_2d:
                matched_e = r
                break

    if not matched_e:
        return {
            "found": False,
            "company_code": cmp_clean,
            "input_year": str(year_2d).zfill(2),
            "end_period": str(end_period).zfill(2),
            "target_ymd": ymd,
            "target_ymd_formatted": _fmt_yymmdd(ymd),
            "fiscal_year": "",
            "start_date": 0,
            "start_date_formatted": "-",
            "end_date": 0,
            "end_date_formatted": "-",
            "active_end_date": 0,
            "active_end_date_formatted": "-",
            "periods": [],
        }

    wyar = int(matched_e["yar"])
    s_row = db.execute(
        text(
            f'SELECT {cols_sql} FROM iszdta."GSKDTE" '
            'WHERE "YARDTE" = :y AND TRIM("CMPDTE") = :c AND TRIM("SEDDTE") = \'S\' '
            'LIMIT 1'
        ),
        {"y": wyar, "c": cmp_clean},
    ).mappings().fetchone()

    periods: List[Dict[str, Any]] = []
    if s_row:
        for p in range(1, 13):
            sd = int(_f(s_row[f"D{p:02d}DTE"]))
            ed = int(_f(matched_e[f"D{p:02d}DTE"]))
            periods.append(
                {
                    "period": p,
                    "start_date": sd,
                    "end_date": ed,
                    "start_date_formatted": _fmt_yymmdd(sd),
                    "end_date_formatted": _fmt_yymmdd(ed),
                }
            )

    ymd1 = periods[0]["start_date"] if periods else 0
    ymd2 = periods[11]["end_date"] if len(periods) >= 12 else 0
    active_end = periods[end_period - 1]["end_date"] if len(periods) >= end_period else ymd2

    return {
        "found": ymd1 > 0 and ymd2 > 0,
        "company_code": cmp_clean,
        "input_year": str(year_2d).zfill(2),
        "end_period": str(end_period).zfill(2),
        "target_ymd": ymd,
        "target_ymd_formatted": _fmt_yymmdd(ymd),
        "fiscal_year": str(wyar).zfill(2),
        "fiscal_year_int": wyar,
        "start_date": ymd1,
        "start_date_formatted": _fmt_yymmdd(ymd1),
        "end_date": ymd2,
        "end_date_formatted": _fmt_yymmdd(ymd2),
        "active_end_date": active_end,
        "active_end_date_formatted": _fmt_yymmdd(active_end),
        "periods": periods,
    }


def preview_glp110c(
    db: Session,
    company_code: str = "99",
    year: str = "26",
    end_period: str = "01",
    reup: str = "N",
    search: Optional[str] = None,
    limit: int = 300,
) -> Dict[str, Any]:
    cmp_clean = _s(company_code) or "99"
    yr_int = int(_s(year)[-2:]) if _s(year).isdigit() else 26
    ep_int = int(_s(end_period)) if _s(end_period).isdigit() else 1
    reup_flag = "Y" if _s(reup).upper() == "Y" else "N"
    window = _resolve_fiscal_window(db, cmp_clean, yr_int, ep_int)
    window["reup"] = reup_flag

    if not window["found"]:
        return {
            "window": window,
            "summary": {
                "blank_bf_clear_count": 0,
                "closing_999_clear_count": 0,
                "will_clear_closing_999": reup_flag == "Y",
                "tyy_reset_count": 0,
                "active_tx_count": 0,
                "active_debit_sum": 0.0,
                "active_credit_sum": 0.0,
                "diff_amount": 0.0,
                "is_balanced": True,
                "target_delete_count": 0,
                "target_debit_sum": 0.0,
                "target_credit_sum": 0.0,
                "all_fiscal_count": 0,
                "all_debit_sum": 0.0,
                "all_credit_sum": 0.0,
            },
            "items": [],
            "target_rows": [],
            "fiscal_rows": [],
        }

    sums = db.execute(
        text(
            'SELECT '
            'COUNT(*) AS all_cnt, '
            'COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"),\'\'),\'A\') != \'I\' AND TRIM("DCRGMM")=\'D\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS all_dr, '
            'COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"),\'\'),\'A\') != \'I\' AND TRIM("DCRGMM")=\'C\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS all_cr, '
            'COUNT(*) FILTER (WHERE TRIM(COALESCE("DCDGMM",\'\')) = \'\') AS bf_cnt, '
            'COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCDGMM",\'\')) = \'\' AND TRIM("DCRGMM")=\'D\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS bf_dr, '
            'COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCDGMM",\'\')) = \'\' AND TRIM("DCRGMM")=\'C\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS bf_cr, '
            'COUNT(*) FILTER (WHERE TRIM(COALESCE("DCDGMM",\'\')) = \'999\') AS c999_cnt, '
            'COUNT(*) FILTER (WHERE COALESCE(NULLIF(TRIM("STSGMM"),\'\'),\'A\') != \'I\' AND TRIM(COALESCE("DCDGMM",\'\')) != \'\' AND "DDTGMM" <= :act_end) AS act_cnt, '
            'COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"),\'\'),\'A\') != \'I\' AND TRIM(COALESCE("DCDGMM",\'\')) != \'\' AND "DDTGMM" <= :act_end AND TRIM("DCRGMM")=\'D\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS act_dr, '
            'COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM("STSGMM"),\'\'),\'A\') != \'I\' AND TRIM(COALESCE("DCDGMM",\'\')) != \'\' AND "DDTGMM" <= :act_end AND TRIM("DCRGMM")=\'C\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS act_cr '
            'FROM iszdta."GSKGMM" '
            'WHERE TRIM("CMPGMM") = :cmp AND "DDTGMM" >= :ymd1 AND "DDTGMM" <= :ymd2'
        ),
        {
            "cmp": cmp_clean,
            "ymd1": window["start_date"],
            "ymd2": window["end_date"],
            "act_end": window["active_end_date"],
        },
    ).mappings().fetchone()

    tyy_cnt = db.execute(
        text(
            'SELECT COUNT(*) FROM iszdta."GSKTYY" '
            'WHERE "YARTYY" = :yr AND TRIM("CMPTYY") = :cmp'
        ),
        {"yr": window["fiscal_year_int"], "cmp": cmp_clean},
    ).scalar() or 0

    params: Dict[str, Any] = {
        "cmp": cmp_clean,
        "ymd1": window["start_date"],
        "ymd2": window["end_date"],
        "limit": limit,
    }
    search_sql = ""
    if search and _s(search):
        params["q"] = f"%{_s(search)}%"
        search_sql = (
            ' AND (TRIM(COALESCE(g."DCDGMM",\'\')) ILIKE :q '
            'OR CAST(COALESCE(g."DNOGMM", 0) AS TEXT) ILIKE :q '
            'OR TRIM(COALESCE(g."NARGMM",\'\')) ILIKE :q '
            'OR TRIM(COALESCE(a."TNMAC1",\'\')) ILIKE :q '
            'OR (TRIM(COALESCE(g."AGPGMM",\'\')) || TRIM(COALESCE(g."ASGGMM",\'\')) || '
            'TRIM(COALESCE(g."ATPGMM",\'\')) || TRIM(COALESCE(g."ARNGMM",\'\'))) ILIKE :q)'
        )

    def _fetch_rows(extra_sql: str) -> List[Dict[str, Any]]:
        rows = db.execute(
            text(
                f"""
                SELECT
                    COALESCE(NULLIF(TRIM(g."STSGMM"), ''), 'A') AS status,
                    CAST(COALESCE(g."YARGMM", 0) AS INTEGER) AS year,
                    CAST(COALESCE(g."PRDGMM", 0) AS INTEGER) AS period,
                    TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                    TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                    CAST(COALESCE(g."DNOGMM", 0) AS INTEGER) AS doc_no,
                    CAST(COALESCE(g."SEQGMM", 0) AS INTEGER) AS seq_no,
                    g."DDTGMM" AS doc_date,
                    TRIM(COALESCE(g."PFXGMM", '')) AS prefix_code,
                    TRIM(COALESCE(g."AGPGMM", '')) AS agp,
                    TRIM(COALESCE(g."ASGGMM", '')) AS asg,
                    TRIM(COALESCE(g."ATPGMM", '')) AS atp,
                    TRIM(COALESCE(g."ARNGMM", '')) AS arn,
                    TRIM(COALESCE(a."TNMAC1", '')) AS account_name,
                    TRIM(COALESCE(g."DCRGMM", '')) AS dcr,
                    COALESCE(g."AMTGMM", 0) AS amount,
                    TRIM(COALESCE(g."NARGMM", '')) AS narration
                FROM iszdta."GSKGMM" g
                LEFT JOIN iszdta."GSKAC1" a
                    ON TRIM(g."CMPGMM") = TRIM(a."CMPAC1")
                    AND TRIM(COALESCE(g."AGPGMM", '')) = TRIM(COALESCE(a."AGPAC1", ''))
                    AND TRIM(COALESCE(g."ASGGMM", '')) = TRIM(COALESCE(a."ASGAC1", ''))
                    AND TRIM(COALESCE(g."ATPGMM", '')) = TRIM(COALESCE(a."ATPAC1", ''))
                    AND TRIM(COALESCE(g."ARNGMM", '')) = TRIM(COALESCE(a."ARNAC1", ''))
                WHERE TRIM(g."CMPGMM") = :cmp
                  AND g."DDTGMM" >= :ymd1 AND g."DDTGMM" <= :ymd2
                  {extra_sql}
                  {search_sql}
                ORDER BY g."DDTGMM" DESC, g."DNOGMM" DESC, g."SEQGMM" ASC
                LIMIT :limit
                """
            ),
            params,
        ).mappings().fetchall()
        out = []
        for r in rows:
            st = normalize_status(r["status"])
            acc_code = make_full_account_code(r["agp"], r["asg"], r["atp"], r["arn"])
            dno = int(r["doc_no"] or 0)
            amt = round(_f(r["amount"]), 2)
            out.append(
                {
                    "status": st,
                    "status_text": status_text(st),
                    "year": r["year"],
                    "period": r["period"],
                    "branch_code": r["branch_code"],
                    "doc_code": r["doc_code"],
                    "doc_no": dno,
                    "doc_no_formatted": f"{dno:06d}" if dno > 0 else "-",
                    "seq_no": r["seq_no"],
                    "doc_date_formatted": _fmt_yymmdd(r["doc_date"]),
                    "prefix_code": r["prefix_code"],
                    "account_code": acc_code,
                    "account_name": r["account_name"] or acc_code,
                    "dcr": r["dcr"],
                    "debit": amt if r["dcr"] == "D" else 0.0,
                    "credit": amt if r["dcr"] == "C" else 0.0,
                    "amount": amt,
                    "narration": r["narration"],
                }
            )
        return out

    act_dr = round(_f(sums["act_dr"]), 2) if sums else 0.0
    act_cr = round(_f(sums["act_cr"]), 2) if sums else 0.0
    diff_amt = round(abs(act_dr - act_cr), 2)
    bf_cnt = int(sums["bf_cnt"] or 0) if sums else 0
    c999_cnt = int(sums["c999_cnt"] or 0) if sums else 0

    fiscal_rows = _fetch_rows("")
    target_rows = _fetch_rows(' AND TRIM(COALESCE(g."DCDGMM",\'\')) = \'\'')

    return {
        "window": window,
        "summary": {
            "blank_bf_clear_count": bf_cnt,
            "closing_999_clear_count": c999_cnt,
            "will_clear_closing_999": reup_flag == "Y",
            "tyy_reset_count": int(tyy_cnt),
            "active_tx_count": int(sums["act_cnt"] or 0) if sums else 0,
            "active_debit_sum": act_dr,
            "active_credit_sum": act_cr,
            "diff_amount": diff_amt,
            "is_balanced": diff_amt < 0.01,
            "target_delete_count": bf_cnt,
            "target_debit_sum": round(_f(sums["bf_dr"]), 2) if sums else 0.0,
            "target_credit_sum": round(_f(sums["bf_cr"]), 2) if sums else 0.0,
            "all_fiscal_count": int(sums["all_cnt"] or 0) if sums else 0,
            "all_debit_sum": round(_f(sums["all_dr"]), 2) if sums else 0.0,
            "all_credit_sum": round(_f(sums["all_cr"]), 2) if sums else 0.0,
        },
        "items": fiscal_rows,
        "target_rows": target_rows,
        "fiscal_rows": fiscal_rows,
    }


def execute_glp110c(
    db: Session,
    company_code: str,
    year: str,
    end_period: str,
    reup: str = "N",
) -> Dict[str, Any]:
    """
    Execute full 5-stage GLP110C pipeline inside a single atomic DB transaction:
      1. GLP111: Clear blank-DCDGMM B/F rows in GSKGMM [D01(S)..D12(E)]
      2. GLP112 (if reup=='Y'): Clear DCDGMM='999' closing rows in GSKGMM [D01(S)..D12(E)]
      3. GLP110: Zero GSKTYY.A01TYY..A12TYY (PRESERVE BFATYY!)
      4. Loop period = 1..end_period:
         - GLP410: Write blank-DCDGMM B/F rows in GSKGMM on D{p}(S) for STTAC1='B'
         - GLP310: Aggregate active GSKGMM in [D{p}(S)..D{p}(E)] and upsert GSKTYY.A{p:02d}TYY
    """
    cmp_clean = _s(company_code) or "99"
    yr_int = int(_s(year)[-2:]) if _s(year).isdigit() else 26
    ep_int = int(_s(end_period)) if _s(end_period).isdigit() else 1
    reup_flag = "Y" if _s(reup).upper() == "Y" else "N"
    window = _resolve_fiscal_window(db, cmp_clean, yr_int, ep_int)
    window["reup"] = reup_flag
    if not window["found"]:
        raise HTTPException(
            status_code=400,
            detail=(
                f"ไม่พบข้อมูลตารางรอบบัญชีสำหรับบริษัท {cmp_clean} "
                f"ปี {window['input_year']} งวด {window['end_period']}"
            ),
        )

    wyar = int(window["fiscal_year_int"])
    ymd1 = int(window["start_date"])
    ymd2 = int(window["end_date"])
    periods = window["periods"]

    try:
        # Stage 1 (GLP111): Delete blank-DCDGMM B/F rows in GSKGMM
        res_bf = db.execute(
            text(
                'DELETE FROM iszdta."GSKGMM" '
                'WHERE TRIM("CMPGMM") = :cmp '
                '  AND TRIM(COALESCE("DCDGMM", \'\')) = \'\' '
                '  AND "DDTGMM" >= :ymd1 AND "DDTGMM" <= :ymd2'
            ),
            {"cmp": cmp_clean, "ymd1": ymd1, "ymd2": ymd2},
        )
        cleared_bf_rows = int(res_bf.rowcount or 0)

        # Stage 2 (GLP112): Delete DCDGMM='999' closing rows ONLY if reup == 'Y'
        cleared_closing_rows = 0
        if reup_flag == "Y":
            res_999 = db.execute(
                text(
                    'DELETE FROM iszdta."GSKGMM" '
                    'WHERE TRIM("CMPGMM") = :cmp '
                    '  AND TRIM(COALESCE("DCDGMM", \'\')) = \'999\' '
                    '  AND "DDTGMM" >= :ymd1 AND "DDTGMM" <= :ymd2'
                ),
                {"cmp": cmp_clean, "ymd1": ymd1, "ymd2": ymd2},
            )
            cleared_closing_rows = int(res_999.rowcount or 0)

        # Stage 3 (GLP110): Zero A01TYY..A12TYY (PRESERVE BFATYY!)
        res_zero = db.execute(
            text(
                'UPDATE iszdta."GSKTYY" SET '
                '"A01TYY"=0,"A02TYY"=0,"A03TYY"=0,"A04TYY"=0,"A05TYY"=0,"A06TYY"=0,'
                '"A07TYY"=0,"A08TYY"=0,"A09TYY"=0,"A10TYY"=0,"A11TYY"=0,"A12TYY"=0 '
                'WHERE "YARTYY" = :wyar AND TRIM("CMPTYY") = :cmp'
            ),
            {"wyar": wyar, "cmp": cmp_clean},
        )
        reset_tyy_rows = int(res_zero.rowcount or 0)

        # Preload GSKAC1 metadata & existing GSKTYY keys for (wyar, cmp)
        ac1_rows = db.execute(
            text(
                'SELECT TRIM(COALESCE("AGPAC1",\'\')) AS agp, '
                'TRIM(COALESCE("ASGAC1",\'\')) AS asg, '
                'TRIM(COALESCE("ATPAC1",\'\')) AS atp, '
                'TRIM(COALESCE("ARNAC1",\'\')) AS arn, '
                'TRIM(COALESCE("ACTAC1",\'R\')) AS act, '
                'TRIM(COALESCE("STTAC1",\'B\')) AS stt '
                'FROM iszdta."GSKAC1" WHERE TRIM("CMPAC1") = :cmp'
            ),
            {"cmp": cmp_clean},
        ).mappings().fetchall()
        ac1_map: Dict[Tuple[str, str, str, str], Tuple[str, str]] = {
            (r["agp"], r["asg"], r["atp"], r["arn"]): (r["act"] or "R", r["stt"] or "B")
            for r in ac1_rows
        }

        tyy_key_rows = db.execute(
            text(
                'SELECT TRIM(COALESCE("AGPTYY",\'\')) AS agp, '
                'TRIM(COALESCE("ASGTYY",\'\')) AS asg, '
                'TRIM(COALESCE("ATPTYY",\'\')) AS atp, '
                'TRIM(COALESCE("ARNTYY",\'\')) AS arn, '
                'TRIM(COALESCE("PFXTYY",\'\')) AS pfx '
                'FROM iszdta."GSKTYY" '
                'WHERE "YARTYY" = :wyar AND TRIM("CMPTYY") = :cmp'
            ),
            {"wyar": wyar, "cmp": cmp_clean},
        ).mappings().fetchall()
        existing_tyy_keys = {
            (r["agp"], r["asg"], r["atp"], r["arn"], r["pfx"]) for r in tyy_key_rows
        }

        total_bf_inserted = 0
        total_tyy_updated = 0
        total_tyy_inserted = 0
        period_results: List[Dict[str, Any]] = []

        insert_bf_sql = text(
            'INSERT INTO iszdta."GSKGMM" ('
            '"STSGMM","YARGMM","CMPGMM","BRNGMM","PRDGMM","DCDGMM","DNOGMM","SEQGMM",'
            '"BATGMM","NARGMM","AGPGMM","ASGGMM","ATPGMM","ARNGMM","DDTGMM","PFXGMM",'
            '"DCRGMM","AMTGMM","BNOGMM","USRGMM"'
            ') VALUES ('
            '\'A\',:yar,:cmp,:brn,:prd,\'\',:dno,:seq,'
            '0,\'\',:agp,:asg,:atp,:arn,:ddt,:pfx,'
            ':dcr,:amt,0,\'GLP410\''
            ')'
        )

        # Stage 4 & 5: Loop period = 1..end_period (GLP410 + GLP310)
        for p in range(1, ep_int + 1):
            p_info = periods[p - 1]
            sdate = int(p_info["start_date"])
            edate = int(p_info["end_date"])
            s_yr = sdate // 10000
            s_mm = (sdate // 100) % 100
            prior_col = '"BFATYY"' if p == 1 else f'"A{p - 1:02d}TYY"'
            cur_col = f'"A{p:02d}TYY"'

            # Stage 4 (GLP410): Carry forward prior balance for STTAC1='B' into GSKGMM
            prior_rows = db.execute(
                text(
                    f'SELECT TRIM(COALESCE("AGPTYY",\'\')) AS agp, '
                    f'TRIM(COALESCE("ASGTYY",\'\')) AS asg, '
                    f'TRIM(COALESCE("ATPTYY",\'\')) AS atp, '
                    f'TRIM(COALESCE("ARNTYY",\'\')) AS arn, '
                    f'TRIM(COALESCE("PFXTYY",\'\')) AS pfx, '
                    f'COALESCE({prior_col}, 0) AS prior_bal '
                    f'FROM iszdta."GSKTYY" '
                    f'WHERE "YARTYY" = :wyar AND TRIM("CMPTYY") = :cmp '
                    f'  AND COALESCE({prior_col}, 0) != 0 '
                    f'ORDER BY "AGPTYY","ASGTYY","ATPTYY","ARNTYY","PFXTYY"'
                ),
                {"wyar": wyar, "cmp": cmp_clean},
            ).mappings().fetchall()

            bf_batch: List[Dict[str, Any]] = []
            s60 = 0
            wseq = 0
            for r in prior_rows:
                acc_k = (r["agp"], r["asg"], r["atp"], r["arn"])
                ac_meta = ac1_map.get(acc_k)
                if not ac_meta or ac_meta[1] != "B":
                    continue
                bal = round(_f(r["prior_bal"]), 2)
                if bal == 0.0:
                    continue
                wseq += 1
                pfx = r["pfx"] or "0000"
                bf_batch.append(
                    {
                        "yar": s_yr,
                        "cmp": cmp_clean,
                        "brn": pfx[0:2].ljust(2, "0"),
                        "prd": s_mm,
                        "dno": s60,
                        "seq": wseq,
                        "agp": r["agp"],
                        "asg": r["asg"],
                        "atp": r["atp"],
                        "arn": r["arn"],
                        "ddt": sdate,
                        "pfx": pfx,
                        "dcr": "D" if bal > 0 else "C",
                        "amt": abs(bal),
                    }
                )
                if wseq == 99:
                    s60 += 1
                    wseq = 0

            if bf_batch:
                db.execute(insert_bf_sql, bf_batch)
            p_bf_cnt = len(bf_batch)
            total_bf_inserted += p_bf_cnt

            # Stage 5 (GLP310): Aggregate active GSKGMM in [sdate..edate] -> GSKTYY.A{p:02d}TYY
            agg_rows = db.execute(
                text(
                    'SELECT TRIM(COALESCE("AGPGMM",\'\')) AS agp, '
                    'TRIM(COALESCE("ASGGMM",\'\')) AS asg, '
                    'TRIM(COALESCE("ATPGMM",\'\')) AS atp, '
                    'TRIM(COALESCE("ARNGMM",\'\')) AS arn, '
                    'TRIM(COALESCE("PFXGMM",\'\')) AS pfx, '
                    'SUM(CASE WHEN TRIM("DCRGMM")=\'D\' THEN COALESCE("AMTGMM",0) '
                    '         ELSE -COALESCE("AMTGMM",0) END) AS net_amt '
                    'FROM iszdta."GSKGMM" '
                    'WHERE TRIM("CMPGMM") = :cmp '
                    '  AND "DDTGMM" >= :sdate AND "DDTGMM" <= :edate '
                    '  AND COALESCE(NULLIF(TRIM("STSGMM"),\'\'),\'A\') != \'I\' '
                    'GROUP BY 1,2,3,4,5'
                ),
                {"cmp": cmp_clean, "sdate": sdate, "edate": edate},
            ).mappings().fetchall()

            upd_batch: List[Dict[str, Any]] = []
            ins_batch: List[Dict[str, Any]] = []
            for r in agg_rows:
                key = (r["agp"], r["asg"], r["atp"], r["arn"], r["pfx"])
                net_amt = round(_f(r["net_amt"]), 2)
                if key in existing_tyy_keys:
                    upd_batch.append(
                        {
                            "net": net_amt,
                            "wyar": wyar,
                            "cmp": cmp_clean,
                            "agp": r["agp"],
                            "asg": r["asg"],
                            "atp": r["atp"],
                            "arn": r["arn"],
                            "pfx": r["pfx"],
                        }
                    )
                else:
                    act, stt = ac1_map.get(key[:4], ("R", "B"))
                    row_params: Dict[str, Any] = {
                        "wyar": wyar,
                        "cmp": cmp_clean,
                        "agp": r["agp"],
                        "asg": r["asg"],
                        "atp": r["atp"],
                        "arn": r["arn"],
                        "pfx": r["pfx"] or "0000",
                        "act": act,
                        "stt": stt,
                    }
                    for m in range(1, 13):
                        row_params[f"a{m:02d}"] = net_amt if m == p else 0.0
                    ins_batch.append(row_params)
                    existing_tyy_keys.add(key)

            if upd_batch:
                db.execute(
                    text(
                        f'UPDATE iszdta."GSKTYY" SET {cur_col} = :net '
                        'WHERE "YARTYY" = :wyar AND TRIM("CMPTYY") = :cmp '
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
                        '"A07TYY","A08TYY","A09TYY","A10TYY","A11TYY","A12TYY","BFATYY"'
                        ') VALUES ('
                        '\'A\',:wyar,:cmp,:agp,:asg,:atp,:arn,:pfx,:act,:stt,'
                        ':a01,:a02,:a03,:a04,:a05,:a06,:a07,:a08,:a09,:a10,:a11,:a12,0'
                        ')'
                    ),
                    ins_batch,
                )

            total_tyy_updated += len(upd_batch)
            total_tyy_inserted += len(ins_batch)
            period_results.append(
                {
                    "period": p,
                    "start_date_formatted": p_info["start_date_formatted"],
                    "end_date_formatted": p_info["end_date_formatted"],
                    "bf_rows_written": p_bf_cnt,
                    "tyy_updated": len(upd_batch),
                    "tyy_inserted": len(ins_batch),
                }
            )

        db.commit()
        return {
            "success": True,
            "deleted_count": cleared_bf_rows,
            "cleared_bf_rows": cleared_bf_rows,
            "cleared_closing_rows": cleared_closing_rows,
            "reset_tyy_rows": reset_tyy_rows,
            "bf_rows_generated": total_bf_inserted,
            "tyy_rows_updated": total_tyy_updated,
            "tyy_rows_inserted": total_tyy_inserted,
            "periods_processed": ep_int,
            "period_results": period_results,
            "window": window,
            "message": (
                f"ประมวลผลงบทดลองครบทุกขั้นตอนสำเร็จ (รอบบัญชีปี {window['fiscal_year']} งวดที่ 01–{ep_int:02d}) "
                f"— ล้างยอดยกมาเดิม {cleared_bf_rows:,} รายการ"
                + (f", ล้างรายการปิดบัญชี {cleared_closing_rows:,} รายการ" if reup_flag == "Y" else "")
                + f", สร้างยอดยกมางบดุล {total_bf_inserted:,} รายการ, ปรับปรุงงบทดลอง {total_tyy_updated + total_tyy_inserted:,} รายการ"
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="เกิดข้อผิดพลาดระหว่างประมวลผลงบทดลอง ระบบได้ยกเลิกการเปลี่ยนแปลงทั้งหมดแล้ว",
        )
