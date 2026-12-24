"""
Service layer for RGM220C — Actual Registration Clearance (BIKAM4/BIKEXP -> BIKAM7 + BIKNB1 '424' + GL + BIKYM5).
"""
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.registration.reg_common import (
    f,
    fmt_dmy6,
    fmt_doc,
    fmt_ymd,
    get_lock_date_ymd,
    gregorian_ymd_today,
    i,
    insert_gl_line,
    load_bikcde_map,
    load_customer_cache,
    load_gl_account_names,
    load_product_map,
    next_biknb1_doc_no,
    number_to_thai_baht,
    parse_dmy_to_dmy6_int,
    parse_dmy_to_ymd_greg,
    s,
)
from app.api.registration.rgr_reports_service import _find_om5, _load_bikom5_cache

PLACE_LABELS = {"1": "ระยอง", "2": "ชลบุรี", "3": "กรุงเทพ"}
PLACE_PAYEE_VNO = {"1": "84328", "2": "30005", "3": "84134"}
TYPE_LABELS = {"1": "บริษัทจ่าย", "2": "ลูกค้าจ่าย", "3": "อื่นๆ"}


def _build_rgm220_cheque_print(
    db: Session,
    *,
    place_code: str,
    chq_ymd: int,
    amount: float,
    bank_code: str,
    cheque_no: str,
    bk_map: Optional[Dict[str, Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """APR271PT cheque print payload for RGM220C (payee 84328/30005/84134, PAYTAB 'MTH', AM0N1)."""
    if bk_map is None:
        bk_map = load_bikcde_map(db, "BK")
    vno = PLACE_PAYEE_VNO.get(place_code.strip(), "84328")
    payee = s(
        db.execute(
            text('SELECT TRIM(COALESCE("TNMVM1", \'\')) FROM iszdta."BIKVM1" WHERE TRIM("VNOVM1") = :v LIMIT 1'),
            {"v": vno},
        ).scalar()
    ) or f"สำนักงานขนส่งจังหวัด{PLACE_LABELS.get(place_code.strip(), '')}".strip()
    chq_yy, chq_mm, chq_dd = chq_ymd // 10000, (chq_ymd // 100) % 100, chq_ymd % 100
    mth_name = s(
        db.execute(
            text("""
                SELECT TRIM(COALESCE("TABTNM", '')) FROM iszdta."PAYTAB"
                WHERE TRIM("TABFMT") = '1' AND TRIM("TABCID") = 'MTH' AND TRIM("TABCNO") = :m LIMIT 1
            """),
            {"m": f"{chq_mm:02d}"},
        ).scalar()
    ) or f"{chq_mm:02d}"
    return {
        "payee_name": payee,
        "cheque_day": f"{chq_dd:02d}",
        "cheque_month_year_be": f"{mth_name} {2543 + chq_yy}",
        "amount": round(amount, 2),
        "thai_baht": number_to_thai_baht(amount),
        "bank_code": bank_code.strip(),
        "bank_name": bk_map.get(bank_code.strip(), {}).get("tnm", bank_code.strip()),
        "cheque_no": cheque_no.strip(),
    }


def list_clearance_vouchers(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    reg_type: Optional[str] = "ALL",
    place_code: Optional[str] = "ALL",
    status: Optional[str] = "ALL",
    action_mode: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Screen 1: List grouped RGM220C clearance vouchers (1 DNOAM7 = 1 row)."""
    f_ymd = parse_dmy_to_ymd_greg(date_from)
    t_ymd = parse_dmy_to_ymd_greg(date_to)
    bn_map = load_bikcde_map(db, "BN")
    resolve_cust = load_customer_cache(db)

    conds = ['TRIM(COALESCE("DCDAM7", \'\')) = \'424\'']
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPAM7") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNAM7") = :brn')
        params["brn"] = branch_code.strip()
    if reg_type and reg_type in ("1", "2", "3"):
        conds.append('TRIM(COALESCE("TYPAM7", \'\')) = :typ')
        params["typ"] = reg_type
    if place_code and place_code in ("1", "2", "3"):
        conds.append('TRIM(COALESCE("ABBAM7", \'\')) = :plc')
        params["plc"] = place_code
    if f_ymd:
        conds.append('"IDTAM7" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"IDTAM7" <= :t_ymd')
        params["t_ymd"] = t_ymd

    rows = db.execute(
        text(f"""
            SELECT "YARAM7", TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')),
                   "DNOAM7", "SEQAM7", "IDTAM7", TRIM(COALESCE("DEPAM7", '01')),
                   TRIM(COALESCE("TYPAM7", '')), TRIM(COALESCE("ABBAM7", '')),
                   TRIM(COALESCE("CNOAM7", '')), TRIM(COALESCE("SERAM7", '')),
                   TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", '')),
                   COALESCE("ARAAM7", 0), COALESCE("AOAAM7", 0),
                   COALESCE("ARGAM7", 0), COALESCE("AOTAM7", 0),
                   COALESCE("ABLAM7", 0), TRIM(COALESCE("STSAM7", 'A'))
            FROM iszdta."BIKAM7"
            WHERE {" AND ".join(conds)}
            ORDER BY "IDTAM7" DESC, "DNOAM7" DESC, "SEQAM7" ASC
        """),
        params,
    ).fetchall()

    grouped: Dict[Tuple[int, str, str, int], List[Any]] = defaultdict(list)
    for r in rows:
        grouped[(i(r[0]), s(r[1]), s(r[2]), i(r[3]))].append(r)

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    for (yar, cmpc, brnc, dno), grp in grouped.items():
        first = grp[0]
        active_rows = [x for x in grp if s(x[18]) != "I"]
        raw_sts = "A" if active_rows else "I"
        calc_rows = active_rows if active_rows else grp

        tot_reg = sum(f(x[13]) if f(x[13]) != 0 else f(x[15]) for x in calc_rows)
        tot_oth = sum(f(x[14]) if f(x[14]) != 0 else f(x[16]) for x in calc_rows)
        tot_act = tot_reg + tot_oth
        tot_co = sum(f(x[17]) for x in calc_rows)

        rtyp = s(first[7])
        plc = s(first[8])
        cno = s(first[9])
        cust_name = resolve_cust(cno, brnc)["name"] or cno
        plate_first = "-".join(p for p in (s(first[11]), s(first[12])) if p)
        bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
        is_editable = (raw_sts == "A") and (rtyp != "3")

        if status == "A" and raw_sts != "A":
            continue
        if status == "I" and raw_sts != "I":
            continue
        if action_mode == "editable" and not is_editable:
            continue
        if action_mode == "readonly" and is_editable:
            continue

        item = {
            "yar": yar,
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "doc_no": fmt_doc(dno),
            "doc_no_num": dno,
            "doc_date": fmt_ymd(first[5]),
            "doc_date_num": i(first[5]),
            "department_code": s(first[6]),
            "reg_type": rtyp,
            "reg_type_label": TYPE_LABELS.get(rtyp, rtyp or "-"),
            "place_code": plc,
            "place_label": PLACE_LABELS.get(plc, plc or "-"),
            "unit_count": len(calc_rows),
            "customer_preview": cust_name if len(calc_rows) == 1 else f"{cust_name} (+{len(calc_rows) - 1} คัน)",
            "plate_preview": plate_first or "-",
            "chassis_preview": s(first[10]),
            "total_reg_amt": tot_reg,
            "total_other_amt": tot_oth,
            "total_amount": tot_act,
            "total_co_amt": tot_co,
            "total_margin": tot_co - tot_act,
            "raw_status": raw_sts,
            "status_label": "ปกติ" if raw_sts == "A" else "ยกเลิก",
            "is_editable": is_editable,
        }
        if q:
            hay = " ".join(
                [item["doc_no"], item["customer_preview"], item["plate_preview"], item["chassis_preview"]]
                + [s(x[9]) + " " + s(x[10]) + " " + s(x[11]) + s(x[12]) for x in grp]
            ).lower()
            if q not in hay:
                continue
        items.append(item)

    return {
        "items": items,
        "total": len(items),
        "total_amount": sum(it["total_amount"] for it in items if it["raw_status"] == "A"),
    }


def get_clearance_voucher_detail(
    db: Session,
    yar: int,
    cmp_code: str,
    brn_code: str,
    dno: int,
) -> Dict[str, Any]:
    """Fetch full clearance voucher detail (header, BIKAM7 lines, GL 424 lines, optional BIKYM5 174 cheque)."""
    bn_map = load_bikcde_map(db, "BN")
    ac_map = load_bikcde_map(db, "AC")
    prd_map = load_product_map(db)
    by_ord, by_ser = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)

    rows = db.execute(
        text("""
            SELECT "SEQAM7", "IDTAM7", TRIM(COALESCE("DEPAM7", '01')),
                   TRIM(COALESCE("TYPAM7", '')), TRIM(COALESCE("ABBAM7", '')),
                   TRIM(COALESCE("RCDAM7", '')), "RDNAM7", "RSQAM7", "RDTAM7",
                   TRIM(COALESCE("CNOAM7", '')), TRIM(COALESCE("SERAM7", '')),
                   TRIM(COALESCE("STYAM7", '')), TRIM(COALESCE("PRVAM7", '')),
                   TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", '')),
                   "RVYAM7", "RVNAM7", "RVDAM7",
                   COALESCE("ARSAM7", 0), COALESCE("AOSAM7", 0),
                   COALESCE("ARAAM7", 0), COALESCE("AOAAM7", 0),
                   COALESCE("ARGAM7", 0), COALESCE("AOTAM7", 0),
                   COALESCE("ABLAM7", 0), TRIM(COALESCE("STSAM7", 'A'))
            FROM iszdta."BIKAM7"
            WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
              AND TRIM(COALESCE("DCDAM7", '')) = '424' AND "DNOAM7" = :dno
            ORDER BY "SEQAM7" ASC
        """),
        {"yar": yar, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dno": dno},
    ).fetchall()
    if not rows:
        raise HTTPException(status_code=404, detail="ไม่พบใบเคลียร์เงินค่าทะเบียนในระบบ")

    rt7_red: Dict[Tuple[str, int], str] = {}
    for rr in db.execute(
        text("""
            SELECT TRIM(COALESCE("CNORT7", '')), "RORRT7",
                   TRIM(COALESCE("REGRT7", '')), "RGNRT7"
            FROM iszdta."BIKRT7"
            WHERE TRIM("CMPRT7") = '99' AND TRIM("BRNRT7") = :brn
        """),
        {"brn": brn_code.strip()},
    ).fetchall():
        rp = f"{s(rr[2])}-{i(rr[3])}" if s(rr[2]) or i(rr[3]) > 0 else ""
        if rp and i(rr[1]) > 0:
            rt7_red[(s(rr[0]), i(rr[1]))] = rp

    active_rows = [r for r in rows if s(r[25]) != "I"]
    display_rows = active_rows if active_rows else rows
    first = display_rows[0]
    raw_sts = "A" if active_rows else "I"
    brnc = brn_code.strip()
    cmpc = cmp_code.strip()

    lines: List[Dict[str, Any]] = []
    for r in display_rows:
        rdn, rdt, cno, ser, sty, prv = i(r[6]), i(r[8]), s(r[9]), s(r[10]), s(r[11]), s(r[12])
        om5 = by_ser.get(("99", brnc, ser)) if ser else None
        if not om5 and rdn > 0:
            om5 = _find_om5(by_ord, rdt, "99", brnc, "102", rdn)
        prd_cd = om5["prd"] if om5 else ""
        reg_a = f(r[20]) if f(r[20]) != 0 else f(r[22])
        oth_a = f(r[21]) if f(r[21]) != 0 else f(r[23])
        tot_a = reg_a + oth_a
        co_a = f(r[24])
        lines.append({
            "seq_no": i(r[0]),
            "source_dcd": s(r[5]),
            "source_ord": rdn,
            "source_seq": i(r[7]),
            "source_date_num": rdt,
            "order_display": f"{str(rdt).zfill(6)[:2]}-{fmt_doc(rdn)}" if rdn > 0 else "",
            "tax_inv_no": fmt_doc(om5["apn"]) if om5 and om5["apn"] > 0 else "",
            "product_code": prd_cd,
            "product_name": prd_map.get(prd_cd, prd_cd),
            "engine_no": sty,
            "chassis_no": ser,
            "customer_code": cno,
            "customer_name": resolve_cust(cno, brnc)["name"] or cno,
            "province_code": prv,
            "province_name": ac_map.get(prv, {}).get("tnm") or prv,
            "plate_category": s(r[13]),
            "plate_number": s(r[14]),
            "plate_no": "-".join(p for p in (s(r[13]), s(r[14])) if p),
            "receipt_book": str(i(r[15])) if i(r[15]) > 0 else "",
            "receipt_no": str(i(r[16])) if i(r[16]) > 0 else "",
            "receipt_date": fmt_dmy6(r[17]),
            "std_reg_amt": f(r[18]),
            "std_other_amt": f(r[19]),
            "reg_amt": reg_a,
            "other_amt": oth_a,
            "total_amt": tot_a,
            "co_amt": co_a,
            "margin_amt": co_a - tot_a,
            "red_plate_no": rt7_red.get((cno, rdn), ""),
            "status": s(r[25]),
        })

    gl_rows = db.execute(
        text("""
            SELECT "SEQGT1", "DDTGT1", TRIM(COALESCE("PFXGT1", '')),
                   TRIM(COALESCE("AGPGT1", '')) || TRIM(COALESCE("ASGGT1", '')) ||
                   TRIM(COALESCE("ATPGT1", '')) || TRIM(COALESCE("ARNGT1", '')),
                   TRIM(COALESCE("DCRGT1", '')), COALESCE("AMTGT1", 0),
                   TRIM(COALESCE("NARGT1", ''))
            FROM iszdta."GSKGT1"
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND TRIM(COALESCE("DCDGT1", '')) = '424' AND "DNOGT1" = :dno
              AND TRIM(COALESCE("STSGT1", 'A')) != 'I'
            ORDER BY "SEQGT1" ASC
        """),
        {"yar": yar, "cmp": cmpc, "brn": brnc, "dno": dno},
    ).fetchall()

    gl_codes = list({s(g[3]) for g in gl_rows if s(g[3])})
    gl_name_map = load_gl_account_names(db, cmpc, gl_codes) if gl_codes else {}
    gl_fallback = {"582000": "เงินฝาก-ค่าจดทะเบียน", "028999": "เช็คระหว่างทาง"}
    gl_lines = [
        {
            "seq": i(g[0]),
            "doc_date": fmt_ymd(g[1]),
            "prefix": s(g[2]),
            "account_code": s(g[3]),
            "account_name": gl_name_map.get(s(g[3])) or gl_fallback.get(s(g[3]), s(g[3])),
            "debit": f(g[5]) if s(g[4]) == "D" else 0.0,
            "credit": f(g[5]) if s(g[4]) == "C" else 0.0,
            "narrative": s(g[6]),
        }
        for g in gl_rows
    ]

    chq_row = db.execute(
        text("""
            SELECT "CDTYM5", TRIM(COALESCE("BNKYM5", '')), TRIM(COALESCE("NTEYM5", '')),
                   TRIM(COALESCE("PAYYM5", '')), COALESCE("AMTYM5", 0),
                   TRIM(COALESCE("PRCYM5", 'U'))
            FROM iszdta."BIKYM5"
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM(COALESCE("DCDYM5", '')) = '174' AND "DNOYM5" = :dno
              AND TRIM(COALESCE("STSYM5", 'A')) != 'I'
            LIMIT 1
        """),
        {"yar": yar, "cmp": cmpc, "brn": brnc, "dno": dno},
    ).fetchone()

    rtyp = s(first[3])
    plc = s(first[4])
    bname = bn_map.get(f"{cmpc}{brnc}", {}).get("tnm") or bn_map.get(f"99{brnc}", {}).get("tnm") or brnc
    tot_amount = sum(ln["total_amt"] for ln in lines)
    bk_map = load_bikcde_map(db, "BK") if chq_row else {}
    chq_print = (
        _build_rgm220_cheque_print(
            db, place_code=plc or "1", chq_ymd=i(chq_row[0]),
            amount=f(chq_row[4]) or tot_amount, bank_code=s(chq_row[1]),
            cheque_no=s(chq_row[2]), bk_map=bk_map,
        )
        if chq_row and i(chq_row[0]) > 0 else None
    )
    return {
        "header": {
            "yar": yar,
            "company_code": cmpc,
            "branch_code": brnc,
            "branch_name": bname,
            "doc_no": fmt_doc(dno),
            "doc_no_num": dno,
            "doc_date": fmt_ymd(first[1]),
            "department_code": s(first[2]),
            "reg_type": rtyp,
            "reg_type_label": TYPE_LABELS.get(rtyp, rtyp),
            "place_code": plc,
            "place_label": PLACE_LABELS.get(plc, plc),
            "raw_status": raw_sts,
            "status_label": "ปกติ" if raw_sts == "A" else "ยกเลิก",
            "is_editable": (raw_sts == "A") and (rtyp != "3"),
            "total_reg_amt": sum(ln["reg_amt"] for ln in lines),
            "total_other_amt": sum(ln["other_amt"] for ln in lines),
            "total_amount": tot_amount,
            "total_co_amt": sum(ln["co_amt"] for ln in lines),
            "total_margin": sum(ln["margin_amt"] for ln in lines),
            "thai_baht": number_to_thai_baht(tot_amount),
        },
        "lines": lines,
        "gl_lines": gl_lines,
        "cheque": {
            "cheque_date": fmt_ymd(chq_row[0]),
            "bank_code": s(chq_row[1]),
            "bank_name": bk_map.get(s(chq_row[1]), {}).get("tnm", s(chq_row[1])),
            "cheque_no": s(chq_row[2]),
            "pay_in_type": s(chq_row[3]),
            "amount": f(chq_row[4]),
            "is_posted": s(chq_row[5]) != "U",
        } if chq_row else None,
        "cheque_print": chq_print,
    }


def list_pending_vehicles(
    db: Session,
    branch_code: str = "00",
    reg_type: str = "2",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Load pending vehicles from BIKEXP (reg_type='1') or BIKAM4 (reg_type='2')."""
    brn = branch_code.strip()
    prd_map = load_product_map(db)
    by_ord, _ = _load_bikom5_cache(db)
    resolve_cust = load_customer_cache(db)

    pay_rates: Dict[str, Tuple[float, float]] = {}
    for pr in db.execute(
        text("""
            SELECT TRIM(COALESCE("CDEENM", '')), COALESCE("CDEVA1", 0), COALESCE("CDEVA2", 0)
            FROM iszdta."PAYCDE"
            WHERE TRIM(COALESCE("CDEFMT", '')) = '1' AND TRIM("CDECID") = :brn
        """),
        {"brn": brn},
    ).fetchall():
        pay_rates[s(pr[0])] = (f(pr[1]), f(pr[2]))

    am5_map: Dict[Tuple[str, str, int, int], Tuple[int, int]] = {}
    for a5 in db.execute(
        text("""
            SELECT TRIM(COALESCE("BRNAM5", '')), TRIM(COALESCE("RDCAM5", '')),
                   TRIM(COALESCE("RDNAM5", '')), "RDTAM5", "DNOAM5", "IDTAM5"
            FROM iszdta."BIKAM5"
            WHERE TRIM("CMPAM5") = '88' AND "RSQAM5" = 2
              AND TRIM(COALESCE("STSAM5", 'A')) != 'I'
        """)
    ).fetchall():
        rdn5 = s(a5[2])
        if rdn5.isdigit():
            am5_map[(s(a5[0]), s(a5[1]), int(rdn5), i(a5[3]))] = (i(a5[4]), i(a5[5]))

    items: List[Dict[str, Any]] = []
    q = (search or "").strip().lower()

    if reg_type == "1":
        rows = db.execute(
            text("""
                SELECT "YAREXP", TRIM(COALESCE("CMPEXP", '')), TRIM(COALESCE("BRNEXP", '')),
                       TRIM(COALESCE("DCDEXP", '')), "ORDEXP", "SEQEXP", COALESCE("AMTEXP", 0)
                FROM iszdta."BIKEXP"
                WHERE TRIM("CMPEXP") = '99' AND TRIM("BRNEXP") = :brn
                  AND TRIM(COALESCE("TP1EXP", '')) = '2'
                  AND TRIM(COALESCE("CDCEXP", '')) = '002'
                  AND TRIM(COALESCE("DCREXP", '')) = ''
                ORDER BY "YAREXP" ASC, "ORDEXP" ASC
            """),
            {"brn": brn},
        ).fetchall()
        for r in rows:
            yar, cmpc, brnc, dcd, ordn, seqn, amt = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5]), f(r[6])
            om5 = by_ord.get((yar, cmpc, brnc, dcd, ordn))
            cno = om5["cno"] if om5 else ""
            prd = om5["prd"] if om5 else ""
            ser = om5["ser"] if om5 else ""
            eng = om5["sty"] if om5 else ""
            odt = om5["odt"] if om5 else 0
            std_reg, std_oth = pay_rates.get(prd, (0.0, 0.0))
            rno5, rdt5 = am5_map.get((brnc, dcd, ordn, odt), (0, 0))
            item = {
                "source_yar": yar, "source_cmp": cmpc, "source_brn": brnc,
                "source_dcd": dcd, "source_ord": ordn, "source_seq": seqn,
                "source_date_num": odt,
                "order_display": f"{yar:02d}-{fmt_doc(ordn)}",
                "customer_code": cno, "customer_name": resolve_cust(cno, brnc)["name"] or cno,
                "product_code": prd, "product_name": prd_map.get(prd, prd),
                "chassis_no": ser, "engine_no": eng, "co_amt": amt,
                "std_reg_amt": std_reg, "std_other_amt": std_oth,
                "receipt_no_am5": fmt_doc(rno5) if rno5 > 0 else "",
                "receipt_date_am5": fmt_ymd(rdt5),
            }
            if not q or q in " ".join([item["order_display"], item["customer_code"], item["customer_name"], ser, eng]).lower():
                items.append(item)
    else:
        rows = db.execute(
            text("""
                SELECT "YARAM4", TRIM(COALESCE("CMPAM4", '')), TRIM(COALESCE("BRNAM4", '')),
                       TRIM(COALESCE("DCDAM4", '')), "DNOAM4", "SEQAM4", "IDTAM4",
                       TRIM(COALESCE("CNOAM4", '')), TRIM(COALESCE("SERAM4", '')),
                       COALESCE("AMTAM4", 0), COALESCE("ORDAM4", "DNOAM4")
                FROM iszdta."BIKAM4"
                WHERE "YARAM4" >= 14 AND TRIM("CMPAM4") = '99' AND TRIM("BRNAM4") = :brn
                  AND "SEQAM4" = 2 AND TRIM(COALESCE("PRTAM4", '')) = 'Y'
                  AND COALESCE("BALAM4", 0) <= 0
                  AND COALESCE(TRIM("STSAM4"), '') != 'I'
                ORDER BY "YARAM4" ASC, "DNOAM4" ASC
            """),
            {"brn": brn},
        ).fetchall()
        for r in rows:
            yar, cmpc, brnc, dcd, dno4, seqn, idt4 = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5]), i(r[6])
            cno, ser4, amt, ordn = s(r[7]), s(r[8]), f(r[9]), i(r[10])
            om5 = _find_om5(by_ord, idt4, cmpc, brnc, dcd, dno4)
            prd = om5["prd"] if om5 else ""
            ser = ser4 or (om5["ser"] if om5 else "")
            eng = om5["sty"] if om5 else ""
            std_reg, std_oth = pay_rates.get(prd, (0.0, 0.0))
            rno5, rdt5 = am5_map.get((brnc, dcd, dno4, idt4), (0, 0))
            item = {
                "source_yar": yar, "source_cmp": cmpc, "source_brn": brnc,
                "source_dcd": dcd, "source_ord": ordn, "source_seq": seqn,
                "source_date_num": idt4,
                "order_display": f"{yar:02d}-{fmt_doc(dno4)}",
                "customer_code": cno, "customer_name": resolve_cust(cno, brnc)["name"] or cno,
                "product_code": prd, "product_name": prd_map.get(prd, prd),
                "chassis_no": ser, "engine_no": eng, "co_amt": amt,
                "std_reg_amt": std_reg, "std_other_amt": std_oth,
                "receipt_no_am5": fmt_doc(rno5) if rno5 > 0 else "",
                "receipt_date_am5": fmt_ymd(rdt5),
            }
            if not q or q in " ".join([item["order_display"], item["customer_code"], item["customer_name"], ser, eng]).lower():
                items.append(item)

    return {"items": items, "total": len(items)}


