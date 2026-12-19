"""
Shared Car Sales Approval & Cancel Posting Service (AS/400 CRM230 & CRM290 Blueprint).
Tables (iszdta. only):
  BIKOM5, BIKOT5, BIKNB1, BIKCDE, BIKEXP, BIKIM1, BIKIM2, BIKIT1, BIKST3,
  BIKAM1, BIKAM2, BIKYM1, BIKSV1, BIKPV1, GSKGT1, GSKGMM, GSKCM2, GSKPM4, GSKPM5, BIKSPP
"""
import datetime
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def active_sql(col: str) -> str:
    """Migrated AS/400 rows in iszdta often have NULL/blank status for active records."""
    return f"({col} IS NULL OR TRIM({col}) IN ('', 'A'))"


def format_as400_date(val: Any) -> str:
    if not val:
        return ""
    s = str(int(val)).zfill(6)
    if len(s) != 6 or s == "000000":
        return ""
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def get_lock_date_yymmdd(db: Session) -> Optional[int]:
    """AS/400 RTN002: BIKCDE FMTCDE='1', CIDCDE='DA', CNOCDE='102' (VA1CDE DDMMYY -> YYMMDD)."""
    row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '102'
        LIMIT 1
    """)).fetchone()
    if not row or not row[0]:
        return None
    s = str(int(row[0])).zfill(6)
    return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")


def next_approval_no_from_biknb1(
    db: Session, cmp_code: str, brn_code: str, month: int, year_2d: int
) -> int:
    """AS/400 ADDVOU: Monthly running number in BIKNB1 (DCDNB1='115', N01NB1..N12NB1)."""
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="งวดเดือนไม่ถูกต้อง (ต้องอยู่ระหว่าง 01 ถึง 12)")
    col = f"N{month:02d}NB1"
    row = db.execute(text(f"""
        SELECT "{col}" FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = '115' AND "YARNB1" = :yar
        FOR UPDATE
    """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": year_2d}).fetchone()

    if row is None:
        next_no = month * 10000 + 1
        vals = {f"N{m:02d}NB1": (next_no if m == month else m * 10000) for m in range(1, 13)}
        db.execute(text("""
            INSERT INTO iszdta."BIKNB1" (
                "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
            ) VALUES (
                'A', :cmp, :brn, '115', :yar,
                :N01NB1, :N02NB1, :N03NB1, :N04NB1, :N05NB1, :N06NB1,
                :N07NB1, :N08NB1, :N09NB1, :N10NB1, :N11NB1, :N12NB1
            )
        """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": year_2d, **vals})
        return next_no

    next_no = int(row[0] or (month * 10000)) + 1
    db.execute(text(f"""
        UPDATE iszdta."BIKNB1" SET "{col}" = :next_no
        WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = '115' AND "YARNB1" = :yar
    """), {"next_no": next_no, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "yar": year_2d})
    return next_no


def _split_acc(acc: str) -> Tuple[str, str, str, str]:
    s = (acc or "").strip()
    if len(s) < 6:
        raise HTTPException(status_code=400, detail=f"รหัสบัญชีแยกประเภทไม่สมบูรณ์: '{s}'")
    return s[0], s[1], s[2:4], s[4:7]


def _ebcdic_key(s: str) -> str:
    """AS/400 EBCDIC collation: space < '-' < A-Z < 0-9 (fixes ranges like 'AAA00'..'99999')."""
    out = []
    for ch in (s or "").strip().upper():
        if ch == " ":
            out.append("\x00")
        elif ch == "-":
            out.append("\x01")
        elif "A" <= ch <= "Z":
            out.append(chr(0x20 + ord(ch) - ord("A")))
        elif "0" <= ch <= "9":
            out.append(chr(0x50 + ord(ch) - ord("0")))
        else:
            out.append(chr(0x10 + (ord(ch) % 16)))
    return "".join(out)


def _ebcdic_in_range(val: str, low: str, high: str) -> bool:
    kv = _ebcdic_key(val)
    return _ebcdic_key(low) <= kv <= _ebcdic_key(high)


def _resolve_ar_account(db: Session, cmp_code: str, ar_cno: str) -> str:
    rows = db.execute(text(f"""
        SELECT TRIM("FCNCM2") AS lo, TRIM("TCNCM2") AS hi, TRIM("ACCCM2") AS acc
        FROM iszdta."GSKCM2"
        WHERE TRIM("CMPCM2") = :cmp AND {active_sql('"STSCM2"')}
        ORDER BY "LVLCM2" ASC
    """), {"cmp": cmp_code}).mappings().fetchall()
    for r in rows:
        if r["acc"] and _ebcdic_in_range(ar_cno, r["lo"], r["hi"]):
            return r["acc"]
    raise HTTPException(status_code=400, detail=f"ไม่พบบัญชีลูกหนี้สำหรับรหัส {ar_cno} (บริษัท {cmp_code}) ในตารางผูกบัญชี")


def _resolve_sales_account(db: Session, cmp_code: str, ar_cno: str, prd_code: str) -> str:
    rows = db.execute(text(f"""
        SELECT TRIM("FVNPM5") AS vlo, TRIM("TVNPM5") AS vhi,
               TRIM("FTNPM5") AS plo, TRIM("TTNPM5") AS phi,
               TRIM("ACCPM5") AS acc
        FROM iszdta."GSKPM5"
        WHERE TRIM("CMPPM5") = :cmp AND {active_sql('"STSPM5"')}
        ORDER BY "LVLPM5" ASC
    """), {"cmp": cmp_code}).mappings().fetchall()
    for r in rows:
        if r["acc"] and _ebcdic_in_range(ar_cno, r["vlo"], r["vhi"]) and _ebcdic_in_range(prd_code, r["plo"], r["phi"]):
            return r["acc"]
    raise HTTPException(status_code=400, detail=f"ไม่พบบัญชีรายได้ขายรถยนต์สำหรับรหัส {ar_cno} / รุ่น {prd_code} (บริษัท {cmp_code})")


def _resolve_vat_config(db: Session) -> Tuple[str, float]:
    acc_row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'AV' AND TRIM("CNOCDE") = '7'
        LIMIT 1
    """)).fetchone()
    rate_row = db.execute(text("""
        SELECT "VA2CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'VA' AND TRIM("CNOCDE") = '5'
        LIMIT 1
    """)).fetchone()
    if not acc_row or not acc_row[0]:
        raise HTTPException(status_code=400, detail="ไม่พบรหัสบัญชีภาษีขายในตารางตั้งค่าระบบ (AV/7)")
    vat_acc = str(int(acc_row[0])).zfill(6)
    vat_rate = float(rate_row[0]) if rate_row and rate_row[0] is not None else 7.0
    return vat_acc, vat_rate


