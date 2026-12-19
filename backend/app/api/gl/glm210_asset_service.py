"""
GLM210 Sub-Ledger Service for Fixed Assets (LINK#=3 Add Asset / SCRN23-24 & LINK#=4 Dispose Asset / SCRN25-26)
Replicates AS/400 R013, RCPTN1, R014, R015, R016, RCPTN2, CALAS1, CALSAL, SIMCAL, SCHAST, SCHDPR:
  - LINK#=3 -> BIKAS2 (RCDAS2='603') + BIKCDE.VA1CDE + BIKAS1 annual depreciation schedule
  - LINK#=4 -> BIKAS2 (RCDAS2='604' Selling / '605' Damage) + updates original '603' (VUPAS2='D') & BIKAS1
"""
import math
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ddmmyy_to_yymmdd,
    ebcdic_order_expr,
    get_account_row,
    make_compact_account_code,
    make_full_account_code,
    normalize_status,
    parse_account_parts,
    yymmdd_to_ddmmyy,
)


def _parse_yymmdd(raw: Any, label: str = "วันที่", fallback: int = 0) -> int:
    if raw is None:
        return fallback
    if isinstance(raw, int):
        return raw if raw > 0 else fallback
    s = str(raw).strip()
    if not s:
        return fallback
    if "/" in s:
        return ddmmyy_to_yymmdd(s, label)
    if "-" in s and len(s.split("-")[0]) == 4:
        yyyy, mm, dd = [int(x) for x in s.split("-")]
        if yyyy > 2400:
            yyyy -= 543
        date(yyyy, mm, dd)
        return (yyyy % 100) * 10000 + mm * 100 + dd
    if s.isdigit() and len(s) in (5, 6):
        z = s.zfill(6)
        date(2000 + int(z[0:2]), int(z[2:4]), int(z[4:6]))
        return int(z)
    raise HTTPException(status_code=400, detail=f"{label}ไม่ถูกต้อง กรุณาระบุรูปแบบ วัน/เดือน/ปี")


def _yymmdd_to_date(val: int) -> date:
    s = str(int(val)).zfill(6)
    return date(2000 + int(s[0:2]), int(s[2:4]), int(s[4:6]))


def _date_to_yymmdd(dt: date) -> int:
    return (dt.year % 100) * 10000 + dt.month * 100 + dt.day


def _days_in_month(yy: int, mm: int) -> int:
    if mm == 2:
        return 29 if (2000 + yy) % 4 == 0 else 28
    if mm in (4, 6, 9, 11):
        return 30
    return 31


def prev_day_yymmdd(yymmdd: int) -> int:
    if not yymmdd or yymmdd <= 0:
        return 0
    return _date_to_yymmdd(_yymmdd_to_date(yymmdd) - timedelta(days=1))


def next_day_yymmdd(yymmdd: int) -> int:
    if not yymmdd or yymmdd <= 0:
        return 0
    return _date_to_yymmdd(_yymmdd_to_date(yymmdd) + timedelta(days=1))


def calc_end_date_yymmdd(start_yymmdd: int, years: int) -> int:
    if not start_yymmdd or start_yymmdd <= 0:
        return 0
    if int(years or 0) <= 0:
        return start_yymmdd
    dt = _yymmdd_to_date(start_yymmdd)
    target_year = dt.year + int(years)
    last_day = _days_in_month(target_year % 100, dt.month)
    end_base = date(target_year, dt.month, min(dt.day, last_day))
    return _date_to_yymmdd(end_base - timedelta(days=1))


def count_inclusive_days(start_yymmdd: int, end_yymmdd: int) -> int:
    if not start_yymmdd or not end_yymmdd or end_yymmdd < start_yymmdd:
        return 0
    return (_yymmdd_to_date(end_yymmdd) - _yymmdd_to_date(start_yymmdd)).days + 1


def get_branch_asset_prefix(cmp: str, brn: str) -> str:
    c = (cmp or "").strip()
    b = (brn or "").strip()
    if c == "77":
        return {"00": "RB", "01": "PB"}.get(b, "")
    return {"00": "RY", "01": "PD", "02": "BP"}.get(b, "")


def format_asset_barcode(asb: str, ast: str, dep: str, ser: int, rdv_yymmdd: int) -> str:
    s_dt = str(int(rdv_yymmdd or 0)).zfill(6)
    mm, yy = s_dt[2:4], s_dt[0:2]
    return f"{asb[:2]}{ast[:2]}{dep[:2]}{ast[2:4]}-{int(ser):04d}-{mm}{yy}"[:20]


