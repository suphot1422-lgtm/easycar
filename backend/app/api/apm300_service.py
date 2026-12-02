"""
APM300C Service: เปลี่ยนสถานะใบแจ้งหนี้เป็นใบกำกับภาษี (Online Update Delivery No.)
100% faithful to AS/400 ISZLIB/PURSRC(APM300 / APM300S / APM300C) on PostgreSQL iszdta.
Tables: BIKPV1, BIKNB1, GSKGT1, GSKGMM, BIKCDE, BIKVM1.
"""
from datetime import date, datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session


class Apm300ValidationError(Exception):
    """Validation error carrying target UI field name and clean Thai message."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message


def _round2(val: Any) -> float:
    return round(float(val or 0.0) + 1e-12, 2) if float(val or 0.0) >= 0 else round(float(val or 0.0) - 1e-12, 2)


def _today_parts() -> Tuple[int, int, int, int, str]:
    now = datetime.now()
    yy = now.year % 100
    mm = now.month
    dd = now.day
    ymd = yy * 10000 + mm * 100 + dd
    dmy = f"{dd:02d}/{mm:02d}/{yy:02d}"
    return yy, mm, dd, ymd, dmy


def _parse_dmy(dmy_str: Optional[str]) -> Optional[Tuple[int, int, int, int]]:
    """Parse DD/MM/YY or DD/MM/YYYY or DDMMYY into (yy, mm, dd, yymmdd_int) with calendar check."""
    if not dmy_str:
        return None
    s = dmy_str.strip().replace("-", "/")
    dd = mm = yy = 0
    if "/" in s:
        parts = s.split("/")
        if len(parts) != 3:
            return None
        try:
            dd = int(parts[0])
            mm = int(parts[1])
            y_raw = int(parts[2])
        except ValueError:
            return None
        if y_raw > 2400:
            y_raw -= 543
        yy = y_raw % 100
    else:
        digits = "".join(c for c in s if c.isdigit())
        if len(digits) != 6:
            return None
        dd, mm, yy = int(digits[:2]), int(digits[2:4]), int(digits[4:6])

    if not (1 <= mm <= 12) or yy < 0 or yy > 40:
        return None
    try:
        date(2000 + yy, mm, dd)
    except ValueError:
        return None
    return yy, mm, dd, yy * 10000 + mm * 100 + dd


def _yymmdd_to_dmy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return "-"
    if n <= 0:
        return "-"
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _dmy6_to_yymmdd(val: Any) -> Tuple[int, str]:
    """Convert numeric DDMMYY (e.g. VA1CDE=160626) to (yymmdd_int, 'DD/MM/YY')."""
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return 0, ""
    if n <= 0:
        return 0, ""
    s = str(n).zfill(6)
    dd, mm, yy = int(s[:2]), int(s[2:4]), int(s[4:6])
    return yy * 10000 + mm * 100 + dd, f"{dd:02d}/{mm:02d}/{yy:02d}"


def _split_av_account(va1_val: Any) -> Tuple[str, str, str, str, str, str]:
    """Split 6-digit BIKCDE VA1CDE (e.g. 541000 or 93000) into (agp, asg, atp, arn, raw6, formatted)."""
    raw6 = str(int(va1_val or 0)).zfill(6)[-6:]
    agp, asg, atp, arn = raw6[0], raw6[1], raw6[2:4], raw6[4:6]
    return agp, asg, atp, arn, raw6, f"{agp}-{asg}-{atp}-{arn}"


def _build_wnar(rdc: str, rv_no: Any, rno: str) -> str:
    """Exact AS/400 SBNAR narration format for GL linkage & F5 restore matching."""
    nar0 = "ใบส่งสินค้าเลขที่ ".ljust(18)[:18]
    rdc_clean = (rdc or "").strip()
    rno_clean = (rno or "").strip()
    if rdc_clean == "102":
        nar10 = "416"
        nar11 = rno_clean[:6].ljust(6)
    else:
        nar10 = rdc_clean.ljust(3)[:3]
        try:
            rv_int = int(rv_no or 0)
        except (TypeError, ValueError):
            rv_int = 0
        nar11 = str(rv_int).zfill(6)[:6]
    nar20 = rno_clean.ljust(15)[:15]
    return f"{nar0}{nar10}/{nar11}({nar20})"[:60]


def _make_row_key(yar: Any, cmp_c: Any, brn_c: Any, vno_c: Any, rno_c: Any, rsq: Any) -> str:
    return f"{int(yar or 0)}|{str(cmp_c or '').strip()}|{str(brn_c or '').strip()}|{str(vno_c or '').strip()}|{str(rno_c or '').strip()}|{int(rsq or 1)}"


def _parse_row_key(key: str) -> Optional[Tuple[int, str, str, str, str, int]]:
    parts = (key or "").split("|")
    if len(parts) != 6:
        return None
    try:
        return int(parts[0]), parts[1].strip(), parts[2].strip(), parts[3].strip(), parts[4].strip(), int(parts[5])
    except ValueError:
        return None


def _get_av_accounts(db: Session) -> Dict[str, Dict[str, str]]:
    rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS cno, TRIM(COALESCE("TNMCDE", '')) AS tnm, "VA1CDE" AS va1
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'AV'
              AND TRIM("CNOCDE") IN ('0', '1', '9', '91')
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
        """)
    ).mappings().all()
    out: Dict[str, Dict[str, str]] = {}
    for r in rows:
        agp, asg, atp, arn, raw6, fmt = _split_av_account(r["va1"])
        out[r["cno"]] = {
            "code": r["cno"],
            "name": r["tnm"],
            "raw": raw6,
            "formatted": fmt,
            "agp": agp,
            "asg": asg,
            "atp": atp,
            "arn": arn,
        }
    return out


def _get_lock_date(db: Session) -> Tuple[int, str]:
    row = db.execute(
        text("""
            SELECT "VA1CDE" AS va1
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'DA'
              AND TRIM("CNOCDE") = '601'
            LIMIT 1
        """)
    ).mappings().first()
    if not row or not row["va1"]:
        return 0, ""
    return _dmy6_to_yymmdd(row["va1"])