def _resolve_cogs_inv_accounts(db: Session, cmp_code: str, prd_code: str) -> Optional[Tuple[str, str]]:
    rows = db.execute(text(f"""
        SELECT TRIM("FTNPM4") AS plo, TRIM("TTNPM4") AS phi,
               TRIM("AC1PM4") AS cogs_acc, TRIM("AC2PM4") AS inv_acc
        FROM iszdta."GSKPM4"
        WHERE TRIM("CMPPM4") = :cmp AND TRIM("TYPPM4") = 'SAL' AND {active_sql('"STSPM4"')}
        ORDER BY "LVLPM4" ASC
    """), {"cmp": cmp_code}).mappings().fetchall()
    for r in rows:
        if r["cogs_acc"] and r["inv_acc"] and _ebcdic_in_range(prd_code, r["plo"], r["phi"]):
            return r["cogs_acc"], r["inv_acc"]
    return None


def _resolve_et_account(db: Session, exp_code: str) -> Optional[str]:
    row = db.execute(text("""
        SELECT "VA1CDE" FROM iszdta."BIKCDE"
        WHERE TRIM("FMTCDE") = '1' AND TRIM("CIDCDE") = 'ET' AND TRIM("CNOCDE") = :code
        LIMIT 1
    """), {"code": exp_code.strip()}).fetchone()
    if row and row[0] and int(row[0]) > 0:
        return str(int(row[0])).zfill(6)
    return None