def list_asset_subtypes(
    db: Session,
    company_code: str,
    branch_code: str,
    asset_group: str,
    search: str = "",
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    brn = (branch_code or "00").strip() or "00"
    asb = (asset_group or "").strip().upper()
    if not asb:
        return {"branch_prefix": get_branch_asset_prefix(cmp, brn), "items": []}

    wast = get_branch_asset_prefix(cmp, brn)
    order_sql = ebcdic_order_expr('"CNOCDE"')
    rows = db.execute(
        text(
            f"""
            SELECT TRIM(COALESCE("CNOCDE", '')) AS code,
                   TRIM(COALESCE("TNMCDE", '')) AS thai_name,
                   TRIM(COALESCE("ENMCDE", '')) AS eng_name,
                   COALESCE("VA1CDE", 0) AS last_ser
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '')) = '1'
              AND TRIM(COALESCE("CIDCDE", '')) = :cid
              AND COALESCE(NULLIF(TRIM("STSCDE"), ''), 'A') != 'I'
            ORDER BY {order_sql}
            """
        ),
        {"cid": asb},
    ).mappings().fetchall()

    pfx_rows = [r for r in rows if not wast or (r["code"] or "").startswith(wast)]
    base_rows = pfx_rows if pfx_rows else rows
    s_term = (search or "").strip().lower()
    items = []
    for r in base_rows:
        c = r["code"] or ""
        t = r["thai_name"] or r["eng_name"] or ""
        if s_term and s_term not in c.lower() and s_term not in t.lower():
            continue
        items.append(
            {
                "code": c,
                "thai_name": t,
                "next_serial": int(r["last_ser"] or 0) + 1,
            }
        )
    return {"branch_prefix": wast, "items": items}


def simcal_accumulated_depreciation(
    db: Session,
    cmp: str,
    brn: str,
    asb: str,
    ast: str,
    ser: int,
    dispose_yymmdd: int,
) -> Tuple[float, float, int]:
    """Replicate AS/400 SIMCAL: return (total_accum_depr, prorated_month_amt, disp_month)."""
    if not dispose_yymmdd or dispose_yymmdd <= 0:
        return 0.0, 0.0, 0
    rows = db.execute(
        text(
            """
            SELECT * FROM iszdta."BIKAS1"
            WHERE TRIM(COALESCE("CMPAS1", '')) = :cmp
              AND TRIM(COALESCE("BRNAS1", '')) = :brn
              AND TRIM(COALESCE("ASBAS1", '')) = :asb
              AND TRIM(COALESCE("ASTAS1", '')) = :ast
              AND "SERAS1" = :ser
            ORDER BY "STDAS1" ASC, "YPSAS1" ASC
            """
        ),
        {"cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": int(ser)},
    ).mappings().fetchall()

    d_yy = int(str(dispose_yymmdd).zfill(6)[0:2])
    d_mm = int(str(dispose_yymmdd).zfill(6)[2:4])
    d_dd = int(str(dispose_yymmdd).zfill(6)[4:6])
    total = 0.0
    prorated_m = 0.0

    for r in rows:
        sts = normalize_status(r["STSAS1"])
        if sts != "A":
            continue
        std = int(r["STDAS1"] or 0)
        end = int(r["ENDAS1"] or 0)
        if end == 999999 or std > dispose_yymmdd:
            break
        if end <= dispose_yymmdd:
            total += float(r["TATAS1"] or 0)
            continue
        # Disposal falls within [std, end)
        for m in range(1, d_mm):
            total += float(r[f"A{m:02d}AS1"] or 0)
        m_full = float(r[f"A{d_mm:02d}AS1"] or 0)
        st_str = str(std).zfill(6)
        st_yy, st_mm, st_dd = int(st_str[0:2]), int(st_str[2:4]), int(st_str[4:6])
        dim = _days_in_month(d_yy, d_mm)
        start_d = st_dd if (st_yy == d_yy and st_mm == d_mm) else 1
        nodays = max(1, dim - start_d + 1)
        passed = max(0, min(d_dd - start_d + 1, nodays))
        prorated_m = math.floor((m_full * passed / nodays) * 100.0) / 100.0
        total += prorated_m
        break

    return round(total, 2), round(prorated_m, 2), d_mm


def list_undisposed_assets(
    db: Session,
    company_code: str,
    branch_code: str = "",
    asset_group: str = "",
    dispose_date: str = "",
    search: str = "",
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    disp_dt = _parse_yymmdd(dispose_date, "วันที่จำหน่าย") if (dispose_date or "").strip() else _date_to_yymmdd(date.today())
    conds = [
        'TRIM(COALESCE("CMPAS2", \'\')) = :cmp',
        'TRIM(COALESCE("RCDAS2", \'\')) = \'603\'',
        'COALESCE(NULLIF(TRIM("STSAS2"), \'\'), \'A\') != \'I\'',
        'COALESCE(NULLIF(TRIM("VUPAS2"), \'\'), \'N\') != \'D\'',
    ]
    params: Dict[str, Any] = {"cmp": cmp}
    if (branch_code or "").strip():
        conds.append('TRIM(COALESCE("BRNAS2", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if (asset_group or "").strip():
        conds.append('TRIM(COALESCE("ASBAS2", \'\')) = :asb')
        params["asb"] = asset_group.strip().upper()
    if (search or "").strip():
        params["s"] = f"%{search.strip()}%"
        conds.append(
            '(TRIM(COALESCE("BARAS2", \'\')) ILIKE :s OR TRIM(COALESCE("PD1AS2", \'\')) ILIKE :s '
            'OR TRIM(COALESCE("ASTAS2", \'\')) ILIKE :s OR TRIM(COALESCE("RNOAS2", \'\')) ILIKE :s)'
        )

    rows = db.execute(
        text(
            f"""
            SELECT "CMPAS2", "BRNAS2", "DEPAS2", "RNOAS2", "RDVAS2", "VNOAS2",
                   "AGPAS2", "ASGAS2", "ATPAS2", "ARNAS2", "TNMAS2",
                   "ASBAS2", "ASTAS2", "SERAS2", "BARAS2", "STDAS2", "FDTAS2",
                   "CSTAS2", "SALAS2", "PD1AS2", "PD2AS2", "ABBAS2"
            FROM iszdta."BIKAS2"
            WHERE {" AND ".join(conds)}
            ORDER BY "ASBAS2" ASC, "ASTAS2" ASC, "SERAS2" DESC
            LIMIT 200
            """
        ),
        params,
    ).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    for r in rows:
        asb = (r["ASBAS2"] or "").strip()
        ast = (r["ASTAS2"] or "").strip()
        ser = int(r["SERAS2"] or 0)
        brn = (r["BRNAS2"] or "").strip()
        cost = round(float(r["CSTAS2"] or 0), 2)
        depr, _, _ = simcal_accumulated_depreciation(db, cmp, brn, asb, ast, ser, disp_dt)
        acc_code = make_compact_account_code(r["AGPAS2"], r["ASGAS2"], r["ATPAS2"], r["ARNAS2"])
        items.append(
            {
                "branch_code": brn,
                "dept_code": (r["DEPAS2"] or "").strip(),
                "asset_group": asb,
                "asset_type": ast,
                "asset_serial": ser,
                "barcode": (r["BARAS2"] or "").strip(),
                "account_code": acc_code,
                "account_name": (r["TNMAS2"] or "").strip(),
                "vendor_code": (r["VNOAS2"] or "").strip(),
                "tax_invoice_no": (r["RNOAS2"] or "").strip(),
                "tax_invoice_date_formatted": yymmdd_to_ddmmyy(int(r["RDVAS2"] or 0)),
                "start_date_formatted": yymmdd_to_ddmmyy(int(r["STDAS2"] or 0)),
                "cost_amount": cost,
                "depreciated_amt": depr,
                "net_value": round(cost - depr, 2),
                "desc1": (r["PD1AS2"] or "").strip(),
                "desc2": (r["PD2AS2"] or "").strip(),
            }
        )
    return {"items": items}


def _insert_bikas1_row(db: Session, row: Dict[str, Any]) -> None:
    db.execute(
        text(
            """
            INSERT INTO iszdta."BIKAS1" (
                "STSAS1", "CMPAS1", "BRNAS1", "DEPAS1", "ASBAS1", "ASTAS1", "SERAS1",
                "YPSAS1", "STDAS1", "ENDAS1", "YARAS1", "TYPAS1",
                "CSTAS1", "ADPAS1", "ADTAS1", "SALAS1", "PD1AS1", "PD2AS1",
                "RCDAS1", "RNOAS1", "RSQAS1", "RDVAS1",
                "A01AS1", "A02AS1", "A03AS1", "A04AS1", "A05AS1", "A06AS1",
                "A07AS1", "A08AS1", "A09AS1", "A10AS1", "A11AS1", "A12AS1",
                "TATAS1", "SDTAS1", "EDTAS1", "VNOAS1", "BARAS1"
            ) VALUES (
                :sts, :cmp, :brn, :dep, :asb, :ast, :ser,
                :yps, :std, :end, :yar, :typ,
                :cst, :adp, :adt, :sal, :pd1, :pd2,
                :rcd, :rno, :rsq, :rdv,
                :a01, :a02, :a03, :a04, :a05, :a06,
                :a07, :a08, :a09, :a10, :a11, :a12,
                :tat, :sdt, :edt, :vno, :bar
            )
            """
        ),
        row,
    )


def generate_bikas1_schedule(db: Session, as2: Dict[str, Any]) -> None:
    """Replicate AS/400 CALAS1 + CALSAL to build BIKAS1 annual depreciation rows."""
    cmp, brn = as2["CMPAS2"], as2["BRNAS2"]
    asb, ast, ser = as2["ASBAS2"], as2["ASTAS2"], int(as2["SERAS2"])
    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKAS1"
            WHERE TRIM(COALESCE("CMPAS1", '')) = :cmp
              AND TRIM(COALESCE("BRNAS1", '')) = :brn
              AND TRIM(COALESCE("ASBAS1", '')) = :asb
              AND TRIM(COALESCE("ASTAS1", '')) = :ast
              AND "SERAS1" = :ser
            """
        ),
        {"cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": ser},
    )

    std2 = int(as2["STDAS2"] or 0)
    end2 = int(as2["FDTAS2"] or as2["ENDAS2"] or 0)
    yar = int(as2["YARAS2"] or 0)
    cst = float(as2["CSTAS2"] or 0)
    sal = float(as2["SALAS2"] or 0)
    adp = float(as2.get("ADPAS2") or 0)

    base = {
        "sts": as2["STSAS2"], "cmp": cmp, "brn": brn, "dep": as2["DEPAS2"],
        "asb": asb, "ast": ast, "ser": ser, "yar": yar, "typ": as2["TYPAS2"],
        "cst": round(cst, 2), "sal": round(sal, 2),
        "pd1": as2["PD1AS2"], "pd2": as2["PD2AS2"],
        "rcd": as2["RCDAS2"], "rno": as2["RNOAS2"], "rsq": int(as2["RSQAS2"] or 1),
        "rdv": int(as2["RDVAS2"] or 0), "vno": as2["VNOAS2"], "bar": as2["BARAS2"],
    }

    if yar <= 0 or std2 <= 0 or end2 <= 0:
        row = {
            **base, "yps": 1, "std": std2, "end": 999999,
            "adp": round(adp, 2), "adt": int(as2.get("ADTAS2") or 0),
            **{f"a{m:02d}": 0.0 for m in range(1, 13)},
            "tat": 0.0, "sdt": std2, "edt": end2,
        }
        _insert_bikas1_row(db, row)
        return

    wdays = max(1, count_inclusive_days(std2, end2))
    wdamt = round((cst - adp) / wdays, 3)
    s_dt = _yymmdd_to_date(std2)
    e_dt = _yymmdd_to_date(end2)
    cur_start = s_dt
    wnum = 0
    wnum2 = 0
    as1_tat = 0.0
    first_month = True

    while wnum2 < wdays and cur_start <= e_dt:
        wnum += 1
        yy = cur_start.year % 100
        yr_end = date(cur_start.year, 12, 31)
        row_end = min(yr_end, e_dt)
        months = {f"a{m:02d}": 0.0 for m in range(1, 13)}
        last_m = cur_start.month
        for m in range(cur_start.month, 13):
            dim = _days_in_month(yy, m)
            wwdd = (dim - cur_start.day + 1) if first_month else dim
            first_month = False
            if wnum2 + wwdd >= wdays:
                wwdd = max(0, min(e_dt.day, wdays - wnum2))
            amt_m = math.floor((wwdd * wdamt) * 100.0) / 100.0
            months[f"a{m:02d}"] = round(amt_m, 2)
            last_m = m
            wnum2 += wwdd
            if wnum2 >= wdays or date(cur_start.year, m, 1) >= date(e_dt.year, e_dt.month, 1):
                break

        tat = round(sum(months.values()), 2)
        as1_tat = round(as1_tat + tat, 2)
        if wnum2 >= wdays:
            diff = round(as1_tat + adp - cst, 2)
            adj_m = last_m if (months[f"a{last_m:02d}"] > 0 or last_m == 1) else last_m - 1
            months[f"a{adj_m:02d}"] = round(months[f"a{adj_m:02d}"] - diff - sal, 2)
            tat = round(tat - diff - sal, 2)

        _insert_bikas1_row(
            db,
            {
                **base, "yps": wnum, "std": _date_to_yymmdd(cur_start),
                "end": _date_to_yymmdd(row_end),
                "adp": round(adp if wnum == 1 else 0.0, 2),
                "adt": int(as2.get("ADTAS2") or 0) if wnum == 1 else 0,
                **months, "tat": tat, "sdt": std2, "edt": end2,
            },
        )
        cur_start = date(cur_start.year + 1, 1, 1)

    # CALSAL: post-life salvage row
    _insert_bikas1_row(
        db,
        {
            **base, "yps": wnum + 1, "std": next_day_yymmdd(end2), "end": 999999,
            "adp": 0.0, "adt": 0, **{f"a{m:02d}": 0.0 for m in range(1, 13)},
            "tat": 0.0, "sdt": std2, "edt": end2,
        },
    )


def load_asset_subledgers(
    db: Session,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
    doc_date: Optional[int] = None,
) -> Dict[int, Dict[str, Any]]:
    conds = [
        'TRIM(COALESCE("CMPAS2", \'\')) = :cmp',
        'TRIM(COALESCE("RDCAS2", \'\')) = :dcd',
        '"RDNAS2" = :dno',
    ]
    params: Dict[str, Any] = {"cmp": cmp, "dcd": dcd, "dno": int(doc_no)}
    if doc_date and int(doc_date) > 0:
        conds.append('"RDTAS2" = :rdt')
        params["rdt"] = int(doc_date)
    rows = db.execute(
        text(
            f"""
            SELECT * FROM iszdta."BIKAS2"
            WHERE {" AND ".join(conds)}
            ORDER BY "RSEAS2" ASC, "RSQAS2" ASC
            """
        ),
        params,
    ).mappings().fetchall()
    if not rows:
        return {}

    grouped: Dict[int, List[Dict[str, Any]]] = {}
    for r in rows:
        seq = int(r["RSEAS2"] or 0)
        if seq <= 0:
            continue
        rcd = (r["RCDAS2"] or "").strip()
        vno = (r["VNOAS2"] or "").strip()
        asb = (r["ASBAS2"] or "").strip()
        ast = (r["ASTAS2"] or "").strip()
        ser = int(r["SERAS2"] or 0)
        typ = (r["TYPAS2"] or "").strip() or "101"
        brn2 = (r["BRNAS2"] or "").strip() or brn
        std_val = int(r["STDAS2"] or 0)

        v_row = None
        if vno:
            v_row = db.execute(
                text('SELECT TRIM(COALESCE("TNMVM1", \'\')) AS tnm FROM iszdta."BIKVM1" WHERE TRIM(COALESCE("VNOVM1", \'\')) = :v LIMIT 1'),
                {"v": vno},
            ).mappings().first()
        st_row = None
        if asb and ast:
            st_row = db.execute(
                text(
                    'SELECT TRIM(COALESCE("TNMCDE", \'\')) AS tnm FROM iszdta."BIKCDE" '
                    'WHERE TRIM(COALESCE("FMTCDE", \'\')) = \'1\' AND TRIM(COALESCE("CIDCDE", \'\')) = :asb '
                    'AND TRIM(COALESCE("CNOCDE", \'\')) = :ast LIMIT 1'
                ),
                {"asb": asb, "ast": ast},
            ).mappings().first()
        dp_row = None
        if typ:
            dp_row = db.execute(
                text(
                    'SELECT TRIM(COALESCE("TNMCDE", \'\')) AS tnm FROM iszdta."BIKCDE" '
                    'WHERE TRIM(COALESCE("FMTCDE", \'\')) = \'1\' AND TRIM(COALESCE("CIDCDE", \'\')) = \'DE\' '
                    'AND TRIM(COALESCE("CNOCDE", \'\')) = :typ LIMIT 1'
                ),
                {"typ": typ},
            ).mappings().first()

        is_disp = rcd in ("604", "605")
        depr_amt = 0.0
        if is_disp and std_val > 0 and asb and ast and ser > 0:
            depr_amt, _, _ = simcal_accumulated_depreciation(db, cmp, brn2, asb, ast, ser, std_val)

        acc_compact = make_compact_account_code(r["AGPAS2"], r["ASGAS2"], r["ATPAS2"], r["ARNAS2"])
        item = {
            "sub_seq": int(r["RSQAS2"] or 1),
            "status": normalize_status(r["STSAS2"]),
            "doc_type": "2" if rcd == "605" else "1",
            "branch_code": brn2,
            "dept_code": (r["DEPAS2"] or "").strip(),
            "tax_invoice_no": (r["RNOAS2"] or "").strip(),
            "tax_invoice_date": yymmdd_to_ddmmyy(int(r["RDVAS2"] or 0)),
            "partner_code": vno,
            "partner_name": (v_row["tnm"] if v_row else "") or "",
            "account_code": acc_compact,
            "account_name": (r["TNMAS2"] or "").strip(),
            "asset_group": asb,
            "asset_type": ast,
            "asset_type_name": (st_row["tnm"] if st_row else "") or "",
            "asset_serial": ser,
            "barcode": (r["BARAS2"] or "").strip(),
            "dep_type": typ,
            "dep_type_name": (dp_row["tnm"] if dp_row else "") or "",
            "start_date": yymmdd_to_ddmmyy(std_val),
            "end_date": yymmdd_to_ddmmyy(int(r["FDTAS2"] or r["ENDAS2"] or 0)),
            "useful_life": int(r["YARAS2"] or 0),
            "base_amount": round(float(r["CSTAS2"] or 0), 2),
            "salvage_value": round(float(r["SALAS2"] or 0), 2),
            "depreciated_amt": depr_amt,
            "asset_name": (r["PD1AS2"] or "").strip(),
            "asset_desc2": (r["PD2AS2"] or "").strip(),
            "rcd_code": rcd,
        }
        grouped.setdefault(seq, []).append(item)

    out: Dict[int, Dict[str, Any]] = {}
    for seq, items in grouped.items():
        first = items[0]
        lt = "4" if first.get("rcd_code") in ("604", "605") else "3"
        out[seq] = {"link_type": lt, **first, "asset_items": items}
    return out


def _restore_original_603_from_disposal(db: Session, cmp: str, brn: str, asb: str, ast: str, ser: int) -> None:
    orig = db.execute(
        text(
            """
            SELECT * FROM iszdta."BIKAS2"
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("BRNAS2", '')) = :brn
              AND TRIM(COALESCE("RCDAS2", '')) = '603'
              AND TRIM(COALESCE("ASBAS2", '')) = :asb
              AND TRIM(COALESCE("ASTAS2", '')) = :ast
              AND "SERAS2" = :ser
            LIMIT 1
            """
        ),
        {"cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": int(ser)},
    ).mappings().first()
    if not orig:
        return
    fdt = int(orig["FDTAS2"] or 0)
    db.execute(
        text(
            """
            UPDATE iszdta."BIKAS2"
            SET "ENDAS2" = :fdt, "NDYAS2" = 0, "VUPAS2" = 'N'
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("BRNAS2", '')) = :brn
              AND TRIM(COALESCE("RCDAS2", '')) = '603'
              AND TRIM(COALESCE("ASBAS2", '')) = :asb
              AND TRIM(COALESCE("ASTAS2", '')) = :ast
              AND "SERAS2" = :ser
            """
        ),
        {"fdt": fdt, "cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": int(ser)},
    )
    restored = {k: (v.strip() if isinstance(v, str) else v) for k, v in dict(orig).items()}
    restored["ENDAS2"] = fdt
    restored["VUPAS2"] = "N"
    generate_bikas1_schedule(db, restored)


def delete_or_restore_asset_links(
    db: Session,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
    doc_date: Optional[int] = None,
) -> Dict[Tuple[int, int, str, str], int]:
    """Delete prior BIKAS2 rows on PUT; preserve serials for '603' and restore original '603'+'BIKAS1' for '604'/'605'."""
    params: Dict[str, Any] = {"cmp": cmp, "dcd": dcd, "dno": int(doc_no)}
    rdt_cond = ""
    if doc_date and int(doc_date) > 0:
        rdt_cond = ' AND "RDTAS2" = :rdt'
        params["rdt"] = int(doc_date)
    rows = db.execute(
        text(
            f"""
            SELECT "RCDAS2", "RSEAS2", "RSQAS2", "BRNAS2", "ASBAS2", "ASTAS2", "SERAS2"
            FROM iszdta."BIKAS2"
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("RDCAS2", '')) = :dcd
              AND "RDNAS2" = :dno{rdt_cond}
            """
        ),
        params,
    ).mappings().fetchall()

    preserved: Dict[Tuple[int, int, str, str], int] = {}
    for r in rows:
        rcd = (r["RCDAS2"] or "").strip()
        seq = int(r["RSEAS2"] or 0)
        sub_seq = int(r["RSQAS2"] or 1)
        brn2 = (r["BRNAS2"] or "").strip() or brn
        asb = (r["ASBAS2"] or "").strip()
        ast = (r["ASTAS2"] or "").strip()
        ser = int(r["SERAS2"] or 0)
        if rcd in ("604", "605"):
            _restore_original_603_from_disposal(db, cmp, brn2, asb, ast, ser)
        else:
            if seq > 0 and asb and ast and ser > 0:
                preserved[(seq, sub_seq, asb, ast)] = ser
            db.execute(
                text(
                    """
                    DELETE FROM iszdta."BIKAS1"
                    WHERE TRIM(COALESCE("CMPAS1", '')) = :cmp AND TRIM(COALESCE("BRNAS1", '')) = :brn
                      AND TRIM(COALESCE("ASBAS1", '')) = :asb AND TRIM(COALESCE("ASTAS1", '')) = :ast
                      AND "SERAS1" = :ser
                    """
                ),
                {"cmp": cmp, "brn": brn2, "asb": asb, "ast": ast, "ser": ser},
            )

    db.execute(
        text(
            f"""
            DELETE FROM iszdta."BIKAS2"
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("RDCAS2", '')) = :dcd
              AND "RDNAS2" = :dno{rdt_cond}
            """
        ),
        params,
    )
    return preserved


def cancel_asset_links(
    db: Session, cmp: str, brn: str, dcd: str, doc_no: int, udt: int, tim: int,
    doc_date: Optional[int] = None,
) -> None:
    params: Dict[str, Any] = {"cmp": cmp, "dcd": dcd, "dno": int(doc_no)}
    rdt_cond = ""
    if doc_date and int(doc_date) > 0:
        rdt_cond = ' AND "RDTAS2" = :rdt'
        params["rdt"] = int(doc_date)
    rows = db.execute(
        text(
            f"""
            SELECT "RCDAS2", "BRNAS2", "ASBAS2", "ASTAS2", "SERAS2"
            FROM iszdta."BIKAS2"
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("RDCAS2", '')) = :dcd
              AND "RDNAS2" = :dno{rdt_cond}
            """
        ),
        params,
    ).mappings().fetchall()
    for r in rows:
        rcd = (r["RCDAS2"] or "").strip()
        brn2 = (r["BRNAS2"] or "").strip() or brn
        asb = (r["ASBAS2"] or "").strip()
        ast = (r["ASTAS2"] or "").strip()
        ser = int(r["SERAS2"] or 0)
        if rcd in ("604", "605"):
            _restore_original_603_from_disposal(db, cmp, brn2, asb, ast, ser)
        else:
            db.execute(
                text(
                    'UPDATE iszdta."BIKAS1" SET "STSAS1" = \'I\' '
                    'WHERE TRIM(COALESCE("CMPAS1",\'\'))=:cmp AND TRIM(COALESCE("BRNAS1",\'\'))=:brn '
                    'AND TRIM(COALESCE("ASBAS1",\'\'))=:asb AND TRIM(COALESCE("ASTAS1",\'\'))=:ast AND "SERAS1"=:ser'
                ),
                {"cmp": cmp, "brn": brn2, "asb": asb, "ast": ast, "ser": ser},
            )
    db.execute(
        text(
            f"""
            UPDATE iszdta."BIKAS2"
            SET "STSAS2" = 'I', "USRAS2" = 'WEBUSER', "UPDAS2" = :udt, "TIMAS2" = :tim
            WHERE TRIM(COALESCE("CMPAS2", '')) = :cmp
              AND TRIM(COALESCE("RDCAS2", '')) = :dcd
              AND "RDNAS2" = :dno{rdt_cond}
            """
        ),
        {**params, "udt": udt, "tim": tim},
    )


def _insert_bikas2_row(db: Session, row: Dict[str, Any]) -> None:
    db.execute(
        text(
            """
            INSERT INTO iszdta."BIKAS2" (
                "STSAS2", "CMPAS2", "BRNAS2", "DEPAS2", "RCDAS2", "RNOAS2", "RSQAS2", "RDVAS2",
                "VNOAS2", "REGAS2", "AREAS2", "SUBAS2", "AMPAS2", "VTPAS2",
                "AGPAS2", "ASGAS2", "ATPAS2", "ARNAS2", "TNMAS2",
                "RDCAS2", "RDNAS2", "RSEAS2", "RDTAS2",
                "ASBAS2", "ASTAS2", "SERAS2", "BARAS2",
                "STDAS2", "ENDAS2", "FDTAS2", "NDYAS2", "AVRAS2", "YARAS2", "TYPAS2",
                "CSTAS2", "ADPAS2", "ADTAS2", "SALAS2", "PD1AS2", "PD2AS2",
                "USRAS2", "UPDAS2", "TIMAS2", "VUPAS2", "ABBAS2"
            ) VALUES (
                :STSAS2, :CMPAS2, :BRNAS2, :DEPAS2, :RCDAS2, :RNOAS2, :RSQAS2, :RDVAS2,
                :VNOAS2, :REGAS2, :AREAS2, :SUBAS2, :AMPAS2, :VTPAS2,
                :AGPAS2, :ASGAS2, :ATPAS2, :ARNAS2, :TNMAS2,
                :RDCAS2, :RDNAS2, :RSEAS2, :RDTAS2,
                :ASBAS2, :ASTAS2, :SERAS2, :BARAS2,
                :STDAS2, :ENDAS2, :FDTAS2, :NDYAS2, :AVRAS2, :YARAS2, :TYPAS2,
                :CSTAS2, :ADPAS2, :ADTAS2, :SALAS2, :PD1AS2, :PD2AS2,
                :USRAS2, :UPDAS2, :TIMAS2, :VUPAS2, :ABBAS2
            )
            """
        ),
        row,
    )


def _truncate_bikas1_on_disposal(
    db: Session, cmp: str, brn: str, asb: str, ast: str, ser: int,
    disp_dt: int, prorated_m: float, disp_mm: int,
) -> None:
    disp_yy = int(str(disp_dt).zfill(6)[0:2])
    as1_rows = db.execute(
        text(
            """
            SELECT * FROM iszdta."BIKAS1"
            WHERE TRIM(COALESCE("CMPAS1", '')) = :cmp AND TRIM(COALESCE("BRNAS1", '')) = :brn
              AND TRIM(COALESCE("ASBAS1", '')) = :asb AND TRIM(COALESCE("ASTAS1", '')) = :ast
              AND "SERAS1" = :ser
            ORDER BY "YPSAS1" ASC
            """
        ),
        {"cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": ser},
    ).mappings().fetchall()
    for r in as1_rows:
        yps = int(r["YPSAS1"] or 0)
        end1 = int(r["ENDAS1"] or 0)
        end_yy = int(str(end1).zfill(6)[0:2])
        if end1 < prev_day_yymmdd(disp_dt):
            continue
        months = {f"A{m:02d}AS1": float(r[f"A{m:02d}AS1"] or 0) for m in range(1, 13)}
        new_end = end1
        if end1 != 999999 and end_yy == disp_yy:
            new_end = disp_dt
            months[f"A{disp_mm:02d}AS1"] = round(prorated_m, 2)
            for m in range(disp_mm + 1, 13):
                months[f"A{m:02d}AS1"] = 0.0
        else:
            for m in range(1, 13):
                months[f"A{m:02d}AS1"] = 0.0
        tat = round(sum(months.values()), 2)
        set_cols = ", ".join(f'"{k}" = :{k}' for k in months)
        db.execute(
            text(
                f'UPDATE iszdta."BIKAS1" SET "ENDAS1" = :end1, {set_cols}, "TATAS1" = :tat '
                'WHERE TRIM(COALESCE("CMPAS1",\'\'))=:cmp AND TRIM(COALESCE("BRNAS1",\'\'))=:brn '
                'AND TRIM(COALESCE("ASBAS1",\'\'))=:asb AND TRIM(COALESCE("ASTAS1",\'\'))=:ast '
                'AND "SERAS1"=:ser AND "YPSAS1"=:yps'
            ),
            {"end1": new_end, **months, "tat": tat, "cmp": cmp, "brn": brn, "asb": asb, "ast": ast, "ser": ser, "yps": yps},
        )


def write_asset_subledger(
    db: Session, v: Dict[str, Any], doc_no: int, ln: Dict[str, Any],
    sl: Dict[str, Any], ltype: str, preserved_serials: Dict[Tuple[int, int, str, str], int],
    udt: int, tim: int,
) -> List[Dict[str, Any]]:
    raw_items = sl.get("asset_items") if isinstance(sl.get("asset_items"), list) and sl["asset_items"] else [sl]
    line_brn = ln["prefix_code"][:2] if len(ln["prefix_code"]) >= 2 else v["branch_code"]
    line_dep = ln["prefix_code"][2:4] if len(ln["prefix_code"]) >= 4 else "00"
    line_acc_compact = make_compact_account_code(ln["agp"], ln["asg"], ln["atp"], ln["arn"])
    created: List[Dict[str, Any]] = []
    total_add_cost = 0.0
    has_active_add = False
    total_disp_depr = 0.0
    has_active_disp = False

    for sub_idx, it in enumerate(raw_items, start=1):
        sts = normalize_status(it.get("status") or ln.get("status") or "A")
        brn2 = str(it.get("branch_code") or line_brn)[:2]
        dep2 = str(it.get("dept_code") or line_dep)[:2]
        rno = str(it.get("tax_invoice_no") or it.get("invoice_no") or ln.get("ref_doc_no") or format(doc_no, "06d")).strip()[:15]
        if not rno:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่ใบกำกับภาษี / เอกสารทรัพย์สิน")
        rdv = _parse_yymmdd(it.get("tax_invoice_date") or it.get("invoice_date"), "วันที่เอกสารทรัพย์สิน", v["doc_date"])
        vno = str(it.get("partner_code") or it.get("vendor_code") or ln.get("ref_code") or v.get("ref_code") or "").strip().upper()[:5]

        acc_str = str(it.get("account_code") or line_acc_compact).strip()
        agp, asg, atp, arn = parse_account_parts(acc_str)
        if not arn:
            agp, asg, atp, arn = ln["agp"], ln["asg"], ln["atp"], ln["arn"]
        acc_row = get_account_row(db, v["company_code"], agp, asg, atp, arn)
        acc_nm = str(it.get("account_name") or (acc_row or {}).get("thai_name") or "")[:40]

        asb = str(it.get("asset_group") or agp + asg).strip().upper()[:2]
        ast = str(it.get("asset_type") or "").strip().upper()[:4]
        if not asb or not ast:
            raise HTTPException(status_code=400, detail="กรุณาระบุหมวดทรัพย์สินและประเภททรัพย์สินให้ครบถ้วน")

        cde_ast = db.execute(
            text('SELECT COALESCE("VA1CDE", 0) AS v1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=:asb AND TRIM("CNOCDE")=:ast LIMIT 1'),
            {"asb": asb, "ast": ast},
        ).mappings().first()
        if not cde_ast:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสประเภททรัพย์สิน {asb}-{ast} ในฐานข้อมูล")

        v_geo = db.execute(
            text('SELECT TRIM(COALESCE("REGVM1",\'\')) AS reg, TRIM(COALESCE("AREVM1",\'\')) AS are, TRIM(COALESCE("SUBVM1",\'\')) AS sub, TRIM(COALESCE("VTPVM1",\'\')) AS vtp FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1")=:v LIMIT 1'),
            {"v": vno},
        ).mappings().first() if vno else None

        if ltype == "3":
            wast = get_branch_asset_prefix(v["company_code"], brn2)
            if wast and not ast.startswith(wast):
                raise HTTPException(status_code=400, detail=f"รหัสประเภททรัพย์สิน {ast} ไม่ตรงกับสาขา {brn2} (ต้องขึ้นต้นด้วย {wast})")
            typ = str(it.get("dep_type") or "101").strip()[:3]
            if not db.execute(text('SELECT 1 FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'DE\' AND TRIM("CNOCDE")=:t LIMIT 1'), {"t": typ}).first():
                raise HTTPException(status_code=400, detail=f"รหัสวิธีการคิดค่าเสื่อม {typ} ไม่ถูกต้อง")
            std_dt = _parse_yymmdd(it.get("start_date"), "วันที่เริ่มคิดค่าเสื่อม", rdv or v["doc_date"])
            yar = 0 if typ == "100" else int(it.get("useful_life") or 0)
            if typ != "100" and yar <= 0:
                raise HTTPException(status_code=400, detail="กรุณาระบุอายุการใช้งาน (ปี) มากกว่า 0")
            cst = round(float(it.get("base_amount") or it.get("cost_amount") or 0), 2)
            if cst <= 0:
                raise HTTPException(status_code=400, detail="กรุณาระบุราคาทุนทรัพย์สินมากกว่า 0")
            sal = cst if typ == "100" else round(float(it.get("salvage_value") or it.get("salvage_amount") or 1.0), 2)
            if sal == 0 and typ != "100":
                sal = 1.0
            pd1 = str(it.get("asset_name") or "").strip()[:50]
            pd2 = str(it.get("asset_desc2") or "").strip()[:50]
            if not pd1:
                raise HTTPException(status_code=400, detail="กรุณาระบุรายละเอียด / ชื่อทรัพย์สิน")

            ser = preserved_serials.get((ln["seq_no"], sub_idx, asb, ast)) or 0
            if ser <= 0:
                upd_cde = db.execute(
                    text('UPDATE iszdta."BIKCDE" SET "VA1CDE" = COALESCE("VA1CDE", 0) + 1 WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=:asb AND TRIM("CNOCDE")=:ast RETURNING COALESCE("VA1CDE", 1)'),
                    {"asb": asb, "ast": ast},
                ).scalar()
                ser = int(upd_cde or 1)

            end_dt = calc_end_date_yymmdd(std_dt, yar)
            adt_dt = prev_day_yymmdd(std_dt)
            wdays_avr = yar * 365 + (yar // 4)
            avr = round(cst / wdays_avr, 3) if wdays_avr > 0 else 0.0
            bar = format_asset_barcode(asb, ast, dep2, ser, rdv)
            row_as2 = {
                "STSAS2": sts, "CMPAS2": v["company_code"], "BRNAS2": brn2, "DEPAS2": dep2,
                "RCDAS2": "603", "RNOAS2": rno, "RSQAS2": sub_idx, "RDVAS2": rdv, "VNOAS2": vno,
                "REGAS2": (v_geo["reg"] if v_geo else "")[:1], "AREAS2": (v_geo["are"] if v_geo else "")[:1],
                "SUBAS2": (v_geo["sub"] if v_geo else "")[:1], "AMPAS2": "RC", "VTPAS2": (v_geo["vtp"] if v_geo else "")[:2],
                "AGPAS2": agp, "ASGAS2": asg, "ATPAS2": atp, "ARNAS2": arn, "TNMAS2": acc_nm,
                "RDCAS2": v["doc_code"], "RDNAS2": doc_no, "RSEAS2": ln["seq_no"], "RDTAS2": v["doc_date"],
                "ASBAS2": asb, "ASTAS2": ast, "SERAS2": ser, "BARAS2": bar,
                "STDAS2": std_dt, "ENDAS2": end_dt, "FDTAS2": end_dt, "NDYAS2": 0, "AVRAS2": avr,
                "YARAS2": yar, "TYPAS2": typ, "CSTAS2": cst, "ADPAS2": 0.0, "ADTAS2": adt_dt, "SALAS2": sal,
                "PD1AS2": pd1, "PD2AS2": pd2, "USRAS2": v["user_id"], "UPDAS2": udt, "TIMAS2": tim,
                "VUPAS2": "N", "ABBAS2": brn2,
            }
            if sts == "A":
                dup_as2 = db.execute(
                    text(
                        'SELECT 1 FROM iszdta."BIKAS2" '
                        'WHERE TRIM(COALESCE("CMPAS2",\'\'))=:cmp AND TRIM(COALESCE("RCDAS2",\'\'))=\'603\' '
                        'AND TRIM(COALESCE("RNOAS2",\'\'))=:rno AND "RSQAS2"=:rsq '
                        'AND COALESCE(NULLIF(TRIM("STSAS2"),\'\'), \'A\') != \'I\' LIMIT 1'
                    ),
                    {"cmp": v["company_code"], "rno": rno, "rsq": sub_idx},
                ).first()
                if dup_as2:
                    raise HTTPException(status_code=409, detail=f"เลขที่เอกสารทรัพย์สิน {rno} ลำดับ {sub_idx} (603) มีอยู่แล้วในระบบ")
            _insert_bikas2_row(db, row_as2)
            generate_bikas1_schedule(db, row_as2)
            if sts == "A":
                total_add_cost += cst
                has_active_add = True
            created.append({"link_type": "3", "asset": f"{asb}-{ast}-{ser}", "barcode": bar})
        else:
            ser = int(it.get("asset_serial") or 0)
            if ser <= 0:
                raise HTTPException(status_code=400, detail="กรุณาระบุลำดับทรัพย์สินที่ต้องการจำหน่าย")
            rcd_disp = "605" if str(it.get("doc_type") or "1") == "2" else "604"
            disp_dt = _parse_yymmdd(it.get("start_date"), "วันที่จำหน่าย / คิดค่าเสื่อมถึงวันที่", v["doc_date"])
            orig = db.execute(
                text('SELECT * FROM iszdta."BIKAS2" WHERE TRIM("CMPAS2")=:cmp AND TRIM("BRNAS2")=:brn AND TRIM("RCDAS2")=\'603\' AND TRIM("ASBAS2")=:asb AND TRIM("ASTAS2")=:ast AND "SERAS2"=:ser LIMIT 1'),
                {"cmp": v["company_code"], "brn": brn2, "asb": asb, "ast": ast, "ser": ser},
            ).mappings().first()
            if not orig:
                raise HTTPException(status_code=400, detail=f"ไม่พบข้อมูลทะเบียนซื้อทรัพย์สิน {asb}-{ast}-{ser} ในสาขา {brn2}")
            if (orig["VUPAS2"] or "").strip() == "D":
                raise HTTPException(status_code=400, detail=f"ทรัพย์สิน {asb}-{ast}-{ser} ถูกจำหน่ายไปแล้ว")
            accum, prorated_m, disp_mm = simcal_accumulated_depreciation(db, v["company_code"], brn2, asb, ast, ser, disp_dt)
            depr_amt = round(float(it.get("depreciated_amt") or accum or 0), 2)
            if sts == "A" and depr_amt <= 0:
                raise HTTPException(status_code=400, detail="กรุณาระบุยอดค่าเสื่อมราคาสะสมถึงวันจำหน่ายมากกว่า 0")
            pd1 = str(it.get("asset_name") or orig["PD1AS2"] or "").strip()[:50]
            pd2 = str(it.get("asset_desc2") or orig["PD2AS2"] or "").strip()[:50]
            bar = format_asset_barcode(asb, ast, dep2, ser, rdv)
            if sts == "A":
                dup_disp = db.execute(
                    text(
                        'SELECT 1 FROM iszdta."BIKAS2" '
                        'WHERE TRIM(COALESCE("CMPAS2",\'\'))=:cmp AND TRIM(COALESCE("RCDAS2",\'\'))=:rcd '
                        'AND TRIM(COALESCE("RNOAS2",\'\'))=:rno AND "RSQAS2"=:rsq '
                        'AND COALESCE(NULLIF(TRIM("STSAS2"),\'\'), \'A\') != \'I\' LIMIT 1'
                    ),
                    {"cmp": v["company_code"], "rcd": rcd_disp, "rno": rno, "rsq": sub_idx},
                ).first()
                if dup_disp:
                    raise HTTPException(status_code=409, detail=f"เลขที่เอกสารทรัพย์สิน {rno} ลำดับ {sub_idx} ({rcd_disp}) มีอยู่แล้วในระบบ")
            _insert_bikas2_row(
                db,
                {
                    "STSAS2": sts, "CMPAS2": v["company_code"], "BRNAS2": brn2, "DEPAS2": dep2,
                    "RCDAS2": rcd_disp, "RNOAS2": rno, "RSQAS2": sub_idx, "RDVAS2": rdv, "VNOAS2": vno,
                    "REGAS2": (v_geo["reg"] if v_geo else "")[:1], "AREAS2": (v_geo["are"] if v_geo else "")[:1],
                    "SUBAS2": (v_geo["sub"] if v_geo else "")[:1], "AMPAS2": "RC", "VTPAS2": (v_geo["vtp"] if v_geo else "")[:2],
                    "AGPAS2": agp, "ASGAS2": asg, "ATPAS2": atp, "ARNAS2": arn, "TNMAS2": acc_nm,
                    "RDCAS2": v["doc_code"], "RDNAS2": doc_no, "RSEAS2": ln["seq_no"], "RDTAS2": v["doc_date"],
                    "ASBAS2": asb, "ASTAS2": ast, "SERAS2": ser, "BARAS2": bar,
                    "STDAS2": disp_dt, "ENDAS2": disp_dt, "FDTAS2": disp_dt, "NDYAS2": 0, "AVRAS2": 0.0,
                    "YARAS2": 0, "TYPAS2": "", "CSTAS2": 0.0, "ADPAS2": 0.0, "ADTAS2": prev_day_yymmdd(disp_dt), "SALAS2": 0.0,
                    "PD1AS2": pd1, "PD2AS2": pd2, "USRAS2": v["user_id"], "UPDAS2": udt, "TIMAS2": tim,
                    "VUPAS2": "N", "ABBAS2": brn2,
                },
            )
            if sts == "A":
                total_disp_depr += depr_amt
                has_active_disp = True
                cut_end = prev_day_yymmdd(disp_dt)
                ndy = max(0, count_inclusive_days(disp_dt, int(orig["FDTAS2"] or disp_dt)))
                db.execute(
                    text('UPDATE iszdta."BIKAS2" SET "ENDAS2"=:end2, "NDYAS2"=:ndy, "VUPAS2"=\'D\' WHERE TRIM("CMPAS2")=:cmp AND TRIM("BRNAS2")=:brn AND TRIM("RCDAS2")=\'603\' AND TRIM("ASBAS2")=:asb AND TRIM("ASTAS2")=:ast AND "SERAS2"=:ser'),
                    {"end2": cut_end, "ndy": ndy, "cmp": v["company_code"], "brn": brn2, "asb": asb, "ast": ast, "ser": ser},
                )
                _truncate_bikas1_on_disposal(db, v["company_code"], brn2, asb, ast, ser, disp_dt, prorated_m, disp_mm)
            created.append({"link_type": "4", "asset": f"{asb}-{ast}-{ser}", "rcd": rcd_disp})

    if ltype == "3" and total_add_cost > float(ln["amount"]) + 0.01:
        raise HTTPException(status_code=400, detail=f"ยอดรวมราคาทุนทรัพย์สิน ({total_add_cost:,.2f}) เกินยอดบรรทัดบัญชี ({ln['amount']:,.2f})")
    if ltype == "3" and has_active_add and total_add_cost < float(ln["amount"]) - 0.01:
        remain = round(float(ln["amount"]) - total_add_cost, 2)
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {ln['seq_no']}: ยอดรวมราคาทุนทรัพย์สิน ({total_add_cost:,.2f}) น้อยกว่ายอดบรรทัดบัญชี ({ln['amount']:,.2f}) ขาดอีก {remain:,.2f} บาท กรุณาเพิ่มรายการทรัพย์สินให้ครบ",
        )
    if ltype == "4" and has_active_disp and abs(total_disp_depr - float(ln["amount"])) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"บรรทัดที่ {ln['seq_no']}: ยอดรวมค่าเสื่อมราคาสะสม ({total_disp_depr:,.2f}) ต้องเท่ากับยอดบรรทัดบัญชี ({ln['amount']:,.2f})",
        )
    return created
