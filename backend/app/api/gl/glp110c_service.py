"""
GLP110C / GLP111 Service — ประมวลผลข้อมูลระบบบัญชีแยกประเภท (รอบบัญชีไม่ตรงปีปฏิทิน)
อ้างอิง AS/400 ISZLIB/GLSRC: GLP110C (53 lines), GLP110S (47 lines), GLP111 (145 lines)
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def _s(v: Any) -> str:
    return str(v or "").strip()


def _f(v: Any) -> float:
    try:
        return float(v or 0)
    except Exception:
        return 0.0


def _fmt_yymmdd(val: Any) -> str:
    if not val:
        return "-"
    s = str(int(_f(val))).zfill(6)
    if s == "000000":
        return "-"
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def get_glp110_options(db: Session) -> Dict[str, Any]:
    companies = [
        dict(r)
        for r in db.execute(
            text(
                'SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name '
                'FROM iszdta."BIKCDE" '
                'WHERE TRIM("CIDCDE") = \'CM\' AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != \'\' '
                'AND COALESCE(NULLIF(TRIM("STSCDE"), \'\'), \'A\') = \'A\' '
                'ORDER BY TRIM("CNOCDE") ASC'
            )
        ).mappings().fetchall()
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
    Execute GLP111 GETCUR + MAIN fiscal year lookup against iszdta."GSKDTE":
    1. YMD = year_2d*10000 + end_period*100 + 1
    2. Scan GSKDTE where SEDDTE='E' and CMPDTE=company_code ordered by YARDTE ASC;
       pick first row where YMD < D01DTE..D12DTE -> WYAR, WCMP.
    3. Chain GSKDTE (WYAR, WCMP, 'S') -> YMD1 = D01DTE
       Chain GSKDTE (WYAR, WCMP, 'E') -> YMD2 = D12DTE
    """
    cmp_clean = _s(company_code) or "99"
    if not (1 <= end_period <= 12):
        raise HTTPException(status_code=400, detail="งวดสิ้นสุดต้องอยู่ระหว่าง 01 ถึง 12")
    ymd = year_2d * 10000 + end_period * 100 + 1

    e_rows = db.execute(
        text(
            'SELECT CAST("YARDTE" AS INTEGER) AS yar, TRIM("CMPDTE") AS cmp, '
            '"D01DTE","D02DTE","D03DTE","D04DTE","D05DTE","D06DTE",'
            '"D07DTE","D08DTE","D09DTE","D10DTE","D11DTE","D12DTE" '
            'FROM iszdta."GSKDTE" '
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
        }

    wyar = int(matched_e["yar"])
    s_row = db.execute(
        text(
            'SELECT "D01DTE" FROM iszdta."GSKDTE" '
            'WHERE "YARDTE" = :y AND TRIM("CMPDTE") = :c AND TRIM("SEDDTE") = \'S\' '
            'LIMIT 1'
        ),
        {"y": wyar, "c": cmp_clean},
    ).mappings().fetchone()

    ymd1 = int(_f(s_row["D01DTE"])) if s_row else 0
    ymd2 = int(_f(matched_e["D12DTE"]))

    return {
        "found": ymd1 > 0 and ymd2 > 0,
        "company_code": cmp_clean,
        "input_year": str(year_2d).zfill(2),
        "end_period": str(end_period).zfill(2),
        "target_ymd": ymd,
        "target_ymd_formatted": _fmt_yymmdd(ymd),
        "fiscal_year": str(wyar).zfill(2),
        "start_date": ymd1,
        "start_date_formatted": _fmt_yymmdd(ymd1),
        "end_date": ymd2,
        "end_date_formatted": _fmt_yymmdd(ymd2),
    }


def preview_glp110c(
    db: Session,
    company_code: str = "99",
    year: str = "26",
    end_period: str = "12",
    search: Optional[str] = None,
    limit: int = 300,
) -> Dict[str, Any]:
    cmp_clean = _s(company_code) or "99"
    yr_int = int(_s(year)[-2:]) if _s(year).isdigit() else 26
    ep_int = int(_s(end_period)) if _s(end_period).isdigit() else 12
    window = _resolve_fiscal_window(db, cmp_clean, yr_int, ep_int)

    if not window["found"]:
        return {
            "window": window,
            "summary": {
                "target_delete_count": 0,
                "target_debit_sum": 0.0,
                "target_credit_sum": 0.0,
                "all_fiscal_count": 0,
                "all_debit_sum": 0.0,
                "all_credit_sum": 0.0,
            },
            "target_rows": [],
            "fiscal_rows": [],
        }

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
            'OR (TRIM(COALESCE(g."AGPGMM",\'\')) || TRIM(COALESCE(g."ASGGMM",\'\')) || '
            'TRIM(COALESCE(g."ATPGMM",\'\')) || TRIM(COALESCE(g."ARNGMM",\'\'))) ILIKE :q)'
        )

    sums = db.execute(
        text(
            'SELECT '
            'COUNT(*) AS all_cnt, '
            'COALESCE(SUM(CASE WHEN TRIM("DCRGMM")=\'D\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS all_dr, '
            'COALESCE(SUM(CASE WHEN TRIM("DCRGMM")=\'C\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS all_cr, '
            'COUNT(*) FILTER (WHERE TRIM(COALESCE("DCDGMM",\'\')) = \'\') AS del_cnt, '
            'COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCDGMM",\'\')) = \'\' AND TRIM("DCRGMM")=\'D\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS del_dr, '
            'COALESCE(SUM(CASE WHEN TRIM(COALESCE("DCDGMM",\'\')) = \'\' AND TRIM("DCRGMM")=\'C\' THEN COALESCE("AMTGMM",0) ELSE 0 END), 0) AS del_cr '
            'FROM iszdta."GSKGMM" '
            'WHERE TRIM("CMPGMM") = :cmp AND "DDTGMM" >= :ymd1 AND "DDTGMM" <= :ymd2'
        ),
        {"cmp": cmp_clean, "ymd1": window["start_date"], "ymd2": window["end_date"]},
    ).mappings().fetchone()

    def _fetch_rows(blank_only: bool) -> List[Dict[str, Any]]:
        extra = ' AND TRIM(COALESCE(g."DCDGMM",\'\')) = \'\'' if blank_only else ""
        rows = db.execute(
            text(f"""
                SELECT
                    TRIM(COALESCE(g."STSGMM", 'A')) AS status,
                    CAST(COALESCE(g."YARGMM", 0) AS INTEGER) AS year,
                    CAST(COALESCE(g."PRDGMM", 0) AS INTEGER) AS period,
                    TRIM(COALESCE(g."BRNGMM", '')) AS branch_code,
                    TRIM(COALESCE(g."DCDGMM", '')) AS doc_code,
                    CAST(COALESCE(g."DNOGMM", 0) AS INTEGER) AS doc_no,
                    CAST(COALESCE(g."SEQGMM", 0) AS INTEGER) AS seq_no,
                    g."DDTGMM" AS doc_date,
                    TRIM(COALESCE(g."PFXGMM", '')) AS prefix_code,
                    TRIM(COALESCE(g."AGPGMM", '')) || '-' || TRIM(COALESCE(g."ASGGMM", '')) || '-' ||
                    LPAD(TRIM(COALESCE(g."ATPGMM", '00')), 2, '0') || '-' ||
                    LPAD(TRIM(COALESCE(g."ARNGMM", '00')), 3, '0') AS account_code,
                    TRIM(COALESCE(g."DCRGMM", '')) AS dcr,
                    COALESCE(g."AMTGMM", 0) AS amount,
                    TRIM(COALESCE(g."NARGMM", '')) AS narration
                FROM iszdta."GSKGMM" g
                WHERE TRIM(g."CMPGMM") = :cmp
                  AND g."DDTGMM" >= :ymd1 AND g."DDTGMM" <= :ymd2
                  {extra}
                  {search_sql}
                ORDER BY g."DDTGMM" DESC, g."DNOGMM" DESC, g."SEQGMM" ASC
                LIMIT :limit
            """),
            params,
        ).mappings().fetchall()
        out = []
        for r in rows:
            out.append({
                "status": r["status"],
                "year": r["year"],
                "period": r["period"],
                "branch_code": r["branch_code"],
                "doc_code": r["doc_code"],
                "doc_no": r["doc_no"],
                "seq_no": r["seq_no"],
                "doc_date_formatted": _fmt_yymmdd(r["doc_date"]),
                "prefix_code": r["prefix_code"],
                "account_code": r["account_code"],
                "dcr": r["dcr"],
                "amount": round(_f(r["amount"]), 2),
                "narration": r["narration"],
            })
        return out

    return {
        "window": window,
        "summary": {
            "target_delete_count": int(sums["del_cnt"] or 0) if sums else 0,
            "target_debit_sum": round(_f(sums["del_dr"]), 2) if sums else 0.0,
            "target_credit_sum": round(_f(sums["del_cr"]), 2) if sums else 0.0,
            "all_fiscal_count": int(sums["all_cnt"] or 0) if sums else 0,
            "all_debit_sum": round(_f(sums["all_dr"]), 2) if sums else 0.0,
            "all_credit_sum": round(_f(sums["all_cr"]), 2) if sums else 0.0,
        },
        "target_rows": _fetch_rows(blank_only=True),
        "fiscal_rows": _fetch_rows(blank_only=False),
    }