def _lookup_order_header(
    db: Session, order_no: int, order_year: Optional[int],
    company_code: Optional[str], branch_code: Optional[str], doc_code: str = "102",
) -> Any:
    conds = ['o."ORDOM5" = :ord', 'o."SEQOM5" = 0', 'TRIM(o."DCDOM5") = :dcd']
    params: Dict[str, Any] = {"ord": order_no, "dcd": doc_code.strip()}
    if order_year is not None:
        conds.append('o."YAROM5" = :yar')
        params["yar"] = int(order_year)
    if company_code:
        conds.append('TRIM(o."CMPOM5") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        conds.append('TRIM(o."BRNOM5") = :brn')
        params["brn"] = branch_code.strip()

    rows = db.execute(text(f"""
        SELECT o."YAROM5", TRIM(o."CMPOM5") AS cmp, TRIM(o."BRNOM5") AS brn,
               TRIM(o."DCDOM5") AS dcd, o."ORDOM5", COALESCE(o."ODTOM5", 0) AS odt,
               TRIM(COALESCE(o."DEPOM5", '00')) AS dep, TRIM(COALESCE(o."CNOOM5", '')) AS cno,
               TRIM(COALESCE(o."PRDOM5", '')) AS prd, TRIM(COALESCE(o."COLOM5", '')) AS col,
               TRIM(COALESCE(o."SEROM5", '')) AS ser, TRIM(COALESCE(o."WHSOM5", '')) AS whs,
               TRIM(COALESCE(o."STPOM5", 'S')) AS stp, TRIM(COALESCE(o."FCDOM5", '')) AS fcd,
               TRIM(COALESCE(o."ISDOM5", '')) AS isd, TRIM(COALESCE(o."ICDOM5", '')) AS icd,
               COALESCE(o."UP1OM5", 0) AS up1, COALESCE(o."UP2OM5", 0) AS up2,
               COALESCE(o."QO1OM5", 0) AS qo1, COALESCE(o."QO2OM5", 0) AS qo2,
               COALESCE(o."NETOM5", 0) AS net, COALESCE(o."TAXOM5", 0) AS tax,
               COALESCE(o."DWTOM5", 0) AS dwt, COALESCE(o."CRTOM5", 0) AS crt,
               COALESCE(o."PDCOM5", 0) AS pdc, COALESCE(o."PDAOM5", 0) AS pda,
               COALESCE(o."SMNOM5", 0) AS smn, TRIM(COALESCE(o."GN2OM5", '')) AS gn2,
               TRIM(COALESCE(o."APPOM5", 'N')) AS app_flag,
               COALESCE(o."APNOM5", 0) AS app_no, COALESCE(o."APDOM5", 0) AS app_dt,
               TRIM(COALESCE(o."STSOM5", 'A')) AS sts,
               COALESCE(p."STKPM1", 'Y') AS stk_ctrl,
               COALESCE(p."UP1PM1", 0) AS min_up1,
               TRIM(COALESCE(p."ITCPM1", '')) AS itc_pm1,
               TRIM(COALESCE(p."TN1PM1", '')) AS prd_name
        FROM iszdta."BIKOM5" o
        LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOM5") = TRIM(p."ITNPM1")
        WHERE {' AND '.join(conds)}
        ORDER BY o."YAROM5" DESC
        LIMIT 2
    """), params).mappings().fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลใบสั่งจองรถยนต์เลขที่ {order_no}")
    if len(rows) > 1 and (order_year is None or not company_code or not branch_code):
        raise HTTPException(status_code=400, detail=f"พบใบสั่งจองเลขที่ {order_no} ซ้ำหลายปี/สาขา กรุณาระบุปี บริษัท และสาขาให้ชัดเจน")
    return rows[0]


def check_release_blocked(
    db: Session, cmp_code: str, brn_code: str, app_no: int,
    sale_type: str, chassis_no: str, app_date: int,
) -> Optional[str]:
    """AS/400 RTN002 *IN04: Block release if invoice paid/settled or cash receipt exists."""
    if not app_no or app_no <= 0:
        return None
    app_yar = int(str(int(app_date)).zfill(6)[:2]) if app_date else 0
    if sale_type == "F":
        am1 = db.execute(text(f"""
            SELECT "PRTAM1", COALESCE("AMTAM1", 0) AS amt, COALESCE("BALAM1", 0) AS bal
            FROM iszdta."BIKAM1"
            WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
              AND TRIM("DCDAM1") = '115' AND {active_sql('"STSAM1"')}
              AND (TRIM("DNOAM1") = :app_str OR TRIM("SERAM1") = :ser)
            LIMIT 1
        """), {
            "yar": app_yar, "cmp": cmp_code.strip(), "brn": brn_code.strip(),
            "app_str": str(app_no), "ser": chassis_no.strip(),
        }).mappings().fetchone()
        if am1:
            if (am1["PRTAM1"] or "").strip() == "N" or float(am1["amt"]) != float(am1["bal"]):
                return "เอกสารตั้งหนี้ถูกชำระหรือตัดยอดแล้ว ไม่สามารถปล่อยอนุมัติได้"
    elif sale_type == "S":
        am2 = db.execute(text(f"""
            SELECT 1 FROM iszdta."BIKAM2"
            WHERE TRIM("CMPAM2") = :cmp AND TRIM("BRNAM2") = :brn
              AND TRIM("RDNAM2") = :app_str AND {active_sql('"STSAM2"')}
            LIMIT 1
        """), {"cmp": cmp_code.strip(), "brn": brn_code.strip(), "app_str": str(app_no)}).fetchone()
        if am2:
            return "มีการรับชำระเงินขายสดแล้ว ไม่สามารถปล่อยอนุมัติได้"
    return None


def _insert_gl_line(
    db: Session, yar: int, prd: int, cmp_c: str, brn_c: str, dcd: str, dno: int, seq: int,
    ddt: int, nar: str, rvc: str, rcd: str, rno: str, rsq: int, pfx: str,
    acc_code: str, dcr: str, amt: float, chq: str, usr: str, vat_flg: str = "N", lnk_flg: str = "N",
) -> None:
    agp, asg, atp, arn = _split_acc(acc_code)
    now = datetime.datetime.now()
    params = {
        "yar": yar, "prd": prd, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq,
        "ddt": ddt, "nar": (nar or "")[:60], "rvc": (rvc or "")[:7], "rcd": rcd,
        "rno": (rno or "")[:15], "rsq": rsq, "pfx": (pfx or "")[:6],
        "agp": agp, "asg": asg, "atp": atp, "arn": arn, "dcr": dcr,
        "amt": round(amt, 2), "chq": (chq or "")[:12], "vat": vat_flg, "lnk": lnk_flg,
        "usr": (usr or "")[:10], "udt": int(now.strftime("%y%m%d")), "tim": int(now.strftime("%H%M%S")),
    }
    db.execute(text("""
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
            "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
            "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1",
            "CHQGT1", "BNOGT1", "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            0, :ddt, :nar, :rvc, :rcd, :rno, :rsq, :ddt,
            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt,
            :chq, 0, :vat, :lnk, :usr, :udt, :tim
        )
    """), params)
    db.execute(text("""
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
            "BATGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
            "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DDTGMM", "PFXGMM", "DCRGMM", "AMTGMM",
            "CHQGMM", "BNOGMM", "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
        ) VALUES (
            'A', :yar, :cmp, :brn, :prd, :dcd, :dno, :seq,
            0, :nar, :rvc, :rcd, :rno, :rsq, :ddt,
            :agp, :asg, :atp, :arn, :ddt, :pfx, :dcr, :amt,
            :chq, 0, :vat, :lnk, :usr, :udt, :tim
        )
    """), params)


def _deduct_inventory_and_write_stock(
    db: Session, row: Any, app_no: int, app_dt: int, yar: int, vat_rate: float,
) -> Tuple[float, float]:
    """Exact BIKIM1 deduction matching CMP+ITN+COL+SER+WHS by QO1OM5/QO2OM5; writes BIKIM2/BIKIT1/BIKST3."""
    cmp_c, brn_c, dep_c = row["cmp"], row["brn"], row["dep"]
    prd_c, col_c, ser_c, whs_c = row["prd"], row["col"], row["ser"], row["whs"]
    qo1 = float(row["qo1"] or 0)
    qo2 = float(row["qo2"] or 0)
    if qo1 <= 0 and qo2 <= 0:
        qo1 = 1.0
    up1, up2 = float(row["up1"] or 0), float(row["up2"] or 0)
    net_amt, tax_amt = float(row["net"] or 0), float(row["tax"] or 0)

    im1 = db.execute(text(f"""
        SELECT "QT1IM1", "QT2IM1", "CT1IM1", "CT2IM1"
        FROM iszdta."BIKIM1"
        WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
          AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :whs
          AND {active_sql('"STSIM1"')}
        FOR UPDATE
    """), {"cmp": cmp_c, "prd": prd_c, "col": col_c, "ser": ser_c, "whs": whs_c}).mappings().fetchone()

    ded_ct1 = ded_ct2 = uc1 = uc2 = 0.0
    if im1 and (float(im1["QT1IM1"] or 0) > 0 or float(im1["QT2IM1"] or 0) > 0):
        qt1_onhand, qt2_onhand = float(im1["QT1IM1"] or 0), float(im1["QT2IM1"] or 0)
        ct1_onhand, ct2_onhand = float(im1["CT1IM1"] or 0), float(im1["CT2IM1"] or 0)
        ded_q1 = min(qo1, qt1_onhand) if qt1_onhand > 0 else 0.0
        ded_q2 = min(qo2, qt2_onhand) if qt2_onhand > 0 else 0.0
        if qt1_onhand > 0:
            uc1 = round(ct1_onhand / qt1_onhand, 2)
            ded_ct1 = ct1_onhand if ded_q1 >= qt1_onhand else round(ded_q1 * uc1, 2)
        if qt2_onhand > 0:
            uc2 = round(ct2_onhand / qt2_onhand, 3)
            ded_ct2 = ct2_onhand if ded_q2 >= qt2_onhand else round(ded_q2 * uc2, 2)
        db.execute(text("""
            UPDATE iszdta."BIKIM1"
            SET "QT1IM1" = GREATEST(0, "QT1IM1" - :q1),
                "QT2IM1" = GREATEST(0, "QT2IM1" - :q2),
                "CT1IM1" = GREATEST(0, "CT1IM1" - :c1),
                "CT2IM1" = GREATEST(0, "CT2IM1" - :c2)
            WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :prd
              AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :whs
        """), {
            "q1": ded_q1, "q2": ded_q2, "c1": ded_ct1, "c2": ded_ct2,
            "cmp": cmp_c, "prd": prd_c, "col": col_c, "ser": ser_c, "whs": whs_c,
        })
        qo1, qo2 = ded_q1, ded_q2

    at1 = round(qo1 * up1, 2) if qo1 > 0 else net_amt
    at2 = round(qo2 * up2, 2)
    db.execute(text("""
        INSERT INTO iszdta."BIKIM2" (
            "STSIM2", "CMPIM2", "BRNIM2", "ITNIM2", "COLIM2", "SERIM2", "IDTIM2",
            "MOVIM2", "DCDIM2", "DNOIM2", "SEQIM2", "DEPIM2", "FWHIM2", "TWHIM2",
            "QT1IM2", "QT2IM2", "CT1IM2", "CT2IM2", "UC1IM2", "UC2IM2",
            "UP1IM2", "UP2IM2", "AT1IM2", "AT2IM2", "CNOIM2"
        ) VALUES (
            'A', :cmp, :brn, :prd, :col, :ser, :dt,
            '21', '115', :dno, 1, :dep, :whs, '',
            :q1, :q2, :c1, :c2, :uc1, :uc2,
            :up1, :up2, :at1, :at2, :cno
        )
    """), {
        "cmp": cmp_c, "brn": brn_c, "prd": prd_c, "col": col_c, "ser": ser_c, "dt": app_dt,
        "dno": app_no, "dep": dep_c, "whs": whs_c,
        "q1": qo1, "q2": qo2, "c1": ded_ct1, "c2": ded_ct2, "uc1": uc1, "uc2": uc2,
        "up1": up1, "up2": up2, "at1": at1, "at2": at2, "cno": row["cno"],
    })
    db.execute(text("""
        INSERT INTO iszdta."BIKIT1" (
            "STSIT1", "CMPIT1", "BRNIT1", "DCDIT1", "DNOIT1", "SEQIT1", "IDTIT1",
            "DEPIT1", "ITNIT1", "COLIT1", "SERIT1", "MOVIT1", "FWHIT1", "TWHIT1",
            "QT1IT1", "QT2IT1", "CYTIT1", "CYRIT1", "CC1IT1", "CC2IT1",
            "UC1IT1", "UC2IT1", "CT1IT1", "CT2IT1", "UP1IT1", "UP2IT1", "AT1IT1", "AT2IT1",
            "CNOIT1", "STKIT1", "VATIT1", "VPCIT1", "VAMIT1"
        ) VALUES (
            'A', :cmp, :brn, '115', :dno, 1, :dt,
            :dep, :prd, :col, :ser, '21', :whs, '',
            :q1, :q2, 'BHT', 1, :c1, :c2,
            :uc1, :uc2, :c1, :c2, :up1, :up2, :at1, :at2,
            :cno, 'Y', 'Y', :vpc, :vam
        )
    """), {
        "cmp": cmp_c, "brn": brn_c, "dno": app_no, "dt": app_dt,
        "dep": dep_c, "prd": prd_c, "col": col_c, "ser": ser_c, "whs": whs_c,
        "q1": qo1, "q2": qo2, "c1": ded_ct1, "c2": ded_ct2, "uc1": uc1, "uc2": uc2,
        "up1": up1, "up2": up2, "at1": at1, "at2": at2, "cno": row["cno"],
        "vpc": vat_rate, "vam": tax_amt,
    })
    db.execute(text("""
        INSERT INTO iszdta."BIKST3" (
            "STSST3", "YARST3", "CMPST3", "BRNST3", "DCDST3", "DNOST3", "SEQST3",
            "IDTST3", "SDTST3", "DEPST3", "CNOST3", "CRTST3", "CYTST3", "CYRST3",
            "ISUST3", "RFNST3", "VATST3", "VTEST3", "VPCST3", "VAMST3",
            "PRDST3", "COLST3", "SERST3", "CATST3", "SQ1ST3", "SQ2ST3", "BQ1ST3", "BQ2ST3",
            "UP1ST3", "UP2ST3", "UC1ST3", "UC2ST3", "PDCST3", "RFAST3",
            "SASST3", "STKST3", "CNVST3", "FURST3", "PRTST3", "MOVST3", "FWHST3"
        ) VALUES (
            'A', :yar, :cmp, :brn, '115', :dno, 1,
            :dt, :dt, :dep, :cno, :crt, 'BHT', 1,
            :isu, :rfn, 'Y', '5', :vpc, :vam,
            :prd, :col, :ser, :cat, :q1, :q2, :q1, :q2,
            :up1, :up2, :uc1, :uc2, :pdc, :pda,
            'B', 'Y', 'N', '1', 'N', '21', :whs
        )
    """), {
        "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": app_no, "dt": app_dt,
        "dep": dep_c, "cno": row["cno"], "crt": int(row["crt"] or 0),
        "isu": row["stp"], "rfn": str(app_no), "vpc": vat_rate, "vam": tax_amt,
        "prd": prd_c, "col": col_c, "ser": ser_c, "cat": row["gn2"][:5],
        "q1": qo1, "q2": qo2, "up1": up1, "up2": up2, "uc1": uc1, "uc2": uc2,
        "pdc": float(row["pdc"] or 0), "pda": float(row["pda"] or 0), "whs": whs_c,
    })
    return ded_ct1, ded_ct2


def _write_subledgers(
    db: Session, row: Any, app_no: int, app_dt: int, yar: int, ar_cno: str,
    sales_acc: str, vat_rate: float,
) -> float:
    """Writes BIKAM1, BIKYM1 (when BIKEXP exists), BIKSV1 (AC1SV1/AT1SV1 = NETOM5 per UPDSV1), BIKPV1."""
    cmp_c, brn_c, dep_c = row["cmp"], row["brn"], row["dep"]
    order_no = int(row["ORDOM5"])
    net_amt, tax_amt, dwt_amt = float(row["net"] or 0), float(row["tax"] or 0), float(row["dwt"] or 0)
    ar_amt = max(0.0, round(net_amt - dwt_amt, 2))
    sv1_rno = f"416/{app_no}"

    # 1. UPDAM1: BIKAM1 (DCDAM1='115')
    db.execute(text("""
        INSERT INTO iszdta."BIKAM1" (
            "STSAM1", "YARAM1", "CNOAM1", "CMPAM1", "IDTAM1", "DCDAM1", "DNOAM1", "SEQAM1",
            "BRNAM1", "DEPAM1", "PRTAM1", "PRCAM1", "ATPAM1", "CYTAM1", "CYRAM1",
            "ACYAM1", "BCYAM1", "AMTAM1", "BALAM1", "FLGAM1", "ORDAM1", "SERAM1", "CPDAM1", "DDTAM1"
        ) VALUES (
            'A', :yar, :cno, :cmp, :dt, '115', :dno_str, 0,
            :brn, :dep, CASE WHEN :bal > 0 THEN 'Y' ELSE 'N' END,
            CASE WHEN :bal > 0 THEN 'U' ELSE 'P' END, 'D', 'BHT', 1,
            :amt, :bal, :amt, :bal, 'Y', :ord, :ser, :dt, :dt
        )
    """), {
        "yar": yar, "cno": ar_cno, "cmp": cmp_c, "dt": app_dt, "dno_str": str(app_no),
        "brn": brn_c, "dep": dep_c, "amt": ar_amt, "bal": ar_amt, "ord": order_no, "ser": row["ser"],
    })

    # 2. UPDSV1 (CRM230 L8823-8825): AC1SV1/AT1SV1 = NETOM5
    sagp, sasg, satp, sarn = _split_acc(sales_acc)
    db.execute(text("""
        INSERT INTO iszdta."BIKSV1" (
            "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1", "RCDSV1", "RNOSV1", "RSQSV1",
            "RDVSV1", "SERSV1", "CNOSV1", "TTPSV1", "RDCSV1", "RDNSV1", "RDTSV1", "DDTSV1",
            "CYTSV1", "CYRSV1", "AC1SV1", "AT1SV1", "VATSV1", "VTESV1", "VPCSV1", "VAMSV1",
            "PRDSV1", "VUPSV1", "PRTSV1", "AGPSV1", "ASGSV1", "ATPSV1", "ARNSV1"
        ) VALUES (
            'A', :yar, :cmp, :brn, :dep, '115', :rno, 1,
            :dt, :ser, :cno, 'C', '102', :ord, :odt, :dt,
            'BHT', 1, :net, :net, 'Y', '5', :vpc, :tax,
            :prd, 'N', 'N', :agp, :asg, :atp, :arn
        )
    """), {
        "yar": yar, "cmp": cmp_c, "brn": brn_c, "dep": dep_c, "rno": sv1_rno,
        "dt": app_dt, "ser": row["ser"], "cno": row["cno"], "ord": order_no,
        "odt": int(row["odt"] or app_dt), "net": net_amt, "vpc": vat_rate, "tax": tax_amt,
        "prd": row["prd"], "agp": sagp, "asg": sasg, "atp": satp, "arn": sarn,
    })

    # 3. UPDYM1: Sum active BIKEXP (if any) for vendor 1111
    exp_sum_row = db.execute(text(f"""
        SELECT COALESCE(SUM("AMTEXP"), 0) AS total_exp
        FROM iszdta."BIKEXP"
        WHERE "YAREXP" = :yar_o AND TRIM("CMPEXP") = :cmp AND TRIM("BRNEXP") = :brn
          AND TRIM("DCDEXP") = :dcd AND "ORDEXP" = :ord AND {active_sql('"STSEXP"')}
    """), {"yar_o": int(row["YAROM5"]), "cmp": cmp_c, "brn": brn_c, "dcd": row["dcd"], "ord": order_no}).fetchone()
    exp_total = float(exp_sum_row[0] or 0) if exp_sum_row else 0.0
    if exp_total > 0:
        db.execute(text("""
            INSERT INTO iszdta."BIKYM1" (
                "STSYM1", "YARYM1", "CMPYM1", "BRNYM1", "VNOYM1", "DCDYM1", "DNOYM1", "SEQYM1",
                "DEPYM1", "IDTYM1", "PRTYM1", "PRCYM1", "ATPYM1", "CYTYM1", "CYRYM1",
                "ACYYM1", "BALYM1", "BCYYM1", "AMTYM1", "AVCYM1", "AVBYM1",
                "FLGYM1", "POYM1", "LCYM1", "DDTYM1"
            ) VALUES (
                'A', :yar, :cmp, :brn, '1111', '115', :dno_str, 0,
                :dep, :dt, 'Y', 'U', 'D', 'BHT', 1,
                :amt, :amt, :amt, :amt, :amt, :amt,
                'Y', :po, :lc, :dt
            )
        """), {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "dno_str": str(app_no),
            "dep": dep_c, "dt": app_dt, "amt": round(exp_total, 2),
            "po": str(order_no), "lc": row["ser"][:14],
        })

    # 4. UPDPV1: Insurance vendor record if ISDOM5/ICDOM5 present and exp_total > 0
    ins_vno = (row["isd"] or row["icd"] or "").strip()[:5]
    if ins_vno and exp_total > 0:
        ins_vat = round(exp_total * vat_rate / (100.0 + vat_rate), 2)
        ins_bef = round(exp_total - ins_vat, 2)
        db.execute(text("""
            INSERT INTO iszdta."BIKPV1" (
                "STSPV1", "YARPV1", "CMPPV1", "BRNPV1", "DEPPV1", "RCDPV1", "RNOPV1", "RSQPV1",
                "RDVPV1", "SERPV1", "VNOPV1", "AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1",
                "ORTPV1", "TTPPV1", "RDCPV1", "RDNPV1", "RDTPV1", "RSEPV1", "DDTPV1",
                "SBNPV1", "PRDPV1", "CYTPV1", "CYRPV1", "AC1PV1", "AT1PV1",
                "VATPV1", "VTEPV1", "VPCPV1", "VAMPV1", "VUPPV1", "PRTPV1"
            ) VALUES (
                'A', :yar, :cmp, :brn, :dep, '600', :rno, 1,
                :dt, :ser, :vno, :agp, :asg, :atp, :arn,
                'P', 'C', '102', :ord, :odt, 3, :dt,
                :brn, :prd, 'BHT', 1, :bef, :bef,
                'Y', '0', :vpc, :vat, 'N', 'N'
            )
        """), {
            "yar": yar, "cmp": cmp_c, "brn": brn_c, "dep": dep_c, "rno": sv1_rno,
            "dt": app_dt, "ser": row["ser"], "vno": ins_vno,
            "agp": sagp, "asg": sasg, "atp": satp, "arn": sarn,
            "ord": order_no, "odt": int(row["odt"] or app_dt), "prd": row["prd"],
            "bef": ins_bef, "vpc": vat_rate, "vat": ins_vat,
        })
    return exp_total


def post_car_sale_approval(
    db: Session,
    order_no: int,
    app_flag: str = "Y",
    rej_code: str = "",
    approval_date: Optional[int] = None,
    approved_by: str = "Admin",
    note1: str = "",
    note2: str = "",
    note3: str = "",
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    doc_code: str = "102",
    check_min_price: bool = False,
    queue_print: bool = False,
    commit: bool = True,
) -> Dict[str, Any]:
    """Full AS/400 CRM230/CRM290 approval posting with balanced GSKGT1/GSKGMM & exact stock/subledger."""
    flag = (app_flag or "Y").strip().upper()
    if flag not in ("Y", "N"):
        raise HTTPException(status_code=400, detail="สถานะการอนุมัติต้องเป็น Y (อนุมัติ) หรือ N (ไม่อนุมัติ)")

    app_dt = int(approval_date) if approval_date else int(datetime.datetime.now().strftime("%y%m%d"))
    lock_dt = get_lock_date_yymmdd(db)
    if lock_dt and app_dt < lock_dt:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่อนุมัติ ({format_as400_date(app_dt)}) น้อยกว่าวันที่ปิดงวดระบบ ({format_as400_date(lock_dt)})",
        )

    row = _lookup_order_header(db, order_no, order_year, company_code, branch_code, doc_code)
    yar_o, cmp_c, brn_c, dcd_c = int(row["YAROM5"]), row["cmp"], row["brn"], row["dcd"]
    nt1, nt2, nt3 = (note1 or "")[:30], (note2 or "")[:30], (note3 or "")[:30]
    usr = (approved_by or "Admin")[:10]
    rej = (rej_code or "").strip()

    if flag == "N":
        if not rej:
            raise HTTPException(status_code=400, detail="กรณีไม่อนุมัติ (N) กรุณาระบุรหัสเหตุผล")
        db.execute(text("""
            UPDATE iszdta."BIKOT5"
            SET "APPOT5" = 'N', "APDOT5" = :dt, "REJOT5" = :rej, "USROT5" = :usr,
                "NT1OT5" = :n1, "NT2OT5" = :n2, "NT3OT5" = :n3
            WHERE "YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn
              AND TRIM("DCDOT5") = :dcd AND "ORDOT5" = :ord
        """), {"yar": yar_o, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "ord": order_no, "dt": app_dt, "rej": rej, "usr": usr, "n1": nt1, "n2": nt2, "n3": nt3})
        db.execute(text("""
            UPDATE iszdta."BIKOM5"
            SET "APPOM5" = 'N', "APDOM5" = :dt, "REJOM5" = :rej, "USROM5" = :usr,
                "NT1OM5" = :n1, "NT2OM5" = :n2, "NT3OM5" = :n3
            WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
              AND TRIM("DCDOM5") = :dcd AND "ORDOM5" = :ord
        """), {"yar": yar_o, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "ord": order_no, "dt": app_dt, "rej": rej, "usr": usr, "n1": nt1, "n2": nt2, "n3": nt3})
        if commit:
            db.commit()
        return {
            "success": True, "order_no": order_no, "order_year": yar_o,
            "company_code": cmp_c, "branch_code": brn_c,
            "app_flag": "N", "approved": "N", "approval_no": 0,
            "approval_date": format_as400_date(app_dt), "approved_by": usr,
            "message": f"บันทึกผลการไม่อนุมัติใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
        }

    if row["app_flag"] == "Y" and int(row["app_no"] or 0) > 0:
        raise HTTPException(status_code=400, detail=f"ใบสั่งจองเลขที่ {order_no} ได้รับการอนุมัติแล้ว (เลขที่อนุมัติ {int(row['app_no'])})")
    if rej:
        raise HTTPException(status_code=400, detail="กรณีอนุมัติ (Y) ห้ามระบุรหัสเหตุผลไม่อนุมัติ")
    if check_min_price and row["stk_ctrl"] == "Y" and float(row["min_up1"]) > 0 and row["itc_pm1"] not in ("2", "3"):
        if float(row["up1"]) < float(row["min_up1"]):
            raise HTTPException(status_code=400, detail=f"ราคาขาย ({float(row['up1']):,.2f}) ต่ำกว่าราคามาตรฐานขั้นต่ำ ({float(row['min_up1']):,.2f})")

    ar_cno = row["cno"] if row["stp"] == "S" else (row["fcd"] or row["cno"])
    ar_acc = _resolve_ar_account(db, cmp_c, ar_cno)
    sales_acc = _resolve_sales_account(db, cmp_c, ar_cno, row["prd"])
    vat_acc, vat_rate = _resolve_vat_config(db)
    cogs_inv = _resolve_cogs_inv_accounts(db, cmp_c, row["prd"])

    s_dt = str(app_dt).zfill(6)
    yar, prd = int(s_dt[0:2]), int(s_dt[2:4])
    app_no = next_approval_no_from_biknb1(db, cmp_c, brn_c, prd, yar)

    # Update BIKOT5 & BIKOM5 by full composite key
    upd_params = {
        "yar": yar_o, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "ord": order_no,
        "apn": app_no, "dt": app_dt, "usr": usr, "n1": nt1, "n2": nt2, "n3": nt3,
    }
    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = 'Y', "APNOT5" = :apn, "APDOT5" = :dt, "REJOT5" = '', "USROT5" = :usr,
            "NT1OT5" = :n1, "NT2OT5" = :n2, "NT3OT5" = :n3
        WHERE "YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn
          AND TRIM("DCDOT5") = :dcd AND "ORDOT5" = :ord
    """), upd_params)
    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'Y', "APNOM5" = :apn, "APDOM5" = :dt, "REJOM5" = '', "USROM5" = :usr,
            "NT1OM5" = :n1, "NT2OM5" = :n2, "NT3OM5" = :n3
        WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
          AND TRIM("DCDOM5") = :dcd AND "ORDOM5" = :ord
    """), upd_params)

    ded_ct1, ded_ct2 = _deduct_inventory_and_write_stock(db, row, app_no, app_dt, yar, vat_rate)
    _write_subledgers(db, row, app_no, app_dt, yar, ar_cno, sales_acc, vat_rate)

    # Balanced GSKGT1 & GSKGMM (DCD='416')
    net_amt = round(float(row["net"] or 0), 2)
    tax_amt = round(float(row["tax"] or 0), 2)
    bef_vat = round(net_amt - tax_amt, 2)
    total_cost = round(ded_ct1 + ded_ct2, 2)
    nar_gl = nt1 or f"อนุมัติขายรถยนต์ เลขที่จอง {order_no}"
    pfx = f"{brn_c}{row['dep']}"
    chq_ref = row["cno"] if row["stp"] == "F" else ""
    gl_lines: List[Tuple[str, str, float, str, str]] = [
        (ar_acc, "D", net_amt, "N", "N"),
        (sales_acc, "C", bef_vat, "N", "N"),
    ]
    if tax_amt > 0:
        gl_lines.append((vat_acc, "C", tax_amt, "Y", "2"))
    if total_cost > 0 and cogs_inv:
        gl_lines.append((cogs_inv[0], "D", total_cost, "N", "N"))
        gl_lines.append((cogs_inv[1], "C", total_cost, "N", "N"))

    total_dr = round(sum(a for _, d, a, _, _ in gl_lines if d == "D"), 2)
    total_cr = round(sum(a for _, d, a, _, _ in gl_lines if d == "C"), 2)
    if total_dr != total_cr:
        raise HTTPException(status_code=500, detail=f"ยอดลงบัญชีไม่สมดุล (เดบิต {total_dr:,.2f} ≠ เครดิต {total_cr:,.2f})")

    for seq_i, (acc_c, dcr, amt, vflg, lflg) in enumerate(gl_lines, start=1):
        _insert_gl_line(db, yar, prd, cmp_c, brn_c, "416", app_no, seq_i, app_dt, nar_gl, ar_cno, "115", str(app_no), seq_i, pfx, acc_c, dcr, amt, chq_ref, usr, vflg, lflg)

    if queue_print:
        db.execute(text("""
            DELETE FROM iszdta."BIKSPP"
            WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn AND TRIM("DCDSPP") = '115' AND "ORDSPP" = :ord
        """), {"cmp": cmp_c, "brn": brn_c, "ord": order_no})
        db.execute(text("""
            INSERT INTO iszdta."BIKSPP" ("CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP")
            VALUES (:cmp, :brn, '115', :ord, :dte, :tim, :usr, 'A')
        """), {"cmp": cmp_c, "brn": brn_c, "ord": order_no, "dte": app_dt, "tim": int(datetime.datetime.now().strftime("%H%M%S")), "usr": usr})

    if commit:
        db.commit()
    return {
        "success": True, "order_no": order_no, "order_year": yar_o,
        "company_code": cmp_c, "branch_code": brn_c,
        "app_flag": "Y", "approved": "Y", "approval_no": app_no,
        "approval_date": format_as400_date(app_dt), "approved_by": usr,
        "message": f"อนุมัติขายรถยนต์ใบสั่งจองเลขที่ {order_no} เรียบร้อยแล้ว (เลขที่อนุมัติ {app_no})",
    }


