"""
ARP110 / ARP110C / ARP11A Service Module — ประมวลผลรายการขายเข้าแฟ้มระบบวิเคราะห์ขาย
100% faithful to AS/400 SALSRC/ARP110C + ARP11A + ARP110 (L1-371):
  Source: iszdta."BIKST3" (Active STSST3 != 'I', monthly filter IDTST3)
  Targets:
    - iszdta."BIKSM1" (Monthly Sales & Return Analysis Master: Q01-Q24, S01-S12, R01-R24, T01-T12)
    - iszdta."BIKSM2" (Daily Sales & Return Analysis Summary: QT1/QT2/SAL, RT1/RT2/RCT)
    - iszdta."BIKSM3" (Detail Sales Analysis Mirror)
"""

from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def _fmt_date(val: Any) -> str:
    if not val:
        return "-"
    s = str(int(val)).zfill(6)
    if len(s) == 6:
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    return s


def _parse_month_yy(month: Optional[str]) -> Tuple[int, int, int, int, str]:
    now = datetime.now()
    mm = now.month
    yy = now.year % 100
    if month and isinstance(month, str) and "/" in month:
        parts = month.strip().split("/")
        if len(parts) == 2 and parts[0].strip().isdigit() and parts[1].strip().isdigit():
            m_in = int(parts[0].strip())
            y_in = int(parts[1].strip())
            if y_in >= 2400:
                y_in = (y_in - 543) % 100
            elif y_in >= 2000:
                y_in = y_in % 100
            if 1 <= m_in <= 12 and 0 <= y_in <= 99:
                mm, yy = m_in, y_in
            else:
                raise HTTPException(status_code=400, detail="รูปแบบเดือนประมวลผลไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป เช่น 11/26")
        else:
            raise HTTPException(status_code=400, detail="รูปแบบเดือนประมวลผลไม่ถูกต้อง กรุณาระบุเป็น ดด/ปป เช่น 11/26")
    min_dt = int(f"{yy:02d}{mm:02d}01")
    max_dt = int(f"{yy:02d}{mm:02d}31")
    return yy, mm, min_dt, max_dt, f"{mm:02d}/{yy:02d}"


def _doc_type_label(dcd: str, ref_order_no: Any = None, cde_name: Optional[str] = None) -> str:
    c = (dcd or "").strip()
    if c == "112":
        try:
            has_so = int(ref_order_no or 0) > 0
        except (ValueError, TypeError):
            has_so = False
        return "ขายผ่านใบสั่งขาย" if has_so else "ขายไม่ผ่านใบสั่งขาย"
    if cde_name and cde_name.strip():
        return cde_name.strip()
    fallback = {
        "111": "ใบส่งสินค้าขายเงินสด",
        "115": "เอกสารอนุมัติขายรถยนต์",
        "131": "เพิ่มหนี้-ปรับราคาขาย",
        "133": "ปรับเพิ่ม-คืนสินค้าขาย",
        "134": "เพิ่มหนี้อ้างอิงยกเลิกใบส่งของ",
        "151": "ลดหนี้-ปรับราคาขาย",
        "153": "ลดหนี้-ลูกหนี้ส่งคืนสินค้า",
        "154": "ลดหนี้-ยกเลิกใบส่งของ",
    }
    if c in fallback:
        return fallback[c]
    if c.startswith("15"):
        return "รับคืน/ลดหนี้"
    return f"เอกสาร {c}" if c else "ขายสินค้า"


def _normalize_dual(q1: float, q2: float, cvt: int) -> Tuple[int, int]:
    i1 = int(round(q1))
    i2 = int(round(q2))
    if cvt and cvt > 1 and i2 > cvt:
        carry = i2 // cvt
        i1 += carry
        i2 = i2 % cvt
    return i1, i2