def get_apm300_meta(db: Session, company_code: str = "99") -> Dict[str, Any]:
    cmp_val = (company_code or "99").strip()
    companies = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'CM'
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE")
        """)
    ).mappings().all()

    branches = db.execute(
        text("""
            SELECT SUBSTR(TRIM("CNOCDE"), 3, 2) AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'BN'
              AND LEFT(TRIM("CNOCDE"), 2) = :cmp
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE")
        """),
        {"cmp": cmp_val},
    ).mappings().all()

    departments = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'DP'
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY TRIM("CNOCDE")
        """)
    ).mappings().all()
    lock_ymd, lock_dmy = _get_lock_date(db)
    yy, _, _, _, today_dmy = _today_parts()
    return {
        "success": True,
        "today_dmy": today_dmy,
        "current_year": yy,
        "lock_date_ymd": lock_ymd,
        "lock_date_dmy": lock_dmy,
        "companies": [dict(r) for r in companies],
        "branches": [dict(r) for r in branches] or [{"code": "00", "name": "สำนักงานใหญ่"}],
        "departments": [dict(r) for r in departments],
        "av_accounts": _get_av_accounts(db),
    }


def _lookup_vendor(db: Session, vendor_code: str) -> Optional[Dict[str, Any]]:
    vno = (vendor_code or "").strip()
    if not vno:
        return None
    row = db.execute(
        text("""
            SELECT TRIM("VNOVM1") AS vendor_code,
                   TRIM(COALESCE("TNMVM1", '')) AS vendor_name,
                   COALESCE("SDTVM1", 0) AS sdt
            FROM iszdta."BIKVM1"
            WHERE TRIM("VNOVM1") = :vno
            LIMIT 1
        """),
        {"vno": vno},
    ).mappings().first()
    if row and row["vendor_name"]:
        return {
            "vendor_code": row["vendor_code"],
            "vendor_name": row["vendor_name"],
            "branch_no": str(int(row["sdt"] or 0)).zfill(5),
        }
    pv_row = db.execute(
        text("""
            SELECT TRIM("VNOPV1") AS vendor_code,
                   MAX(TRIM(COALESCE("TNMPV1", ''))) AS vendor_name
            FROM iszdta."BIKPV1"
            WHERE TRIM("VNOPV1") = :vno
            GROUP BY TRIM("VNOPV1")
            LIMIT 1
        """),
        {"vno": vno},
    ).mappings().first()
    if pv_row:
        return {
            "vendor_code": pv_row["vendor_code"],
            "vendor_name": pv_row["vendor_name"] or f"เจ้าหนี้รหัส {vno}",
            "branch_no": "00000",
        }
    return None


def search_apm300_vendors(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    search: str = "",
    only_pending: bool = False,
    mode: str = "NEW",
    year: Optional[int] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "00").strip()
    m = (mode or "NEW").strip().upper()
    q = (search or "").strip()

    pv_cond = ['TRIM(p."CMPPV1") = :cmp', 'TRIM(p."RCDPV1") = \'600\'']
    params: Dict[str, Any] = {"cmp": cmp_val, "limit": limit}
    if brn_val and brn_val != "ALL":
        pv_cond.append('TRIM(p."BRNPV1") = :brn')
        params["brn"] = brn_val
    if m == "EDIT":
        pv_cond.append('TRIM(COALESCE(p."STSPV1", \'\')) = \'I\'')
        if year is not None and year > 0:
            pv_cond.append('p."YARPV1" = :yar')
            params["yar"] = int(year)
    else:
        pv_cond.append('COALESCE(NULLIF(TRIM(p."STSPV1"), \'\'), \'A\') != \'I\'')

    pv_where = " AND ".join(pv_cond)
    agg_cte = f"""
        WITH agg AS (
            SELECT TRIM(p."VNOPV1") AS vno,
                   COUNT(*) AS doc_count,
                   SUM(COALESCE(p."AT1PV1", 0) + COALESCE(p."AT2PV1", 0)) AS total_amount,
                   SUM(COALESCE(p."AC1PV1", 0) + COALESCE(p."AC2PV1", 0)) AS total_balance,
                   MAX(TRIM(COALESCE(p."TNMPV1", ''))) AS fallback_name
            FROM iszdta."BIKPV1" p
            WHERE {pv_where}
            GROUP BY TRIM(p."VNOPV1")
        )
    """
    search_clause = ""
    if q:
        params["q_like"] = f"%{q.lower()}%"
        search_clause = 'WHERE (LOWER(vendor_code) LIKE :q_like OR LOWER(vendor_name) LIKE :q_like)'

    if only_pending:
        sql = f"""
            {agg_cte}
            SELECT * FROM (
                SELECT agg.vno AS vendor_code,
                       COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(agg.fallback_name, ''), 'เจ้าหนี้รหัส ' || agg.vno) AS vendor_name,
                       COALESCE(v."SDTVM1", 0) AS sdt,
                       agg.doc_count AS pending_count,
                       agg.total_amount AS total_amount,
                       agg.total_balance AS total_balance
                FROM agg
                LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = agg.vno
            ) sub
            {search_clause}
            ORDER BY pending_count DESC, vendor_code ASC
            LIMIT :limit
        """
    else:
        sql = f"""
            {agg_cte}
            SELECT * FROM (
                SELECT TRIM(v."VNOVM1") AS vendor_code,
                       COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), NULLIF(agg.fallback_name, ''), 'เจ้าหนี้รหัส ' || TRIM(v."VNOVM1")) AS vendor_name,
                       COALESCE(v."SDTVM1", 0) AS sdt,
                       COALESCE(agg.doc_count, 0) AS pending_count,
                       COALESCE(agg.total_amount, 0) AS total_amount,
                       COALESCE(agg.total_balance, 0) AS total_balance
                FROM iszdta."BIKVM1" v
                LEFT JOIN agg ON agg.vno = TRIM(v."VNOVM1")
                WHERE COALESCE(NULLIF(TRIM(v."STSVM1"), ''), 'A') != 'I'
                UNION ALL
                SELECT agg.vno AS vendor_code,
                       COALESCE(NULLIF(agg.fallback_name, ''), 'เจ้าหนี้รหัส ' || agg.vno) AS vendor_name,
                       0 AS sdt,
                       agg.doc_count AS pending_count,
                       agg.total_amount AS total_amount,
                       agg.total_balance AS total_balance
                FROM agg
                WHERE NOT EXISTS (
                    SELECT 1 FROM iszdta."BIKVM1" v2
                    WHERE TRIM(v2."VNOVM1") = agg.vno
                      AND COALESCE(NULLIF(TRIM(v2."STSVM1"), ''), 'A') != 'I'
                )
            ) sub
            {search_clause}
            ORDER BY (pending_count > 0) DESC, pending_count DESC, vendor_code ASC
            LIMIT :limit
        """
    rows = db.execute(text(sql), params).mappings().all()
    items = [
        {
            "vendor_code": str(r["vendor_code"] or "").strip(),
            "vendor_name": str(r["vendor_name"] or "").strip(),
            "branch_no": str(int(r["sdt"] or 0)).zfill(5),
            "pending_count": int(r["pending_count"] or 0),
            "total_amount": _round2(r["total_amount"]),
            "total_balance": _round2(r["total_balance"]),
        }
        for r in rows
    ]
    return {"success": True, "items": items, "total": len(items)}