def preview_clearance_doc_no(
    db: Session,
    company_code: str = "88",
    branch_code: str = "00",
    doc_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Preview next BIKNB1 ('424') number without incrementing."""
    ymd = parse_dmy_to_ymd_greg(doc_date) or gregorian_ymd_today()
    yy = ymd // 10000
    mm = (ymd // 100) % 100
    nxt = next_biknb1_doc_no(db, yy, company_code, branch_code, "424", mm, commit_increment=False)
    return {"doc_no": fmt_doc(nxt), "doc_no_num": nxt, "doc_date": fmt_ymd(ymd)}


def _reverse_existing_voucher(
    db: Session,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    cancel_cheque: bool = False,
) -> int:
    """Reverse active BIKAM7 rows, restore BIKAM4/BIKEXP flags, and mark GL 424 inactive. Returns max SEQAM7."""
    existing = db.execute(
        text("""
            SELECT "SEQAM7", TRIM(COALESCE("STSAM7", 'A')), TRIM(COALESCE("TYPAM7", '')),
                   TRIM(COALESCE("RCDAM7", '')), "RDNAM7", "RSQAM7", "RDTAM7"
            FROM iszdta."BIKAM7"
            WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
              AND TRIM(COALESCE("DCDAM7", '')) = '424' AND "DNOAM7" = :dno
            ORDER BY "SEQAM7" ASC
        """),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).fetchall()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบใบเคลียร์เงินค่าทะเบียน")

    max_seq = max(i(r[0]) for r in existing)
    active = [r for r in existing if s(r[1]) != "I"]
    if not active:
        raise HTTPException(status_code=400, detail="ใบเคลียร์เงินนี้ถูกยกเลิกไปแล้ว")

    for r in active:
        rtyp, rcd, rdn, rsq, rdt = s(r[2]), s(r[3]), i(r[4]), i(r[5]), i(r[6])
        src_yar = i(str(rdt).zfill(6)[:2]) if rdt > 0 else yar
        if rtyp == "1" and rdn > 0:
            db.execute(
                text("""
                    UPDATE iszdta."BIKEXP" SET "DCREXP" = ' '
                    WHERE "YAREXP" = :syar AND TRIM("CMPEXP") = '99' AND TRIM("BRNEXP") = :brn
                      AND TRIM("DCDEXP") = :rcd AND "ORDEXP" = :rdn AND "SEQEXP" = :rsq
                """),
                {"syar": src_yar, "brn": brn_c, "rcd": rcd or "102", "rdn": rdn, "rsq": rsq or 1},
            )
        elif rdn > 0:
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM4" SET "PRTAM4" = 'Y'
                    WHERE ("YARAM4" = :syar OR "YARAM4" = :yar)
                      AND TRIM("CMPAM4") = '99' AND TRIM("BRNAM4") = :brn
                      AND TRIM("DCDAM4") = :rcd AND ("ORDAM4" = :rdn OR "DNOAM4" = :rdn)
                      AND "SEQAM4" = :rsq
                """),
                {"syar": src_yar, "yar": yar, "brn": brn_c, "rcd": rcd or "102", "rdn": rdn, "rsq": rsq or 2},
            )

    db.execute(
        text("""
            UPDATE iszdta."BIKAM7" SET "STSAM7" = 'I'
            WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
              AND TRIM(COALESCE("DCDAM7", '')) = '424' AND "DNOAM7" = :dno
              AND TRIM(COALESCE("STSAM7", 'A')) != 'I'
        """),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    )
    db.execute(
        text("""
            UPDATE iszdta."GSKGT1" SET "STSGT1" = 'I'
            WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND TRIM(COALESCE("DCDGT1", '')) = '424' AND "DNOGT1" = :dno
        """),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    )
    db.execute(
        text("""
            UPDATE iszdta."GSKGMM" SET "STSGMM" = 'I'
            WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn
              AND TRIM(COALESCE("DCDGMM", '')) = '424' AND "DNOGMM" = :dno
        """),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    )
    if cancel_cheque:
        ym5_rows = db.execute(
            text("""
                SELECT TRIM(COALESCE("PRCYM5", 'U')) FROM iszdta."BIKYM5"
                WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
                  AND TRIM(COALESCE("DCDYM5", '')) = '174' AND "DNOYM5" = :dno
                  AND TRIM(COALESCE("STSYM5", 'A')) != 'I'
            """),
            {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
        ).fetchall()
        if any(s(r[0]) != "U" for r in ym5_rows):
            raise HTTPException(status_code=400, detail="ใบเคลียร์เงินนี้มีการผ่านรายการเช็คจ่ายแล้ว ไม่สามารถยกเลิกได้")
        if ym5_rows:
            db.execute(
                text("""
                    UPDATE iszdta."BIKYM5" SET "STSYM5" = 'I'
                    WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
                      AND TRIM(COALESCE("DCDYM5", '')) = '174' AND "DNOYM5" = :dno
                      AND TRIM(COALESCE("PRCYM5", 'U')) = 'U'
                """),
                {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
            )
    return max_seq


def save_clearance_voucher(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """Create or Edit (F5) a clearance voucher atomically with BIKNB1, BIKAM7, source flags, GL, and BIKYM5."""
    mode = s(payload.get("mode") or "create").lower()
    cmp_c = s(payload.get("company_code") or "88")[:2]
    brn_c = s(payload.get("branch_code") or "00")[:2]
    dep_c = s(payload.get("department_code") or "01")[:2]
    reg_type = s(payload.get("reg_type") or "2")[:1]
    place_code = s(payload.get("place_code") or "1")[:1]
    items = payload.get("items") or []

    if not items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกรถอย่างน้อย 1 คัน")

    doc_ymd = parse_dmy_to_ymd_greg(payload.get("doc_date"))
    if not doc_ymd or doc_ymd <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่เคลียร์เงินที่ถูกต้อง (DD/MM/YY)")

    lock_ymd, lock_fmt = get_lock_date_ymd(db, "423")
    if lock_ymd and doc_ymd < lock_ymd:
        raise HTTPException(status_code=400, detail=f"วันที่เอกสารต้องไม่น้อยกว่าวันปิดงวด ({lock_fmt})")
    if doc_ymd > gregorian_ymd_today():
        raise HTTPException(status_code=400, detail="วันที่เอกสารต้องไม่เกินวันปัจจุบัน")

    cm_map = load_bikcde_map(db, "CM")
    bn_map = load_bikcde_map(db, "BN")
    dp_map = load_bikcde_map(db, "DP")
    if cmp_c not in cm_map and cmp_c not in ("88", "99"):
        raise HTTPException(status_code=400, detail="รหัสบริษัทไม่ถูกต้อง")
    if f"{cmp_c}{brn_c}" not in bn_map and brn_c not in ("00", "01", "02"):
        raise HTTPException(status_code=400, detail="รหัสสาขาไม่ถูกต้อง")
    if dep_c not in dp_map:
        raise HTTPException(status_code=400, detail="รหัสแผนกไม่ถูกต้อง")

    ac_map = {k: v for k, v in load_bikcde_map(db, "AC").items() if v.get("tnm")}
    for idx, ln in enumerate(items, 1):
        prv = s(ln.get("province_code"))
        if not prv or prv not in ac_map:
            raise HTTPException(status_code=400, detail=f"รหัสจังหวัดไม่ถูกต้องในรายการที่ {idx}")
        rec_dt_raw = s(ln.get("receipt_date"))
        if rec_dt_raw and not parse_dmy_to_ymd_greg(rec_dt_raw):
            raise HTTPException(status_code=400, detail=f"วันที่ใบเสร็จไม่ถูกต้องในรายการที่ {idx}")
        if f(ln.get("reg_amt")) < 0 or f(ln.get("other_amt")) < 0:
            raise HTTPException(status_code=400, detail=f"จำนวนเงินต้องไม่ติดลบในรายการที่ {idx}")

    chq = payload.get("cheque") or {}
    chq_date_raw = s(chq.get("cheque_date"))
    chq_ymd = parse_dmy_to_ymd_greg(chq_date_raw) if chq_date_raw else None
    if place_code == "1" and chq_date_raw:
        if not chq_ymd or chq_ymd <= 0:
            raise HTTPException(status_code=400, detail="วันที่หน้าเช็คไม่ถูกต้อง")
        if s(chq.get("pay_in_type") or "L") not in ("L", "U"):
            raise HTTPException(status_code=400, detail="ประเภทเช็คต้องเป็นในเขต (L) หรือต่างจังหวัด (U)")
        bk_map = load_bikcde_map(db, "BK")
        if s(chq.get("bank_code")) not in bk_map:
            raise HTTPException(status_code=400, detail="รหัสธนาคารของเช็คจ่ายไม่ถูกต้อง")
        if not s(chq.get("cheque_no")):
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค")

    doc_yy = doc_ymd // 10000
    doc_mm = (doc_ymd // 100) % 100

    if mode == "edit":
        edit_yar = i(payload.get("edit_yar") or doc_yy)
        edit_dno = i(payload.get("edit_doc_no"))
        if edit_dno <= 0:
            raise HTTPException(status_code=400, detail="ไม่พบเลขที่ใบเคลียร์เดิมสำหรับการแก้ไข")
        max_seq = _reverse_existing_voucher(db, edit_yar, cmp_c, brn_c, edit_dno, cancel_cheque=False)
        doc_no = edit_dno
        yar = edit_yar
        seq_start = max_seq + 1
    else:
        yar = doc_yy
        doc_no = next_biknb1_doc_no(db, yar, cmp_c, brn_c, "424", doc_mm, commit_increment=True)
        seq_start = 1

    total_actual = 0.0
    last_ord = 0
    first_cno = ""
    first_ser = ""
    for offset, ln in enumerate(items):
        seq_no = seq_start + offset
        src_yar = i(ln.get("source_yar") or yar)
        src_dcd = s(ln.get("source_dcd") or "102")[:3]
        src_ord = i(ln.get("source_ord"))
        src_seq = i(ln.get("source_seq") or (1 if reg_type == "1" else 2))
        src_dt = i(ln.get("source_date_num") or doc_ymd)
        cno = s(ln.get("customer_code"))[:7]
        ser = s(ln.get("chassis_no"))[:20]
        eng = s(ln.get("engine_no"))[:20]
        prv = s(ln.get("province_code"))[:2]
        rcn = s(ln.get("plate_category"))[:2]
        rno_str = s(ln.get("plate_number"))
        rno_int = int(rno_str) if rno_str.isdigit() else 0
        rvy = i(ln.get("receipt_book"))
        rvn = i(ln.get("receipt_no"))
        rvd = parse_dmy_to_dmy6_int(ln.get("receipt_date"))
        reg_a = f(ln.get("reg_amt"))
        oth_a = f(ln.get("other_amt"))
        co_a = f(ln.get("co_amt"))
        std_r = f(ln.get("std_reg_amt"))
        std_o = f(ln.get("std_other_amt"))

        total_actual += reg_a + oth_a
        if src_ord > 0:
            last_ord = src_ord
        if not first_cno:
            first_cno, first_ser = cno, ser

        db.execute(text("""
            INSERT INTO iszdta."BIKAM7" (
                "STSAM7","YARAM7","CNOAM7","CMPAM7","BRNAM7","IDTAM7","DCDAM7","DNOAM7","SEQAM7",
                "RCDAM7","RDNAM7","RSQAM7","RDTAM7","DEPAM7","PRTAM7","PRCAM7","ATPAM7","CYTAM7",
                "CYRAM7","ARSAM7","AOSAM7","ARGAM7","AOTAM7","ARAAM7","AOAAM7","ABLAM7","CPDAM7",
                "FLGAM7","ORDAM7","ABBAM7","SERAM7","STYAM7","TYPAM7","PRVAM7","RCNAM7","RNOAM7",
                "RVYAM7","RVNAM7","RVDAM7"
            ) VALUES (
                'A',:yar,:cno,:cmp,:brn,:idt,'424',:dno,:seq,
                :rcd,:rdn,:rsq,:rdt,:dep,'Y','U','C','BHT',
                1,:ars,:aos,0,0,:ara,:aoa,:abl,0,
                'N',:ord,:abb,:ser,:sty,:typ,:prv,:rcn,:rno,
                :rvy,:rvn,:rvd
            )
        """), {
            "yar": yar, "cno": cno, "cmp": cmp_c, "brn": brn_c, "idt": doc_ymd,
            "dno": doc_no, "seq": seq_no, "rcd": src_dcd, "rdn": src_ord, "rsq": src_seq,
            "rdt": src_dt, "dep": dep_c, "ars": std_r, "aos": std_o, "ara": reg_a,
            "aoa": oth_a, "abl": co_a, "ord": 0, "abb": place_code, "ser": ser,
            "sty": eng, "typ": reg_type, "prv": prv, "rcn": rcn, "rno": f"{rno_int:04d}" if rno_int > 0 else rno_str[:4],
            "rvy": rvy, "rvn": rvn, "rvd": rvd,
        })

        if src_ord > 0:
            if reg_type == "1":
                db.execute(
                    text("""
                        UPDATE iszdta."BIKEXP" SET "DCREXP" = 'N'
                        WHERE "YAREXP" = :syar AND TRIM("CMPEXP") = '99' AND TRIM("BRNEXP") = :brn
                          AND TRIM("DCDEXP") = :rcd AND "ORDEXP" = :rdn AND "SEQEXP" = :rsq
                    """),
                    {"syar": src_yar, "brn": brn_c, "rcd": src_dcd, "rdn": src_ord, "rsq": src_seq},
                )
            else:
                db.execute(
                    text("""
                        UPDATE iszdta."BIKAM4" SET "PRTAM4" = 'N'
                        WHERE ("YARAM4" = :syar OR "YARAM4" = :yar)
                          AND TRIM("CMPAM4") = '99' AND TRIM("BRNAM4") = :brn
                          AND TRIM("DCDAM4") = :rcd AND ("ORDAM4" = :rdn OR "DNOAM4" = :rdn)
                          AND "SEQAM4" = :rsq
                    """),
                    {"syar": src_yar, "yar": yar, "brn": brn_c, "rcd": src_dcd, "rdn": src_ord, "rsq": src_seq or 2},
                )

    # GL Posting (PLACE# == '1' Rayong -> Dr 582000 / Cr 028999)
    if place_code == "1" and total_actual > 0:
        nar = f"จ่ายค่าทะเบียนจำนวน {len(items)} คัน"
        pfx = f"{brn_c}00"
        max_gl_seq = int(db.execute(
            text("""
                SELECT COALESCE(MAX("SEQGT1"), 0) FROM iszdta."GSKGT1"
                WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
                  AND "PRDGT1" = :prd AND TRIM(COALESCE("DCDGT1", '')) = '424'
                  AND "DNOGT1" = :dno
            """),
            {"yar": yar, "cmp": cmp_c, "brn": brn_c, "prd": doc_mm, "dno": doc_no},
        ).scalar() or 0)
        for offset_gl, (acct, dcr) in enumerate((("582000", "D"), ("028999", "C")), 1):
            insert_gl_line(
                db, yar=yar, cmp_code=cmp_c, brn_code=brn_c, prd=doc_mm,
                dcd="424", dno=doc_no, seq=max_gl_seq + offset_gl, ddt=doc_ymd, pfx=pfx,
                acct_code=acct, dcr=dcr, amt=total_actual, nar=nar,
                rvc="84328", rcd="115", rno=str(last_ord) if last_ord > 0 else "",
            )

    # Optional Cheque BIKYM5 ('174') when place_code == '1' and cheque_date given
    if place_code == "1" and chq_ymd and chq_ymd > 0 and total_actual > 0:
        _upsert_rgm220_bikym5(
            db, yar=yar, cmp_c=cmp_c, brn_c=brn_c, dno=doc_no,
            cno=first_cno or "84328", idt=doc_ymd, dep=dep_c, ser=first_ser[:20],
            amt=total_actual, cdt=chq_ymd, bnk=s(chq.get("bank_code"))[:3],
            nte=s(chq.get("cheque_no"))[:8], pay=s(chq.get("pay_in_type") or "L")[:1],
        )

    db.commit()
    return {
        "success": True,
        "yar": yar,
        "doc_no": fmt_doc(doc_no),
        "doc_no_num": doc_no,
        "total_amount": total_actual,
        "unit_count": len(items),
        "message": f"บันทึกใบเคลียร์เงินทะเบียนเลขที่ {fmt_doc(doc_no)} จำนวน {len(items)} คัน เรียบร้อยแล้ว",
    }


def cancel_clearance_voucher(db: Session, yar: int, cmp_code: str, brn_code: str, dno: int) -> Dict[str, Any]:
    """Cancel a clearance voucher: check lock date (423), mark BIKAM7/GSKGT1/GSKGMM/BIKYM5 inactive and restore BIKAM4/BIKEXP."""
    cmp_c, brn_c = cmp_code.strip(), brn_code.strip()
    doc_ymd = i(db.execute(
        text("""
            SELECT MAX("IDTAM7") FROM iszdta."BIKAM7"
            WHERE "YARAM7" = :yar AND TRIM("CMPAM7") = :cmp AND TRIM("BRNAM7") = :brn
              AND TRIM(COALESCE("DCDAM7", '')) = '424' AND "DNOAM7" = :dno
        """),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).scalar() or 0)
    lock_ymd, lock_fmt = get_lock_date_ymd(db, "423")
    if doc_ymd > 0 and lock_ymd and doc_ymd < lock_ymd:
        raise HTTPException(status_code=400, detail=f"ไม่สามารถยกเลิกเอกสารก่อนวันปิดงวด ({lock_fmt}) ได้")
    _reverse_existing_voucher(db, yar, cmp_c, brn_c, dno, cancel_cheque=True)
    db.commit()
    return {"success": True, "message": f"ยกเลิกใบเคลียร์เงินเลขที่ {fmt_doc(dno)} เรียบร้อยแล้ว"}


def _upsert_rgm220_bikym5(
    db: Session,
    *,
    yar: int,
    cmp_c: str,
    brn_c: str,
    dno: int,
    cno: str,
    idt: int,
    dep: str,
    ser: str,
    amt: float,
    cdt: int,
    bnk: str,
    nte: str,
    pay: str,
) -> None:
    """UPDYM5: Upsert BIKYM5 '174' with CPDYM5=CDTYM5, ORDYM5=0, SERYM5[:20], PRCYM5='U' guard."""
    existing_prc = db.execute(
        text("""
            SELECT TRIM(COALESCE("PRCYM5", 'U')) FROM iszdta."BIKYM5"
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM(COALESCE("DCDYM5", '')) = '174' AND "DNOYM5" = :dno AND "SEQYM5" = 1
            LIMIT 1
        """),
        {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dno": dno},
    ).scalar()
    ym5_p = {
        "yar": yar, "cno": cno[:7], "cmp": cmp_c[:2], "idt": idt,
        "dno": dno, "brn": brn_c[:2], "dep": dep[:2], "amt": amt,
        "cdt": cdt, "bnk": bnk[:3], "nte": nte[:8], "pay": pay[:1],
        "ser": ser[:20],
    }
    if existing_prc is None:
        db.execute(text("""
            INSERT INTO iszdta."BIKYM5" (
                "STSYM5","YARYM5","CNOYM5","CMPYM5","IDTYM5","DCDYM5","DNOYM5","SEQYM5",
                "BRNYM5","DEPYM5","PRTYM5","PRCYM5","CQPYM5","CQSYM5","ATPYM5","CYTYM5",
                "CYRYM5","ACYYM5","BCYYM5","AMTYM5","BALYM5","CDTYM5","CPDYM5","BNKYM5",
                "NTEYM5","PAYYM5","NTYYM5","FLGYM5","ORDYM5","ABBYM5","SERYM5"
            ) VALUES (
                'A',:yar,:cno,:cmp,:idt,'174',:dno,1,
                :brn,:dep,'Y','U','U','O','C','BHT',
                1,:amt,:amt,:amt,:amt,:cdt,:cdt,:bnk,
                :nte,:pay,'3','N',0,'CHQ',:ser
            )
        """), ym5_p)
    elif s(existing_prc) == "U":
        db.execute(text("""
            UPDATE iszdta."BIKYM5"
            SET "STSYM5"='A',"CNOYM5"=:cno,"IDTYM5"=:idt,"DEPYM5"=:dep,
                "ACYYM5"=:amt,"BCYYM5"=:amt,"AMTYM5"=:amt,"BALYM5"=:amt,
                "CDTYM5"=:cdt,"CPDYM5"=:cdt,"BNKYM5"=:bnk,"NTEYM5"=:nte,"PAYYM5"=:pay,
                "ORDYM5"=0,"ABBYM5"='CHQ',"SERYM5"=:ser
            WHERE "YARYM5"=:yar AND TRIM("CMPYM5")=:cmp AND TRIM("BRNYM5")=:brn
              AND TRIM(COALESCE("DCDYM5", ''))='174' AND "DNOYM5"=:dno AND "SEQYM5"=1
        """), ym5_p)
    else:
        raise HTTPException(status_code=400, detail="เช็คจ่ายใบนี้ผ่านรายการแล้ว ไม่สามารถแก้ไขข้อมูลเช็คได้")


def save_clearance_cheque(
    db: Session,
    yar: int,
    cmp_code: str,
    brn_code: str,
    dno: int,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    """Standalone SCRN05 F8 / PCHQ + UPDYM5 (PLACE='1' only) for RGM220C."""
    cmp_c, brn_c = cmp_code.strip(), brn_code.strip()
    detail = get_clearance_voucher_detail(db, yar, cmp_c, brn_c, dno)
    hdr = detail["header"]
    if hdr["raw_status"] == "I":
        raise HTTPException(status_code=400, detail="ใบเคลียร์เงินถูกยกเลิกแล้ว ไม่สามารถออกเช็คได้")
    tot_amt = f(hdr["total_amount"])
    if tot_amt <= 0:
        raise HTTPException(status_code=400, detail="ยอดเคลียร์เงินต้องมากกว่า 0")

    chq_ymd = parse_dmy_to_ymd_greg(payload.get("cheque_date"))
    if not chq_ymd or chq_ymd <= 0:
        raise HTTPException(status_code=400, detail="วันที่หน้าเช็คไม่ถูกต้อง")
    pay_in = s(payload.get("pay_in_type") or "L")[:1]
    if pay_in not in ("L", "U"):
        raise HTTPException(status_code=400, detail="กรุณาระบุประเภทเช็คในเขต (L) หรือต่างจังหวัด (U)")
    bk_map = load_bikcde_map(db, "BK")
    bk_code = s(payload.get("bank_code"))[:3]
    if bk_code not in bk_map:
        raise HTTPException(status_code=400, detail="รหัสธนาคารไม่ถูกต้อง")
    chq_no = s(payload.get("cheque_no"))[:8]
    if not chq_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค")

    place_c = s(payload.get("place_code") or hdr.get("place_code") or "1")[:1]
    saved_ym5 = False
    if place_c == "1":
        first_ln = detail["lines"][0] if detail["lines"] else {}
        idt_ymd = parse_dmy_to_ymd_greg(hdr["doc_date"]) or chq_ymd
        _upsert_rgm220_bikym5(
            db, yar=yar, cmp_c=cmp_c, brn_c=brn_c, dno=dno,
            cno=s(first_ln.get("customer_code")) or "84328",
            idt=idt_ymd, dep=s(hdr.get("department_code")) or "01",
            ser=s(first_ln.get("chassis_no"))[:20],
            amt=tot_amt, cdt=chq_ymd, bnk=bk_code, nte=chq_no, pay=pay_in,
        )
        db.commit()
        saved_ym5 = True

    return {
        "success": True,
        "saved_to_bikym5": saved_ym5,
        "cheque_print": _build_rgm220_cheque_print(
            db, place_code=place_c, chq_ymd=chq_ymd, amount=tot_amt,
            bank_code=bk_code, cheque_no=chq_no, bk_map=bk_map,
        ),
    }