def get_arp110_status(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    month: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_code = (company_code or "99").strip()[:2]
    brn_code = (branch_code or "00").strip()[:2]
    yy, mm, min_dt, max_dt, month_fmt = _parse_month_yy(month)
    mm_str = f"{mm:02d}"

    brn_clause = 'AND TRIM("BRNST3") = :brn' if brn_code and brn_code != "ALL" else ""
    params: Dict[str, Any] = {"cmp": cmp_code, "min_dt": min_dt, "max_dt": max_dt}
    if brn_clause:
        params["brn"] = brn_code

    st3_stats = db.execute(
        text(f"""
            SELECT
                COUNT(*) AS total_src,
                COUNT(*) FILTER (WHERE COALESCE(TRIM("CNVST3"), '') != 'P') AS pending_cnt,
                COUNT(*) FILTER (WHERE COALESCE(TRIM("CNVST3"), '') = 'P') AS posted_cnt,
                COALESCE(SUM(CASE WHEN COALESCE(TRIM("CNVST3"), '') != 'P' AND LEFT(TRIM(COALESCE("DCDST3", '')), 2) != '15'
                    THEN ((COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) + (COALESCE("SQ2ST3", 0) * COALESCE("UP2ST3", 0))) * COALESCE(NULLIF("CYRST3", 0), 1)
                    ELSE 0 END), 0) AS pending_sales_amt,
                COALESCE(SUM(CASE WHEN COALESCE(TRIM("CNVST3"), '') != 'P' AND LEFT(TRIM(COALESCE("DCDST3", '')), 2) = '15'
                    THEN ((COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) + (COALESCE("SQ2ST3", 0) * COALESCE("UP2ST3", 0))) * COALESCE(NULLIF("CYRST3", 0), 1)
                    ELSE 0 END), 0) AS pending_return_amt,
                COALESCE(SUM(CASE WHEN COALESCE(UPPER(TRIM("CNVST3")), '') = 'P' AND LEFT(TRIM(COALESCE("DCDST3", '')), 2) != '15'
                    THEN ((COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) + (COALESCE("SQ2ST3", 0) * COALESCE("UP2ST3", 0))) * COALESCE(NULLIF("CYRST3", 0), 1)
                    ELSE 0 END), 0) AS posted_sales_amt,
                COALESCE(SUM(CASE WHEN COALESCE(UPPER(TRIM("CNVST3")), '') = 'P' AND LEFT(TRIM(COALESCE("DCDST3", '')), 2) = '15'
                    THEN ((COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) + (COALESCE("SQ2ST3", 0) * COALESCE("UP2ST3", 0))) * COALESCE(NULLIF("CYRST3", 0), 1)
                    ELSE 0 END), 0) AS posted_return_amt,
                COALESCE(SUM(CASE WHEN LEFT(TRIM(COALESCE("DCDST3", '')), 2) != '15'
                    THEN ((COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) + (COALESCE("SQ2ST3", 0) * COALESCE("UP2ST3", 0))) * COALESCE(NULLIF("CYRST3", 0), 1)
                    ELSE 0 END), 0) AS total_sales_amt,
                COALESCE(SUM(CASE WHEN LEFT(TRIM(COALESCE("DCDST3", '')), 2) = '15'
                    THEN ((COALESCE("SQ1ST3", 0) * COALESCE("UP1ST3", 0)) + (COALESCE("SQ2ST3", 0) * COALESCE("UP2ST3", 0))) * COALESCE(NULLIF("CYRST3", 0), 1)
                    ELSE 0 END), 0) AS total_return_amt
            FROM iszdta."BIKST3"
            WHERE TRIM("CMPST3") = :cmp
              {brn_clause}
              AND COALESCE(TRIM("STSST3"), 'A') != 'I'
              AND "IDTST3" BETWEEN :min_dt AND :max_dt
        """),
        params,
    ).mappings().first()

    sm1_brn = 'AND TRIM("BRNSM1") = :brn' if brn_code and brn_code != "ALL" else ""
    sm1_params: Dict[str, Any] = {"cmp": cmp_code, "yar": yy}
    if sm1_brn:
        sm1_params["brn"] = brn_code

    sm1_stats = db.execute(
        text(f"""
            SELECT
                COUNT(*) FILTER (WHERE COALESCE("S{mm_str}SM1", 0) != 0 OR COALESCE("T{mm_str}SM1", 0) != 0
                                    OR COALESCE("Q{mm_str}SM1", 0) != 0 OR COALESCE("R{mm_str}SM1", 0) != 0) AS sm1_cnt,
                COALESCE(SUM(COALESCE("S{mm_str}SM1", 0)), 0) AS sm1_sales,
                COALESCE(SUM(COALESCE("T{mm_str}SM1", 0)), 0) AS sm1_returns
            FROM iszdta."BIKSM1"
            WHERE TRIM("CMPSM1") = :cmp {sm1_brn} AND "YARSM1" = :yar
        """),
        sm1_params,
    ).mappings().first()

    sm3_brn = 'AND TRIM("BRNSM3") = :brn' if brn_code and brn_code != "ALL" else ""
    sm3_cnt = db.execute(
        text(f"""
            SELECT COUNT(*) FROM iszdta."BIKSM3"
            WHERE TRIM("CMPSM3") = :cmp {sm3_brn} AND "IDTSM3" BETWEEN :min_dt AND :max_dt
        """),
        params,
    ).scalar() or 0

    cmp_name = db.execute(
        text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'CM\' AND TRIM("CNOCDE") = :c LIMIT 1'),
        {"c": cmp_code},
    ).scalar() or cmp_code
    brn_name = "ทุกสาขา" if brn_code == "ALL" else (
        db.execute(
            text('SELECT TRIM("TNMCDE") FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = \'BN\' AND TRIM("CNOCDE") = :k LIMIT 1'),
            {"k": f"{cmp_code}{brn_code}"},
        ).scalar() or brn_code
    )

    p_cnt = int(st3_stats["pending_cnt"] or 0) if st3_stats else 0
    posted_cnt = int(st3_stats["posted_cnt"] or 0) if st3_stats else 0
    p_net = round(float(st3_stats["pending_sales_amt"] or 0) - float(st3_stats["pending_return_amt"] or 0), 2) if st3_stats else 0.0
    posted_sales = round(float(st3_stats["posted_sales_amt"] or 0), 2) if st3_stats else 0.0
    posted_returns = round(float(st3_stats["posted_return_amt"] or 0), 2) if st3_stats else 0.0
    sm1_sales = round(float(sm1_stats["sm1_sales"] or 0), 2) if sm1_stats else 0.0
    sm1_returns = round(float(sm1_stats["sm1_returns"] or 0), 2) if sm1_stats else 0.0

    return {
        "month": month_fmt,
        "fiscal_year": yy,
        "month_num": mm,
        "company_code": cmp_code,
        "company_name": cmp_name,
        "branch_code": brn_code,
        "branch_name": brn_name,
        "total_source_count": int(st3_stats["total_src"] or 0) if st3_stats else 0,
        "pending_count": p_cnt,
        "posted_source_count": posted_cnt,
        "pending_amount": p_net,
        "total_sales_amount": round(float(st3_stats["total_sales_amt"] or 0), 2) if st3_stats else 0.0,
        "total_return_amount": round(float(st3_stats["total_return_amt"] or 0), 2) if st3_stats else 0.0,
        "processed_count": posted_cnt,
        "processed_detail_count": max(posted_cnt, int(sm3_cnt)),
        "processed_sales_amount": posted_sales if posted_cnt > 0 else sm1_sales,
        "processed_return_amount": posted_returns if posted_cnt > 0 else sm1_returns,
        "processed_amount": round(posted_sales - posted_returns, 2) if posted_cnt > 0 else round(sm1_sales - sm1_returns, 2),
        "status_code": "READY" if p_cnt > 0 else ("UP_TO_DATE" if posted_cnt > 0 else "EMPTY"),
        "status_text": (
            f"มีรายการรอประมวลผล {p_cnt} รายการ"
            if p_cnt > 0
            else ("โอนเข้าแฟ้มวิเคราะห์ครบแล้ว" if posted_cnt > 0 else "ไม่มีรายการขายในเดือนที่เลือก")
        ),
    }


