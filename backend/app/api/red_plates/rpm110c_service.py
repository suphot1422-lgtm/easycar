"""
Service layer for RPM110C — Red Plate Master Setup (iszdta.BIKRM1).
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.red_plates.red_common import (
    ddmmyy_num_to_str,
    ddmmyy_to_yymmdd,
    f,
    i,
    load_bikcde_map,
    s,
    validate_yymmdd,
    yymmdd_to_ddmmyy,
)


def _validate_codes(
    db: Session,
    company_code: str,
    branch_code: str,
    province_code: str,
    department: str,
) -> Tuple[str, str, str, str]:
    cmp_c = s(company_code)
    brn_c = s(branch_code)
    prv_c = s(province_code)
    dep_c = s(department)

    if not cmp_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบริษัท")
    cm_map = load_bikcde_map(db, "CM")
    if cmp_c not in cm_map:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท {cmp_c} ในระบบ")

    if not brn_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสสาขา")
    bn_map = load_bikcde_map(db, "BN")
    if f"{cmp_c}{brn_c}" not in bn_map:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสสาขา {brn_c} ของบริษัท {cmp_c} ในระบบ")

    if not prv_c:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสจังหวัด")
    ac_map = load_bikcde_map(db, "AC")
    if prv_c not in ac_map:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสจังหวัด {prv_c} ในระบบ")

    if dep_c:
        dp_map = load_bikcde_map(db, "DP")
        if dep_c not in dp_map:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสแผนก {dep_c} ในระบบ")

    return cmp_c, brn_c, prv_c, dep_c


def _validate_plate_fields(
    plate_prefix: str,
    plate_no: int,
    deposit_amount: float,
    other_amount: float,
    license_no: str,
    license_date: Optional[str],
    available_flag: str,
    status_flag: str,
) -> Dict[str, Any]:
    pfx_raw = s(plate_prefix)
    if len(pfx_raw) > 2:
        raise HTTPException(status_code=400, detail="หมวดอักษรป้ายแดงต้องไม่เกิน 2 ตัวอักษร")
    pfx = pfx_raw[:2]
    num = i(plate_no)
    if not pfx or num <= 0 or num > 9999:
        raise HTTPException(status_code=400, detail="กรุณาระบุหมวดและเลขทะเบียนป้ายแดงให้ถูกต้อง (1–9999)")

    lic_no = s(license_no)[:10]
    if not lic_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบอนุญาต")

    lic_ymd = ddmmyy_to_yymmdd(license_date)
    if not validate_yymmdd(lic_ymd):
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่ใบอนุญาตให้ถูกต้อง (วว/ดด/ปป)")

    dep_amt = round(f(deposit_amount), 2)
    oth_amt = round(f(other_amount), 2)
    if dep_amt <= 0 or dep_amt > 9_999_999.99:
        raise HTTPException(status_code=400, detail="กรุณาระบุค่าใบเสร็จ / เงินมัดจำป้ายแดงให้ถูกต้อง (มากกว่า 0 และไม่เกิน 9,999,999.99)")
    if oth_amt < 0 or oth_amt > 9_999_999.99:
        raise HTTPException(status_code=400, detail="ค่าใช้จ่ายอื่นต้องไม่ติดลบและไม่เกิน 9,999,999.99")

    sts = s(status_flag).upper() or "A"
    if sts not in ("A", "I"):
        raise HTTPException(status_code=400, detail="สถานะต้องเป็น ปกติ (A) หรือ ยกเลิก (I)")

    avl = s(available_flag).upper() or "Y"
    if avl not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="สถานะการใช้งานต้องเป็น Y หรือ N")

    return {
        "pfx": pfx,
        "num": num,
        "lic_no": lic_no,
        "lic_ymd": lic_ymd,
        "dep_amt": dep_amt,
        "oth_amt": oth_amt,
        "sts": sts,
        "avl": avl,
    }


def list_plates(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    status_filter: Optional[str] = "ALL",
    available_only: Optional[str] = "ALL",
    province_code: Optional[str] = None,
    prefix: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 500,
    offset: int = 0,
) -> Dict[str, Any]:
    """List Red Plate master rows from iszdta.BIKRM1."""
    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    dp_map = load_bikcde_map(db, "DP")

    conds = ["1=1"]
    params: Dict[str, Any] = {"limit": limit, "offset": offset}

    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("CMPRM1", \'\')) = :cmp')
        params["cmp"] = s(company_code)
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("BRNRM1", \'\')) = :brn')
        params["brn"] = s(branch_code)
    if status_filter == "A":
        conds.append('COALESCE(TRIM("STSRM1"), \'\') != \'I\'')
    elif status_filter == "I":
        conds.append('TRIM(COALESCE("STSRM1", \'\')) = \'I\'')
    if available_only in ("Y", "N"):
        conds.append('TRIM(COALESCE("AVLRM1", \'\')) = :avl')
        params["avl"] = available_only
    if province_code and province_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("PRVRM1", \'\')) = :prv')
        params["prv"] = s(province_code)
    if prefix and prefix not in ("ALL", ""):
        conds.append('TRIM(COALESCE("REGRM1", \'\')) = :pfx')
        params["pfx"] = s(prefix)
    if search and search.strip():
        params["q"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM("REGRM1") ILIKE :q OR CAST("RGNRM1" AS TEXT) ILIKE :q '
            'OR (TRIM("REGRM1") || \'-\' || CAST("RGNRM1" AS TEXT)) ILIKE :q '
            'OR TRIM(COALESCE("PMNRM1", \'\')) ILIKE :q OR TRIM(COALESCE("NARRM1", \'\')) ILIKE :q)'
        )

    where_sql = " AND ".join(conds)
    totals = db.execute(
        text(f"""
            SELECT COUNT(*) AS cnt,
                   COUNT(CASE WHEN COALESCE(TRIM("STSRM1"), '') != 'I' THEN 1 END) AS act_cnt,
                   COUNT(CASE WHEN TRIM(COALESCE("STSRM1", '')) = 'I' THEN 1 END) AS inact_cnt,
                   COUNT(CASE WHEN COALESCE(TRIM("STSRM1"), '') != 'I' AND TRIM(COALESCE("AVLRM1", '')) = 'Y' THEN 1 END) AS avl_cnt,
                   COUNT(CASE WHEN COALESCE(TRIM("STSRM1"), '') != 'I' AND TRIM(COALESCE("AVLRM1", '')) = 'N' THEN 1 END) AS used_cnt,
                   COALESCE(SUM("PATRM1"), 0) AS sum_pat,
                   COALESCE(SUM("OATRM1"), 0) AS sum_oat
            FROM iszdta."BIKRM1"
            WHERE {where_sql}
        """),
        params,
    ).mappings().first()

    rows = db.execute(
        text(f"""
            SELECT TRIM(COALESCE("STSRM1", '')) AS sts,
                   TRIM(COALESCE("CMPRM1", '')) AS cmp,
                   TRIM(COALESCE("BRNRM1", '')) AS brn,
                   TRIM(COALESCE("DEPRM1", '')) AS dep,
                   TRIM(COALESCE("WHSRM1", '')) AS whs,
                   TRIM(COALESCE("REGRM1", '')) AS reg,
                   "RGNRM1" AS rgn,
                   TRIM(COALESCE("PRVRM1", '')) AS prv,
                   "PDTRM1" AS pdt,
                   COALESCE("PATRM1", 0) AS pat,
                   COALESCE("OATRM1", 0) AS oat,
                   TRIM(COALESCE("AVLRM1", 'Y')) AS avl,
                   TRIM(COALESCE("NARRM1", '')) AS nar,
                   TRIM(COALESCE("PMNRM1", '')) AS pmn,
                   "PMDRM1" AS pmd
            FROM iszdta."BIKRM1"
            WHERE {where_sql}
            ORDER BY TRIM("CMPRM1") ASC, TRIM("BRNRM1") ASC, TRIM("PRVRM1") ASC,
                     (CASE WHEN TRIM("REGRM1") ~ '^[0-9]' THEN 2 ELSE 1 END),
                     TRIM("REGRM1") ASC, "RGNRM1" ASC
            LIMIT :limit OFFSET :offset
        """),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    for r in rows:
        cmp_c, brn_c, dep_c, prv_c = s(r["cmp"]), s(r["brn"]), s(r["dep"]), s(r["prv"])
        pfx, pnum = s(r["reg"]), i(r["rgn"])
        sts_raw = s(r["sts"]).upper()
        sts_flag = "I" if sts_raw == "I" else "A"
        avl_flag = "Y" if s(r["avl"]).upper() == "Y" else "N"
        pat = f(r["pat"])
        oat = f(r["oat"])
        lic_date = yymmdd_to_ddmmyy(r["pmd"])
        pur_date = lic_date or ddmmyy_num_to_str(r["pdt"])

        if sts_flag == "I":
            status_text = "ยกเลิก"
        elif avl_flag == "Y":
            status_text = "พร้อมใช้งาน (ว่าง)"
        else:
            status_text = "กำลังใช้งาน (ยืม)"

        items.append({
            "company_code": cmp_c,
            "branch_code": brn_c,
            "branch_name": bn_map.get(f"{cmp_c}{brn_c}", {}).get("tnm", brn_c),
            "department": dep_c,
            "department_name": dp_map.get(dep_c, {}).get("tnm", ""),
            "warehouse": s(r["whs"]),
            "plate_prefix": pfx,
            "plate_no": f"{pnum:04d}",
            "plate_no_num": pnum,
            "full_plate_number": f"{pfx}-{pnum:04d}" if pfx else f"{pnum:04d}",
            "province_code": prv_c,
            "province_name": ac_map.get(prv_c, {}).get("tnm", prv_c),
            "deposit_amount": pat,
            "other_amount": oat,
            "fee_amount": oat,
            "total_value": round(pat + oat, 2),
            "license_no": s(r["pmn"]),
            "book_no": s(r["pmn"]) or "-",
            "license_date": lic_date,
            "purchase_date": pur_date,
            "available_flag": avl_flag,
            "is_available": avl_flag == "Y",
            "status_flag": sts_flag,
            "status_text": "ยกเลิก" if sts_flag == "I" else "ปกติ",
            "status_label": "ยกเลิก" if sts_flag == "I" else "ปกติ",
            "status": status_text,
            "remark": s(r["nar"]),
        })

    tot_cnt = i(totals["cnt"]) if totals else 0
    sum_pat = f(totals["sum_pat"]) if totals else 0.0
    sum_oat = f(totals["sum_oat"]) if totals else 0.0
    return {
        "items": items,
        "total": tot_cnt,
        "total_deposit": sum_pat,
        "summary": {
            "total_records": tot_cnt,
            "active_count": i(totals["act_cnt"]) if totals else 0,
            "inactive_count": i(totals["inact_cnt"]) if totals else 0,
            "available_count": i(totals["avl_cnt"]) if totals else 0,
            "in_use_count": i(totals["used_cnt"]) if totals else 0,
            "total_deposit": sum_pat,
            "total_other": sum_oat,
            "total_value": round(sum_pat + sum_oat, 2),
        },
        "limit": limit,
        "offset": offset,
    }


def create_plate(db: Session, data: Dict[str, Any]) -> Dict[str, Any]:
    """Create Red Plate master row in BIKRM1 enforcing cross-branch uniqueness."""
    cmp_c, brn_c, prv_c, dep_c = _validate_codes(
        db,
        data.get("company_code", "99"),
        data.get("branch_code", "00"),
        data.get("province_code", "01"),
        data.get("department", ""),
    )
    avl_in = data.get("available_flag")
    if not avl_in:
        avl_in = "Y" if data.get("is_available", True) else "N"
    v = _validate_plate_fields(
        plate_prefix=data.get("plate_prefix", ""),
        plate_no=data.get("plate_no", 0),
        deposit_amount=data.get("deposit_amount", 0.0),
        other_amount=data.get("other_amount") if data.get("other_amount") is not None else data.get("fee_amount", 0.0),
        license_no=data.get("license_no") or data.get("book_no") or "",
        license_date=data.get("license_date") or data.get("purchase_date"),
        available_flag=avl_in,
        status_flag=data.get("status_flag", "A"),
    )

    # Cross-branch uniqueness check in same company: (CMPRM1, PRVRM1, REGRM1, RGNRM1)
    dup = db.execute(
        text("""
            SELECT TRIM("BRNRM1") FROM iszdta."BIKRM1"
            WHERE TRIM("CMPRM1") = :cmp
              AND TRIM("PRVRM1") = :prv
              AND TRIM("REGRM1") = :pfx
              AND "RGNRM1" = :num
            LIMIT 1
        """),
        {"cmp": cmp_c, "prv": prv_c, "pfx": v["pfx"], "num": v["num"]},
    ).fetchone()
    if dup:
        raise HTTPException(
            status_code=400,
            detail=f"ทะเบียนป้ายแดง {v['pfx']}-{v['num']:04d} (จังหวัด {prv_c}) มีอยู่แล้วในระบบ (สาขา {s(dup[0])})",
        )

    db.execute(
        text("""
            INSERT INTO iszdta."BIKRM1" (
                "STSRM1", "CMPRM1", "BRNRM1", "DEPRM1", "WHSRM1",
                "REGRM1", "RGNRM1", "PRVRM1", "PDTRM1", "PATRM1",
                "OATRM1", "AVLRM1", "NARRM1", "PMNRM1", "PMDRM1"
            ) VALUES (
                :sts, :cmp, :brn, :dep, :whs,
                :pfx, :num, :prv, 0, :pat,
                :oat, :avl, :nar, :pmn, :pmd
            )
        """),
        {
            "sts": v["sts"],
            "cmp": cmp_c[:2],
            "brn": brn_c[:2],
            "dep": dep_c[:2],
            "whs": brn_c[:3],
            "pfx": v["pfx"].ljust(2)[:2],
            "num": v["num"],
            "prv": prv_c[:2],
            "pat": v["dep_amt"],
            "oat": v["oth_amt"],
            "avl": v["avl"],
            "nar": s(data.get("remark", ""))[:60],
            "pmn": v["lic_no"][:10],
            "pmd": v["lic_ymd"],
        },
    )
    db.commit()
    return {
        "success": True,
        "message": f"เพิ่มทะเบียนป้ายแดง {v['pfx']}-{v['num']:04d} เรียบร้อยแล้ว",
    }


def update_plate(db: Session, data: Dict[str, Any]) -> Dict[str, Any]:
    """Update existing Red Plate master row; plate key (CMP, BRN, PRV, REG, RGN) is locked."""
    cmp_c, brn_c, prv_c, dep_c = _validate_codes(
        db,
        data.get("company_code", "99"),
        data.get("branch_code", "00"),
        data.get("province_code", "01"),
        data.get("department", ""),
    )
    avl_in = data.get("available_flag")
    if not avl_in:
        avl_in = "Y" if data.get("is_available", True) else "N"
    v = _validate_plate_fields(
        plate_prefix=data.get("plate_prefix", ""),
        plate_no=data.get("plate_no", 0),
        deposit_amount=data.get("deposit_amount", 0.0),
        other_amount=data.get("other_amount") if data.get("other_amount") is not None else data.get("fee_amount", 0.0),
        license_no=data.get("license_no") or data.get("book_no") or "",
        license_date=data.get("license_date") or data.get("purchase_date"),
        available_flag=avl_in,
        status_flag=data.get("status_flag", "A"),
    )

    row = db.execute(
        text("""
            SELECT ctid FROM iszdta."BIKRM1"
            WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
              AND TRIM("PRVRM1") = :prv AND TRIM("REGRM1") = :pfx
              AND "RGNRM1" = :num
            LIMIT 1
        """),
        {"cmp": cmp_c, "brn": brn_c, "prv": prv_c, "pfx": v["pfx"], "num": v["num"]},
    ).fetchone()
    if not row:
        raise HTTPException(
            status_code=404,
            detail=f"ไม่พบทะเบียนป้ายแดง {v['pfx']}-{v['num']:04d} ในสาขา {brn_c}",
        )

    db.execute(
        text("""
            UPDATE iszdta."BIKRM1"
            SET "STSRM1" = :sts, "DEPRM1" = :dep, "WHSRM1" = :whs,
                "PATRM1" = :pat, "OATRM1" = :oat, "AVLRM1" = :avl,
                "NARRM1" = :nar, "PMNRM1" = :pmn, "PMDRM1" = :pmd
            WHERE ctid = :rid
        """),
        {
            "sts": v["sts"],
            "dep": dep_c[:2],
            "whs": brn_c[:3],
            "pat": v["dep_amt"],
            "oat": v["oth_amt"],
            "avl": v["avl"],
            "nar": s(data.get("remark", ""))[:60],
            "pmn": v["lic_no"][:10],
            "pmd": v["lic_ymd"],
            "rid": row[0],
        },
    )
    db.commit()
    return {
        "success": True,
        "message": f"แก้ไขข้อมูลทะเบียนป้ายแดง {v['pfx']}-{v['num']:04d} เรียบร้อยแล้ว",
    }


def set_plate_status(
    db: Session,
    company_code: str,
    branch_code: str,
    province_code: str,
    plate_prefix: str,
    plate_no: int,
    status_flag: Optional[str] = None,
    available_flag: Optional[str] = None,
) -> Dict[str, Any]:
    """Update status_flag ('A'/'I') and/or available_flag ('Y'/'N') on BIKRM1."""
    cmp_c = s(company_code)
    brn_c = s(branch_code)
    prv_c = s(province_code)
    pfx = s(plate_prefix)
    num = i(plate_no)

    row = db.execute(
        text("""
            SELECT ctid, TRIM(COALESCE("STSRM1", '')), TRIM(COALESCE("AVLRM1", 'Y'))
            FROM iszdta."BIKRM1"
            WHERE TRIM("CMPRM1") = :cmp AND TRIM("BRNRM1") = :brn
              AND TRIM("PRVRM1") = :prv AND TRIM("REGRM1") = :pfx
              AND "RGNRM1" = :num
            LIMIT 1
        """),
        {"cmp": cmp_c, "brn": brn_c, "prv": prv_c, "pfx": pfx, "num": num},
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"ไม่พบทะเบียนป้ายแดง {pfx}-{num:04d}")

    new_sts = s(status_flag).upper() if status_flag else (s(row[1]).upper() or "A")
    new_avl = s(available_flag).upper() if available_flag else (s(row[2]).upper() or "Y")
    if new_sts not in ("A", "I") or new_avl not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="ค่าสถานะไม่ถูกต้อง")

    db.execute(
        text('UPDATE iszdta."BIKRM1" SET "STSRM1" = :sts, "AVLRM1" = :avl WHERE ctid = :rid'),
        {"sts": new_sts, "avl": new_avl, "rid": row[0]},
    )
    db.commit()
    return {
        "success": True,
        "status_flag": new_sts,
        "available_flag": new_avl,
        "message": f"ปรับปรุงสถานะทะเบียนป้ายแดง {pfx}-{num:04d} เรียบร้อยแล้ว",
    }