def get_apm300_deliveries(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    vendor_code: str = "",
    mode: str = "NEW",
    year: Optional[int] = None,
) -> Dict[str, Any]:
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "00").strip()
    vno_val = (vendor_code or "").strip()
    m = (mode or "NEW").strip().upper()
    yy_now, _, _, _, _ = _today_parts()
    yr = int(year) if year is not None and year > 0 else yy_now

    if not vno_val:
        summaries = search_apm300_vendors(
            db, company_code=cmp_val, branch_code=brn_val, only_pending=True, mode=m, year=yr, limit=300
        )
        return {"success": True, "mode": m, "year": yr, "vendor": None, "items": [], "vendor_summaries": summaries["items"]}

    vendor_info = _lookup_vendor(db, vno_val)
    if not vendor_info:
        raise Apm300ValidationError("vendor_code", f"ไม่พบรหัสผู้จำหน่าย / เจ้าหนี้ {vno_val} ในระบบ")

    cond = [
        'TRIM(p."CMPPV1") = :cmp',
        'TRIM(p."VNOPV1") = :vno',
        'TRIM(p."RCDPV1") = \'600\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "vno": vno_val}
    if brn_val and brn_val != "ALL":
        cond.append('TRIM(p."BRNPV1") = :brn')
        params["brn"] = brn_val
    if m == "EDIT":
        cond.append('TRIM(COALESCE(p."STSPV1", \'\')) = \'I\'')
        cond.append('p."YARPV1" = :yar')
        params["yar"] = yr
    else:
        cond.append('COALESCE(NULLIF(TRIM(p."STSPV1"), \'\'), \'A\') != \'I\'')

    rows = db.execute(
        text(f"""
            SELECT p."YARPV1" AS yar, TRIM(p."CMPPV1") AS cmp, TRIM(p."BRNPV1") AS brn,
                   TRIM(COALESCE(p."DEPPV1", '00')) AS dep, TRIM(p."RCDPV1") AS rcd,
                   TRIM(p."RNOPV1") AS rno, COALESCE(p."RSQPV1", 1) AS rsq,
                   p."RDVPV1" AS rdv, p."DDTPV1" AS ddt,
                   TRIM(COALESCE(p."RDCPV1", '')) AS rdc, COALESCE(p."RDNPV1", 0) AS rdn,
                   COALESCE(p."AT1PV1", 0) AS at1, COALESCE(p."AT2PV1", 0) AS at2,
                   COALESCE(p."AC1PV1", 0) AS ac1, COALESCE(p."AC2PV1", 0) AS ac2,
                   COALESCE(p."VAMPV1", 0) AS vam, TRIM(COALESCE(p."STSPV1", 'A')) AS sts
            FROM iszdta."BIKPV1" p
            WHERE {' AND '.join(cond)}
            ORDER BY p."RDVPV1" ASC, TRIM(p."RNOPV1") ASC
        """),
        params,
    ).mappings().all()

    linked_map: Dict[str, Tuple[str, int]] = {}
    if m == "EDIT" and rows:
        gl_links = db.execute(
            text("""
                SELECT TRIM(COALESCE("NARGMM", '')) AS nar,
                       TRIM(COALESCE("RNOGMM", '')) AS inv_no,
                       COALESCE("DNOGMM", 0) AS doc_no
                FROM iszdta."GSKGMM"
                WHERE TRIM("CMPGMM") = :cmp
                  AND TRIM("RVCGMM") = :vno
                  AND TRIM("DCDGMM") = '408'
                  AND TRIM(COALESCE("STSGMM", 'A')) != 'I'
            """),
            {"cmp": cmp_val, "vno": vno_val},
        ).mappings().all()
        for gl in gl_links:
            if gl["nar"]:
                linked_map[gl["nar"]] = (gl["inv_no"], int(gl["doc_no"] or 0))
    items = []
    for r in rows:
        amt = _round2(float(r["at1"]) + float(r["at2"]))
        bal = amt if m == "EDIT" else _round2(float(r["ac1"]) + float(r["ac2"]))
        vat = _round2(r["vam"]) if amt == bal else _round2(bal * 0.07)
        rno = r["rno"]
        rdc = r["rdc"]
        rdn = int(r["rdn"] or 0)
        linked_inv = ""
        linked_doc = 0
        if m == "EDIT":
            wnar_key = _build_wnar(rdc, rdn, rno).strip()
            if wnar_key in linked_map:
                linked_inv, linked_doc = linked_map[wnar_key]
            else:
                for nk, (iv, dc) in linked_map.items():
                    if f"({rno}" in nk:
                        linked_inv, linked_doc = iv, dc
                        break

        items.append(
            {
                "row_key": _make_row_key(r["yar"], r["cmp"], r["brn"], vno_val, rno, r["rsq"]),
                "year": int(r["yar"] or 0),
                "company_code": r["cmp"],
                "branch_code": r["brn"],
                "department_code": r["dep"] or "00",
                "record_code": r["rcd"],
                "delivery_no": rno,
                "seq": int(r["rsq"] or 1),
                "delivery_date": _yymmdd_to_dmy(r["rdv"]),
                "delivery_date_ymd": int(r["rdv"] or 0),
                "due_date": _yymmdd_to_dmy(r["ddt"]),
                "amount": amt,
                "balance_amount": bal,
                "vat_amount": vat,
                "ref_doc_code": rdc,
                "ref_voucher_no": rdn,
                "status": r["sts"],
                "linked_invoice_no": linked_inv,
                "linked_doc_no": linked_doc,
            }
        )

    return {"success": True, "mode": m, "year": yr, "vendor": vendor_info, "items": items, "vendor_summaries": []}


def _load_selected_pv1_rows(
    db: Session,
    company_code: str,
    branch_code: str,
    vendor_code: str,
    selected_keys: List[str],
    expect_inactive: bool = False,
) -> List[Dict[str, Any]]:
    if not selected_keys:
        raise Apm300ValidationError("selected_keys", "กรุณาเลือกรายการใบส่งของอย่างน้อย 1 รายการ")

    loaded: List[Dict[str, Any]] = []
    seen = set()
    for key in selected_keys:
        if key in seen:
            continue
        seen.add(key)
        parsed = _parse_row_key(key)
        if not parsed:
            raise Apm300ValidationError("selected_keys", "รูปแบบคีย์รายการใบส่งของไม่ถูกต้อง")
        yar, cmp_k, brn_k, vno_k, rno_k, rsq_k = parsed
        if cmp_k != company_code or vno_k != vendor_code:
            raise Apm300ValidationError("selected_keys", "ข้อมูลบริษัทหรือรหัสผู้จำหน่ายของรายการที่เลือกไม่ตรงกัน")

        row = db.execute(
            text("""
                SELECT "YARPV1" AS yar, TRIM("CMPPV1") AS cmp, TRIM("BRNPV1") AS brn,
                       TRIM(COALESCE("DEPPV1", '00')) AS dep, TRIM("RCDPV1") AS rcd,
                       TRIM("RNOPV1") AS rno, COALESCE("RSQPV1", 1) AS rsq,
                       "RDVPV1" AS rdv, "DDTPV1" AS ddt,
                       TRIM(COALESCE("RDCPV1", '')) AS rdc, COALESCE("RDNPV1", 0) AS rdn,
                       COALESCE("AT1PV1", 0) AS at1, COALESCE("AT2PV1", 0) AS at2,
                       COALESCE("AC1PV1", 0) AS ac1, COALESCE("AC2PV1", 0) AS ac2,
                       COALESCE("VAMPV1", 0) AS vam, TRIM(COALESCE("STSPV1", 'A')) AS sts
                FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yar
                  AND TRIM("CMPPV1") = :cmp
                  AND TRIM("BRNPV1") = :brn
                  AND TRIM("VNOPV1") = :vno
                  AND TRIM("RCDPV1") = '600'
                  AND TRIM("RNOPV1") = :rno
                  AND COALESCE("RSQPV1", 1) = :rsq
                LIMIT 1
            """),
            {"yar": yar, "cmp": cmp_k, "brn": brn_k, "vno": vno_k, "rno": rno_k, "rsq": rsq_k},
        ).mappings().first()
        if not row:
            raise Apm300ValidationError("selected_keys", f"ไม่พบใบส่งของเลขที่ {rno_k} ในระบบ")
        is_inactive = (row["sts"] or "").strip() == "I"
        if expect_inactive and not is_inactive:
            raise Apm300ValidationError("selected_keys", f"ใบส่งของเลขที่ {rno_k} ยังไม่ได้ถูกเปลี่ยนเป็นใบกำกับภาษี")
        if not expect_inactive and is_inactive:
            raise Apm300ValidationError("selected_keys", f"ใบส่งของเลขที่ {rno_k} ถูกเปลี่ยนเป็นใบกำกับภาษีไปแล้ว")

        amt = _round2(float(row["at1"]) + float(row["at2"]))
        bal = amt if expect_inactive else _round2(float(row["ac1"]) + float(row["ac2"]))
        vat = _round2(row["vam"]) if amt == bal else _round2(bal * 0.07)
        loaded.append(
            {
                "row_key": key,
                "year": int(row["yar"] or 0),
                "company_code": row["cmp"],
                "branch_code": row["brn"],
                "department_code": row["dep"] or "00",
                "delivery_no": row["rno"],
                "seq": int(row["rsq"] or 1),
                "delivery_date": _yymmdd_to_dmy(row["rdv"]),
                "ref_doc_code": row["rdc"],
                "ref_voucher_no": int(row["rdn"] or 0),
                "amount": amt,
                "balance_amount": bal,
                "vat_amount": vat,
            }
        )
    return loaded


def _validate_process_date(db: Session, process_date: str) -> Tuple[int, int, int, int]:
    if not (process_date or "").strip():
        raise Apm300ValidationError("process_date", "กรุณาระบุวันที่ประมวลผล")
    parsed = _parse_dmy(process_date)
    if not parsed:
        raise Apm300ValidationError("process_date", "วันที่ประมวลผลไม่ถูกต้อง กรุณาระบุรูปแบบ วัน/เดือน/ปี (เช่น 02/12/26)")
    proc_yy, proc_mm, proc_dd, proc_ymd = parsed
    _, _, _, today_ymd, today_dmy = _today_parts()
    if proc_ymd > today_ymd:
        raise Apm300ValidationError("process_date", f"วันที่ประมวลผล ({process_date}) ต้องไม่เกินวันปัจจุบัน ({today_dmy})")
    lock_ymd, lock_dmy = _get_lock_date(db)
    if lock_ymd > 0 and proc_ymd < lock_ymd:
        raise Apm300ValidationError("process_date", f"วันที่ประมวลผลต้องไม่ต่ำกว่าวันที่ปิดงวดระบบภาษี ({lock_dmy})")
    return proc_yy, proc_mm, proc_dd, proc_ymd


def _build_gl_entries(
    av_accounts: Dict[str, Dict[str, str]],
    amt_vat: float,
    vat_act: float,
    wnar: str,
) -> Tuple[List[Dict[str, Any]], float]:
    wdif = _round2(amt_vat - vat_act)
    av1 = av_accounts.get("1")
    av0 = av_accounts.get("0")
    av9 = av_accounts.get("9")
    av91 = av_accounts.get("91")
    if not av1 or not av0:
        raise Apm300ValidationError("actual_vat", "ไม่พบผังบัญชีภาษีซื้อในตารางรหัสระบบ (กลุ่ม AV รหัส 0 และ 1)")

    entries: List[Dict[str, Any]] = [
        {
            "seq": 1,
            "dcr": "D",
            "side_label": "เดบิต",
            "account_code": av1["formatted"],
            "account_name": av1["name"],
            "agp": av1["agp"],
            "asg": av1["asg"],
            "atp": av1["atp"],
            "arn": av1["arn"],
            "amount": _round2(vat_act),
            "debit": _round2(vat_act),
            "credit": 0.0,
            "narration": wnar,
        },
        {
            "seq": 2,
            "dcr": "C",
            "side_label": "เครดิต",
            "account_code": av0["formatted"],
            "account_name": av0["name"],
            "agp": av0["agp"],
            "asg": av0["asg"],
            "atp": av0["atp"],
            "arn": av0["arn"],
            "amount": _round2(amt_vat),
            "debit": 0.0,
            "credit": _round2(amt_vat),
            "narration": wnar,
        },
    ]

    if wdif > 0:
        if not av9:
            raise Apm300ValidationError("actual_vat", "ไม่พบผังบัญชีผลต่างภาษีซื้อขาดทุน (กลุ่ม AV รหัส 9)")
        entries.append(
            {
                "seq": 3,
                "dcr": "D",
                "side_label": "เดบิต",
                "account_code": av9["formatted"],
                "account_name": av9["name"],
                "agp": av9["agp"],
                "asg": av9["asg"],
                "atp": av9["atp"],
                "arn": av9["arn"],
                "amount": _round2(wdif),
                "debit": _round2(wdif),
                "credit": 0.0,
                "narration": wnar,
            }
        )
        # UPDRUN sorts by (DCR, AGP, ASG, ATP, ARN) when WDIF > 0
        entries.sort(key=lambda e: (e["dcr"], e["agp"], e["asg"], e["atp"], e["arn"]))
        for idx, item in enumerate(entries, start=1):
            item["seq"] = idx
    elif wdif < 0:
        if not av91:
            raise Apm300ValidationError("actual_vat", "ไม่พบผังบัญชีผลต่างภาษีซื้อกำไร (กลุ่ม AV รหัส 91)")
        diff_abs = _round2(abs(wdif))
        entries.append(
            {
                "seq": 3,
                "dcr": "C",
                "side_label": "เครดิต",
                "account_code": av91["formatted"],
                "account_name": av91["name"],
                "agp": av91["agp"],
                "asg": av91["asg"],
                "atp": av91["atp"],
                "arn": av91["arn"],
                "amount": diff_abs,
                "debit": 0.0,
                "credit": diff_abs,
                "narration": wnar,
            }
        )
    return entries, wdif


def _peek_or_lock_doc_no(db: Session, proc_yy: int, proc_mm: int, cmp_val: str, brn_val: str, lock: bool) -> Tuple[int, str]:
    col_name = f"N{proc_mm:02d}NB1"
    for_upd = " FOR UPDATE" if lock else ""
    row = db.execute(
        text(f"""
            SELECT "{col_name}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yar
              AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '408'
            LIMIT 1{for_upd}
        """),
        {"yar": proc_yy, "cmp": cmp_val, "brn": brn_val},
    ).mappings().first()
    if not row:
        raise Apm300ValidationError(
            "post_branch_code",
            f"ไม่พบตารางคุมเลขที่เอกสารประเภท 408 สำหรับบริษัท {cmp_val} สาขา {brn_val} ปี {proc_yy:02d}",
        )
    cur_no = int(row["cur_no"] or (proc_mm * 10000))
    return cur_no + 1, col_name


def validate_and_preview_apm300(db: Session, payload: Dict[str, Any], lock_nb1: bool = False) -> Dict[str, Any]:
    cmp_val = (payload.get("company_code") or "99").strip()
    brn_val = (payload.get("branch_code") or "00").strip()
    vno_val = (payload.get("vendor_code") or "").strip()
    proc_date_str = (payload.get("process_date") or "").strip()
    inv_no = (payload.get("invoice_no") or "").strip()
    inv_date_str = (payload.get("invoice_date") or "").strip()
    selected_keys = payload.get("selected_keys") or []
    post_brn = (payload.get("post_branch_code") or brn_val or "00").strip()
    post_dep = (payload.get("post_department_code") or "").strip()
    to_vno = (payload.get("to_vendor_code") or vno_val).strip()

    proc_yy, proc_mm, proc_dd, proc_ymd = _validate_process_date(db, proc_date_str)

    # Validate company & branch in BIKCDE
    cm_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'CM\' AND TRIM("CNOCDE")=:cmp LIMIT 1'),
        {"cmp": cmp_val},
    ).first()
    if not cm_ok:
        raise Apm300ValidationError("company_code", f"ไม่พบรหัสบริษัท {cmp_val} ในระบบ")

    bn_key = f"{cmp_val}{post_brn}"
    bn_ok = db.execute(
        text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'BN\' AND TRIM("CNOCDE")=:bn LIMIT 1'),
        {"bn": bn_key},
    ).first()
    if not bn_ok:
        raise Apm300ValidationError("post_branch_code", f"ไม่พบรหัสสาขา {post_brn} ในระบบ")

    if not vno_val:
        raise Apm300ValidationError("vendor_code", "กรุณาระบุรหัสผู้จำหน่าย / เจ้าหนี้")

    selected_items = _load_selected_pv1_rows(db, cmp_val, brn_val, vno_val, selected_keys, expect_inactive=False)
    first_row = selected_items[0]
    if not post_dep:
        post_dep = first_row["department_code"] or "00"

    # Validate Invoice No. (not blank, <= 15, not duplicate 602 in BIKPV1)
    if not inv_no:
        raise Apm300ValidationError("invoice_no", "กรุณาระบุเลขที่ใบกำกับภาษี")
    if len(inv_no) > 15:
        raise Apm300ValidationError("invoice_no", "เลขที่ใบกำกับภาษีต้องไม่เกิน 15 ตัวอักษร")

    check_years = list({proc_yy, first_row["year"]})
    dup_row = db.execute(
        text("""
            SELECT TRIM("RNOPV1") AS rno, "RDNPV1" AS rdn
            FROM iszdta."BIKPV1"
            WHERE "YARPV1" = ANY(:yars)
              AND TRIM("CMPPV1") = :cmp
              AND TRIM("BRNPV1") = :brn
              AND TRIM("RCDPV1") = '602'
              AND TRIM("RNOPV1") = :inv
              AND TRIM("VNOPV1") = ANY(:vnos)
              AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
            LIMIT 1
        """),
        {"yars": check_years, "cmp": cmp_val, "brn": post_brn, "inv": inv_no, "vnos": list({vno_val, to_vno})},
    ).mappings().first()
    if dup_row:
        raise Apm300ValidationError("invoice_no", f"เลขที่ใบกำกับภาษี {inv_no} มีอยู่ในระบบแล้ว ไม่สามารถบันทึกซ้ำได้")

    # Validate Invoice Date
    if not inv_date_str:
        raise Apm300ValidationError("invoice_date", "กรุณาระบุวันที่ใบกำกับภาษี")
    inv_parsed = _parse_dmy(inv_date_str)
    if not inv_parsed:
        raise Apm300ValidationError("invoice_date", "วันที่ใบกำกับภาษีไม่ถูกต้อง")
    _, _, _, inv_ymd = inv_parsed
    _, _, _, today_ymd, today_dmy = _today_parts()
    if inv_ymd > today_ymd:
        raise Apm300ValidationError("invoice_date", f"วันที่ใบกำกับภาษี ({inv_date_str}) ต้องไม่เกินวันปัจจุบัน ({today_dmy})")

    # Validate Amounts
    amt = _round2(sum(r["balance_amount"] for r in selected_items))
    amtvat = _round2(sum(r["vat_amount"] for r in selected_items))
    if amt <= 0:
        raise Apm300ValidationError("selected_keys", "มูลค่าสินค้า/บริการต้องมากกว่า 0.00")

    raw_vatact = payload.get("actual_vat")
    vatact = amtvat if raw_vatact is None else _round2(raw_vatact)
    if vatact < 0:
        raise Apm300ValidationError("actual_vat", "ภาษีจ่ายจริงต้องไม่ติดลบ")
    tamt = _round2(amt + amtvat)

    # Validate To Vendor
    to_vendor_info = _lookup_vendor(db, to_vno)
    if not to_vendor_info:
        raise Apm300ValidationError("to_vendor_code", f"ไม่พบรหัสเจ้าหนี้ออกใบกำกับ {to_vno} ในระบบ")

    next_doc_no, nb1_col = _peek_or_lock_doc_no(db, proc_yy, proc_mm, cmp_val, post_brn, lock=lock_nb1)
    wnar = _build_wnar(first_row["ref_doc_code"], first_row["ref_voucher_no"], first_row["delivery_no"])
    av_accounts = _get_av_accounts(db)
    gl_preview, wdif = _build_gl_entries(av_accounts, amtvat, vatact, wnar)
    new_base_amt = _round2(amt + wdif)

    return {
        "success": True,
        "proc_yy": proc_yy,
        "proc_mm": proc_mm,
        "proc_ymd": proc_ymd,
        "inv_ymd": inv_ymd,
        "nb1_col": nb1_col,
        "company_code": cmp_val,
        "branch_code": brn_val,
        "post_branch_code": post_brn,
        "post_department_code": post_dep,
        "vendor_code": vno_val,
        "to_vendor": to_vendor_info,
        "invoice_no": inv_no,
        "invoice_date": inv_date_str,
        "process_date": proc_date_str,
        "next_doc_no": next_doc_no,
        "amount": amt,
        "vat_amount": amtvat,
        "actual_vat": vatact,
        "vat_diff": wdif,
        "total_amount": tamt,
        "new_pv1_base_amount": new_base_amt,
        "narration": wnar,
        "av_accounts": av_accounts,
        "gl_preview": gl_preview,
        "selected_items": selected_items,
    }


