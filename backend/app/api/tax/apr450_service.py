"""
APR450C — รายงานภาษีเงินได้หัก ณ ที่จ่าย (Workfile PV2 Live Recalculation)
Authentic AS/400 CL APR450C + APP450/APP451/APP452/APP453 + APR453/APR454/APR450/APR455:
1) Source 1: BIKRT1 (DCDRT1='171', VPCRT1!=0, STSRT1!='I') joined with BIKRT3 (VADRT3 VAT deduction),
   BIKRT9 (walk-in vendor 99900-99999/11111), BIKVM1/BIKVM3, BIKCDE (PT income type).
2) Source 2: BIKPV2 (STSPV2='A', WTHPV2 in A/B/C/D) deduplicated against Source 1.
"""
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session


WHT_TYPE_TO_CODE = {
    "1": ("A", "ภ.ง.ด.3"),
    "2": ("B", "ภ.ง.ด.53"),
    "3": ("C", "ภ.ง.ด.1"),
    "4": ("D", "ภ.ง.ด.2"),
}


def _dmy_to_yymmdd(dmy: Optional[str]) -> int:
    if not dmy or not dmy.strip():
        return 0
    s = dmy.strip()
    if "/" in s:
        p = s.split("/")
        if len(p) == 3:
            d, m, y = p[0].zfill(2), p[1].zfill(2), p[2][-2:].zfill(2)
            return int(f"{y}{m}{d}")
    digits = "".join(ch for ch in s if ch.isdigit())
    if len(digits) == 6:
        return int(f"{digits[4:6]}{digits[2:4]}{digits[0:2]}")
    return 0