def cancel_car_sale_approval(
    db: Session,
    order_no: int,
    release_date: Optional[int] = None,
    cancelled_by: str = "Admin",
    note1: str = "",
    note2: str = "",
    note3: str = "",
    order_year: Optional[int] = None,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    doc_code: str = "102",
    require_approved: bool = True,
    require_after_app_date: bool = True,
    commit: bool = True,
) -> Dict[str, Any]:
    """AS/400 CRM230/CRM290 FLGOM5 / RETSTK / RETAM1 / RETYM1 / RETGT1 / RETGMM with full YAR+CMP+BRN+DNO scoping."""
    row = _lookup_order_header(db, order_no, order_year, company_code, branch_code, doc_code)
    yar_o, cmp_c, brn_c, dcd_c = int(row["YAROM5"]), row["cmp"], row["brn"], row["dcd"]

    if require_approved and row["app_flag"] != "Y":
        raise HTTPException(status_code=400, detail=f"ใบสั่งจองเลขที่ {order_no} ยังไม่ได้รับการอนุมัติ ไม่สามารถปล่อยอนุมัติได้")

    rel_dt = int(release_date) if release_date else int(datetime.datetime.now().strftime("%y%m%d"))
    lock_dt = get_lock_date_yymmdd(db)
    if lock_dt and rel_dt < lock_dt:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ทำรายการ ({format_as400_date(rel_dt)}) น้อยกว่าวันที่ปิดงวดระบบ ({format_as400_date(lock_dt)})",
        )

    app_dt = int(row["app_dt"] or 0)
    if require_after_app_date and app_dt > 0 and rel_dt < app_dt:
        raise HTTPException(
            status_code=400,
            detail=f"วันที่ปล่อยอนุมัติ ({format_as400_date(rel_dt)}) ต้องไม่น้อยกว่าวันที่อนุมัติ ({format_as400_date(app_dt)})",
        )

    app_no = int(row["app_no"] or 0)
    blocked = check_release_blocked(db, cmp_c, brn_c, app_no, row["stp"], row["ser"], app_dt)
    if blocked:
        raise HTTPException(status_code=400, detail=f"ใบสั่งจอง {order_no}: {blocked}")

    if app_no > 0:
        app_yar = int(str(app_dt).zfill(6)[:2]) if app_dt > 0 else int(str(rel_dt).zfill(6)[:2])
        dt_lo, dt_hi = app_yar * 10000, app_yar * 10000 + 1299
        apn_str = str(app_no)
        ref_416, ref_151 = f"416/{app_no}", f"151/{app_no}"

        # 1. RETSTK: Restore BIKIM1 from active BIKIM2 scoped by year + CMP + BRN + DCD + DNO
        im2_rows = db.execute(text(f"""
            SELECT TRIM("ITNIM2") AS itn, TRIM("COLIM2") AS col, TRIM("SERIM2") AS ser,
                   TRIM("FWHIM2") AS fwh, COALESCE("QT1IM2", 0) AS qt1, COALESCE("QT2IM2", 0) AS qt2,
                   COALESCE("CT1IM2", 0) AS ct1, COALESCE("CT2IM2", 0) AS ct2
            FROM iszdta."BIKIM2"
            WHERE "IDTIM2" BETWEEN :dt_lo AND :dt_hi
              AND TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = '115' AND "DNOIM2" = :apn AND {active_sql('"STSIM2"')}
        """), {"dt_lo": dt_lo, "dt_hi": dt_hi, "cmp": cmp_c, "brn": brn_c, "apn": app_no}).mappings().fetchall()
        for im2 in im2_rows:
            db.execute(text("""
                UPDATE iszdta."BIKIM1"
                SET "QT1IM1" = COALESCE("QT1IM1", 0) + :q1,
                    "QT2IM1" = COALESCE("QT2IM1", 0) + :q2,
                    "CT1IM1" = COALESCE("CT1IM1", 0) + :c1,
                    "CT2IM1" = COALESCE("CT2IM1", 0) + :c2
                WHERE TRIM("CMPIM1") = :cmp AND TRIM("ITNIM1") = :itn
                  AND TRIM("COLIM1") = :col AND TRIM("SERIM1") = :ser AND TRIM("WHSIM1") = :whs
            """), {"q1": float(im2["qt1"]), "q2": float(im2["qt2"]), "c1": float(im2["ct1"]), "c2": float(im2["ct2"]), "cmp": cmp_c, "itn": im2["itn"], "col": im2["col"], "ser": im2["ser"], "whs": im2["fwh"]})

        yr_params = {"yar": app_yar, "cmp": cmp_c, "brn": brn_c, "apn": app_no, "apn_str": apn_str, "dt_lo": dt_lo, "dt_hi": dt_hi, "ref_416": ref_416, "ref_151": ref_151}
        db.execute(text(f"""
            UPDATE iszdta."BIKIM2" SET "STSIM2" = 'I'
            WHERE "IDTIM2" BETWEEN :dt_lo AND :dt_hi AND TRIM("CMPIM2") = :cmp AND TRIM("BRNIM2") = :brn
              AND TRIM("DCDIM2") = '115' AND "DNOIM2" = :apn AND {active_sql('"STSIM2"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."BIKIT1" SET "STSIT1" = 'I'
            WHERE "IDTIT1" BETWEEN :dt_lo AND :dt_hi AND TRIM("CMPIT1") = :cmp AND TRIM("BRNIT1") = :brn
              AND TRIM("DCDIT1") = '115' AND "DNOIT1" = :apn AND {active_sql('"STSIT1"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."BIKST3" SET "STSST3" = 'I'
            WHERE "YARST3" = :yar AND TRIM("CMPST3") = :cmp AND TRIM("BRNST3") = :brn
              AND TRIM("DCDST3") = '115' AND "DNOST3" = :apn AND {active_sql('"STSST3"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."BIKAM1" SET "STSAM1" = 'I'
            WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
              AND TRIM("DCDAM1") = '115' AND TRIM("DNOAM1") = :apn_str AND {active_sql('"STSAM1"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."BIKYM1" SET "STSYM1" = 'I'
            WHERE "YARYM1" = :yar AND TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn
              AND ((TRIM("DCDYM1") = '115' AND TRIM("DNOYM1") = :apn_str)
                OR (TRIM("DCDYM1") = '602' AND TRIM("DNOYM1") = :ref_416))
              AND {active_sql('"STSYM1"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."BIKSV1" SET "STSSV1" = 'I'
            WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND TRIM("RNOSV1") IN (:ref_416, :ref_151) AND {active_sql('"STSSV1"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."BIKPV1" SET "STSPV1" = 'I'
            WHERE "YARPV1" = :yar AND TRIM("CMPPV1") = :cmp AND TRIM("BRNPV1") = :brn
              AND TRIM("RCDPV1") = '600' AND TRIM("RNOPV1") = :ref_416 AND {active_sql('"STSPV1"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND TRIM("DCDGT1") = '416' AND "DNOGT1" = :apn AND {active_sql('"STSGT1"')}
        """), yr_params)
        db.execute(text(f"""
            UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
            WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
              AND TRIM("DCDGMM") = '416' AND "DNOGMM" = :apn AND {active_sql('"STSGMM"')}
        """), yr_params)

    nt1, nt2, nt3 = (note1 or "")[:30], (note2 or "")[:30], (note3 or "")[:30]
    usr = (cancelled_by or "Admin")[:10]
    rst_params = {"yar": yar_o, "cmp": cmp_c, "brn": brn_c, "dcd": dcd_c, "ord": order_no, "usr": usr, "n1": nt1, "n2": nt2, "n3": nt3}
    db.execute(text("""
        UPDATE iszdta."BIKOM5"
        SET "APPOM5" = 'N', "APNOM5" = 0, "APDOM5" = 0, "REJOM5" = '',
            "USROM5" = :usr, "NT1OM5" = :n1, "NT2OM5" = :n2, "NT3OM5" = :n3
        WHERE "YAROM5" = :yar AND TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
          AND TRIM("DCDOM5") = :dcd AND "ORDOM5" = :ord
    """), rst_params)
    db.execute(text("""
        UPDATE iszdta."BIKOT5"
        SET "APPOT5" = 'N', "APNOT5" = 0, "APDOT5" = 0, "REJOT5" = '',
            "USROT5" = :usr, "NT1OT5" = :n1, "NT2OT5" = :n2, "NT3OT5" = :n3
        WHERE "YAROT5" = :yar AND TRIM("CMPOT5") = :cmp AND TRIM("BRNOT5") = :brn
          AND TRIM("DCDOT5") = :dcd AND "ORDOT5" = :ord
    """), rst_params)

    if commit:
        db.commit()
    return {
        "success": True, "order_no": order_no, "order_year": yar_o,
        "company_code": cmp_c, "branch_code": brn_c,
        "released_by": usr, "cancelled_by": usr,
        "release_date": format_as400_date(rel_dt),
        "message": f"ปล่อยการอนุมัติใบสั่งจองรถยนต์เลขที่ {order_no} เรียบร้อยแล้ว",
    }
