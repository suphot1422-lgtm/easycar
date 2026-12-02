"""
APM330C Service: แก้ไขรายละเอียดใบกำกับภาษีซื้อ (Online Update Vendor Code & Tax Invoice No.)
100% faithful to AS/400 ISZLIB/PURSRC(APM330 / APM330S / APM330C) on PostgreSQL iszdta.
Tables: BIKPV1, BIKVM1, BIKVM3, BIKCDE.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session

ALLOWED_RCDS = ("602", "251", "253")


class Apm330ValidationError(Exception):
    """Validation error carrying target UI field name and Thai message."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message


def _round2(val: Any) -> float:
    num = float(val or 0.0)
    return round(num + 1e-12, 2) if num >= 0 else round(num - 1e-12, 2)


def _parse_mmyy(month_str: Optional[str]) -> Tuple[int, int, int, int, str]:
    """Parse MM/YY or MMYY (AS/400 RTN002 MSG# 0099) into (mm, yy, min_rdv, max_rdv, norm_str)."""
    raw = (month_str or "").strip().replace("-", "/")
    mm = yy = 0
    if "/" in raw:
        parts = [p.strip() for p in raw.split("/")]
        if len(parts) != 2 or not parts[0].isdigit() or not parts[1].isdigit():
            raise Apm330ValidationError("month", "รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        mm = int(parts[0])
        y_raw = int(parts[1])
        if y_raw > 2400:
            y_raw -= 543
        yy = y_raw % 100
    else:
        digits = "".join(c for c in raw if c.isdigit())
        if len(digits) != 4:
            raise Apm330ValidationError("month", "รูปแบบเดือนภาษีไม่ถูกต้อง กรุณาระบุเดือน 01–12 ในรูปแบบ MM/YY")
        mm = int(digits[:2])
        yy = int(digits[2:4])

    if not (1 <= mm <= 12) or not (0 <= yy <= 99):
        raise Apm330ValidationError("month", "เดือนภาษีต้องอยู่ระหว่าง 01 ถึง 12 (รูปแบบ MM/YY)")

    min_rdv = yy * 10000 + mm * 100 + 1
    max_rdv = yy * 10000 + mm * 100 + 31
    return mm, yy, min_rdv, max_rdv, f"{mm:02d}/{yy:02d}"


def _yymmdd_to_dmy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return "-"
    if n <= 0:
        return "-"
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _yymm_to_mmyy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(4)
    return f"{s[2:4]}/{s[0:2]}"


def _make_row_key(
    yar: Any,
    cmp_c: Any,
    brn_c: Any,
    rdv: Any,
    rcd: Any,
    vno: Any,
    rno: Any,
    rsq: Any,
) -> str:
    return (
        f"{int(yar or 0)}|"
        f"{str(cmp_c or '').strip()}|"
        f"{str(brn_c or '').strip()}|"
        f"{int(rdv or 0)}|"
        f"{str(rcd or '').strip()}|"
        f"{str(vno or '').strip()}|"
        f"{str(rno or '').strip()}|"
        f"{int(rsq or 1)}"
    )


def _validate_company_branch(db: Session, cmp_code: str, brn_code: str) -> Tuple[str, str]:
    """AS/400 RTN001 (MSG# 0017, 0283): Validate company (CM) and branch (BN) in BIKCDE."""
    cmp_clean = (cmp_code or "").strip()
    brn_clean = (brn_code or "").strip()
    if not cmp_clean:
        raise Apm330ValidationError("company_code", "กรุณาระบุรหัสบริษัท")

    cmp_row = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'CM'
              AND TRIM("CNOCDE") = :cmp
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            LIMIT 1
        """),
        {"cmp": cmp_clean},
    ).mappings().first()
    if not cmp_row:
        raise Apm330ValidationError("company_code", "ไม่พบรหัสบริษัทนี้ในระบบ")

    if not brn_clean:
        raise Apm330ValidationError("branch_code", "กรุณาระบุรหัสสาขา")

    bn_key = f"{cmp_clean}{brn_clean}"
    brn_row = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'BN'
              AND TRIM("CNOCDE") = :bn_key
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            LIMIT 1
        """),
        {"bn_key": bn_key},
    ).mappings().first()
    if not brn_row:
        raise Apm330ValidationError("branch_code", "ไม่พบรหัสสาขานี้ภายใต้บริษัทที่เลือก")

    return cmp_clean, brn_clean