def _query_arp110_rows(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    month: Optional[str] = None,
    search: Optional[str] = None,
    posted_only: bool = False,
) -> Dict[str, Any]:
    cmp_code = (company_code or "99").strip()[:2]
    brn_code = (branch_code or "00").strip()[:2]
    _, _, min_dt, max_dt, month_fmt = _parse_month_yy(month)

    conds = [
        'TRIM(t."CMPST3") = :cmp',
        "COALESCE(TRIM(t.\"STSST3\"), 'A') != 'I'",
        "COALESCE(UPPER(TRIM(t.\"CNVST3\")), '') = 'P'" if posted_only else "COALESCE(UPPER(TRIM(t.\"CNVST3\")), '') != 'P'",
        't."IDTST3" BETWEEN :min_dt AND :max_dt',
    ]
    params: Dict[str, Any] = {"cmp": cmp_code, "min_dt": min_dt, "max_dt": max_dt}
    if brn_code and brn_code != "ALL":
        conds.append('TRIM(t."BRNST3") = :brn')
        params["brn"] = brn_code
    if search and search.strip():
        conds.append("""(
            CAST(t."DNOST3" AS TEXT) ILIKE :q OR
            TRIM(COALESCE(t."CNOST3", '')) ILIKE :q OR
            TRIM(COALESCE(c."TNMCM1", '')) ILIKE :q OR
            TRIM(COALESCE(t."PRDST3", '')) ILIKE :q OR
            TRIM(COALESCE(p."TN1PM1", '')) ILIKE :q OR
            TRIM(COALESCE(t."SERST3", '')) ILIKE :q
        )""")
        params["q"] = f"%{search.strip()}%"

    rows = db.execute(
        text(f"""
            SELECT
                t."YARST3" AS fiscal_year,
                TRIM(t."CMPST3") AS company_code,
                TRIM(COALESCE(t."BRNST3", '00')) AS branch_code,
                TRIM(COALESCE(t."DCDST3", '')) AS doc_type,
                COALESCE(t."RNOST3", 0) AS ref_order_no,
                TRIM(COALESCE(dc."TNMCDE", '')) AS doc_type_cde_name,
                t."DNOST3" AS doc_no,
                COALESCE(t."SEQST3", 1) AS seq_no,
                t."IDTST3" AS doc_date,
                TRIM(COALESCE(t."CNOST3", '')) AS customer_code,
                COALESCE(NULLIF(TRIM(c."TNMCM1"), ''), TRIM(t."CNOST3")) AS customer_name,
                TRIM(COALESCE(t."PRDST3", '')) AS product_code,
                COALESCE(NULLIF(TRIM(p."TN1PM1"), ''), NULLIF(TRIM(p."EN1PM1"), ''), TRIM(t."PRDST3")) AS product_name,
                TRIM(COALESCE(t."SERST3", '')) AS chassis_no,
                TRIM(COALESCE(t."FWHST3", '')) AS warehouse,
                COALESCE(t."SQ1ST3", 0) AS qty1,
                COALESCE(t."SQ2ST3", 0) AS qty2,
                COALESCE(t."UP1ST3", 0) AS unit_price1,
                COALESCE(t."UP2ST3", 0) AS unit_price2,
                COALESCE(NULLIF(t."CYRST3", 0), 1) AS exg_rate,
                TRIM(COALESCE(t."CNVST3", '')) AS conv_flag
            FROM iszdta."BIKST3" t
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(t."CNOST3") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."PRDST3") = TRIM(p."ITNPM1")
            LEFT JOIN LATERAL (
                SELECT d."TNMCDE" FROM iszdta."BIKCDE" d
                WHERE TRIM(d."CIDCDE") = 'DC' AND TRIM(d."CNOCDE") = TRIM(t."DCDST3")
                LIMIT 1
            ) dc ON TRUE
            WHERE {' AND '.join(conds)}
            ORDER BY t."IDTST3" DESC, t."DNOST3" DESC, t."SEQST3" ASC
            LIMIT 500
        """),
        params,
    ).mappings().all()

    items: List[Dict[str, Any]] = []
    for r in rows:
        dcd = r["doc_type"] or ""
        is_ret = dcd.startswith("15")
        doc_no_str = str(int(r["doc_no"] or 0)).zfill(6) if r["doc_no"] else "-"
        seq_no = int(r["seq_no"] or 1)
        amt = round(((float(r["qty1"] or 0) * float(r["unit_price1"] or 0)) + (float(r["qty2"] or 0) * float(r["unit_price2"] or 0))) * float(r["exg_rate"] or 1), 2)
        items.append({
            "row_key": f"{dcd}|{doc_no_str}|{seq_no}",
            "doc_type": dcd,
            "doc_type_label": _doc_type_label(dcd, r.get("ref_order_no"), r.get("doc_type_cde_name")),
            "is_return": is_ret,
            "doc_no": doc_no_str,
            "seq_no": seq_no,
            "doc_date_formatted": _fmt_date(r["doc_date"]),
            "customer_code": r["customer_code"] or "",
            "customer_name": r["customer_name"] or "",
            "product_code": r["product_code"] or "",
            "product_name": r["product_name"] or "",
            "chassis_no": r["chassis_no"] or "",
            "warehouse": r["warehouse"] or "",
            "qty1": float(r["qty1"] or 0),
            "qty2": float(r["qty2"] or 0),
            "unit_price": float(r["unit_price1"] or 0),
            "total_amount": -amt if is_ret else amt,
            "is_posted": (r["conv_flag"] or "").upper() == "P",
        })
    return {"month": month_fmt, "items": items, "total": len(items)}