def execute_glp110c(
    db: Session, company_code: str, year: str, end_period: str
) -> Dict[str, Any]:
    """Execute GLP110C -> CALL GLP111: delete blank-DCDGMM rows in GSKGMM within fiscal year [YMD1..YMD2]."""
    cmp_clean = _s(company_code) or "99"
    yr_int = int(_s(year)[-2:]) if _s(year).isdigit() else 26
    ep_int = int(_s(end_period)) if _s(end_period).isdigit() else 12
    window = _resolve_fiscal_window(db, cmp_clean, yr_int, ep_int)
    if not window["found"]:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบข้อมูลตารางรอบบัญชีสำหรับบริษัท {cmp_clean} ปี {window['input_year']} งวด {window['end_period']}",
        )

    try:
        res = db.execute(
            text(
                'DELETE FROM iszdta."GSKGMM" '
                'WHERE TRIM("CMPGMM") = :cmp '
                'AND TRIM(COALESCE("DCDGMM", \'\')) = \'\' '
                'AND "DDTGMM" >= :ymd1 AND "DDTGMM" <= :ymd2'
            ),
            {"cmp": cmp_clean, "ymd1": window["start_date"], "ymd2": window["end_date"]},
        )
        deleted_count = int(res.rowcount or 0)
        db.commit()
        return {
            "success": True,
            "deleted_count": deleted_count,
            "window": window,
            "message": (
                f"ประมวลผลสำเร็จ (รอบบัญชีปี {window['fiscal_year']}: "
                f"{window['start_date_formatted']} ถึง {window['end_date_formatted']}) "
                f"— ล้างรายการว่างจำนวน {deleted_count:,} รายการ"
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"เกิดข้อผิดพลาดระหว่างประมวลผล: {str(e)}")