def get_apm330_meta(
    db: Session,
    company_code: str = "99",
    branch_code: Optional[str] = None,
) -> Dict[str, Any]:
    """Load companies, branches, and available months with data in BIKPV1."""
    cmp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'CM'
              AND TRIM(COALESCE("CNOCDE", '')) != ''
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY
              (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]' THEN 2 ELSE 1 END),
              (CASE WHEN TRIM("CNOCDE") ~ '^[0-9]+$' THEN LPAD(TRIM("CNOCDE"), 10, '0') ELSE TRIM("CNOCDE") END) ASC
        """)
    ).mappings().all()
    companies = [{"code": r["code"], "name": r["name"]} for r in cmp_rows]

    cmp_clean = (company_code or "99").strip()
    if companies and not any(c["code"] == cmp_clean for c in companies):
        cmp_clean = companies[0]["code"]

    brn_rows = db.execute(
        text("""
            SELECT
                SUBSTRING(TRIM("CNOCDE") FROM 3 FOR 2) AS code,
                TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("FMTCDE") = '1'
              AND TRIM("CIDCDE") = 'BN'
              AND LEFT(TRIM("CNOCDE"), 2) = :cmp
              AND LENGTH(TRIM("CNOCDE")) >= 4
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY
              (CASE WHEN SUBSTRING(TRIM("CNOCDE") FROM 3 FOR 2) ~ '^[0-9]' THEN 2 ELSE 1 END),
              SUBSTRING(TRIM("CNOCDE") FROM 3 FOR 2) ASC
        """),
        {"cmp": cmp_clean},
    ).mappings().all()
    branches = [{"code": r["code"], "name": r["name"]} for r in brn_rows]

    active_brn = (branch_code or "").strip()
    if not active_brn or (branches and not any(b["code"] == active_brn for b in branches)):
        active_brn = branches[0]["code"] if branches else "00"

    month_rows = db.execute(
        text("""
            SELECT CAST(FLOOR("RDVPV1" / 100) AS INTEGER) AS yymm, COUNT(*) AS cnt
            FROM iszdta."BIKPV1"
            WHERE TRIM("CMPPV1") = :cmp
              AND TRIM("BRNPV1") = :brn
              AND TRIM("RCDPV1") IN ('602', '251', '253')
              AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') != 'I'
              AND "RDVPV1" > 0
            GROUP BY 1
            ORDER BY 1 DESC
        """),
        {"cmp": cmp_clean, "brn": active_brn},
    ).mappings().all()

    available_months = [
        {"month": _yymm_to_mmyy(r["yymm"]), "yymm": int(r["yymm"]), "count": int(r["cnt"])}
        for r in month_rows
        if _yymm_to_mmyy(r["yymm"])
    ]

    now = datetime.now()
    cur_mmyy = f"{now.month:02d}/{now.year % 100:02d}"
    if any(m["month"] == cur_mmyy for m in available_months):
        default_month = cur_mmyy
    else:
        rich_months = [m for m in available_months if m["count"] >= 5]
        if rich_months:
            default_month = rich_months[0]["month"]
        elif available_months:
            default_month = available_months[0]["month"]
        else:
            default_month = cur_mmyy

    return {
        "success": True,
        "company_code": cmp_clean,
        "default_branch": active_brn,
        "default_month": default_month,
        "companies": companies,
        "branches": branches,
        "available_months": available_months,
    }


def get_apm330_records(
    db: Session,
    company_code: str,
    branch_code: str,
    month: str,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """AS/400 APM330 RTN003: Fetch input tax invoices from BIKPV1 joined to BIKVM1."""
    cmp_clean, brn_clean = _validate_company_branch(db, company_code, branch_code)
    _, _, min_rdv, max_rdv, norm_month = _parse_mmyy(month)

    rows = db.execute(
        text("""
            SELECT
                p."YARPV1" AS yar,
                TRIM(p."CMPPV1") AS cmp,
                TRIM(p."BRNPV1") AS brn,
                p."RDVPV1" AS rdv,
                TRIM(COALESCE(p."RCDPV1", '')) AS rcd,
                TRIM(COALESCE(p."RNOPV1", '')) AS rno,
                p."RSQPV1" AS rsq,
                TRIM(COALESCE(p."TNMPV1", '')) AS tnm_pv1,
                TRIM(COALESCE(p."VNOPV1", '')) AS vno,
                COALESCE(p."AT1PV1", 0) AS at1,
                COALESCE(p."AT2PV1", 0) AS at2,
                COALESCE(p."VPCPV1", 0) AS vpc,
                COALESCE(p."VAMPV1", 0) AS vam,
                TRIM(COALESCE(p."VUPPV1", '')) AS vup,
                v."VNOVM1" AS vm1_key,
                TRIM(COALESCE(v."TNMVM1", '')) AS tnm_vm1,
                COALESCE(v."SDTVM1", 0) AS sdt_vm1
            FROM iszdta."BIKPV1" p
            LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = TRIM(p."VNOPV1")
            WHERE TRIM(p."CMPPV1") = :cmp
              AND TRIM(p."BRNPV1") = :brn
              AND p."RDVPV1" BETWEEN :min_rdv AND :max_rdv
              AND TRIM(p."RCDPV1") IN ('602', '251', '253')
              AND COALESCE(NULLIF(TRIM(p."STSPV1"), ''), 'A') != 'I'
            ORDER BY
                p."RDVPV1" ASC,
                (CASE WHEN TRIM(COALESCE(p."VNOPV1", '')) ~ '^[0-9]' THEN 2 ELSE 1 END),
                TRIM(COALESCE(p."VNOPV1", '')) ASC,
                (CASE WHEN TRIM(COALESCE(p."RNOPV1", '')) ~ '^[0-9]' THEN 2 ELSE 1 END),
                TRIM(COALESCE(p."RNOPV1", '')) ASC,
                p."RSQPV1" ASC
        """),
        {"cmp": cmp_clean, "brn": brn_clean, "min_rdv": min_rdv, "max_rdv": max_rdv},
    ).mappings().all()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        tax_date = _yymmdd_to_dmy(r["rdv"])
        rno = (r["rno"] or "").strip()
        item_name = (r["tnm_pv1"] or "").strip()
        vno = (r["vno"] or "").strip()
        vendor_missing = r["vm1_key"] is None
        vendor_name = (r["tnm_vm1"] or "").strip()
        branch_no = int(r["sdt_vm1"] or 0)
        branch_no_display = "-" if vendor_missing else str(branch_no).zfill(5)

        if q and not (
            q in rno.lower()
            or q in item_name.lower()
            or q in vno.lower()
            or q in vendor_name.lower()
            or q in tax_date.lower()
        ):
            continue

        base_amt = _round2(float(r["at1"] or 0.0) + float(r["at2"] or 0.0))
        vat_amt = _round2(float(r["vam"] or 0.0))
        items.append({
            "row_key": _make_row_key(r["yar"], r["cmp"], r["brn"], r["rdv"], r["rcd"], vno, rno, r["rsq"]),
            "yar": int(r["yar"] or 0),
            "company_code": (r["cmp"] or "").strip(),
            "branch_code": (r["brn"] or "").strip(),
            "tax_date_raw": int(r["rdv"] or 0),
            "tax_date": tax_date,
            "rcd": (r["rcd"] or "").strip(),
            "rsq": int(r["rsq"] or 1),
            "tax_invoice_no": rno,
            "item_name": item_name,
            "vendor_code": vno,
            "vendor_name": vendor_name,
            "vendor_missing": vendor_missing,
            "branch_no": branch_no,
            "branch_no_display": branch_no_display,
            "base_amount": base_amt,
            "vat_amount": vat_amt,
            "total_amount": _round2(base_amt + vat_amt),
            "vat_pct": float(r["vpc"] or 0.0),
            "is_filed": (r["vup"] or "").strip().upper() == "Y",
        })

    return {
        "success": True,
        "company_code": cmp_clean,
        "branch_code": brn_clean,
        "month": norm_month,
        "total": len(items),
        "total_base": _round2(sum(i["base_amount"] for i in items)),
        "total_vat": _round2(sum(i["vat_amount"] for i in items)),
        "total_grand": _round2(sum(i["total_amount"] for i in items)),
        "items": items,
    }


def search_apm330_vendors(
    db: Session,
    search: str = "",
    exact_code: Optional[str] = None,
    limit: int = 200,
) -> Dict[str, Any]:
    """Lookup vendors from iszdta.BIKVM1 (+ tax id from BIKVM3) with AS/400 EBCDIC collation."""
    exact = (exact_code or "").strip()
    if exact:
        row = db.execute(
            text("""
                SELECT
                    TRIM(v."VNOVM1") AS vendor_code,
                    TRIM(COALESCE(v."TNMVM1", '')) AS vendor_name,
                    COALESCE(v."SDTVM1", 0) AS branch_no,
                    TRIM(COALESCE(v3."TAXVM3", '')) AS tax_id,
                    COALESCE(NULLIF(TRIM(v."STSVM1"), ''), 'A') AS status
                FROM iszdta."BIKVM1" v
                LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(v3."VNOVM3") = TRIM(v."VNOVM1")
                WHERE TRIM(v."VNOVM1") = :code
                LIMIT 1
            """),
            {"code": exact},
        ).mappings().first()
        if not row:
            raise Apm330ValidationError("new_vendor_code", f"ไม่พบรหัสผู้ขาย '{exact}' ในทะเบียนผู้จำหน่าย")
        bno = int(row["branch_no"] or 0)
        return {
            "success": True,
            "total": 1,
            "items": [{
                "vendor_code": row["vendor_code"],
                "vendor_name": row["vendor_name"],
                "branch_no": bno,
                "branch_no_display": str(bno).zfill(5),
                "tax_id": row["tax_id"] or "-",
                "status": "ยกเลิก" if row["status"] == "I" else "ปกติ",
            }],
        }

    q = (search or "").strip()
    where_sql = "COALESCE(NULLIF(TRIM(v.\"STSVM1\"), ''), 'A') != 'I'"
    params: Dict[str, Any] = {"limit": limit}
    if q:
        where_sql += """
            AND (
                TRIM(v."VNOVM1") ILIKE :q
                OR TRIM(COALESCE(v."TNMVM1", '')) ILIKE :q
                OR TRIM(COALESCE(v."ENMVM1", '')) ILIKE :q
            )
        """
        params["q"] = f"%{q}%"

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(v."VNOVM1") AS vendor_code,
                TRIM(COALESCE(v."TNMVM1", '')) AS vendor_name,
                COALESCE(v."SDTVM1", 0) AS branch_no,
                TRIM(COALESCE(v3."TAXVM3", '')) AS tax_id,
                COALESCE(NULLIF(TRIM(v."STSVM1"), ''), 'A') AS status
            FROM iszdta."BIKVM1" v
            LEFT JOIN iszdta."BIKVM3" v3 ON TRIM(v3."VNOVM3") = TRIM(v."VNOVM1")
            WHERE {where_sql}
            ORDER BY
                (CASE WHEN TRIM(v."VNOVM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                (CASE WHEN TRIM(v."VNOVM1") ~ '^[0-9]+$' THEN LPAD(TRIM(v."VNOVM1"), 10, '0') ELSE TRIM(v."VNOVM1") END) ASC
            LIMIT :limit
        """),
        params,
    ).mappings().all()

    items = []
    for r in rows:
        bno = int(r["branch_no"] or 0)
        items.append({
            "vendor_code": r["vendor_code"],
            "vendor_name": r["vendor_name"],
            "branch_no": bno,
            "branch_no_display": str(bno).zfill(5),
            "tax_id": r["tax_id"] or "-",
            "status": "ยกเลิก" if r["status"] == "I" else "ปกติ",
        })
    return {"success": True, "total": len(items), "items": items}


