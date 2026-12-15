"""
Shared helpers for Fixed Asset Vouchers (GLM310C 607, GLM320C 605):
- DA/603 Lock Date guard
- Monthly BIKNB1 document numbering
- Active asset search & SIMCAL/UP1AS2 depreciation cut-off / CALAS1 rebuild
- GSKGT1 + GSKGMM balanced GL journal writing & deletion
"""
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.assets.assets_common import (
    format_as400_date,
    parse_date_to_as400,
    load_branch_names,
    load_company_names,
    load_department_names,
)
from app.api.assets.glm190_service import (
    NDM,
    _split_yymmdd,
    _is_valid_yymmdd,
    add_one_day_yymmdd,
    sub_one_day_yymmdd,
    expected_asset_prefix,
    compute_depreciation_schedule,
)


def _d2(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def branch_code_from_abbr(company_code: str, abbr: str) -> str:
    cmp_c = (company_code or "").strip()
    ab = (abbr or "").strip().upper()
    if cmp_c == "77":
        return {"RB": "00", "PB": "01"}.get(ab, "00")
    return {"RY": "00", "PD": "01", "BP": "02"}.get(ab, "00")


def parse_asset_barcode(barcode: str) -> Dict[str, Any]:
    """Parse 18-20 char asset barcode e.g. 25RY90AL-0486-0121."""
    raw = (barcode or "").strip().upper()
    parts = raw.split("-")
    prefix = parts[0] if len(parts) >= 1 else ""
    ser_str = parts[1] if len(parts) >= 2 else "0"
    mmyy = parts[2] if len(parts) >= 3 else ""
    grp = prefix[:2]
    brn_abbr = prefix[2:4]
    dep = prefix[4:6]
    mat = prefix[6:8]
    typ = f"{brn_abbr}{mat}"
    try:
        ser = int(ser_str or 0)
    except ValueError:
        ser = 0
    return {
        "barcode": raw,
        "group_code": grp,
        "branch_abbr": brn_abbr,
        "dept_code": dep,
        "sub_mat": mat,
        "type_code": typ,
        "serial_no": ser,
        "mmyy": mmyy,
    }


def build_transfer_barcode(
    group_code: str,
    to_branch_abbr: str,
    to_dept: str,
    sub_mat: str,
    to_serial: int,
    mmyy: str,
) -> str:
    b_mmyy = (mmyy or "0126").ljust(4, "0")[:4]
    return f"{group_code[:2]}{to_branch_abbr[:2]}{to_dept.zfill(2)[:2]}{sub_mat[:2]}-{to_serial:04d}-{b_mmyy}"


def check_asset_lock_date(db: Session, doc_date_num: int) -> None:
    if not _is_valid_yymmdd(doc_date_num):
        raise HTTPException(status_code=400, detail={"message": "รูปแบบวันที่เอกสารไม่ถูกต้อง", "field": "doc_date"})
    row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '603'
        LIMIT 1
    """)).fetchone()
    if row and row[0]:
        va1 = int(row[0] or 0)
        if va1 > 0:
            s = str(va1).zfill(6)
            dd, mm, yy = int(s[:2]), int(s[2:4]), int(s[4:6])
            lock_ymd = yy * 10000 + mm * 100 + dd
            if doc_date_num < lock_ymd:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "message": f"วันที่เอกสารต้องไม่น้อยกว่าวันปิดบันทึกระบบทรัพย์สิน ({format_as400_date(lock_ymd)})",
                        "field": "doc_date",
                    },
                )


def validate_period_matches_date(period_str: str, doc_date_num: int) -> Tuple[int, int]:
    clean = (period_str or "").strip().replace("-", "/")
    parts = clean.split("/")
    if len(parts) != 2:
        raise HTTPException(status_code=400, detail={"message": "รูปแบบงวดบัญชีต้องเป็น MM/YY", "field": "period"})
    try:
        mm = int(parts[0])
        yy = int(parts[1]) % 100
    except ValueError:
        raise HTTPException(status_code=400, detail={"message": "รูปแบบงวดบัญชีไม่ถูกต้อง", "field": "period"})
    if mm < 1 or mm > 12 or yy > 41:
        raise HTTPException(status_code=400, detail={"message": "งวดบัญชีไม่อยู่ในช่วงที่กำหนด", "field": "period"})
    d_yy, d_mm, _ = _split_yymmdd(doc_date_num)
    if d_yy != yy or d_mm != mm:
        raise HTTPException(
            status_code=400,
            detail={"message": f"เดือน/ปีของวันที่เอกสารต้องตรงกับงวดบัญชี ({mm:02d}/{yy:02d})", "field": "doc_date"},
        )
    return yy, mm


def peek_monthly_doc_no(db: Session, yar: int, cmp: str, brn: str, dcd: str, month: int) -> int:
    col = f"N{month:02d}NB1"
    val = db.execute(text(f"""
        SELECT COALESCE("{col}", 0) FROM iszdta."BIKNB1"
        WHERE "YARNB1" = :yar AND "CMPNB1" = :cmp AND "BRNNB1" = :brn AND TRIM("DCDNB1") = :dcd
        LIMIT 1
    """), {"yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd}).scalar()
    if val is None:
        return month * 10000 + 1
    return int(val) + 1


def allocate_monthly_doc_no(
    db: Session, yar: int, cmp: str, brn: str, dcd: str, month: int, auto_create: bool = False
) -> int:
    col = f"N{month:02d}NB1"
    row = db.execute(text(f"""
        UPDATE iszdta."BIKNB1"
        SET "{col}" = COALESCE("{col}", 0) + 1
        WHERE "YARNB1" = :yar AND "CMPNB1" = :cmp AND "BRNNB1" = :brn AND TRIM("DCDNB1") = :dcd
        RETURNING "{col}"
    """), {"yar": yar, "cmp": cmp, "brn": brn, "dcd": dcd}).fetchone()
    if row:
        return int(row[0])
    if auto_create:
        init_val = month * 10000 + 1
        month_vals = {f"n{m:02d}": (init_val if m == month else m * 10000) for m in range(1, 13)}
        db.execute(text("""
            INSERT INTO iszdta."BIKNB1" (
                "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
            ) VALUES (
                'A', :cmp, :brn, :dcd, :yar,
                :n01, :n02, :n03, :n04, :n05, :n06,
                :n07, :n08, :n09, :n10, :n11, :n12
            )
        """), {"cmp": cmp, "brn": brn, "dcd": dcd, "yar": yar, **month_vals})
        return init_val
    raise HTTPException(
        status_code=400,
        detail={"message": f"ไม่พบทะเบียนคุมเลขที่เอกสารประเภท {dcd} ปี {yar:02d} สาขา {brn}", "field": "branch_code"},
    )


def _compute_acc_dep_from_bikas1_rows(rows: List[Any], eidt_num: int) -> Decimal:
    """Compute simulated accumulated depreciation from ordered BIKAS1 rows (YPSAS1 ASC)."""
    if not rows:
        return Decimal("0.00")

    cost = _d2(rows[0]["CSTAS1"])
    adp = _d2(rows[0]["ADPAS1"])
    e_yy, e_mm, e_dd = _split_yymmdd(eidt_num)
    wdepr = adp

    for r in rows:
        std = int(r["STDAS1"] or 0)
        end = int(r["ENDAS1"] or 0)
        if end == 999999:
            break
        s_yy = std // 10000
        end_yy = end // 10000
        if end < eidt_num:
            wdepr += _d2(r["TATAS1"])
        elif s_yy <= e_yy <= end_yy:
            for m in range(1, 13):
                m_amt = _d2(r[f"A{m:02d}AS1"])
                if m < e_mm:
                    wdepr += m_amt
                elif m == e_mm and m_amt > 0:
                    days_in_m = NDM[m] + (1 if m == 2 and e_yy % 4 == 0 else 0)
                    prorate = (m_amt * Decimal(e_dd) / Decimal(days_in_m)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                    wdepr += prorate
            break

    return min(cost, _d2(wdepr))


def simulate_accumulated_depreciation(
    db: Session,
    cmp: str,
    brn: str,
    grp: str,
    typ: str,
    ser: int,
    eidt_num: int,
) -> Decimal:
    """Replicates AS/400 SIMCAL/SIMCA# (accumulated depreciation up to eidt_num = IDT - 1 day)."""
    rows = db.execute(text("""
        SELECT "YPSAS1", "STDAS1", "ENDAS1", "CSTAS1", "ADPAS1", "TATAS1",
               "A01AS1", "A02AS1", "A03AS1", "A04AS1", "A05AS1", "A06AS1",
               "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1"
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        ORDER BY "YPSAS1" ASC
    """), {"cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchall()
    return _compute_acc_dep_from_bikas1_rows(rows, eidt_num)


def truncate_old_asset_bikas1(
    db: Session,
    cmp: str,
    brn: str,
    grp: str,
    typ: str,
    ser: int,
    eidt_num: int,
    new_status: Optional[str] = None,
) -> Decimal:
    """Replicates UP1AS2 truncation of source BIKAS1 rows up to eidt_num."""
    rows = db.execute(text("""
        SELECT "YPSAS1", "STDAS1", "ENDAS1", "CSTAS1", "ADPAS1", "TATAS1",
               "A01AS1", "A02AS1", "A03AS1", "A04AS1", "A05AS1", "A06AS1",
               "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1"
        FROM iszdta."BIKAS1"
        WHERE "CMPAS1" = :cmp AND "BRNAS1" = :brn AND "ASBAS1" = :grp AND "ASTAS1" = :typ AND "SERAS1" = :ser
        ORDER BY "YPSAS1" ASC
    """), {"cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser}).mappings().fetchall()
    if not rows:
        return Decimal("0.00")

    cost = _d2(rows[0]["CSTAS1"])
    wdepr = _d2(rows[0]["ADPAS1"])
    e_yy, e_mm, e_dd = _split_yymmdd(eidt_num)

    for r in rows:
        yps = int(r["YPSAS1"])
        std = int(r["STDAS1"] or 0)
        end = int(r["ENDAS1"] or 0)
        if end == 999999:
            if new_status:
                db.execute(text("""
                    UPDATE iszdta."BIKAS1" SET "STSAS1" = :sts
                    WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser AND "YPSAS1"=:yps
                """), {"sts": new_status, "cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser, "yps": yps})
            continue

        s_yy = std // 10000
        end_yy = end // 10000
        if end < eidt_num:
            wdepr += _d2(r["TATAS1"])
            if new_status:
                db.execute(text("""
                    UPDATE iszdta."BIKAS1" SET "STSAS1" = :sts
                    WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser AND "YPSAS1"=:yps
                """), {"sts": new_status, "cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser, "yps": yps})
        elif s_yy <= e_yy <= end_yy:
            months = [_d2(r[f"A{m:02d}AS1"]) for m in range(1, 13)]
            for m in range(1, 13):
                if m == e_mm and months[m - 1] > 0:
                    days_in_m = NDM[m] + (1 if m == 2 and e_yy % 4 == 0 else 0)
                    months[m - 1] = (months[m - 1] * Decimal(e_dd) / Decimal(days_in_m)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                elif m > e_mm:
                    months[m - 1] = Decimal("0.00")
            new_tat = _d2(sum(months))
            wdepr += new_tat
            set_sts = ', "STSAS1" = :sts' if new_status else ""
            params = {
                **{f"m{m:02d}": float(months[m - 1]) for m in range(1, 13)},
                "tat": float(new_tat), "end": eidt_num,
                "cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser, "yps": yps,
            }
            if new_status:
                params["sts"] = new_status
            db.execute(text(f"""
                UPDATE iszdta."BIKAS1"
                SET "A01AS1"=:m01, "A02AS1"=:m02, "A03AS1"=:m03, "A04AS1"=:m04,
                    "A05AS1"=:m05, "A06AS1"=:m06, "A07AS1"=:m07, "A08AS1"=:m08,
                    "A09AS1"=:m09, "A10AS1"=:m10, "A11AS1"=:m11, "A12AS1"=:m12,
                    "TATAS1"=:tat, "ENDAS1"=:end{set_sts}
                WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser AND "YPSAS1"=:yps
            """), params)
        else:
            set_sts = ', "STSAS1" = :sts' if new_status else ""
            params = {"cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser, "yps": yps}
            if new_status:
                params["sts"] = new_status
            db.execute(text(f"""
                UPDATE iszdta."BIKAS1"
                SET "A01AS1"=0,"A02AS1"=0,"A03AS1"=0,"A04AS1"=0,"A05AS1"=0,"A06AS1"=0,
                    "A07AS1"=0,"A08AS1"=0,"A09AS1"=0,"A10AS1"=0,"A11AS1"=0,"A12AS1"=0,
                    "TATAS1"=0{set_sts}
                WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser AND "YPSAS1"=:yps
            """), params)

    return min(cost, _d2(wdepr))


def rebuild_asset_bikas1_schedule(
    db: Session,
    cmp: str,
    brn: str,
    grp: str,
    typ: str,
    ser: int,
    meta: Dict[str, Any],
) -> None:
    """Rebuilds full BIKAS1 schedule on cancel/void (CALAS2 + CALSAL)."""
    db.execute(text("""
        DELETE FROM iszdta."BIKAS1"
        WHERE "CMPAS1"=:cmp AND "BRNAS1"=:brn AND "ASBAS1"=:grp AND "ASTAS1"=:typ AND "SERAS1"=:ser
    """), {"cmp": cmp, "brn": brn, "grp": grp, "typ": typ, "ser": ser})

    yrs = int(meta.get("years") or 0)
    sched = compute_depreciation_schedule(
        cost=float(meta["cost"]),
        acc_dep=float(meta["acc_dep"]),
        salvage_value=float(meta["salvage_value"]),
        acc_dep_date_num=int(meta["acc_dep_date_num"]),
        end_date_num=int(meta["end_date_num"]),
        years=yrs,
    )
    for row in sched["rows"]:
        m = row["months"]
        db.execute(text("""
            INSERT INTO iszdta."BIKAS1" (
                "STSAS1", "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1", "YPSAS1",
                "STDAS1", "ENDAS1", "YARAS1", "TYPAS1", "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1",
                "PD1AS1", "PD2AS1", "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1",
                "A01AS1", "A02AS1", "A03AS1", "A04AS1", "A05AS1", "A06AS1",
                "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1",
                "TATAS1", "SDTAS1", "EDTAS1", "VNOAS1", "BARAS1"
            ) VALUES (
                'A', :cmp, :brn, :dep, :grp, :typ, :ser, :yps,
                :std, :end, :yrs, :tde, :cst, :adp, :adt, :sal,
                :pd1, :pd2, :rcd, :rno, :rsq, :rdv,
                :m01, :m02, :m03, :m04, :m05, :m06,
                :m07, :m08, :m09, :m10, :m11, :m12,
                :tat, :sdt, :edt, :vno, :bar
            )
        """), {
            "cmp": cmp, "brn": brn, "dep": meta["dept_code"], "grp": grp, "typ": typ, "ser": ser,
            "yps": row["ypsas1"], "std": row["stdas1"], "end": row["endas1"], "yrs": yrs, "tde": meta["dep_type"],
            "cst": float(meta["cost"]), "adp": float(meta["acc_dep"]), "adt": int(meta["acc_dep_date_num"]),
            "sal": float(meta["salvage_value"]), "pd1": meta["desc1"][:50], "pd2": meta["desc2"][:50],
            "rcd": meta["rcd"], "rno": meta["rno"], "rsq": meta["rsq"], "rdv": int(meta["rdv"]),
            "m01": m[0], "m02": m[1], "m03": m[2], "m04": m[3], "m05": m[4], "m06": m[5],
            "m07": m[6], "m08": m[7], "m09": m[8], "m10": m[9], "m11": m[10], "m12": m[11],
            "tat": row["tatas1"], "sdt": sched["stdas2"], "edt": sched["endas2"], "vno": meta["vendor_no"], "bar": meta["barcode"],
        })


def search_active_assets_for_voucher(
    db: Session,
    cmp: str,
    brn: str,
    doc_date_num: int,
    search: Optional[str] = None,
    limit: int = 5000,
) -> Dict[str, Any]:
    """SCHDPR active fixed asset search with batched simulated accumulated depreciation."""
    eidt_num = sub_one_day_yymmdd(doc_date_num)
    prefix = expected_asset_prefix(cmp, brn)
    where = ['a1."CMPAS1" = :cmp', 'a1."BRNAS1" = :brn', 'COALESCE(NULLIF(TRIM(a1."STSAS1"), \'\'), \'A\') = \'A\'']
    params: Dict[str, Any] = {"cmp": cmp, "brn": brn, "limit": limit}
    if prefix:
        where.append('LEFT(TRIM(a1."ASTAS1"), 2) = :pref')
        params["pref"] = prefix
    if search and search.strip():
        params["s"] = f"%{search.strip().lower()}%"
        where.append('(LOWER(a1."BARAS1") LIKE :s OR LOWER(a1."PD1AS1") LIKE :s OR LOWER(a1."ASTAS1") LIKE :s)')

    where_sql = " AND ".join(where)
    sched_rows = db.execute(text(f"""
        WITH dedup AS (
            SELECT DISTINCT ON (a1."CMPAS1", a1."BRNAS1", a1."ASBAS1", a1."ASTAS1", a1."SERAS1")
                   a1."CMPAS1", a1."BRNAS1", a1."ASBAS1", a1."ASTAS1", a1."SERAS1",
                   a1."BARAS1", a1."PD1AS1", a1."DEPAS1", a1."RDVAS1", a1."SDTAS1",
                   a1."SALAS1", a1."VNOAS1", a1."CSTAS1"
            FROM iszdta."BIKAS1" a1
            WHERE {where_sql}
            ORDER BY a1."CMPAS1", a1."BRNAS1", a1."ASBAS1", a1."ASTAS1", a1."SERAS1", a1."YPSAS1" DESC
        ),
        active_keys AS (
            SELECT d.* FROM dedup d
            WHERE NOT EXISTS (
                SELECT 1 FROM iszdta."BIKAS2" a2
                WHERE a2."CMPAS2" = d."CMPAS1" AND a2."ASBAS2" = d."ASBAS1"
                  AND a2."ASTAS2" = d."ASTAS1" AND a2."SERAS2" = d."SERAS1"
                  AND COALESCE(TRIM(a2."VUPAS2"), 'N') IN ('T', 'S')
            )
            ORDER BY d."ASBAS1", d."ASTAS1", d."SERAS1"
            LIMIT :limit
        )
        SELECT k."BARAS1" AS header_bar, k."PD1AS1" AS header_pd1, k."DEPAS1" AS header_dep,
               k."RDVAS1" AS header_rdv, k."SDTAS1" AS header_sdt, k."SALAS1" AS header_sal,
               k."VNOAS1" AS header_vno, k."CSTAS1" AS header_cst,
               s."BRNAS1", s."ASBAS1", s."ASTAS1", s."SERAS1", s."YPSAS1",
               s."STDAS1", s."ENDAS1", s."CSTAS1", s."ADPAS1", s."TATAS1",
               s."A01AS1", s."A02AS1", s."A03AS1", s."A04AS1", s."A05AS1", s."A06AS1",
               s."A07AS1", s."A08AS1", s."A09AS1", s."A10AS1", s."A11AS1", s."A12AS1"
        FROM active_keys k
        JOIN iszdta."BIKAS1" s
          ON s."CMPAS1" = k."CMPAS1" AND s."BRNAS1" = k."BRNAS1"
         AND s."ASBAS1" = k."ASBAS1" AND s."ASTAS1" = k."ASTAS1" AND s."SERAS1" = k."SERAS1"
        ORDER BY k."ASBAS1", k."ASTAS1", k."SERAS1", s."YPSAS1" ASC
    """), params).mappings().fetchall()

    grouped: Dict[Any, List[Any]] = {}
    for sr in sched_rows:
        key = (str(sr["ASBAS1"] or "").strip(), str(sr["ASTAS1"] or "").strip(), int(sr["SERAS1"] or 0))
        grouped.setdefault(key, []).append(sr)

    items = []
    for (grp, typ, ser), asset_rows in grouped.items():
        head = asset_rows[0]
        cst = _d2(head["header_cst"])
        acc_dep = _compute_acc_dep_from_bikas1_rows(asset_rows, eidt_num)
        nbv = _d2(cst - acc_dep)
        bar = str(head["header_bar"] or "").strip()
        if not bar:
            rdv = int(head["header_rdv"] or head["header_sdt"] or doc_date_num)
            _, mm, _ = _split_yymmdd(rdv)
            yy = (rdv // 10000) % 100
            bar = f"{grp}{typ[:2]}{str(head['header_dep'] or '00').zfill(2)}{typ[2:4]}-{ser:04d}-{mm:02d}{yy:02d}"
        items.append({
            "asset_code": f"{grp}-{typ}-{ser:04d}",
            "barcode": bar,
            "asset_name": str(head["header_pd1"] or typ).strip(),
            "group_code": grp,
            "type_code": typ,
            "serial_no": ser,
            "branch_code": str(head["BRNAS1"] or brn).strip(),
            "dept_code": str(head["header_dep"] or "00").strip(),
            "start_date": format_as400_date(head["header_sdt"] or head["header_rdv"]),
            "cost": float(cst),
            "acc_dep": float(acc_dep),
            "nbv": float(nbv),
            "salvage_value": float(_d2(head["header_sal"] or 1)),
            "vendor_no": str(head["header_vno"] or "").strip(),
        })

    branches = [{"code": k, "name": v} for k, v in load_branch_names(db, cmp).items() if k != "99"]
    departments = [{"code": k, "name": v} for k, v in load_department_names(db, cmp).items()]
    accounts = [dict(r) for r in db.execute(text("""
        SELECT CONCAT(TRIM("AGPAC1"), TRIM("ASGAC1"), LPAD(TRIM("ATPAC1"), 2, '0'), LPAD(TRIM("ARNAC1"), 2, '0')) AS code,
               TRIM("TNMAC1") AS name
        FROM iszdta."GSKAC1"
        WHERE "CMPAC1" = :cmp
          AND "AGPAC1" IS NOT NULL AND TRIM("AGPAC1") != ''
          AND "ASGAC1" IS NOT NULL AND TRIM("ASGAC1") != ''
          AND "ATPAC1" IS NOT NULL AND TRIM("ATPAC1") != ''
          AND "ARNAC1" IS NOT NULL AND TRIM("ARNAC1") != ''
          AND "TNMAC1" IS NOT NULL AND TRIM("TNMAC1") != ''
        ORDER BY code
    """), {"cmp": cmp}).mappings().fetchall()]
    companies = [{"code": k, "name": v} for k, v in load_company_names(db).items()]

    return {
        "companies": companies,
        "branches": branches,
        "departments": departments,
        "accounts": accounts,
        "items": items,
    }


def lookup_account_name(db: Session, cmp: str, acc_code: str) -> str:
    clean = (acc_code or "").replace("-", "").strip().ljust(7)
    row = db.execute(text("""
        SELECT TRIM("TNMAC1") FROM iszdta."GSKAC1"
        WHERE "CMPAC1" = :cmp AND "AGPAC1" = :agp AND "ASGAC1" = :asg
          AND "ATPAC1" = :atp AND TRIM("ARNAC1") = :arn
        LIMIT 1
    """), {"cmp": cmp, "agp": clean[0], "asg": clean[1], "atp": clean[2:4], "arn": clean[4:7].strip()}).fetchone()
    if not row:
        raise HTTPException(status_code=400, detail={"message": f"ไม่พบรหัสบัญชี {acc_code} ในผังบัญชี", "field": "gl_lines"})
    return str(row[0] or "")


def validate_org_prefix(db: Session, cmp: str, pfx: str) -> None:
    clean = (pfx or "").replace("-", "").strip()
    if len(clean) < 4:
        raise HTTPException(status_code=400, detail={"message": f"รหัสแผนก/หน่วยงาน ({pfx}) ไม่ถูกต้อง", "field": "gl_lines"})
    div, dep, sec = clean[:2], clean[2:4], clean[4:6].strip()
    row = db.execute(text("""
        SELECT 1 FROM iszdta."GSKORG"
        WHERE "CMPORG" = :cmp AND "DIVORG" = :div AND "DEPORG" = :dep
          AND (:sec = '' AND ("SECORG" IS NULL OR TRIM("SECORG") = '') OR "SECORG" = :sec)
        LIMIT 1
    """), {"cmp": cmp, "div": div, "dep": dep, "sec": sec}).fetchone()
    if not row:
        raise HTTPException(status_code=400, detail={"message": f"ไม่พบรหัสสาขา/แผนก ({clean}) ในโครงสร้างองค์กร", "field": "gl_lines"})


def delete_gl_voucher_lines(
    db: Session,
    yar: int,
    cmp: str,
    brn: str,
    prd: int,
    dno: int,
    ref_dcd: Optional[str] = None,
    gl_dcd: str = "429",
) -> None:
    params: Dict[str, Any] = {"yar": yar, "cmp": cmp, "brn": brn, "prd": prd, "dno": dno, "gl_dcd": gl_dcd.strip()}
    rcd_gt1 = ""
    rcd_gmm = ""
    if ref_dcd:
        params["rcd"] = ref_dcd.strip()
        rcd_gt1 = ' AND TRIM("RCDGT1")=:rcd'
        rcd_gmm = ' AND TRIM("RCDGMM")=:rcd'
    db.execute(text(f"""
        DELETE FROM iszdta."GSKGT1"
        WHERE "YARGT1"=:yar AND "CMPGT1"=:cmp AND "BRNGT1"=:brn AND "PRDGT1"=:prd AND TRIM("DCDGT1")=:gl_dcd AND "DNOGT1"=:dno{rcd_gt1}
    """), params)
    db.execute(text(f"""
        DELETE FROM iszdta."GSKGMM"
        WHERE "YARGMM"=:yar AND "CMPGMM"=:cmp AND "BRNGMM"=:brn AND "PRDGMM"=:prd AND TRIM("DCDGMM")=:gl_dcd AND "DNOGMM"=:dno{rcd_gmm}
    """), params)


def write_gl_voucher_lines(
    db: Session,
    yar: int,
    cmp: str,
    brn: str,
    prd: int,
    dno: int,
    ddt: int,
    ref_dcd: str,
    gl_lines: List[Dict[str, Any]],
    gl_dcd: str = "429",
) -> List[Dict[str, Any]]:
    g_dcd = gl_dcd.strip() or "429"
    active_lines = [l for l in gl_lines if (l.get("status") or "A") == "A"]
    if not active_lines:
        raise HTTPException(status_code=400, detail={"message": "ต้องมีรายการลงบัญชีอย่างน้อย 1 บรรทัด", "field": "gl_lines"})

    tot_dr = sum(_d2(l.get("debit")) for l in active_lines)
    tot_cr = sum(_d2(l.get("credit")) for l in active_lines)
    if abs(tot_dr - tot_cr) >= Decimal("0.01"):
        raise HTTPException(
            status_code=400,
            detail={"message": f"ยอดเดบิต ({tot_dr:,.2f}) และยอดเครดิต ({tot_cr:,.2f}) ไม่สมดุลกัน", "field": "gl_lines"},
        )

    delete_gl_voucher_lines(db, yar, cmp, brn, prd, dno, ref_dcd=ref_dcd, gl_dcd=g_dcd)
    now = datetime.now()
    udt = int(f"{now.day:02d}{now.month:02d}{str(now.year)[-2:]}")
    tim = int(now.strftime("%H%M%S"))

    saved: List[Dict[str, Any]] = []
    for idx, line in enumerate(gl_lines, start=1):
        sts = (line.get("status") or "A").strip() or "A"
        dr = _d2(line.get("debit"))
        cr = _d2(line.get("credit"))
        if sts == "A":
            if (dr == 0 and cr == 0) or (dr > 0 and cr > 0):
                raise HTTPException(status_code=400, detail={"message": "กรุณาระบุยอดเดบิตหรือเครดิตเพียงฝั่งเดียวในแต่ละบรรทัด", "field": "gl_lines"})
        pfx = (line.get("prefix") or "").replace("-", "").strip().ljust(6)[:6]
        acc = (line.get("account_code") or "").replace("-", "").strip().ljust(7)[:7]
        validate_org_prefix(db, cmp, pfx)
        lookup_account_name(db, cmp, acc)
        dcr = "D" if dr > 0 else "C"
        amt = float(dr if dr > 0 else cr)
        nar = (line.get("narration") or "")[:60]
        rvc = (line.get("ref_vendor") or "")[:7]
        chq = (line.get("cheque_no") or "")[:12]

        for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
            db.execute(text(f"""
                INSERT INTO iszdta."{tbl}" (
                    "STS{sfx}", "YAR{sfx}", "CMP{sfx}", "BRN{sfx}", "PRD{sfx}", "DCD{sfx}", "DNO{sfx}", "SEQ{sfx}",
                    "BAT{sfx}", "DDT{sfx}", "NAR{sfx}", "RVC{sfx}", "RCD{sfx}", "RNO{sfx}", "RSQ{sfx}", "RDT{sfx}",
                    "PFX{sfx}", "AGP{sfx}", "ASG{sfx}", "ATP{sfx}", "ARN{sfx}", "DCR{sfx}", "AMT{sfx}",
                    "CHQ{sfx}", "BNO{sfx}", "VAT{sfx}", "LNK{sfx}", "USR{sfx}", "UDT{sfx}", "TIM{sfx}"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :prd, :gl_dcd, :dno, :seq,
                    0, :ddt, :nar, :rvc, :rcd, :rno, 1, :ddt,
                    :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
                    :chq, 0, 'N', 'N', 'WEBUSER', :udt, :tim
                )
            """), {
                "sts": sts, "yar": yar, "cmp": cmp, "brn": brn, "prd": prd, "gl_dcd": g_dcd, "dno": dno, "seq": idx,
                "ddt": ddt, "nar": nar, "rvc": rvc, "rcd": ref_dcd, "rno": str(dno),
                "pfx": pfx, "agp": acc[0], "asg": acc[1], "atp": acc[2:4], "arn": acc[4:7],
                "dcr": dcr, "amt": amt, "chq": chq, "udt": udt, "tim": tim,
            })
        saved.append({**line, "seq": idx, "status": sts})
    return saved


def load_gl_voucher_lines(
    db: Session,
    yar: int,
    cmp: str,
    brn: str,
    prd: int,
    dno: int,
    ref_dcd: Optional[str] = None,
    gl_dcd: str = "429",
) -> List[Dict[str, Any]]:
    params: Dict[str, Any] = {"yar": yar, "cmp": cmp, "brn": brn, "prd": prd, "dno": dno, "gl_dcd": gl_dcd.strip()}
    rcd_filter = ""
    if ref_dcd:
        params["rcd"] = ref_dcd.strip()
        rcd_filter = ' AND TRIM(g."RCDGT1")=:rcd'
    rows = db.execute(text(f"""
        SELECT g."SEQGT1" AS seq, g."STSGT1" AS status, TRIM(g."PFXGT1") AS prefix,
               CONCAT(TRIM(g."AGPGT1"), TRIM(g."ASGGT1"), LPAD(TRIM(g."ATPGT1"), 2, '0'), LPAD(TRIM(g."ARNGT1"), 2, '0')) AS account_code,
               TRIM(a."TNMAC1") AS account_name, g."DCRGT1" AS dcr, COALESCE(g."AMTGT1", 0) AS amt,
               TRIM(g."NARGT1") AS narration, TRIM(g."CHQGT1") AS cheque_no, TRIM(g."RVCGT1") AS ref_vendor
        FROM iszdta."GSKGT1" g
        LEFT JOIN iszdta."GSKAC1" a
            ON a."CMPAC1" = g."CMPGT1" AND a."AGPAC1" = g."AGPGT1" AND a."ASGAC1" = g."ASGGT1"
           AND a."ATPAC1" = g."ATPGT1" AND TRIM(a."ARNAC1") = TRIM(g."ARNGT1")
        WHERE g."YARGT1"=:yar AND g."CMPGT1"=:cmp AND g."BRNGT1"=:brn AND g."PRDGT1"=:prd
          AND TRIM(g."DCDGT1")=:gl_dcd AND g."DNOGT1"=:dno{rcd_filter}
        ORDER BY g."SEQGT1" ASC
    """), params).mappings().fetchall()
    return [{
        "seq": int(r["seq"] or 0),
        "status": str(r["status"] or "A").strip(),
        "prefix": str(r["prefix"] or "").strip(),
        "account_code": str(r["account_code"] or "").strip(),
        "account_name": str(r["account_name"] or "").strip(),
        "debit": float(r["amt"] or 0) if str(r["dcr"] or "").strip() == "D" else 0.0,
        "credit": float(r["amt"] or 0) if str(r["dcr"] or "").strip() == "C" else 0.0,
        "narration": str(r["narration"] or "").strip(),
        "cheque_no": str(r["cheque_no"] or "").strip(),
        "ref_vendor": str(r["ref_vendor"] or "").strip(),
    } for r in rows]


def get_asset_vat_rate(db: Session, vat_code: str = "5") -> Decimal:
    row = db.execute(text("""
        SELECT COALESCE("VA2CDE", 7.00) FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'VA' AND TRIM("CNOCDE") = :c
        LIMIT 1
    """), {"c": vat_code.strip()}).fetchone()
    if row and row[0] is not None and Decimal(str(row[0])) > 0:
        return Decimal(str(row[0])).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return Decimal("7.00")


def resolve_org_prefix(db: Session, cmp: str, desired_pfx: str, fallback_pfx: str = "0000") -> str:
    for candidate in (desired_pfx, fallback_pfx, "0000"):
        clean = (candidate or "").replace("-", "").strip()
        if len(clean) < 4:
            continue
        div, dep, sec = clean[:2], clean[2:4], clean[4:6].strip()
        row = db.execute(text("""
            SELECT 1 FROM iszdta."GSKORG"
            WHERE "CMPORG" = :cmp AND "DIVORG" = :div AND "DEPORG" = :dep
              AND (:sec = '' AND ("SECORG" IS NULL OR TRIM("SECORG") = '') OR "SECORG" = :sec)
            LIMIT 1
        """), {"cmp": cmp, "div": div, "dep": dep, "sec": sec}).fetchone()
        if row:
            return clean.ljust(6)[:6]
    return "0000  "


def search_customers_for_voucher(
    db: Session,
    search: Optional[str] = None,
    limit: int = 500,
) -> List[Dict[str, Any]]:
    where = ['COALESCE(NULLIF(TRIM("STSCM1"), \'\'), \'A\') != \'I\'']
    params: Dict[str, Any] = {"limit": limit}
    if search and search.strip():
        params["s"] = f"%{search.strip().lower()}%"
        where.append('(LOWER("CNOCM1") LIKE :s OR LOWER("TNMCM1") LIKE :s)')
    rows = db.execute(text(f"""
        SELECT TRIM("CNOCM1") AS code, TRIM("TNMCM1") AS name,
               TRIM(COALESCE("TA1CM1", '')) AS address1, TRIM(COALESCE("TA2CM1", '')) AS address2
        FROM iszdta."BIKCM1"
        WHERE {' AND '.join(where)}
        ORDER BY code
        LIMIT :limit
    """), params).mappings().fetchall()
    return [dict(r) for r in rows]
