"""
RGQ110C: สอบถามข้อมูล สถานะข้อมูลการจดทะเบียน (Registration Status Inquiry)
AS/400 Blueprint: ISZLIB/REGSRC (RGQ110C, RGP110, RGP120, RGQ110, RGQ110S)
Dynamically synthesizes WRKRT4 from:
  Stream 1 (RGP110): BIKRT4 (CMPRT4='88', DCDRT4='171') + BIKOM5 + BIKAM7 + BIKRT7 ('ลูกค้าจ่าย')
  Stream 2 (RGP120): BIKOM3 (DCDOM3='502', PRDOM3 LIKE 'CM-REGIS%') + BIKOM5 + BIKPT1 ('บริษัทจ่าย')
"""
from typing import Any, Dict, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session
from .reg_common import (
    f, fmt_dmy6, fmt_doc, fmt_ymd, i, load_bikcde_map,
    load_customer_cache, s,
)


def _preload_rgq110_lookups(db: Session) -> Dict[str, Any]:
    om5_by_full: Dict[tuple, Dict[str, Any]] = {}
    om5_by_ord: Dict[tuple, Dict[str, Any]] = {}
    om5_by_ser: Dict[tuple, Dict[str, Any]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPOM5", '')), TRIM(COALESCE("BRNOM5", '')), TRIM(COALESCE("DCDOM5", '')),
               "ORDOM5", "YAROM5", TRIM(COALESCE("SEROM5", '')), TRIM(COALESCE("STYOM5", '')),
               "APNOM5", "APDOM5", TRIM(COALESCE("CNOOM5", ''))
        FROM iszdta."BIKOM5"
        WHERE COALESCE("SEQOM5", 0) = 0
        ORDER BY "YAROM5" DESC
    """)).fetchall():
        info = {
            "ser": s(r[5]), "sty": s(r[6]), "apn": i(r[7]), "apd": i(r[8]), "cno": s(r[9]),
        }
        k_full = (i(r[4]), s(r[0]), s(r[1]), s(r[2]), i(r[3]))
        if k_full not in om5_by_full:
            om5_by_full[k_full] = info
        k_ord = (s(r[1]), s(r[2]), i(r[3]))
        if k_ord not in om5_by_ord:
            om5_by_ord[k_ord] = info
        if info["ser"]:
            k_ser = (s(r[0]), s(r[1]), info["ser"])
            if k_ser not in om5_by_ser:
                om5_by_ser[k_ser] = info

    am4_ser_by_ord: Dict[tuple, str] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("BRNAM4", '')), TRIM(COALESCE("DCDAM4", '')), "ORDAM4", TRIM(COALESCE("SERAM4", ''))
        FROM iszdta."BIKAM4"
        WHERE "SEQAM4" = 2 AND TRIM(COALESCE("SERAM4", '')) != ''
    """)).fetchall():
        am4_ser_by_ord[(s(r[0]), s(r[1]), i(r[2]))] = s(r[3])

    sty_eng_by_ser: Dict[str, str] = {}
    for r in db.execute(text('SELECT TRIM("SERSTY"), TRIM(COALESCE("SNOSTY", \'\')) FROM iszdta."BIKSTY" WHERE TRIM(COALESCE("SERSTY", \'\')) != \'\'')).fetchall():
        if s(r[0]) and s(r[1]):
            sty_eng_by_ser[s(r[0])] = s(r[1])

    am7_by_ser: Dict[tuple, Dict[str, Any]] = {}
    am7_by_ord: Dict[tuple, Dict[str, Any]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPAM7", '')), TRIM(COALESCE("BRNAM7", '')), TRIM(COALESCE("SERAM7", '')),
               TRIM(COALESCE("CNOAM7", '')), "RDNAM7", "DNOAM7", "IDTAM7",
               TRIM(COALESCE("RCNAM7", '')), TRIM(COALESCE("RNOAM7", '')), TRIM(COALESCE("PRVAM7", '')),
               "RVYAM7", "RVNAM7", "RVDAM7", COALESCE("ARAAM7", 0) + COALESCE("AOAAM7", 0)
        FROM iszdta."BIKAM7"
        WHERE COALESCE(TRIM("STSAM7"), '') != 'I'
        ORDER BY "IDTAM7" DESC, "DNOAM7" DESC
    """)).fetchall():
        plate = f"{s(r[7])}-{s(r[8])}".strip("-")
        dlt_no = f"{i(r[10]):02d}-{i(r[11]):07d}" if (i(r[10]) or i(r[11])) else ""
        info = {
            "ser": s(r[2]), "cno": s(r[3]), "rdn": i(r[4]),
            "dno": i(r[5]), "idt": i(r[6]), "plate": plate,
            "prv": s(r[9]), "dlt_no": dlt_no, "dlt_dt": fmt_dmy6(r[12]),
            "act_amt": f(r[13]),
        }
        if info["ser"]:
            for k in ((s(r[0]), s(r[1]), info["ser"]), (s(r[1]), info["ser"])):
                if k not in am7_by_ser:
                    am7_by_ser[k] = info
        ko = (s(r[1]), info["cno"], info["rdn"])
        if ko not in am7_by_ord:
            am7_by_ord[ko] = info

    rt7_by_key: Dict[tuple, str] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')), TRIM(COALESCE("CNORT7", '')),
               "RORRT7", TRIM(COALESCE("REGRT7", '')), "RGNRT7"
        FROM iszdta."BIKRT7"
        WHERE COALESCE(TRIM("STSRT7"), '') != 'I'
    """)).fetchall():
        rgn = i(r[5])
        rp = f"{s(r[4])}-{rgn:04d}" if (s(r[4]) and rgn > 0) else (f"{s(r[4])}-{rgn}" if (s(r[4]) or rgn) else "")
        if rp:
            rt7_by_key[(s(r[0]), s(r[1]), s(r[2]), i(r[3]))] = rp
            rt7_by_key[("*", s(r[1]), s(r[2]), i(r[3]))] = rp

    pt1_by_ser: Dict[str, Dict[str, Any]] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("SERPT1", '')), "DNOPT1", "DODPT1", TRIM(COALESCE("RNOPT1", '')),
               "RDVPT1", COALESCE("QO1PT1", 0) * COALESCE("UC1PT1", 0)
        FROM iszdta."BIKPT1"
        WHERE LEFT(TRIM(COALESCE("PRDPT1", '')), 8) = 'CM-REGIS'
          AND COALESCE(TRIM("STSPT1"), '') != 'I'
        ORDER BY "DODPT1" ASC, "DNOPT1" ASC, "SEQPT1" ASC
    """)).fetchall():
        if s(r[0]):
            pt1_by_ser[s(r[0])] = {
                "dno": i(r[1]), "dod": i(r[2]), "rno": s(r[3]),
                "rdv": i(r[4]), "act_amt": f(r[5]),
            }

    return {
        "om5_by_full": om5_by_full, "om5_by_ord": om5_by_ord, "om5_by_ser": om5_by_ser,
        "am4_ser_by_ord": am4_ser_by_ord, "sty_eng_by_ser": sty_eng_by_ser,
        "am7_by_ser": am7_by_ser, "am7_by_ord": am7_by_ord,
        "rt7_by_key": rt7_by_key, "pt1_by_ser": pt1_by_ser,
    }


def search_rgq110_status(
    db: Session,
    *,
    chassis_suffix: Optional[str] = None,
    search: Optional[str] = None,
    branch_code: str = "ALL",
    payer_type: str = "ALL",
    limit: int = 200,
) -> Dict[str, Any]:
    lk = _preload_rgq110_lookups(db)
    resolve_cust = load_customer_cache(db)
    ac_map = load_bikcde_map(db, "AC")
    bn_map = load_bikcde_map(db, "BN")

    results = []

    if payer_type.upper() in ("ALL", "171"):
        rt4_rows = db.execute(text("""
            SELECT "YARRT4", TRIM("CMPRT4"), TRIM("BRNRT4"), "DNORT4", "IDTRT4",
                   TRIM(COALESCE("CNORT4", '')), TRIM(COALESCE("RDCRT4", '')),
                   "RDNRT4", "RDTRT4", COALESCE("AMTRT4", 0)
            FROM iszdta."BIKRT4"
            WHERE TRIM("CMPRT4") = '88' AND TRIM("DCDRT4") = '171'
              AND COALESCE(TRIM("STSRT4"), '') != 'I'
            ORDER BY "BRNRT4" ASC, "IDTRT4" DESC, "DNORT4" DESC
        """)).fetchall()
        for r in rt4_rows:
            brn, dno, idt = s(r[2]), i(r[3]), i(r[4])
            cno, rdc, rdn, rdt, amt = s(r[5]), s(r[6]), i(r[7]), i(r[8]), f(r[9])
            rdt_yy = rdt // 10000 if rdt > 0 else i(r[0])
            om = (
                lk["om5_by_full"].get((rdt_yy, "99", brn, rdc, rdn))
                or lk["om5_by_ord"].get((brn, rdc, rdn), {})
            )
            chassis = om.get("ser") or lk["am4_ser_by_ord"].get((brn, rdc, rdn), "")
            am7 = {}
            if chassis:
                am7 = lk["am7_by_ser"].get(("88", brn, chassis)) or lk["am7_by_ser"].get((brn, chassis)) or {}
            if not am7:
                am7 = lk["am7_by_ord"].get((brn, cno, rdn), {})
            if not chassis:
                chassis = am7.get("ser", "")
            engine_no = lk["sty_eng_by_ser"].get(chassis, "") or om.get("sty", "")
            cust = resolve_cust(cno, brn, "99")
            rp = ""
            if am7:
                am7_cno = am7.get("cno", "") or cno
                am7_rdn = am7.get("rdn", 0) or rdn
                rp = lk["rt7_by_key"].get(("99", brn, am7_cno, am7_rdn)) or lk["rt7_by_key"].get(("*", brn, am7_cno, am7_rdn), "")
            prv_code = am7.get("prv", "")
            results.append({
                "branch_code": brn,
                "branch_name": bn_map.get(f"88{brn}", {}).get("tnm", brn),
                "doc_code": "171",
                "payer_label": "ลูกค้าจ่าย",
                "doc_no": dno,
                "doc_no_fmt": fmt_doc(dno),
                "doc_date": fmt_ymd(idt),
                "doc_date_num": idt,
                "tax_inv_no": om.get("apn", 0),
                "tax_inv_date": fmt_ymd(om.get("apd", 0)),
                "ref_order_no": fmt_doc(rdn),
                "ref_order_date": fmt_ymd(rdt),
                "customer_code": cno,
                "customer_name": cust.get("name") or cno,
                "customer_phone": cust.get("phone", ""),
                "amount": amt,
                "chassis_no": chassis,
                "chassis_last6": chassis[11:17] if len(chassis) >= 17 else chassis[-6:],
                "engine_no": engine_no,
                "clear_doc_no": fmt_doc(am7.get("dno", 0)),
                "clear_date": fmt_ymd(am7.get("idt", 0)),
                "license_plate": am7.get("plate", ""),
                "province_name": ac_map.get(prv_code, {}).get("tnm", prv_code),
                "dlt_receipt_no": am7.get("dlt_no", ""),
                "dlt_receipt_date": am7.get("dlt_dt", ""),
                "red_plate": rp,
                "actual_amount": am7.get("act_amt", 0.0),
                "is_cleared": bool(am7.get("dno")),
            })

    if payer_type.upper() in ("ALL", "502"):
        om3_rows = db.execute(text("""
            SELECT "YAROM3", TRIM(COALESCE("CMPOM3", '')), TRIM(COALESCE("BRNOM3", '')),
                   "ORDOM3", "ODTOM3", TRIM(COALESCE("SEROM3", '')), TRIM(COALESCE("STYOM3", '')),
                   COALESCE("QO1OM3", 0) * COALESCE("UC1OM3", 0), TRIM(COALESCE("CNOOM3", ''))
            FROM iszdta."BIKOM3"
            WHERE TRIM(COALESCE("DCDOM3", '')) = '502'
              AND LEFT(TRIM(COALESCE("PRDOM3", '')), 8) = 'CM-REGIS'
              AND COALESCE(TRIM("STSOM3"), '') != 'I'
            ORDER BY "BRNOM3" ASC, "ODTOM3" DESC, "ORDOM3" DESC
        """)).fetchall()
        for r in om3_rows:
            cmp_o, brn, ord3, odt = s(r[1]), s(r[2]), i(r[3]), i(r[4])
            chassis, sty3, amt = s(r[5]), s(r[6]), f(r[7])
            om = lk["om5_by_ser"].get((cmp_o, brn, chassis), {})
            cno = om.get("cno") or s(r[8])
            cust = resolve_cust(cno, brn, "99")
            engine_no = lk["sty_eng_by_ser"].get(chassis, "") or sty3 or om.get("sty", "")
            pt1 = lk["pt1_by_ser"].get(chassis, {})
            results.append({
                "branch_code": brn,
                "branch_name": bn_map.get(f"88{brn}", {}).get("tnm", brn),
                "doc_code": "502",
                "payer_label": "บริษัทจ่าย",
                "doc_no": ord3,
                "doc_no_fmt": fmt_doc(ord3),
                "doc_date": fmt_ymd(odt),
                "doc_date_num": odt,
                "tax_inv_no": om.get("apn", 0),
                "tax_inv_date": fmt_ymd(om.get("apd", 0)),
                "ref_order_no": "",
                "ref_order_date": "",
                "customer_code": cno,
                "customer_name": cust.get("name") or cno,
                "customer_phone": cust.get("phone", ""),
                "amount": amt,
                "chassis_no": chassis,
                "chassis_last6": chassis[11:17] if len(chassis) >= 17 else chassis[-6:],
                "engine_no": engine_no,
                "clear_doc_no": fmt_doc(pt1.get("dno", 0)),
                "clear_date": fmt_ymd(pt1.get("dod", 0)),
                "license_plate": "",
                "province_name": "",
                "dlt_receipt_no": pt1.get("rno", ""),
                "dlt_receipt_date": fmt_ymd(pt1.get("rdv", 0)),
                "red_plate": "",
                "actual_amount": pt1.get("act_amt", 0.0),
                "is_cleared": bool(pt1.get("dno")),
            })

    suf = (chassis_suffix or "").strip().lower()
    q = (search or "").strip().lower()
    brn_f = branch_code.strip() if branch_code and branch_code.upper() != "ALL" else ""
    filtered = []
    for item in results:
        if brn_f and item["branch_code"] != brn_f:
            continue
        if suf:
            chs_l = item["chassis_no"].lower()
            last6 = item["chassis_last6"].lower()
            if suf != last6 and suf not in chs_l:
                continue
        if q:
            hay = (
                f"{item['doc_no_fmt']} {item['customer_code']} {item['customer_name']} "
                f"{item['chassis_no']} {item['engine_no']} {item['license_plate']} "
                f"{item['clear_doc_no']} {item['dlt_receipt_no']} {item['red_plate']}"
            ).lower()
            if q not in hay:
                continue
        filtered.append(item)

    filtered.sort(key=lambda x: (-x["doc_date_num"], -x["doc_no"], x["branch_code"]))
    cust_paid = sum(1 for x in filtered if x["doc_code"] == "171")
    comp_paid = sum(1 for x in filtered if x["doc_code"] == "502")
    cleared_cnt = sum(1 for x in filtered if x["is_cleared"])
    return {
        "items": filtered[:limit],
        "total": len(filtered),
        "summary": {
            "total_customer_paid": cust_paid,
            "total_company_paid": comp_paid,
            "cleared_count": cleared_cnt,
            "pending_count": len(filtered) - cleared_cnt,
            "total_receipt_amt": round(sum(x["amount"] for x in filtered), 2),
            "total_actual_amt": round(sum(x["actual_amount"] for x in filtered), 2),
        },
    }