def list_arp110_source(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    month: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    return _query_arp110_rows(db, company_code, branch_code, month, search, posted_only=False)


def list_arp110_summary(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    month: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    return _query_arp110_rows(db, company_code, branch_code, month, search, posted_only=True)


def _rebuild_arp110_rankings(
    db: Session,
    cmp_code: str,
    brn_code: str,
    yy: int,
    mm: int,
) -> None:
    """
    AS/400 ARP110 (L514-1197): DELSW1-3, ADDSW1-3, RNKSW1-2.
    Recomputes BIKSW1 (Customer Ranking), BIKSW2 (Product/Detail Group Ranking),
    and BIKSW3 (Chassis/Serial Summary) for (cmp, brn, yy, mm) from BIKSM1.
    """
    brn_filter_sm1 = 'AND TRIM("BRNSM1") = :brn' if brn_code and brn_code != "ALL" else ""
    params: Dict[str, Any] = {"cmp": cmp_code, "yar": yy, "prev_yar": yy - 1, "m": mm}
    if brn_filter_sm1:
        params["brn"] = brn_code

    for sw_idx in (1, 2, 3):
        brn_sw = f'AND TRIM("BRNSW{sw_idx}") = :brn' if brn_filter_sm1 else ""
        db.execute(
            text(f"""
                DELETE FROM iszdta."BIKSW{sw_idx}"
                WHERE TRIM("CMPSW{sw_idx}") = :cmp {brn_sw}
                  AND "YARSW{sw_idx}" = :yar AND "CYMSW{sw_idx}" = :m
            """),
            params,
        )

    ytd_months = list(range(1, mm + 1))
    tq1_expr = " + ".join([f'(COALESCE("Q{x:02d}SM1", 0) - COALESCE("R{x:02d}SM1", 0))' for x in ytd_months])
    tq2_expr = " + ".join([f'(COALESCE("Q{x+12:02d}SM1", 0) - COALESCE("R{x+12:02d}SM1", 0))' for x in ytd_months])
    tsl_expr = " + ".join([f'(COALESCE("S{x:02d}SM1", 0) - COALESCE("T{x:02d}SM1", 0))' for x in ytd_months])
    mq1_expr = f'(COALESCE("Q{mm:02d}SM1", 0) - COALESCE("R{mm:02d}SM1", 0))'
    mq2_expr = f'(COALESCE("Q{mm+12:02d}SM1", 0) - COALESCE("R{mm+12:02d}SM1", 0))'
    msl_expr = f'(COALESCE("S{mm:02d}SM1", 0) - COALESCE("T{mm:02d}SM1", 0))'

    # ADDSW1 + RNKSW1 -> BIKSW1 (Customer Ranking)
    db.execute(
        text(f"""
            INSERT INTO iszdta."BIKSW1" (
                "STSSW1", "CMPSW1", "BRNSW1", "CNOSW1", "YARSW1", "CYMSW1",
                "RK1SW1", "QT1SW1", "QT2SW1", "TQ1SW1", "TQ2SW1", "SALSW1", "TSLSW1",
                "RK2SW1", "LQ1SW1", "LQ2SW1", "LT1SW1", "LT2SW1", "LSLSW1", "LTSSW1"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.cno, :yar, :m,
                ROW_NUMBER() OVER (PARTITION BY sub.cmp, sub.brn ORDER BY sub.sal DESC, sub.tsl DESC, sub.cno ASC),
                sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.sal, sub.tsl,
                COALESCE(prev."RK1SW1", 0), COALESCE(prev."QT1SW1", 0), COALESCE(prev."QT2SW1", 0),
                COALESCE(prev."TQ1SW1", 0), COALESCE(prev."TQ2SW1", 0), COALESCE(prev."SALSW1", 0), COALESCE(prev."TSLSW1", 0)
            FROM (
                SELECT
                    TRIM("CMPSM1") AS cmp, TRIM("BRNSM1") AS brn, TRIM("CNOSM1") AS cno,
                    SUM({mq1_expr}) AS qt1, SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1, SUM({tq2_expr}) AS tq2,
                    SUM({msl_expr}) AS sal, SUM({tsl_expr}) AS tsl
                FROM iszdta."BIKSM1"
                WHERE TRIM("CMPSM1") = :cmp {brn_filter_sm1} AND "YARSM1" = :yar
                GROUP BY TRIM("CMPSM1"), TRIM("BRNSM1"), TRIM("CNOSM1")
                HAVING SUM({tsl_expr}) != 0 OR SUM({msl_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
            LEFT JOIN iszdta."BIKSW1" prev
              ON TRIM(prev."CMPSW1") = sub.cmp AND TRIM(prev."BRNSW1") = sub.brn
             AND TRIM(prev."CNOSW1") = sub.cno AND prev."YARSW1" = :prev_yar AND prev."CYMSW1" = :m
        """),
        params,
    )
    # ADDSW2 + RNKSW2 -> BIKSW2 (Product/Detail Group Ranking)
    db.execute(
        text(f"""
            INSERT INTO iszdta."BIKSW2" (
                "STSSW2", "CMPSW2", "BRNSW2", "DTLSW2", "YARSW2", "CYMSW2",
                "RK1SW2", "QT1SW2", "QT2SW2", "TQ1SW2", "TQ2SW2", "SALSW2", "TSLSW2",
                "RK2SW2", "LQ1SW2", "LQ2SW2", "LT1SW2", "LT2SW2", "LSLSW2", "LTSSW2"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.dtl, :yar, :m,
                ROW_NUMBER() OVER (PARTITION BY sub.cmp, sub.brn ORDER BY sub.sal DESC, sub.tsl DESC, sub.dtl ASC),
                sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.sal, sub.tsl,
                COALESCE(prev."RK1SW2", 0), COALESCE(prev."QT1SW2", 0), COALESCE(prev."QT2SW2", 0),
                COALESCE(prev."TQ1SW2", 0), COALESCE(prev."TQ2SW2", 0), COALESCE(prev."SALSW2", 0), COALESCE(prev."TSLSW2", 0)
            FROM (
                SELECT
                    TRIM("CMPSM1") AS cmp, TRIM("BRNSM1") AS brn,
                    LEFT(COALESCE(NULLIF(TRIM("DTLSM1"), ''), TRIM("ITNSM1")), 4) AS dtl,
                    SUM({mq1_expr}) AS qt1, SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1, SUM({tq2_expr}) AS tq2,
                    SUM({msl_expr}) AS sal, SUM({tsl_expr}) AS tsl
                FROM iszdta."BIKSM1"
                WHERE TRIM("CMPSM1") = :cmp {brn_filter_sm1} AND "YARSM1" = :yar
                GROUP BY TRIM("CMPSM1"), TRIM("BRNSM1"), LEFT(COALESCE(NULLIF(TRIM("DTLSM1"), ''), TRIM("ITNSM1")), 4)
                HAVING SUM({tsl_expr}) != 0 OR SUM({msl_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
            LEFT JOIN iszdta."BIKSW2" prev
              ON TRIM(prev."CMPSW2") = sub.cmp AND TRIM(prev."BRNSW2") = sub.brn
             AND TRIM(prev."DTLSW2") = sub.dtl AND prev."YARSW2" = :prev_yar AND prev."CYMSW2" = :m
        """),
        params,
    )

    # ADDSW3 -> BIKSW3 (Chassis / Serial Summary; RNKSW3 commented out in ARP110.src)
    db.execute(
        text(f"""
            INSERT INTO iszdta."BIKSW3" (
                "STSSW3", "CMPSW3", "BRNSW3", "SERSW3", "YARSW3", "CYMSW3",
                "RK1SW3", "QT1SW3", "QT2SW3", "TQ1SW3", "TQ2SW3", "SALSW3", "TSLSW3"
            )
            SELECT
                'A', sub.cmp, sub.brn, sub.ser, :yar, :m,
                0, sub.qt1, sub.qt2, sub.tq1, sub.tq2, sub.sal, sub.tsl
            FROM (
                SELECT
                    TRIM("CMPSM1") AS cmp, TRIM("BRNSM1") AS brn,
                    TRIM(COALESCE("SERSM1", '')) AS ser,
                    SUM({mq1_expr}) AS qt1, SUM({mq2_expr}) AS qt2,
                    SUM({tq1_expr}) AS tq1, SUM({tq2_expr}) AS tq2,
                    SUM({msl_expr}) AS sal, SUM({tsl_expr}) AS tsl
                FROM iszdta."BIKSM1"
                WHERE TRIM("CMPSM1") = :cmp {brn_filter_sm1} AND "YARSM1" = :yar
                GROUP BY TRIM("CMPSM1"), TRIM("BRNSM1"), TRIM(COALESCE("SERSM1", ''))
                HAVING SUM({tsl_expr}) != 0 OR SUM({msl_expr}) != 0 OR SUM({tq1_expr}) != 0
            ) sub
        """),
        params,
    )


def execute_arp110_batch(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    month: Optional[str] = None,
    selected_keys: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Exact AS/400 ARP110 (L126-371):
    For each active BIKST3 row in selected month where CNVST3 != 'P' (optionally filtered by selected_keys):
      1. Lookup BIKPM1.CVTPM1 for dual-unit carry-over
      2. Accumulate into BIKSM1 (KSM1: CMP, BRN, CNO, ITN, SER, YY) -> Q/S (sales) or R/T (returns when DCD starts with '15')
      3. Accumulate into BIKSM2 (KSM2: CMP, BRN, CNO, ITN, SER, IDTST3) -> QT/SAL or RT/RCT
      4. Upsert detail mirror into BIKSM3 (KSM3: YAR, CMP, BRN, DCD, DNO, SEQ)
      5. Mark BIKST3.CNVST3 = 'P'
    """
    cmp_code = (company_code or "99").strip()[:2]
    brn_code = (branch_code or "00").strip()[:2]
    yy, mm, min_dt, max_dt, month_fmt = _parse_month_yy(month)
    m1 = f"{mm:02d}"
    m2 = f"{mm + 12:02d}"

    brn_clause = 'AND TRIM("BRNST3") = :brn' if brn_code and brn_code != "ALL" else ""
    params: Dict[str, Any] = {"cmp": cmp_code, "min_dt": min_dt, "max_dt": max_dt}
    if brn_clause:
        params["brn"] = brn_code

    rows = db.execute(
        text(f"""
            SELECT t.*, COALESCE(p."CVTPM1", 0) AS cvt_pm1
            FROM iszdta."BIKST3" t
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(t."PRDST3") = TRIM(p."ITNPM1")
            WHERE TRIM(t."CMPST3") = :cmp
              {brn_clause}
              AND COALESCE(TRIM(t."STSST3"), 'A') != 'I'
              AND COALESCE(UPPER(TRIM(t."CNVST3")), '') != 'P'
              AND t."IDTST3" BETWEEN :min_dt AND :max_dt
            ORDER BY t."IDTST3" ASC, t."DNOST3" ASC, t."SEQST3" ASC
        """),
        params,
    ).mappings().all()

    if selected_keys:
        key_set = {k.strip() for k in selected_keys if k and k.strip()}
        rows = [
            r for r in rows
            if f"{(r['DCDST3'] or '').strip()}|{str(int(r['DNOST3'] or 0)).zfill(6)}|{int(r['SEQST3'] or 1)}" in key_set
        ]

    if not rows:
        return {
            "success": True,
            "month": month_fmt,
            "processed_records": 0,
            "total_sales_amount": 0.0,
            "total_return_amount": 0.0,
            "net_amount": 0.0,
            "message": f"ไม่มีรายการขายรอประมวลผลในเดือน {month_fmt}",
        }

    processed_cnt = 0
    tot_sales = 0.0
    tot_returns = 0.0

    for r in rows:
        cmp_r = (r["CMPST3"] or cmp_code).strip()[:2]
        brn_r = (r["BRNST3"] or "00").strip()[:2]
        cno_r = (r["CNOST3"] or "").strip()[:7]
        prd_r = (r["PRDST3"] or "").strip()[:20]
        ser_r = (r["SERST3"] or "").strip()[:20]
        dcd_r = (r["DCDST3"] or "").strip()[:3]
        idt_r = int(r["IDTST3"] or min_dt)
        yar_r = int(r["YARST3"] or yy)
        dno_r = int(r["DNOST3"] or 0)
        seq_r = int(r["SEQST3"] or 1)
        sq1 = float(r["SQ1ST3"] or 0)
        sq2 = float(r["SQ2ST3"] or 0)
        up1 = float(r["UP1ST3"] or 0)
        up2 = float(r["UP2ST3"] or 0)
        cyr = float(r["CYRST3"] or 1) or 1.0
        cvt = int(r["cvt_pm1"] or 0)
        cost = round(((sq1 * up1) + (sq2 * up2)) * cyr, 2)
        is_ret = dcd_r.startswith("15")

        if is_ret:
            tot_returns += cost
        else:
            tot_sales += cost

        # 1. Upsert BIKSM1 (KSM1: CMP, BRN, CNO, ITN, SER, YY)
        sm1 = db.execute(
            text(f"""
                SELECT "Q{m1}SM1" AS q1, "Q{m2}SM1" AS q2, "S{m1}SM1" AS s1,
                       "R{m1}SM1" AS r1, "R{m2}SM1" AS r2, "T{m1}SM1" AS t1,
                       COALESCE("CRMSM1", 0) AS crm
                FROM iszdta."BIKSM1"
                WHERE TRIM("CMPSM1") = :cmp AND TRIM("BRNSM1") = :brn
                  AND TRIM("CNOSM1") = :cno AND TRIM("ITNSM1") = :prd
                  AND TRIM(COALESCE("SERSM1", '')) = :ser AND "YARSM1" = :yy
                LIMIT 1
            """),
            {"cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "yy": yy},
        ).mappings().first()

        if sm1:
            if not is_ret:
                nq1, nq2 = _normalize_dual(float(sm1["q1"] or 0) + sq1, float(sm1["q2"] or 0) + sq2, cvt)
                ns1 = round(float(sm1["s1"] or 0) + cost, 2)
                db.execute(
                    text(f"""
                        UPDATE iszdta."BIKSM1"
                        SET "STSSM1" = 'A', "CRMSM1" = GREATEST(COALESCE("CRMSM1", 0), :mm),
                            "Q{m1}SM1" = :q1, "Q{m2}SM1" = :q2, "S{m1}SM1" = :s1
                        WHERE TRIM("CMPSM1") = :cmp AND TRIM("BRNSM1") = :brn
                          AND TRIM("CNOSM1") = :cno AND TRIM("ITNSM1") = :prd
                          AND TRIM(COALESCE("SERSM1", '')) = :ser AND "YARSM1" = :yy
                    """),
                    {"mm": mm, "q1": nq1, "q2": nq2, "s1": ns1, "cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "yy": yy},
                )
            else:
                nr1, nr2 = _normalize_dual(float(sm1["r1"] or 0) + sq1, float(sm1["r2"] or 0) + sq2, cvt)
                nt1 = round(float(sm1["t1"] or 0) + cost, 2)
                db.execute(
                    text(f"""
                        UPDATE iszdta."BIKSM1"
                        SET "STSSM1" = 'A', "CRMSM1" = GREATEST(COALESCE("CRMSM1", 0), :mm),
                            "R{m1}SM1" = :r1, "R{m2}SM1" = :r2, "T{m1}SM1" = :t1
                        WHERE TRIM("CMPSM1") = :cmp AND TRIM("BRNSM1") = :brn
                          AND TRIM("CNOSM1") = :cno AND TRIM("ITNSM1") = :prd
                          AND TRIM(COALESCE("SERSM1", '')) = :ser AND "YARSM1" = :yy
                    """),
                    {"mm": mm, "r1": nr1, "r2": nr2, "t1": nt1, "cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "yy": yy},
                )
        else:
            nq1, nq2 = _normalize_dual(sq1, sq2, cvt)
            col_q1 = f'"R{m1}SM1"' if is_ret else f'"Q{m1}SM1"'
            col_q2 = f'"R{m2}SM1"' if is_ret else f'"Q{m2}SM1"'
            col_s1 = f'"T{m1}SM1"' if is_ret else f'"S{m1}SM1"'
            db.execute(
                text(f"""
                    INSERT INTO iszdta."BIKSM1" (
                        "STSSM1", "CMPSM1", "BRNSM1", "CNOSM1", "ITNSM1", "SERSM1",
                        "REGSM1", "ARESM1", "SUBSM1", "AMPSM1", "DTLSM1",
                        "YARSM1", "CRMSM1", {col_q1}, {col_q2}, {col_s1}
                    ) VALUES (
                        'A', :cmp, :brn, :cno, :prd, :ser,
                        :reg, :are, :sub, :amp, :dtl,
                        :yy, :mm, :q1, :q2, :s1
                    )
                """),
                {
                    "cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r,
                    "reg": (r["REGST3"] or "").strip()[:1], "are": (r["AREST3"] or "").strip()[:1],
                    "sub": (r["SUBST3"] or "").strip()[:1], "amp": (r["AMPST3"] or "").strip()[:2],
                    "dtl": (r["DTLST3"] or "").strip()[:4], "yy": yy, "mm": mm,
                    "q1": nq1, "q2": nq2, "s1": cost,
                },
            )

        # 2. Upsert BIKSM2 (KSM2: CMP, BRN, CNO, ITN, SER, PDTSM2=IDTST3)
        sm2 = db.execute(
            text("""
                SELECT "QT1SM2", "QT2SM2", "SALSM2", "RT1SM2", "RT2SM2", "RCTSM2"
                FROM iszdta."BIKSM2"
                WHERE TRIM("CMPSM2") = :cmp AND TRIM("BRNSM2") = :brn
                  AND TRIM("CNOSM2") = :cno AND TRIM("ITNSM2") = :prd
                  AND TRIM(COALESCE("SERSM2", '')) = :ser AND "PDTSM2" = :pdt
                LIMIT 1
            """),
            {"cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "pdt": idt_r},
        ).mappings().first()

        if sm2:
            if not is_ret:
                q1_2, q2_2 = _normalize_dual(float(sm2["QT1SM2"] or 0) + sq1, float(sm2["QT2SM2"] or 0) + sq2, cvt)
                db.execute(
                    text("""
                        UPDATE iszdta."BIKSM2"
                        SET "STSSM2" = 'A', "QT1SM2" = :q1, "QT2SM2" = :q2, "SALSM2" = :sal
                        WHERE TRIM("CMPSM2") = :cmp AND TRIM("BRNSM2") = :brn
                          AND TRIM("CNOSM2") = :cno AND TRIM("ITNSM2") = :prd
                          AND TRIM(COALESCE("SERSM2", '')) = :ser AND "PDTSM2" = :pdt
                    """),
                    {"q1": q1_2, "q2": q2_2, "sal": round(float(sm2["SALSM2"] or 0) + cost, 2), "cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "pdt": idt_r},
                )
            else:
                r1_2, r2_2 = _normalize_dual(float(sm2["RT1SM2"] or 0) + sq1, float(sm2["RT2SM2"] or 0) + sq2, cvt)
                db.execute(
                    text("""
                        UPDATE iszdta."BIKSM2"
                        SET "STSSM2" = 'A', "RT1SM2" = :r1, "RT2SM2" = :r2, "RCTSM2" = :rct
                        WHERE TRIM("CMPSM2") = :cmp AND TRIM("BRNSM2") = :brn
                          AND TRIM("CNOSM2") = :cno AND TRIM("ITNSM2") = :prd
                          AND TRIM(COALESCE("SERSM2", '')) = :ser AND "PDTSM2" = :pdt
                    """),
                    {"r1": r1_2, "r2": r2_2, "rct": round(float(sm2["RCTSM2"] or 0) + cost, 2), "cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "pdt": idt_r},
                )
        else:
            q1_2, q2_2 = _normalize_dual(sq1, sq2, cvt)
            db.execute(
                text("""
                    INSERT INTO iszdta."BIKSM2" (
                        "STSSM2", "CMPSM2", "BRNSM2", "CNOSM2", "ITNSM2", "SERSM2", "PDTSM2",
                        "QT1SM2", "QT2SM2", "SALSM2", "RT1SM2", "RT2SM2", "RCTSM2"
                    ) VALUES (
                        'A', :cmp, :brn, :cno, :prd, :ser, :pdt,
                        :q1, :q2, :sal, :r1, :r2, :rct
                    )
                """),
                {
                    "cmp": cmp_r, "brn": brn_r, "cno": cno_r, "prd": prd_r, "ser": ser_r, "pdt": idt_r,
                    "q1": 0 if is_ret else q1_2, "q2": 0 if is_ret else q2_2, "sal": 0.0 if is_ret else cost,
                    "r1": q1_2 if is_ret else 0, "r2": q2_2 if is_ret else 0, "rct": cost if is_ret else 0.0,
                },
            )

        # 3. Upsert BIKSM3 (KSM3: YAR, CMP, BRN, DCD, DNO, SEQ)
        db.execute(
            text("""
                DELETE FROM iszdta."BIKSM3"
                WHERE "YARSM3" = :yar AND TRIM("CMPSM3") = :cmp AND TRIM("BRNSM3") = :brn
                  AND TRIM("DCDSM3") = :dcd AND "DNOSM3" = :dno AND "SEQSM3" = :seq
            """),
            {"yar": yar_r, "cmp": cmp_r, "brn": brn_r, "dcd": dcd_r, "dno": dno_r, "seq": seq_r},
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKSM3" (
                    "STSSM3", "YARSM3", "CMPSM3", "BRNSM3", "DCDSM3", "DNOSM3", "SEQSM3",
                    "IDTSM3", "RCDSM3", "RNOSM3", "RSQSM3", "RDTSM3", "DEPSM3", "CNOSM3",
                    "PRDSM3", "COLSM3", "SERSM3", "SQ1SM3", "SQ2SM3", "UP1SM3", "UP2SM3",
                    "UC1SM3", "UC2SM3", "CYTSM3", "CYRSM3", "FWHSM3", "CNVSM3"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dcd, :dno, :seq,
                    :idt, :rcd, :rno, :rsq, :rdt, :dep, :cno,
                    :prd, :col, :ser, :sq1, :sq2, :up1, :up2,
                    :uc1, :uc2, :cyt, :cyr, :fwh, 'P'
                )
            """),
            {
                "yar": yar_r, "cmp": cmp_r, "brn": brn_r, "dcd": dcd_r, "dno": dno_r, "seq": seq_r,
                "idt": idt_r, "rcd": (r["RCDST3"] or "").strip()[:3], "rno": int(r["RNOST3"] or 0),
                "rsq": int(r["RSQST3"] or 0), "rdt": int(r["RDTST3"] or 0),
                "dep": (r["DEPST3"] or "").strip()[:2], "cno": cno_r, "prd": prd_r,
                "col": (r["COLST3"] or "").strip()[:4], "ser": ser_r,
                "sq1": sq1, "sq2": sq2, "up1": up1, "up2": up2,
                "uc1": float(r["UC1ST3"] or 0), "uc2": float(r["UC2ST3"] or 0),
                "cyt": (r["CYTST3"] or "BHT").strip()[:3], "cyr": cyr,
                "fwh": (r["FWHST3"] or "").strip()[:3],
            },
        )

        # 4. Mark BIKST3.CNVST3 = 'P' (L370)
        db.execute(
            text("""
                UPDATE iszdta."BIKST3"
                SET "CNVST3" = 'P'
                WHERE "YARST3" = :yar AND TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn
                  AND TRIM("DCDST3") = :dcd AND "DNOST3" = :dno AND "SEQST3" = :seq
            """),
            {"yar": yar_r, "cmp": cmp_r, "brn": brn_r, "dcd": dcd_r, "dno": dno_r, "seq": seq_r},
        )
        processed_cnt += 1

    # 5. Rebuild BIKSW1, BIKSW2, BIKSW3 rankings/summaries (ARP110 DELSW1-3, ADDSW1-3, RNKSW1-2)
    _rebuild_arp110_rankings(db, cmp_code, brn_code, yy, mm)

    db.commit()
    return {
        "success": True,
        "month": month_fmt,
        "processed_records": processed_cnt,
        "total_sales_amount": round(tot_sales, 2),
        "total_return_amount": round(tot_returns, 2),
        "net_amount": round(tot_sales - tot_returns, 2),
        "message": f"ประมวลผลโอนรายการขายเดือน {month_fmt} เข้าแฟ้มวิเคราะห์ขายสำเร็จจำนวน {processed_cnt} รายการ",
    }


def reset_arp110_batch(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = "00",
    month: Optional[str] = None,
    selected_keys: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """AS/400 ARP11A + CLRPFM scoped safely to selected (company, branch, month), supporting optional selective keys."""
    cmp_code = (company_code or "99").strip()[:2]
    brn_code = (branch_code or "00").strip()[:2]
    yy, mm, min_dt, max_dt, month_fmt = _parse_month_yy(month)
    m1 = f"{mm:02d}"
    m2 = f"{mm + 12:02d}"

    brn_st3 = 'AND TRIM("BRNST3") = :brn' if brn_code and brn_code != "ALL" else ""
    brn_sm1 = 'AND TRIM("BRNSM1") = :brn' if brn_code and brn_code != "ALL" else ""
    brn_sm2 = 'AND TRIM("BRNSM2") = :brn' if brn_code and brn_code != "ALL" else ""
    brn_sm3 = 'AND TRIM("BRNSM3") = :brn' if brn_code and brn_code != "ALL" else ""
    params: Dict[str, Any] = {"cmp": cmp_code, "min_dt": min_dt, "max_dt": max_dt, "yar": yy}
    if brn_st3:
        params["brn"] = brn_code

    keep_keys: List[str] = []
    reset_count_target: Optional[int] = None
    if selected_keys:
        sel_set = {k.strip() for k in selected_keys if k and k.strip()}
        posted_rows = db.execute(
            text(f"""
                SELECT TRIM(COALESCE("DCDST3", '')) AS dcd, "DNOST3" AS dno, COALESCE("SEQST3", 1) AS seq
                FROM iszdta."BIKST3"
                WHERE TRIM("CMPST3") = :cmp {brn_st3}
                  AND COALESCE(TRIM("STSST3"), 'A') != 'I'
                  AND COALESCE(UPPER(TRIM("CNVST3")), '') = 'P'
                  AND "IDTST3" BETWEEN :min_dt AND :max_dt
            """),
            params,
        ).mappings().all()
        reset_matches = 0
        for pr in posted_rows:
            k = f"{pr['dcd']}|{str(int(pr['dno'] or 0)).zfill(6)}|{int(pr['seq'] or 1)}"
            if k in sel_set:
                reset_matches += 1
            else:
                keep_keys.append(k)
        reset_count_target = reset_matches
        if reset_matches == 0:
            return {
                "success": True,
                "month": month_fmt,
                "reset_records": 0,
                "message": "ไม่พบรายการที่เลือกในแฟ้มวิเคราะห์ขาย",
            }

    r_st3 = db.execute(
        text(f"""
            UPDATE iszdta."BIKST3"
            SET "CNVST3" = ''
            WHERE TRIM("CMPST3") = :cmp {brn_st3}
              AND COALESCE(TRIM("STSST3"), 'A') != 'I'
              AND "IDTST3" BETWEEN :min_dt AND :max_dt
        """),
        params,
    ).rowcount or 0

    db.execute(
        text(f"""
            UPDATE iszdta."BIKSM1"
            SET "Q{m1}SM1" = 0, "Q{m2}SM1" = 0, "S{m1}SM1" = 0,
                "R{m1}SM1" = 0, "R{m2}SM1" = 0, "T{m1}SM1" = 0
            WHERE TRIM("CMPSM1") = :cmp {brn_sm1} AND "YARSM1" = :yar
        """),
        params,
    )
    db.execute(
        text(f"""
            DELETE FROM iszdta."BIKSM1"
            WHERE TRIM("CMPSM1") = :cmp {brn_sm1} AND "YARSM1" = :yar
              AND (COALESCE("S01SM1",0)+COALESCE("S02SM1",0)+COALESCE("S03SM1",0)+COALESCE("S04SM1",0)
                  +COALESCE("S05SM1",0)+COALESCE("S06SM1",0)+COALESCE("S07SM1",0)+COALESCE("S08SM1",0)
                  +COALESCE("S09SM1",0)+COALESCE("S10SM1",0)+COALESCE("S11SM1",0)+COALESCE("S12SM1",0)
                  +COALESCE("T01SM1",0)+COALESCE("T02SM1",0)+COALESCE("T03SM1",0)+COALESCE("T04SM1",0)
                  +COALESCE("T05SM1",0)+COALESCE("T06SM1",0)+COALESCE("T07SM1",0)+COALESCE("T08SM1",0)
                  +COALESCE("T09SM1",0)+COALESCE("T10SM1",0)+COALESCE("T11SM1",0)+COALESCE("T12SM1",0)) = 0
        """),
        params,
    )
    db.execute(
        text(f'DELETE FROM iszdta."BIKSM2" WHERE TRIM("CMPSM2") = :cmp {brn_sm2} AND "PDTSM2" BETWEEN :min_dt AND :max_dt'),
        params,
    )
    db.execute(
        text(f'DELETE FROM iszdta."BIKSM3" WHERE TRIM("CMPSM3") = :cmp {brn_sm3} AND "IDTSM3" BETWEEN :min_dt AND :max_dt'),
        params,
    )
    sw_params: Dict[str, Any] = {"cmp": cmp_code, "yar": yy, "m": mm}
    if brn_st3:
        sw_params["brn"] = brn_code
    for sw_idx in (1, 2, 3):
        brn_sw = f'AND TRIM("BRNSW{sw_idx}") = :brn' if brn_st3 else ""
        db.execute(
            text(f'DELETE FROM iszdta."BIKSW{sw_idx}" WHERE TRIM("CMPSW{sw_idx}") = :cmp {brn_sw} AND "YARSW{sw_idx}" = :yar AND "CYMSW{sw_idx}" = :m'),
            sw_params,
        )
    db.commit()

    # ถ้าระบุคืนค่าเฉพาะบางรายการ ให้ re-post รายการที่เหลืออยู่กลับเข้า BIKSM1/2/3/SW1-3 อัตโนมัติ
    if keep_keys:
        execute_arp110_batch(
            db,
            company_code=cmp_code,
            branch_code=brn_code,
            month=month_fmt,
            selected_keys=keep_keys,
        )

    final_reset_cnt = int(reset_count_target) if reset_count_target is not None else int(r_st3)
    return {
        "success": True,
        "month": month_fmt,
        "reset_records": final_reset_cnt,
        "message": f"คืนค่ากลับไปรอประมวลผลเดือน {month_fmt} จำนวน {final_reset_cnt} รายการเรียบร้อยแล้ว",
    }