def validate_apm330_change(db: Session, data: Dict[str, Any]) -> Dict[str, Any]:
    """
    AS/400 APM330 SCRN03 Validation (L419-452):
      - MSG# 0190: new_tax_invoice_no cannot be blank (max 15 chars)
      - MSG# 0281: new_vendor_code must exist in BIKVM1 (max 5 chars)
      - MSG# 0107: if RNO or VNO changed, new (YAR, CMP, BRN, VNO, RCD, RNO, RSQ) must not duplicate BIKPV1
    """
    yar = int(data.get("yar") or 0)
    cmp_c = str(data.get("company_code") or "").strip()
    brn_c = str(data.get("branch_code") or "").strip()
    rdv = int(data.get("tax_date_raw") or 0)
    rcd = str(data.get("rcd") or "").strip()
    rsq = int(data.get("rsq") or 1)
    old_rno = str(data.get("old_tax_invoice_no") or "").strip()
    old_vno = str(data.get("old_vendor_code") or "").strip()

    new_rno = str(data.get("new_tax_invoice_no") or "").strip()
    new_vno = str(data.get("new_vendor_code") or "").strip()

    if not new_rno:
        raise Apm330ValidationError("new_tax_invoice_no", "กรุณาระบุเลขที่ใบกำกับภาษี")
    if len(new_rno) > 15:
        raise Apm330ValidationError("new_tax_invoice_no", "เลขที่ใบกำกับภาษีต้องไม่เกิน 15 ตัวอักษร")

    if not new_vno:
        raise Apm330ValidationError("new_vendor_code", "กรุณาระบุรหัสผู้ขาย")
    if len(new_vno) > 5:
        raise Apm330ValidationError("new_vendor_code", "รหัสผู้ขายต้องไม่เกิน 5 ตัวอักษร")

    vm_row = db.execute(
        text("""
            SELECT
                TRIM("VNOVM1") AS vendor_code,
                TRIM(COALESCE("TNMVM1", '')) AS vendor_name,
                COALESCE("SDTVM1", 0) AS branch_no
            FROM iszdta."BIKVM1"
            WHERE TRIM("VNOVM1") = :vno
            LIMIT 1
        """),
        {"vno": new_vno},
    ).mappings().first()
    if not vm_row:
        raise Apm330ValidationError("new_vendor_code", f"ไม่พบรหัสผู้ขาย '{new_vno}' ในทะเบียนผู้จำหน่าย")

    src_row = db.execute(
        text("""
            SELECT ctid::text AS row_ctid
            FROM iszdta."BIKPV1"
            WHERE "YARPV1" = :yar
              AND TRIM("CMPPV1") = :cmp
              AND TRIM("BRNPV1") = :brn
              AND "RDVPV1" = :rdv
              AND TRIM("RCDPV1") = :rcd
              AND TRIM("VNOPV1") = :old_vno
              AND TRIM("RNOPV1") = :old_rno
              AND "RSQPV1" = :rsq
            LIMIT 1
        """),
        {
            "yar": yar,
            "cmp": cmp_c,
            "brn": brn_c,
            "rdv": rdv,
            "rcd": rcd,
            "old_vno": old_vno,
            "old_rno": old_rno,
            "rsq": rsq,
        },
    ).mappings().first()
    if not src_row:
        raise Apm330ValidationError("form", "ไม่พบรายการใบกำกับภาษีต้นทางในระบบ กรุณารีเฟรชข้อมูลใหม่")

    changed = (new_rno != old_rno) or (new_vno != old_vno)
    if changed:
        dup_row = db.execute(
            text("""
                SELECT 1
                FROM iszdta."BIKPV1"
                WHERE "YARPV1" = :yar
                  AND TRIM("CMPPV1") = :cmp
                  AND TRIM("BRNPV1") = :brn
                  AND TRIM("VNOPV1") = :new_vno
                  AND TRIM("RCDPV1") = :rcd
                  AND TRIM("RNOPV1") = :new_rno
                  AND "RSQPV1" = :rsq
                LIMIT 1
            """),
            {
                "yar": yar,
                "cmp": cmp_c,
                "brn": brn_c,
                "new_vno": new_vno,
                "rcd": rcd,
                "new_rno": new_rno,
                "rsq": rsq,
            },
        ).first()
        if dup_row:
            raise Apm330ValidationError(
                "new_tax_invoice_no",
                f"เลขที่ใบกำกับภาษี '{new_rno}' ของรหัสผู้ขาย '{new_vno}' มีอยู่แล้วในระบบ ไม่สามารถบันทึกซ้ำได้",
            )

    bno = int(vm_row["branch_no"] or 0)
    return {
        "success": True,
        "changed": changed,
        "old_tax_invoice_no": old_rno,
        "old_vendor_code": old_vno,
        "new_tax_invoice_no": new_rno,
        "new_vendor_code": new_vno,
        "vendor_name": vm_row["vendor_name"],
        "branch_no": bno,
        "branch_no_display": str(bno).zfill(5),
        "_ctid": src_row["row_ctid"],
    }