def _yymmdd_to_dmy(val: Any) -> str:
    try:
        n = int(val or 0)
    except (TypeError, ValueError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def build_apr450_report(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    dept_code: str = "ALL",
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    wht_type: str = "2",
    report_type: str = "1",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_val = (company_code or "99").strip()
    brn_val = (branch_code or "ALL").strip()
    dep_val = (dept_code or "ALL").strip()
    wht_letter, wht_label = WHT_TYPE_TO_CODE.get((wht_type or "2").strip(), ("B", "ภ.ง.ด.53"))
    s_ymd = _dmy_to_yymmdd(start_date)
    e_ymd = _dmy_to_yymmdd(end_date)

    # Load VAT rate from BIKCDE (CIDCDE='VA', CNOCDE='1') per APP450 L321-330
    vat_pct = float(db.execute(text("""
        SELECT COALESCE("VA2CDE", 7) FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'VA' AND TRIM("CNOCDE") = '1' LIMIT 1
    """)).scalar() or 7.0)
    vat_div = 1.0 + (vat_pct / 100.0)

    # Load PT income types map from BIKCDE
    pt_map = {
        (r.cno or "").strip(): (r.tnm or "").strip()
        for r in db.execute(text("""
            SELECT TRIM("CNOCDE") AS cno, TRIM("TNMCDE") AS tnm
            FROM iszdta."BIKCDE" WHERE TRIM("CIDCDE") = 'PT'
        """))
    }

    # ── SOURCE 1: BIKRT1 (DCDRT1='171', STSRT1!='I') -> Fresh PV2 Build (APP450/451) ──
    # รองรับทั้งข้อมูล AS/400 เดิม (VPCRT1!=0, AMPRT1='A'/'B') และใบจ่ายเงินใหม่จาก APM270C ที่ผูก BIKRT3 (VAMRT3>0, VTPRT3='A'/'B')
    rt1_cond = [
        'TRIM(r1."CMPRT1") = :cmp',
        'TRIM(r1."DCDRT1") = \'171\'',
        'COALESCE(NULLIF(TRIM(r1."STSRT1"), \'\'), \'A\') != \'I\'',
        '(COALESCE(r1."VPCRT1", 0) != 0 OR COALESCE(r3."VAMRT3", 0) > 0 OR COALESCE(r3h."VAMRT3", 0) > 0)',
        'LEFT(TRIM(COALESCE(NULLIF(TRIM(r1."AMPRT1"), \'\'), NULLIF(TRIM(r3h."VTPRT3"), \'\'), \'\')), 1) = :wht_letter',
    ]
    params: Dict[str, Any] = {"cmp": cmp_val, "wht_letter": wht_letter}
    if brn_val and brn_val != "ALL":
        rt1_cond.append('TRIM(r1."BRNRT1") = :brn')
        params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        rt1_cond.append('TRIM(r1."DEPRT1") = :dep')
        params["dep"] = dep_val
    if s_ymd > 0:
        rt1_cond.append('r1."IDTRT1" >= :s_ymd')
        params["s_ymd"] = s_ymd
    if e_ymd > 0:
        rt1_cond.append('r1."IDTRT1" <= :e_ymd')
        params["e_ymd"] = e_ymd

    rt1_sql = text(f"""
        SELECT
            r1."YARRT1" AS yar,
            TRIM(r1."CMPRT1") AS cmp,
            TRIM(r1."BRNRT1") AS brn,
            TRIM(r1."DEPRT1") AS dep,
            TRIM(r1."DCDRT1") AS dcd,
            r1."DNORT1" AS dno,
            r1."SEQRT1" AS seq,
            r1."IDTRT1" AS idt,
            TRIM(r1."VNORT1") AS vno,
            TRIM(COALESCE(r1."TPIRT1", '')) AS tpi,
            COALESCE(r1."VPCRT1", 0) AS vpc,
            COALESCE(r1."AMTRT1", 0) AS amt_rt1,
            COALESCE(r1."NB1RT1", 0) AS wht_no,
            TRIM(COALESCE(r1."RGCRT1", '')) AS rgc,
            COALESCE(r1."RGDRT1", 0) AS rgd,
            TRIM(COALESCE(r1."RDNRT1", '')) AS rdn,
            COALESCE(r1."RSDRT1", 0) AS rsd,
            COALESCE(NULLIF(TRIM(r3."VADRT3"), ''), NULLIF(TRIM(r3."VATRT3"), ''), NULLIF(TRIM(r3h."VATRT3"), ''), 'Y') AS vad_rt3,
            COALESCE(r3."AMTRT3", r3h."AMTRT3", 0) AS amt_rt3,
            COALESCE(r3."VAMRT3", r3h."VAMRT3", 0) AS vam_rt3,
            COALESCE(r3."VPCRT3", 0) AS vpc_rt3,
            TRIM(COALESCE(r3."VTPRT3", '')) AS tpi_rt3,
            TRIM(COALESCE(r9."TNMRT9", '')) AS tnm_rt9,
            TRIM(COALESCE(r9."TAXRT9", '')) AS tax_rt9,
            TRIM(COALESCE(r9."TA1RT9", '')) AS ta1_rt9,
            TRIM(COALESCE(r9."TA2RT9", '')) AS ta2_rt9,
            TRIM(COALESCE(vm1."TNMVM1", '')) AS tnm_vm1,
            TRIM(COALESCE(vm1."TA1VM1", '')) AS ta1_vm1,
            TRIM(COALESCE(vm1."TA2VM1", '')) AS ta2_vm1,
            TRIM(COALESCE(vm1."TA3VM1", '')) AS ta3_vm1,
            TRIM(COALESCE(vm1."ZIPVM1", '')) AS zip_vm1,
            TRIM(COALESCE(vm3."TAXVM3", '')) AS tax_vm3
        FROM iszdta."BIKRT1" r1
        LEFT JOIN LATERAL (
            SELECT r3."VADRT3", r3."VATRT3", r3."AMTRT3", r3."VAMRT3", r3."VPCRT3", r3."VTPRT3"
            FROM iszdta."BIKRT3" r3
            WHERE TRIM(r3."CMPRT3") = TRIM(r1."CMPRT1")
              AND TRIM(r3."BRNRT3") = TRIM(r1."BRNRT1")
              AND r3."DNORT3" = r1."RSDRT1"
              AND TRIM(r3."RDNRT3") = TRIM(r1."RDNRT1")
              AND COALESCE(NULLIF(TRIM(r3."STSRT3"), ''), 'A') != 'I'
            ORDER BY CASE WHEN r3."DCDRT3" = '171' THEN 0 ELSE 1 END, r3."SEQRT3" ASC
            LIMIT 1
        ) r3 ON TRUE
        LEFT JOIN LATERAL (
            SELECT r3h."VTPRT3", r3h."VATRT3", r3h."AMTRT3", r3h."VAMRT3"
            FROM iszdta."BIKRT3" r3h
            WHERE TRIM(r3h."CMPRT3") = TRIM(r1."CMPRT1")
              AND TRIM(r3h."BRNRT3") = TRIM(r1."BRNRT1")
              AND r3h."DNORT3" = r1."RSDRT1"
              AND TRIM(r3h."DCDRT3") IN ('176', '177')
              AND COALESCE(NULLIF(TRIM(r3h."STSRT3"), ''), 'A') != 'I'
            ORDER BY r3h."SEQRT3" ASC
            LIMIT 1
        ) r3h ON TRUE
        LEFT JOIN LATERAL (
            SELECT r9."TNMRT9", r9."TAXRT9", r9."TA1RT9", r9."TA2RT9"
            FROM iszdta."BIKRT9" r9
            WHERE TRIM(r9."CMPRT9") = TRIM(r1."CMPRT1")
              AND TRIM(r9."BRNRT9") = TRIM(r1."BRNRT1")
              AND TRIM(r9."VNORT9") = TRIM(r1."VNORT1")
              AND r9."DNORT9" = r1."RSDRT1"
            ORDER BY r9."SEQRT9" ASC LIMIT 1
        ) r9 ON TRUE
        LEFT JOIN iszdta."BIKVM1" vm1 ON TRIM(vm1."VNOVM1") = TRIM(r1."VNORT1")
        LEFT JOIN iszdta."BIKVM3" vm3 ON TRIM(vm3."VNOVM3") = TRIM(r1."VNORT1")
        WHERE {' AND '.join(rt1_cond)}
        ORDER BY r1."IDTRT1" ASC, r1."DNORT1" ASC, r1."SEQRT1" ASC
    """)
    rt1_rows = db.execute(rt1_sql, params).mappings().all()

    seen_keys = set()
    items: List[Dict[str, Any]] = []
    for r in rt1_rows:
        vno = (r["vno"] or "").strip()
        is_walkin = ("99900" <= vno <= "99999") or (vno == "11111")
        if is_walkin and r["tnm_rt9"]:
            payee_name = r["tnm_rt9"]
            addr = f"{r['ta1_rt9']} {r['ta2_rt9']}".strip()
            tax_id = r["tax_rt9"] or r["tax_vm3"]
        else:
            payee_name = (r["tnm_vm1"] or r["tnm_rt9"] or vno).strip()
            addr = " ".join(p for p in [r["ta1_vm1"], r["ta2_vm1"], r["ta3_vm1"], r["zip_vm1"]] if p).strip()
            tax_id = r["tax_vm3"] or r["tax_rt9"]

        amt_rt1 = float(r["amt_rt1"] or 0)
        amt_rt3 = float(r["amt_rt3"] or 0)
        gross_amt = amt_rt3 if (float(r["vpc"] or 0) <= 0 and amt_rt3 > 0) else amt_rt1
        vad = (r["vad_rt3"] or "Y").strip().upper()
        base_amt = round(gross_amt / vat_div, 2) if vad == "Y" else round(gross_amt, 2)
        vpc = float(r["vpc_rt3"] or r["vpc"] or 0)
        vam = float(r["vam_rt3"] or 0)
        if vam <= 0 and vpc > 0:
            vam = round(base_amt * vpc / 100.0, 2)
        if vpc <= 0 and base_amt > 0 and vam > 0:
            vpc = round(vam / base_amt * 100.0, 2)

        tpi = (r["tpi"] or r["tpi_rt3"] or "").strip()
        doc_key = (int(r["yar"] or 0), r["brn"], "402" if is_walkin else r["dcd"], int(r["dno"] or 0), int(r["seq"] or 0))
        seen_keys.add(doc_key)
        voucher_ref = f"{r['rgc']}-{str(int(r['rgd'] or 0)).zfill(6)}" if r["rgc"] and r["rgd"] else f"{r['dcd']}-{str(int(r['dno'] or 0)).zfill(6)}"
        wht_no_str = str(int(r["wht_no"] or 0)).zfill(6) if int(r["wht_no"] or 0) > 0 else str(int(r["dno"] or 0)).zfill(6)

        items.append({
            "source": "BIKRT1",
            "vendor_code": vno,
            "payee_name": payee_name,
            "address": addr,
            "tax_id": (tax_id or "").strip(),
            "wht_cert_no": wht_no_str,
            "voucher_no": voucher_ref,
            "pay_date": _yymmdd_to_dmy(r["idt"]),
            "pay_date_num": int(r["idt"] or 0),
            "income_type_code": tpi,
            "income_type_name": pt_map.get(tpi, "ค่าบริการ / ค่าจ้าง"),
            "wht_rate": vpc,
            "base_amount": base_amt,
            "wht_amount": round(vam, 2),
            "condition": "1",
            "engine_or_ref": (r["rdn"] or "").strip(),
            "form_label": wht_label,
        })

    # ── SOURCE 2: BIKPV2 (STSPV2='A', WTHPV2 = A/B/C/D) merged per APP450 BRKLR (L400-558) ──
    pv2_cond = [
        'TRIM(p2."CMPPV2") = :cmp',
        'COALESCE(NULLIF(TRIM(p2."STSPV2"), \'\'), \'A\') != \'I\'',
        'TRIM(COALESCE(p2."WTHPV2", \'\')) = :wht_letter',
    ]
    pv2_params: Dict[str, Any] = {"cmp": cmp_val, "wht_letter": wht_letter}
    if brn_val and brn_val != "ALL":
        pv2_cond.append('TRIM(p2."BRNPV2") = :brn')
        pv2_params["brn"] = brn_val
    if dep_val and dep_val != "ALL":
        pv2_cond.append('TRIM(p2."DEPPV2") = :dep')
        pv2_params["dep"] = dep_val
    if s_ymd > 0:
        pv2_cond.append('p2."IDTPV2" >= :s_ymd')
        pv2_params["s_ymd"] = s_ymd
    if e_ymd > 0:
        pv2_cond.append('p2."IDTPV2" <= :e_ymd')
        pv2_params["e_ymd"] = e_ymd

    pv2_sql = text(f"""
        SELECT
            p2."YARPV2" AS yar, TRIM(p2."BRNPV2") AS brn, TRIM(p2."DCDPV2") AS dcd,
            p2."DNOPV2" AS dno, p2."SEQPV2" AS seq, p2."IDTPV2" AS idt,
            TRIM(COALESCE(p2."VNOPV2", '')) AS vno, TRIM(COALESCE(p2."TNMPV2", '')) AS tnm,
            TRIM(COALESCE(p2."TA1PV2", '')) AS ta1, TRIM(COALESCE(p2."TA2PV2", '')) AS ta2,
            TRIM(COALESCE(p2."TAXPV2", '')) AS tax, TRIM(COALESCE(p2."TPIPV2", '')) AS tpi,
            COALESCE(p2."VPCPV2", 0) AS vpc, COALESCE(p2."AMTPV2", 0) AS amt, COALESCE(p2."VAMPV2", 0) AS vam,
            TRIM(COALESCE(p2."RDCPV2", '')) AS rdc, COALESCE(p2."RDNPV2", 0) AS rdn,
            TRIM(COALESCE(vm3."TAXVM3", '')) AS tax_vm3
        FROM iszdta."BIKPV2" p2
        LEFT JOIN iszdta."BIKVM3" vm3 ON TRIM(vm3."VNOVM3") = TRIM(p2."VNOPV2")
        WHERE {' AND '.join(pv2_cond)}
        ORDER BY p2."IDTPV2" ASC, p2."DNOPV2" ASC, p2."SEQPV2" ASC
    """)
    for r in db.execute(pv2_sql, pv2_params).mappings().all():
        doc_key = (int(r["yar"] or 0), r["brn"], r["dcd"], int(r["dno"] or 0), int(r["seq"] or 0))
        if doc_key in seen_keys:
            continue
        seen_keys.add(doc_key)
        tpi = (r["tpi"] or "").strip()
        base_amt = round(float(r["amt"] or 0), 2)
        vam = round(float(r["vam"] or 0), 2)
        vpc = float(r["vpc"] or 0)
        if vpc <= 0 and base_amt > 0 and vam > 0:
            vpc = round(vam / base_amt * 100.0, 2)
        v_ref = f"{r['dcd']}-{str(int(r['dno'] or 0)).zfill(6)}"
        items.append({
            "source": "BIKPV2",
            "vendor_code": r["vno"],
            "payee_name": r["tnm"] or r["vno"],
            "address": f"{r['ta1']} {r['ta2']}".strip(),
            "tax_id": (r["tax"] or r["tax_vm3"] or "").strip(),
            "wht_cert_no": str(int(r["dno"] or 0)).zfill(6),
            "voucher_no": v_ref,
            "pay_date": _yymmdd_to_dmy(r["idt"]),
            "pay_date_num": int(r["idt"] or 0),
            "income_type_code": tpi,
            "income_type_name": pt_map.get(tpi, "ค่าบริการ / ค่าจ้าง"),
            "wht_rate": vpc,
            "base_amount": base_amt,
            "wht_amount": vam,
            "condition": "1",
            "engine_or_ref": "",
            "form_label": wht_label,
        })

    items.sort(key=lambda x: (x["pay_date_num"], x["wht_cert_no"], x["payee_name"]))

    if search and search.strip():
        q = search.strip().lower()
        items = [
            it for it in items
            if q in (it["payee_name"] or "").lower()
            or q in (it["tax_id"] or "").lower()
            or q in (it["vendor_code"] or "").lower()
            or q in (it["voucher_no"] or "").lower()
            or q in (it["wht_cert_no"] or "").lower()
            or q in (it["income_type_name"] or "").lower()
        ]

    for idx, it in enumerate(items, 1):
        it["seq_no"] = idx

    total_base = round(sum(it["base_amount"] for it in items), 2)
    total_wht = round(sum(it["wht_amount"] for it in items), 2)

    return {
        "wht_type": wht_type,
        "wht_letter": wht_letter,
        "wht_label": wht_label,
        "report_type": report_type,
        "total_count": len(items),
        "total_base": total_base,
        "total_wht": total_wht,
        "items": items,
    }