def commit_apm300_convert(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    try:
        prev = validate_and_preview_apm300(db, payload, lock_nb1=True)
        proc_yy = prev["proc_yy"]
        proc_ymd = prev["proc_ymd"]
        inv_ymd = prev["inv_ymd"]
        proc_mm = prev["proc_mm"]
        nb1_col = prev["nb1_col"]
        cmp_val = prev["company_code"]
        post_brn = prev["post_branch_code"]
        post_dep = prev["post_department_code"]
        vno_val = prev["vendor_code"]
        to_v = prev["to_vendor"]
        to_vno = to_v["vendor_code"]
        to_vname = to_v["vendor_name"][:50]
        inv_no = prev["invoice_no"]
        doc_no = prev["next_doc_no"]
        new_base_amt = prev["new_pv1_base_amount"]
        vat_act = prev["actual_vat"]
        wnar = prev["narration"]
        av0 = prev["av_accounts"]["0"]
        gl_entries = prev["gl_preview"]
        selected_items = prev["selected_items"]

        # 1. Update BIKNB1 monthly running number for DCD='408'
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{nb1_col}" = :doc_no
                WHERE "YARNB1" = :yar
                  AND TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = '408'
            """),
            {"doc_no": doc_no, "yar": proc_yy, "cmp": cmp_val, "brn": post_brn},
        )

        # 2. UPDPV1 (SDEL): Mark selected '600' delivery notes inactive ('I')
        for item in selected_items:
            db.execute(
                text("""
                    UPDATE iszdta."BIKPV1"
                    SET "STSPV1" = 'I'
                    WHERE "YARPV1" = :yar
                      AND TRIM("CMPPV1") = :cmp
                      AND TRIM("BRNPV1") = :brn
                      AND TRIM("VNOPV1") = :vno
                      AND TRIM("RCDPV1") = '600'
                      AND TRIM("RNOPV1") = :rno
                      AND COALESCE("RSQPV1", 1) = :rsq
                """),
                {
                    "yar": item["year"],
                    "cmp": item["company_code"],
                    "brn": item["branch_code"],
                    "vno": vno_val,
                    "rno": item["delivery_no"],
                    "rsq": item["seq"],
                },
            )

        # 3. ADDPV1: Insert (or update) '602' Tax Invoice in BIKPV1
        db.execute(
            text("""
                DELETE FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yar AND TRIM("CMPPV1") = :cmp AND TRIM("BRNPV1") = :brn
                  AND TRIM("VNOPV1") = :vno AND TRIM("RCDPV1") = '602'
                  AND TRIM("RNOPV1") = :rno AND COALESCE("RSQPV1", 1) = 1
                  AND TRIM(COALESCE("STSPV1", '')) = 'I'
            """),
            {"yar": proc_yy, "cmp": cmp_val, "brn": post_brn, "vno": to_vno, "rno": inv_no},
        )
        db.execute(
            text("""
                INSERT INTO iszdta."BIKPV1" (
                    "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1", "RCDPV1", "RNOPV1", "RSQPV1",
                    "RDVPV1", "VNOPV1", "TNMPV1", "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1",
                    "ORTPV1", "SDTPV1", "CRTPV1", "TTPPV1", "RDCPV1", "RDNPV1", "RSEPV1",
                    "RDTPV1", "DDTPV1", "SHPPV1", "SBNPV1",
                    "AC1PV1", "AC2PV1", "AT1PV1", "AT2PV1",
                    "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1", "VDNPV1", "VUPPV1", "VTMPV1", "PRTPV1", "VPRPV1"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dep, '602', :rno, 1,
                    :rdv, :vno, :tnm, :agp, :asg, :atp, :arn,
                    'P', :sdt, 0, 'C', '408', :rdn, 1,
                    :rdt, :ddt, :shp, :sbn,
                    :ac1, 0, :at1, 0,
                    :vat_flag, '1', :vpc, :vam, 0, 'N', 0, 'N', 0
                )
            """),
            {
                "yar": proc_yy,
                "cmp": cmp_val,
                "brn": post_brn,
                "dep": post_dep,
                "rno": inv_no,
                "rdv": inv_ymd,
                "vno": to_vno,
                "tnm": to_vname,
                "agp": av0["agp"],
                "asg": av0["asg"],
                "atp": av0["atp"],
                "arn": av0["arn"],
                "sdt": inv_ymd,
                "rdn": doc_no,
                "rdt": proc_ymd,
                "ddt": proc_ymd,
                "shp": cmp_val,
                "sbn": post_brn,
                "ac1": new_base_amt,
                "at1": new_base_amt,
                "vat_flag": "N" if vat_act == 0 else "Y",
                "vpc": 0 if vat_act == 0 else 7,
                "vam": vat_act,
            },
        )

        # 4. UPDGT1 / UPDGMM / GT1DIF / GMMDIF / UPDRUN: Write GL entries
        now_dt = datetime.now()
        udt_ymd = (now_dt.year % 100) * 10000 + now_dt.month * 100 + now_dt.day
        tim_hms = int(now_dt.strftime("%H%M%S"))
        pfx = f"{post_brn}{post_dep}"

        for gl in gl_entries:
            gl_params = {
                "yar": proc_yy,
                "cmp": cmp_val,
                "brn": post_brn,
                "prd": proc_mm,
                "dno": doc_no,
                "seq": gl["seq"],
                "ddt": proc_ymd,
                "rdt": proc_ymd,
                "nar": wnar,
                "rvc": vno_val,
                "rno": inv_no,
                "pfx": pfx,
                "agp": gl["agp"],
                "asg": gl["asg"],
                "atp": gl["atp"],
                "arn": gl["arn"],
                "dcr": gl["dcr"],
                "amt": gl["amount"],
                "usr": "ADMIN",
                "udt": udt_ymd,
                "tim": tim_hms,
            }
            db.execute(
                text("""
                    INSERT INTO iszdta."GSKGT1" (
                        "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
                        "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
                        "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
                        "BNOGT1", "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :prd, '408', :dno, :seq,
                        0, :ddt, :nar, :rvc, '602', :rno, 1, :rdt,
                        :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                        0, 'Y', 'N', :usr, :udt, :tim
                    )
                """),
                gl_params,
            )
            db.execute(
                text("""
                    INSERT INTO iszdta."GSKGMM" (
                        "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
                        "BATGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
                        "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DDTGMM", "PFXGMM", "DCRGMM", "AMTGMM",
                        "BNOGMM", "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :prd, '408', :dno, :seq,
                        0, :nar, :rvc, '602', :rno, 1, :rdt,
                        :agp, :asg, :atp, :arn, :ddt, :pfx, :dcr, :amt,
                        0, 'Y', 'N', :usr, :udt, :tim
                    )
                """),
                gl_params,
            )

        db.commit()
        return {
            "success": True,
            "message": f"เปลี่ยนใบส่งของ {len(selected_items)} รายการเป็นใบกำกับภาษี {inv_no} (เลขที่เอกสาร {doc_no}) สำเร็จ",
            "document_no": doc_no,
            "invoice_no": inv_no,
            "converted_count": len(selected_items),
            "gl_lines": gl_entries,
        }
    except Apm300ValidationError:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise


def commit_apm300_restore(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    cmp_val = (payload.get("company_code") or "99").strip()
    brn_val = (payload.get("branch_code") or "00").strip()
    vno_val = (payload.get("vendor_code") or "").strip()
    selected_keys = payload.get("selected_keys") or []

    try:
        rows = _load_selected_pv1_rows(db, cmp_val, brn_val, vno_val, selected_keys, expect_inactive=True)
        cancelled_invoices = set()
        cancelled_gl_count = 0

        for item in rows:
            # 1. Restore '600' row in BIKPV1
            db.execute(
                text("""
                    UPDATE iszdta."BIKPV1"
                    SET "STSPV1" = 'A',
                        "AC1PV1" = "AT1PV1",
                        "AC2PV1" = "AT2PV1"
                    WHERE "YARPV1" = :yar
                      AND TRIM("CMPPV1") = :cmp
                      AND TRIM("BRNPV1") = :brn
                      AND TRIM("VNOPV1") = :vno
                      AND TRIM("RCDPV1") = '600'
                      AND TRIM("RNOPV1") = :rno
                      AND COALESCE("RSQPV1", 1) = :rsq
                """),
                {
                    "yar": item["year"],
                    "cmp": item["company_code"],
                    "brn": item["branch_code"],
                    "vno": vno_val,
                    "rno": item["delivery_no"],
                    "rsq": item["seq"],
                },
            )

            # 2. DELGT1 & DELGMM: Match active GL lines by CMP + BRN + RVC + NAR
            wnar = _build_wnar(item["ref_doc_code"], item["ref_voucher_no"], item["delivery_no"]).strip()
            nar_pattern = f"%({item['delivery_no']}%"

            gmm_matches = db.execute(
                text("""
                    SELECT DISTINCT "YARGMM" AS yar, TRIM("CMPGMM") AS cmp, TRIM("BRNGMM") AS brn,
                           "DNOGMM" AS dno, TRIM(COALESCE("RNOGMM", '')) AS inv_no
                    FROM iszdta."GSKGMM"
                    WHERE TRIM("CMPGMM") = :cmp
                      AND TRIM("BRNGMM") = :brn
                      AND TRIM("RVCGMM") = :vno
                      AND TRIM("DCDGMM") = '408'
                      AND TRIM(COALESCE("STSGMM", 'A')) != 'I'
                      AND (TRIM("NARGMM") = :wnar OR TRIM("NARGMM") LIKE :pat)
                """),
                {"cmp": item["company_code"], "brn": item["branch_code"], "vno": vno_val, "wnar": wnar, "pat": nar_pattern},
            ).mappings().all()

            gt1_res = db.execute(
                text("""
                    UPDATE iszdta."GSKGT1"
                    SET "STSGT1" = 'I'
                    WHERE TRIM("CMPGT1") = :cmp
                      AND TRIM("BRNGT1") = :brn
                      AND TRIM("RVCGT1") = :vno
                      AND TRIM("DCDGT1") = '408'
                      AND TRIM(COALESCE("STSGT1", 'A')) != 'I'
                      AND (TRIM("NARGT1") = :wnar OR TRIM("NARGT1") LIKE :pat)
                """),
                {"cmp": item["company_code"], "brn": item["branch_code"], "vno": vno_val, "wnar": wnar, "pat": nar_pattern},
            )
            gmm_res = db.execute(
                text("""
                    UPDATE iszdta."GSKGMM"
                    SET "STSGMM" = 'I'
                    WHERE TRIM("CMPGMM") = :cmp
                      AND TRIM("BRNGMM") = :brn
                      AND TRIM("RVCGMM") = :vno
                      AND TRIM("DCDGMM") = '408'
                      AND TRIM(COALESCE("STSGMM", 'A')) != 'I'
                      AND (TRIM("NARGMM") = :wnar OR TRIM("NARGMM") LIKE :pat)
                """),
                {"cmp": item["company_code"], "brn": item["branch_code"], "vno": vno_val, "wnar": wnar, "pat": nar_pattern},
            )
            cancelled_gl_count += int(gt1_res.rowcount or 0) + int(gmm_res.rowcount or 0)

            # 3. DELPV1: Cancel linked '602' Tax Invoice in BIKPV1
            for gm in gmm_matches:
                inv_no = gm["inv_no"]
                doc_no = int(gm["dno"] or 0)
                if inv_no:
                    db.execute(
                        text("""
                            UPDATE iszdta."BIKPV1"
                            SET "STSPV1" = 'I'
                            WHERE TRIM("CMPPV1") = :cmp
                              AND TRIM("BRNPV1") = :brn
                              AND TRIM("RCDPV1") = '602'
                              AND TRIM("RNOPV1") = :inv_no
                              AND TRIM(COALESCE("RDCPV1", '')) = '408'
                              AND "RDNPV1" = :doc_no
                              AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
                        """),
                        {"cmp": gm["cmp"], "brn": gm["brn"], "inv_no": inv_no, "doc_no": doc_no},
                    )
                    cancelled_invoices.add(inv_no)

        db.commit()
        return {
            "success": True,
            "message": f"คืนสถานะใบแจ้งหนี้ {len(rows)} รายการกลับสู่สถานะรอเปลี่ยนเป็นใบกำกับภาษีสำเร็จ",
            "restored_count": len(rows),
            "cancelled_invoices": sorted(cancelled_invoices),
            "cancelled_gl_count": cancelled_gl_count,
        }
    except Apm300ValidationError:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
