"""
APM210 Helper Module - Modular AS/400 Blueprint Queries & Enrichment
- DSPPAY (BIKYM1 Open AP Pending Invoices, multi-currency & negative CN support)
- Extended Lookups (All BIKVM1 vendors without 1000-row truncation, BIKCDE AV/VA/CU/BN/DP/BK/DA)
- BIKSTY Serial/Chassis Lookup for Sales VAT Link (SCRN19)
- BIKPV1 VAT Link & BIKYM3 Credit Days Enrichment for Detail / Edit / APM211 Print
"""
from datetime import date, timedelta
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db

apm210_helper_router = APIRouter()


def _fmt_yymmdd_to_dmy(val: Any) -> str:
    try:
        s = str(int(val or 0)).zfill(6)
        if len(s) != 6 or int(s) == 0:
            return ""
        return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
    except Exception:
        return ""


def _add_days_yymmdd_safe(yymmdd: Any, days: int) -> int:
    try:
        v = int(yymmdd or 0)
        if v <= 0 or days <= 0:
            return v
        yy, mm, dd = 2000 + (v // 10000) % 100, (v // 100) % 100, v % 100
        d = date(yy, mm, dd) + timedelta(days=int(days))
        return int(f"{d.year % 100:02d}{d.month:02d}{d.day:02d}")
    except Exception:
        return int(yymmdd or 0)


def _ddmmyy_to_yymmdd(val: Any) -> int:
    try:
        s = str(int(val or 0)).zfill(6)
        if len(s) != 6 or int(s) == 0:
            return 0
        return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")
    except Exception:
        return 0


def get_apm210_all_lookups(db: Session, company: str = "99") -> Dict[str, Any]:
    cmp_c = (company or "99").strip()

    def _cde(cid: str):
        rows = db.execute(text("""
            SELECT TRIM("CNOCDE") AS code,
                   COALESCE(NULLIF(TRIM("TNMCDE"), ''), TRIM("ENMCDE"), '') AS name,
                   COALESCE("VA1CDE", 0) AS va1,
                   COALESCE("VA2CDE", 0) AS va2
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = :cid AND "CNOCDE" IS NOT NULL AND TRIM("CNOCDE") != ''
            ORDER BY TRIM("CNOCDE")
        """), {"cid": cid}).mappings().fetchall()
        return [
            {
                "code": r["code"],
                "name": r["name"],
                "va1": float(r["va1"] or 0),
                "va2": float(r["va2"] or 0),
            }
            for r in rows
        ]

    companies = _cde("CM")
    all_branches = _cde("BN")
    branches = [
        {"code": b["code"][2:4], "name": b["name"]}
        for b in all_branches
        if len(b["code"]) == 4 and b["code"][:2] == cmp_c
    ]
    if not branches:
        branches = [
            {
                "code": str(r["code"]).strip(),
                "name": str(r["name"] or "").strip(),
            }
            for r in db.execute(text("""
                SELECT DISTINCT TRIM("DIVORG") AS code,
                       COALESCE(NULLIF(TRIM("TNMORG"), ''), TRIM("ENMORG"), '') AS name
                FROM iszdta."GSKORG"
                WHERE TRIM("CMPORG") = :cmp AND "DIVORG" IS NOT NULL AND TRIM("DIVORG") != ''
                  AND ("DEPORG" IS NULL OR TRIM("DEPORG") = '')
                ORDER BY TRIM("DIVORG")
            """), {"cmp": cmp_c}).mappings().fetchall()
        ]

    departments = [{"code": "00", "name": "ส่วนกลาง"}] + [
        d for d in _cde("DP") if d["code"] != "00"
    ]
    banks = [{"code": "000", "name": "เงินสดในมือ", "va1": 10000.0, "va2": 0.0}] + [
        b for b in _cde("BK") if b["code"] != "000"
    ]
    currencies = [{"code": c["code"], "name": c["name"], "rate": c["va2"] or 1.0} for c in _cde("CU")]
    if not any(c["code"] == "BHT" for c in currencies):
        currencies.insert(0, {"code": "BHT", "name": "บาท", "rate": 1.0})
    income_types = [
        {"code": p["code"], "name": p["name"], "rate": float(p["va2"] or 0)}
        for p in _cde("PT")
        if p["code"] and p["code"] != "99"
    ]

    vat_va_map = {v["code"]: v["va2"] for v in _cde("VA")}
    vat_types = [
        {
            "code": a["code"],
            "name": a["name"],
            "account_no": str(int(a["va1"])) if a["va1"] else "",
            "rate": vat_va_map.get(a["code"], 7.0 if a["code"] in ("1", "7") else 0.0),
        }
        for a in _cde("AV")
    ]

    # Fetch ALL active vendors + WHT config from BIKVM3 + credit days from BIKYM3
    vnd_rows = db.execute(text("""
        SELECT TRIM(v."VNOVM1") AS code,
               COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), TRIM(v."ENMVM1"), '') AS name,
               COALESCE(TRIM(v."TA1VM1"), '') AS addr1,
               COALESCE(TRIM(v."TA2VM1"), '') AS addr2,
               COALESCE(TRIM(v."TA3VM1"), '') AS addr3,
               COALESCE((
                   SELECT y."CRTYM3" FROM iszdta."BIKYM3" y
                   WHERE TRIM(y."VNOYM3") = TRIM(v."VNOVM1")
                     AND RIGHT(TRIM(COALESCE(y."ACCYM3", '')), 2) = :cmp
                   ORDER BY y."CRTYM3" DESC LIMIT 1
               ), 0) AS credit_days,
               COALESCE(TRIM(m3."TPIVM3"), '') AS income_type,
               CASE
                   WHEN COALESCE(m3."VPCVM3", 0) > 0 THEN m3."VPCVM3"
                   ELSE COALESCE(pt."VA2CDE", 0)
               END AS wht_rate
        FROM iszdta."BIKVM1" v
        LEFT JOIN iszdta."BIKVM3" m3 ON TRIM(m3."VNOVM3") = TRIM(v."VNOVM1")
        LEFT JOIN iszdta."BIKCDE" pt
          ON TRIM(pt."CIDCDE") = 'PT' AND TRIM(pt."CNOCDE") = TRIM(m3."TPIVM3")
         AND TRIM(COALESCE(m3."TPIVM3", '')) NOT IN ('', '99')
        WHERE COALESCE(NULLIF(TRIM(v."STSVM1"), ''), 'A') = 'A'
          AND v."VNOVM1" IS NOT NULL AND TRIM(v."VNOVM1") != ''
        ORDER BY TRIM(v."VNOVM1")
    """), {"cmp": cmp_c}).mappings().fetchall()
    vendors = [
        {
            "code": r["code"],
            "name": r["name"],
            "addr1": r["addr1"],
            "addr2": r["addr2"],
            "addr3": r["addr3"],
            "credit_days": int(r["credit_days"] or 0),
            "income_type": r["income_type"] or "",
            "wht_rate": float(r["wht_rate"] or 0.0),
        }
        for r in vnd_rows
    ]

    acc_rows = db.execute(text("""
        SELECT TRIM("AGPAC1") || '-' || TRIM("ASGAC1") || '-' || TRIM("ATPAC1") || '-' || TRIM("ARNAC1") AS code,
               COALESCE(NULLIF(TRIM("TNMAC1"), ''), TRIM("ENMAC1"), '') AS name
        FROM iszdta."GSKAC1"
        WHERE TRIM("CMPAC1") = :cmp AND "AGPAC1" IS NOT NULL AND TRIM("AGPAC1") != ''
          AND "ARNAC1" IS NOT NULL AND TRIM("ARNAC1") != ''
        ORDER BY 1
    """), {"cmp": cmp_c}).mappings().fetchall()
    accounts = [{"code": r["code"], "name": r["name"]} for r in acc_rows]

    cutoff_row = db.execute(text("""
        SELECT "VA1CDE" AS ddmmyy FROM iszdta."BIKCDE"
        WHERE TRIM("CIDCDE") = 'DA' AND TRIM("CNOCDE") = '402' LIMIT 1
    """)).mappings().fetchone()
    cutoff_yymmdd = _ddmmyy_to_yymmdd(cutoff_row["ddmmyy"]) if cutoff_row else 0

    return {
        "companies": [{"code": c["code"], "name": c["name"]} for c in companies],
        "branches": branches,
        "departments": departments,
        "banks": [{"code": b["code"], "name": b["name"]} for b in banks],
        "vendors": vendors,
        "accounts": accounts,
        "currencies": currencies,
        "vat_types": vat_types,
        "income_types": income_types,
        "cutoff_date": _fmt_yymmdd_to_dmy(cutoff_yymmdd) if cutoff_yymmdd else "",
        "cutoff_yymmdd": cutoff_yymmdd,
    }


def get_apm210_pending_invoices_db(
    db: Session,
    vendor_code: str,
    company: str = "99",
    branch: str = "ALL",
    exclude_payment_no: Optional[int] = None,
    exclude_fiscal_year: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """AS/400 DSPPAY on RYM13 (BIKYM1): STSYM1='A', DCDYM1!='175', SEQYM1=0, BALYM1!=0."""
    vno_c = (vendor_code or "").strip()
    cmp_c = (company or "99").strip()
    brn_c = (branch or "ALL").strip()
    if not vno_c:
        return []

    params: Dict[str, Any] = {"vno": vno_c, "cmp": cmp_c}
    brn_filter = ""
    if brn_c and brn_c != "ALL":
        brn_filter = 'AND TRIM(y."BRNYM1") = :brn'
        params["brn"] = brn_c

    rows = db.execute(text(f"""
        SELECT
            TRIM(y."CMPYM1") AS company_code,
            TRIM(y."BRNYM1") AS branch_code,
            COALESCE(NULLIF(TRIM(y."DEPYM1"), ''), '00') AS dept_code,
            COALESCE(y."YARYM1", 26) AS fiscal_year,
            TRIM(y."DCDYM1") AS doc_code,
            TRIM(y."DNOYM1") AS invoice_no,
            COALESCE(y."POYM1", 0) AS po_no,
            COALESCE(y."IDTYM1", 0) AS idt_raw,
            COALESCE(y."DDTYM1", 0) AS ddt_raw,
            COALESCE(y."CRTYM1", 0) AS credit_days,
            COALESCE(NULLIF(TRIM(y."CYTYM1"), ''), 'BHT') AS currency,
            COALESCE(NULLIF(y."CYRYM1", 0), 1) AS exchange_rate,
            COALESCE(y."AMTYM1", 0) AS amount,
            COALESCE(y."BALYM1", 0) AS balance,
            COALESCE(y."AVBYM1", 0) AS avail_balance,
            COALESCE((
                SELECT SUM(r."AMTRT3")
                FROM iszdta."BIKRT3" r
                WHERE r."DCDRT3" = '171'
                  AND COALESCE(TRIM(r."STSRT3"), 'A') = 'A'
                  AND TRIM(r."CMPRT3") = TRIM(y."CMPYM1")
                  AND TRIM(r."VNORT3") = TRIM(y."VNOYM1")
                  AND TRIM(r."RDNRT3") = TRIM(y."DNOYM1")
            ), 0) AS approved_amt,
            CASE WHEN TRIM(COALESCE(pv."VATPV1", '')) = 'N' THEN 'N' ELSE 'Y' END AS vat_flag,
            CASE WHEN TRIM(COALESCE(pv."VATPV1", '')) = 'N' THEN 0.0
                 WHEN COALESCE(pv."VPCPV1", 0) > 0 THEN pv."VPCPV1"
                 ELSE 7.0 END AS vat_rate,
            COALESCE(TRIM(y."BNKYM1"), '') AS bank_code
        FROM iszdta."BIKYM1" y
        LEFT JOIN LATERAL (
            SELECT p."VATPV1", p."VPCPV1"
            FROM iszdta."BIKPV1" p
            WHERE TRIM(p."CMPPV1") = TRIM(y."CMPYM1")
              AND TRIM(p."VNOPV1") = TRIM(y."VNOYM1")
              AND TRIM(p."RNOPV1") = TRIM(y."DNOYM1")
            ORDER BY p."YARPV1" DESC
            LIMIT 1
        ) pv ON TRUE
        WHERE COALESCE(NULLIF(TRIM(y."STSYM1"), ''), 'A') = 'A'
          AND TRIM(y."CMPYM1") = :cmp
          AND TRIM(y."VNOYM1") = :vno
          AND TRIM(y."DCDYM1") != '175'
          AND COALESCE(y."SEQYM1", 0) = 0
          AND COALESCE(y."BALYM1", 0) != 0
          {brn_filter}
        ORDER BY y."IDTYM1" ASC, y."DNOYM1" ASC
        LIMIT 300
    """), params).mappings().fetchall()

    items: List[Dict[str, Any]] = []
    seen = set()
    for r in rows:
        amt = float(r["amount"] or 0)
        bal = float(r["balance"] or 0)
        avb = float(r["avail_balance"] or 0)
        approved_amt = float(r["approved_amt"] or 0)
        if bal > 0:
            effective_balance = round(min(bal, avb, amt - approved_amt), 2)
            if avb <= 0 or effective_balance <= 0:
                continue
        else:
            effective_balance = round(bal, 2)

        key = (r["doc_code"], r["invoice_no"], int(r["fiscal_year"]))
        seen.add(key)
        idt = int(r["idt_raw"] or 0)
        ddt = int(r["ddt_raw"] or 0) or _add_days_yymmdd_safe(idt, int(r["credit_days"] or 0))
        items.append({
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "dept_code": r["dept_code"],
            "fiscal_year": int(r["fiscal_year"]),
            "doc_code": r["doc_code"] or "602",
            "invoice_no": r["invoice_no"],
            "po_no": int(r["po_no"] or 0),
            "tax_date": _fmt_yymmdd_to_dmy(idt),
            "tax_date_raw": idt,
            "due_date": _fmt_yymmdd_to_dmy(ddt),
            "credit_days": int(r["credit_days"] or 0),
            "currency": r["currency"] or "BHT",
            "exchange_rate": float(r["exchange_rate"] or 1.0),
            "amount": amt,
            "balance": effective_balance,
            "vat_flag": r["vat_flag"] or "Y",
            "vat_rate": float(r["vat_rate"]) if r["vat_flag"] != "N" else 0.0,
            "bank_code": r["bank_code"] or "",
        })

    if exclude_payment_no:
        settled_params: Dict[str, Any] = {"cmp": cmp_c, "pno": exclude_payment_no, "vno": vno_c}
        rt1_brn = ""
        if brn_c and brn_c != "ALL":
            rt1_brn = 'AND TRIM(r."BRNRT1") = :brn'
            settled_params["brn"] = brn_c
        rt1_yar = ""
        if exclude_fiscal_year:
            rt1_yar = 'AND r."YARRT1" = :pyar'
            settled_params["pyar"] = int(exclude_fiscal_year)
        settled = db.execute(text(f"""
            SELECT TRIM(r."RDCRT1") AS dcd, TRIM(r."RDNRT1") AS dno,
                   SUM(CASE WHEN TRIM(r."DCDRT1") IN ('132', '136') THEN -r."AMTRT1" ELSE r."AMTRT1" END) AS paid,
                   MAX(COALESCE(y."YARYM1", 26)) AS yar, MAX(TRIM(y."DEPYM1")) AS dep,
                   MAX(COALESCE(y."POYM1", 0)) AS po_no, MAX(COALESCE(y."IDTYM1", r."RDTRT1")) AS idt,
                   MAX(COALESCE(y."DDTYM1", 0)) AS ddt, MAX(COALESCE(y."CRTYM1", 0)) AS crt,
                   MAX(COALESCE(NULLIF(TRIM(y."CYTYM1"), ''), 'BHT')) AS cur,
                   MAX(COALESCE(NULLIF(y."CYRYM1", 0), 1)) AS rate,
                   MAX(COALESCE(y."AMTYM1", r."AMTRT1")) AS amt, MAX(COALESCE(y."BALYM1", 0)) AS bal,
                   MAX(CASE WHEN TRIM(COALESCE(pv."VATPV1", '')) = 'N' THEN 'N' ELSE 'Y' END) AS vat_flag,
                   MAX(CASE WHEN TRIM(COALESCE(pv."VATPV1", '')) = 'N' THEN 0.0 WHEN COALESCE(pv."VPCPV1", 0) > 0 THEN pv."VPCPV1" ELSE 7.0 END) AS vat_rate
            FROM iszdta."BIKRT1" r
            LEFT JOIN iszdta."BIKYM1" y
              ON TRIM(y."CMPYM1") = TRIM(r."CMPRT1") AND TRIM(y."BRNYM1") = TRIM(r."BRNRT1")
             AND TRIM(y."VNOYM1") = TRIM(r."VNORT1") AND TRIM(y."DCDYM1") = TRIM(r."RDCRT1")
             AND TRIM(y."DNOYM1") = TRIM(r."RDNRT1") AND COALESCE(y."SEQYM1", 0) = COALESCE(r."RSQRT1", 0)
            LEFT JOIN LATERAL (
                SELECT p."VATPV1", p."VPCPV1"
                FROM iszdta."BIKPV1" p
                WHERE TRIM(p."CMPPV1") = TRIM(r."CMPRT1") AND TRIM(p."VNOPV1") = TRIM(r."VNORT1")
                  AND TRIM(p."RNOPV1") = TRIM(r."RDNRT1")
                ORDER BY p."YARPV1" DESC LIMIT 1
            ) pv ON TRUE
            WHERE TRIM(r."CMPRT1") = :cmp AND r."DNORT1" = :pno
              AND TRIM(r."VNORT1") = :vno
              AND TRIM(r."DCDRT1") IN ('170', '171', '172', '173', '158', '159', '132', '136')
              AND TRIM(COALESCE(r."RDNRT1", '')) != ''
              AND COALESCE(NULLIF(TRIM(r."STSRT1"), ''), 'A') = 'A'
              {rt1_brn}
              {rt1_yar}
            GROUP BY TRIM(r."RDCRT1"), TRIM(r."RDNRT1")
        """), settled_params).mappings().fetchall()
        for s in settled:
            k = (s["dcd"], s["dno"], int(s["yar"]))
            restored_bal = round(float(s["bal"] or 0) + float(s["paid"] or 0), 2)
            if k in seen:
                for it in items:
                    if (it["doc_code"], it["invoice_no"], it["fiscal_year"]) == k:
                        it["balance"] = restored_bal
            else:
                idt = int(s["idt"] or 0)
                ddt = int(s["ddt"] or 0) or _add_days_yymmdd_safe(idt, int(s["crt"] or 0))
                items.insert(0, {
                    "company_code": cmp_c,
                    "branch_code": brn_c if brn_c != "ALL" else "00",
                    "dept_code": (s["dep"] or "00").strip(),
                    "fiscal_year": int(s["yar"]),
                    "doc_code": s["dcd"] or "602",
                    "invoice_no": s["dno"],
                    "po_no": int(s["po_no"] or 0),
                    "tax_date": _fmt_yymmdd_to_dmy(idt),
                    "tax_date_raw": idt,
                    "due_date": _fmt_yymmdd_to_dmy(ddt),
                    "credit_days": int(s["crt"] or 0),
                    "currency": s["cur"] or "BHT",
                    "exchange_rate": float(s["rate"] or 1.0),
                    "amount": float(s["amt"] or 0),
                    "balance": restored_bal,
                    "vat_flag": s["vat_flag"] or "Y",
                    "vat_rate": float(s["vat_rate"]) if s["vat_flag"] != "N" else 0.0,
                    "bank_code": "",
                })
    return items


def search_apm210_serials_db(db: Session, q: str = "", limit: int = 60) -> List[Dict[str, Any]]:
    term = f"%{(q or '').strip().upper()}%"
    rows = db.execute(text("""
        SELECT TRIM("SERSTY") AS code,
               COALESCE(NULLIF(TRIM("TATSTY"), ''), TRIM("EATSTY"), TRIM("TCUSTY"), '') AS name,
               COALESCE(TRIM("CNOSTY"), '') AS chassis
        FROM iszdta."BIKSTY"
        WHERE COALESCE(NULLIF(TRIM("STSSTY"), ''), 'A') = 'A'
          AND "SERSTY" IS NOT NULL AND TRIM("SERSTY") != ''
          AND (:q = '%%' OR UPPER(TRIM("SERSTY")) LIKE :q OR UPPER(COALESCE(TRIM("TATSTY"), '')) LIKE :q)
        ORDER BY TRIM("SERSTY")
        LIMIT :lim
    """), {"q": term, "lim": limit}).mappings().fetchall()
    return [{"code": r["code"], "name": r["name"], "chassis": r["chassis"]} for r in rows]


def enrich_apm210_detail_with_pv1_and_credit(db: Session, detail: Dict[str, Any]) -> Dict[str, Any]:
    """Attach BIKYM3 credit_days, BIKCM3 tax/address, PO no, and full BIKPV1 vat_link for edit/print."""
    hdr = detail.get("header") or {}
    cmp_c = str(hdr.get("company_code") or "99").strip()
    brn_c = str(hdr.get("branch_code") or "00").strip()
    vno_c = str(hdr.get("vendor_code") or "").strip()
    yar_i = int(hdr.get("fiscal_year") or 26)
    gl_dcd = str(hdr.get("gl_doc_code") or "402").strip()
    p_no = int(hdr.get("payment_no") or 0)

    # Credit days from BIKYM3
    ym3 = db.execute(text("""
        SELECT COALESCE("CRTYM3", 0) AS crt FROM iszdta."BIKYM3"
        WHERE TRIM("VNOYM3") = :vno AND RIGHT(TRIM(COALESCE("ACCYM3", '')), 2) = :cmp
        ORDER BY "CRTYM3" DESC LIMIT 1
    """), {"vno": vno_c, "cmp": cmp_c}).mappings().fetchone()
    crt_days = int((ym3["crt"] if ym3 else 0) or hdr.get("credit_days") or 0)

    # Compute due date & po_no on header / invoices
    cm3 = db.execute(text("""
        SELECT TRIM("TA1CM3") AS ta1, TRIM("TA2CM3") AS ta2, TRIM("TIDCM3") AS tid
        FROM iszdta."BIKCM3" WHERE TRIM("CMPCM3") = :cmp AND TRIM("BRNCM3") = :brn LIMIT 1
    """), {"cmp": cmp_c, "brn": brn_c}).mappings().fetchone()
    if cm3:
        hdr["company_addr1"] = cm3["ta1"] or ""
        hdr["company_addr2"] = cm3["ta2"] or ""
        hdr["company_tax_id"] = cm3["tid"] or ""

    invs = detail.get("invoices") or []
    for inv in invs:
        if inv.get("invoice_no"):
            ym1 = db.execute(text("""
                SELECT COALESCE("POYM1", 0) AS po_no, COALESCE("DDTYM1", 0) AS ddt, COALESCE("CRTYM1", 0) AS crt
                FROM iszdta."BIKYM1"
                WHERE TRIM("CMPYM1") = :cmp AND TRIM("BRNYM1") = :brn AND TRIM("VNOYM1") = :vno
                  AND TRIM("DCDYM1") = :dcd AND TRIM("DNOYM1") = :dno AND COALESCE("SEQYM1", 0) = :sq
                LIMIT 1
            """), {
                "cmp": cmp_c, "brn": brn_c, "vno": vno_c,
                "dcd": str(inv.get("doc_code") or "602"), "dno": str(inv["invoice_no"]),
                "sq": int(inv.get("seq_no") or 0),
            }).mappings().fetchone()
            if ym1:
                inv["po_no"] = int(ym1["po_no"] or 0)
                if not inv.get("due_date") and ym1["ddt"]:
                    inv["due_date"] = _fmt_yymmdd_to_dmy(ym1["ddt"])
                if not crt_days and ym1["crt"]:
                    crt_days = int(ym1["crt"])
    hdr["credit_days"] = crt_days

    # Fetch linked BIKPV1 records for GL lines
    pv_rows = db.execute(text("""
        SELECT * FROM iszdta."BIKPV1"
        WHERE "YARPV1" = :yar AND TRIM("CMPPV1") = :cmp AND TRIM("BRNPV1") = :brn
          AND TRIM("RDCPV1") = :rdc AND "RDNPV1" = :pno
          AND COALESCE(NULLIF(TRIM("STSPV1"), ''), 'A') = 'A'
        ORDER BY "RSEPV1" ASC, "RSQPV1" ASC
    """), {"yar": yar_i, "cmp": cmp_c, "brn": brn_c, "rdc": gl_dcd, "pno": p_no}).mappings().fetchall()
    pv_by_rse = {}
    for p in pv_rows:
        rse = int(p["RSEPV1"] or 0)
        if rse not in pv_by_rse:
            rcd_pv = str(p["RCDPV1"] or "602").strip()
            rcd_opt = {"602": "1", "231": "2", "251": "3", "601": "4", "112": "1", "131": "2", "151": "3", "111": "4"}.get(rcd_pv, "1")
            acc = "-".join([str(p[c] or "").strip() for c in ("AGPPV1", "ASGPV1", "ATPPV1", "ARNPV1") if str(p[c] or "").strip()])
            pv_by_rse[rse] = {
                "action_type": str(p["STSPV1"] or "A").strip() or "A",
                "record_type": rcd_opt,
                "doc_type_code": rcd_pv,
                "branch_code": str(p["BRNPV1"] or brn_c).strip(),
                "department": str(p["DEPPV1"] or "00").strip(),
                "tax_invoice_no": str(p["RNOPV1"] or "").strip(),
                "tax_invoice_date": _fmt_yymmdd_to_dmy(p["RDVPV1"]),
                "vendor_code": str(p["VNOPV1"] or "").strip(),
                "serial_no": str(p["SERPV1"] or "").strip(),
                "account_code": acc,
                "currency_code": str(p["CYTPV1"] or "BHT").strip(),
                "currency_rate": float(p["CYRPV1"] or 1.0),
                "currency_amount": abs(float(p["AC1PV1"] or 0)) + abs(float(p["AC2PV1"] or 0)),
                "amount_bht": abs(float(p["AT1PV1"] or 0)) + abs(float(p["AT2PV1"] or 0)),
                "vat_flag": str(p["VATPV1"] or "Y").strip() or "Y",
                "vat_type": str(p["VTEPV1"] or "1").strip() or "1",
                "vat_percent": float(p["VPCPV1"] or 7.0),
                "vat_amount": abs(float(p["VAMPV1"] or 0)),
            }

    for g in detail.get("gl_entries") or []:
        seq = int(g.get("seq_no") or 0)
        if seq in pv_by_rse:
            g["vat_link"] = pv_by_rse[seq]

    return detail


@apm210_helper_router.get("/apm210c/lookups")
def api_apm210_lookups_v2(company: str = Query("99"), db: Session = Depends(get_db)):
    return get_apm210_all_lookups(db, company=company)


@apm210_helper_router.get("/apm210c/pending-invoices")
def api_apm210_pending_invoices(
    vendor_code: str = Query(...),
    company: str = Query("99"),
    branch: str = Query("ALL"),
    exclude_payment_no: Optional[int] = Query(None),
    exclude_fiscal_year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
):
    items = get_apm210_pending_invoices_db(
        db,
        vendor_code=vendor_code,
        company=company,
        branch=branch,
        exclude_payment_no=exclude_payment_no,
        exclude_fiscal_year=exclude_fiscal_year,
    )
    return {"items": items, "total": len(items)}


@apm210_helper_router.get("/apm210c/serials")
def api_apm210_serials(q: str = Query(""), limit: int = Query(60, le=200), db: Session = Depends(get_db)):
    return {"items": search_apm210_serials_db(db, q=q, limit=limit)}