def commit_apm330_update(db: Session, data: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 APM330 UPDPV1 (L502-514): Update ONLY VNOPV1 and RNOPV1 in iszdta.BIKPV1."""
    preview = validate_apm330_change(db, data)
    ctid_val = preview.pop("_ctid", None)

    yar = int(data.get("yar") or 0)
    cmp_c = str(data.get("company_code") or "").strip()
    brn_c = str(data.get("branch_code") or "").strip()
    rdv = int(data.get("tax_date_raw") or 0)
    rcd = str(data.get("rcd") or "").strip()
    rsq = int(data.get("rsq") or 1)

    new_row_key = _make_row_key(
        yar,
        cmp_c,
        brn_c,
        rdv,
        rcd,
        preview["new_vendor_code"],
        preview["new_tax_invoice_no"],
        rsq,
    )

    if not preview["changed"]:
        return {
            **preview,
            "updated": 0,
            "row_key": new_row_key,
            "message": "ข้อมูลไม่มีการเปลี่ยนแปลง",
        }

    res = db.execute(
        text("""
            UPDATE iszdta."BIKPV1"
            SET "VNOPV1" = :new_vno,
                "RNOPV1" = :new_rno
            WHERE ctid = CAST(:row_ctid AS tid)
              AND "YARPV1" = :yar
              AND TRIM("CMPPV1") = :cmp
              AND TRIM("BRNPV1") = :brn
              AND "RDVPV1" = :rdv
              AND TRIM("RCDPV1") = :rcd
              AND TRIM("VNOPV1") = :old_vno
              AND TRIM("RNOPV1") = :old_rno
              AND "RSQPV1" = :rsq
        """),
        {
            "new_vno": preview["new_vendor_code"],
            "new_rno": preview["new_tax_invoice_no"],
            "row_ctid": ctid_val,
            "yar": yar,
            "cmp": cmp_c,
            "brn": brn_c,
            "rdv": rdv,
            "rcd": rcd,
            "old_vno": preview["old_vendor_code"],
            "old_rno": preview["old_tax_invoice_no"],
            "rsq": rsq,
        },
    )
    if (res.rowcount or 0) != 1:
        db.rollback()
        raise Apm330ValidationError("form", "ไม่สามารถอัปเดตข้อมูลได้ เนื่องจากข้อมูลต้นทางมีการเปลี่ยนแปลง กรุณารีเฟรชใหม่")

    db.commit()
    return {
        **preview,
        "updated": int(res.rowcount or 0),
        "row_key": new_row_key,
        "message": f"แก้ไขใบกำกับภาษีเป็นเลขที่ {preview['new_tax_invoice_no']} (รหัสผู้ขาย {preview['new_vendor_code']}) เรียบร้อยแล้ว",
    }
