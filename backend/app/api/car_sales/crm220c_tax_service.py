"""
CRM220C Tax / WHT / Print Spool & GL Account Lookup Service
- GSKAC1: ผังบัญชีสำหรับค้นหาในแท็บลงบัญชี (SCRN05 / SCHACD)
- BIKSV1: ใบกำกับภาษีขาย / ภาษีมูลค่าเพิ่ม (SCRN11/12/19/20)
- BIKPV2: ภาษีหัก ณ ที่จ่าย ภงด. (SCRN04)
- BIKSPP: คิวพิมพ์เอกสาร (CONPRT)
"""
import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy import text
from sqlalchemy.orm import Session


def search_gl_accounts(
    db: Session,
    company_code: str = "99",
    search: Optional[str] = None,
    limit: int = 80,
) -> List[Dict[str, Any]]:
    cmp = (company_code or "99").strip()[:2] or "99"
    params: Dict[str, Any] = {"cmp": cmp, "lim": max(1, min(int(limit or 80), 200))}
    q_cond = ""
    if search and search.strip():
        s = search.strip()
        q_cond = """
            AND (
                TRIM("AGPAC1") || TRIM("ASGAC1") || TRIM("ATPAC1") || TRIM("ARNAC1") ILIKE :q_raw
                OR TRIM("AGPAC1") || '-' || TRIM("ASGAC1") || '-' || TRIM("ATPAC1") || '-' || TRIM("ARNAC1") ILIKE :q
                OR TRIM(COALESCE("TNMAC1", '')) ILIKE :q
                OR TRIM(COALESCE("ENMAC1", '')) ILIKE :q
            )
        """
        params["q"] = f"%{s}%"
        params["q_raw"] = f"%{s.replace('-', '')}%"

    rows = db.execute(
        text(f"""
            SELECT
                TRIM(COALESCE("AGPAC1", '')) || '-' ||
                TRIM(COALESCE("ASGAC1", '')) || '-' ||
                TRIM(COALESCE("ATPAC1", '')) || '-' ||
                TRIM(COALESCE("ARNAC1", '')) AS account_code,
                TRIM(COALESCE("AGPAC1", '')) ||
                TRIM(COALESCE("ASGAC1", '')) ||
                TRIM(COALESCE("ATPAC1", '')) ||
                TRIM(COALESCE("ARNAC1", '')) AS account_code_raw,
                COALESCE(NULLIF(TRIM("TNMAC1"), ''), NULLIF(TRIM("ENMAC1"), ''), '') AS account_name,
                TRIM(COALESCE("ACTAC1", '')) AS account_type
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND COALESCE(NULLIF(TRIM("STSAC1"), ''), 'A') != 'I'
              AND TRIM(COALESCE("ATPAC1", '')) != ''
              {q_cond}
            ORDER BY "AGPAC1", "ASGAC1", "ATPAC1", "ARNAC1"
            LIMIT :lim
        """),
        params,
    ).mappings().all()
    return [dict(r) for r in rows]


def fetch_deposit_tax_wht(
    db: Session,
    doc_year: int,
    company_code: str,
    branch_code: str,
    doc_no: int,
    format_date_fn,
) -> Dict[str, Any]:
    params = {"yar": doc_year, "cmp": company_code, "brn": branch_code, "dno": doc_no, "rno": str(doc_no)}

    sv = db.execute(
        text("""
            SELECT
                TRIM(COALESCE("RNOSV1", '')) AS tax_invoice_no,
                COALESCE("RDVSV1", 0) AS tax_date,
                TRIM(COALESCE("DEPSV1", '01')) AS dept_code,
                COALESCE("AC1SV1", 0) AS tax_base_amount,
                COALESCE("VPCSV1", 7) AS vat_rate,
                COALESCE("VAMSV1", 0) AS vat_amount,
                COALESCE("AT1SV1", 0) AS total_amount,
                TRIM(COALESCE("VATSV1", 'Y')) AS vat_flag,
                TRIM(COALESCE("TNMSV1", '')) AS description
            FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND TRIM("RCDSV1") = '176' AND "RDNSV1" = :dno
              AND COALESCE(NULLIF(TRIM("STSSV1"), ''), 'A') != 'I'
            ORDER BY "RSQSV1" ASC
            LIMIT 1
        """),
        params,
    ).mappings().first()

    pv = db.execute(
        text("""
            SELECT
                TRIM(COALESCE("TAXPV2", '')) AS wht_doc_no,
                COALESCE("TDTPV2", 0) AS wht_date,
                TRIM(COALESCE("TPIPV2", '06')) AS income_type,
                COALESCE("VPCPV2", 0) AS wht_rate,
                COALESCE("AMTPV2", 0) AS wht_base_amount,
                COALESCE("VAMPV2", 0) AS wht_amount,
                TRIM(COALESCE("TNMPV2", '')) AS payer_name
            FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn
              AND TRIM("DCDPV2") = '421' AND "DNOPV2" = :dno
              AND COALESCE(NULLIF(TRIM("STSPV2"), ''), 'A') != 'I'
            ORDER BY "SEQPV2" ASC
            LIMIT 1
        """),
        params,
    ).mappings().first()

    return {
        "sales_tax": {
            "enabled": bool(sv),
            "tax_invoice_no": sv["tax_invoice_no"] if sv else "",
            "tax_date": format_date_fn(sv["tax_date"]) if sv else "",
            "tax_base_amount": float(sv["tax_base_amount"] or 0) if sv else 0.0,
            "vat_rate": float(sv["vat_rate"] or 7) if sv else 7.0,
            "vat_amount": float(sv["vat_amount"] or 0) if sv else 0.0,
            "total_amount": float(sv["total_amount"] or 0) if sv else 0.0,
            "vat_flag": (sv["vat_flag"] or "Y") if sv else "Y",
            "description": sv["description"] if sv else "",
        },
        "wht": {
            "enabled": bool(pv),
            "wht_doc_no": pv["wht_doc_no"] if pv else "",
            "wht_date": format_date_fn(pv["wht_date"]) if pv else "",
            "income_type": pv["income_type"] if pv else "06",
            "wht_rate": float(pv["wht_rate"] or 0) if pv else 0.0,
            "wht_base_amount": float(pv["wht_base_amount"] or 0) if pv else 0.0,
            "wht_amount": float(pv["wht_amount"] or 0) if pv else 0.0,
            "payer_name": pv["payer_name"] if pv else "",
        },
    }


def sync_deposit_tax_wht_and_spool(
    db: Session,
    payload: Dict[str, Any],
    prep: Dict[str, Any],
    doc_no: int,
    parse_date_fn,
    user_id: str = "WEBSYS",
) -> None:
    yar = prep["doc_year"]
    cmp_code = prep["company_code"]
    brn_code = prep["branch_code"]
    dept_code = (prep["items"][0]["dept_code"] if prep.get("items") else "01")[:2]
    cno = (prep["customer_code"] or "")[:7]
    doc_date = prep["doc_date"]
    usr = (user_id or "WEBSYS").strip()[:10]
    now = datetime.datetime.now()
    cur_time = int(now.strftime("%H%M%S"))
    base_params = {"yar": yar, "cmp": cmp_code, "brn": brn_code, "dno": doc_no}

    # 1. Sync BIKSV1 (Sales Tax / VAT — SCRN11/12/19/20)
    db.execute(
        text("""
            DELETE FROM iszdta."BIKSV1"
            WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn
              AND TRIM("RCDSV1") = '176' AND "RDNSV1" = :dno
        """),
        base_params,
    )
    sv = payload.get("sales_tax") or {}
    if sv.get("enabled") and (float(sv.get("tax_base_amount") or 0) > 0 or str(sv.get("tax_invoice_no") or "").strip()):
        tax_dt = parse_date_fn(sv.get("tax_date")) or doc_date
        base_amt = round(float(sv.get("tax_base_amount") or 0), 2)
        vat_rate = round(float(sv.get("vat_rate") or 7.0), 2)
        vat_flag = "N" if str(sv.get("vat_flag") or "Y").upper() == "N" else "Y"
        vat_amt = round(float(sv.get("vat_amount") or (base_amt * vat_rate / 100.0 if vat_flag == "Y" else 0.0)), 2)
        tot_amt = round(float(sv.get("total_amount") or (base_amt + vat_amt)), 2)
        rno = (str(sv.get("tax_invoice_no") or "").strip() or f"176/{str(doc_no).zfill(6)}")[:15]
        desc = (str(sv.get("description") or prep.get("narration") or "").strip())[:40]
        vpr = int(str(tax_dt).zfill(6)[:4]) if tax_dt > 0 else int(f"{yar:02d}{prep['doc_month']:02d}")
        db.execute(
            text("""
                INSERT INTO iszdta."BIKSV1" (
                    "STSSV1", "YARSV1", "CMPSV1", "BRNSV1", "DEPSV1",
                    "RCDSV1", "RNOSV1", "RSQSV1", "RDVSV1", "CNOSV1",
                    "TNMSV1", "RDCSV1", "RDNSV1", "RSESV1", "RDTSV1", "DDTSV1",
                    "CYTSV1", "CYRSV1", "AC1SV1", "AC2SV1", "AT1SV1", "AT2SV1",
                    "VATSV1", "VPCSV1", "VAMSV1", "VUPSV1", "PRTSV1", "VPRSV1"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :dep,
                    '176', :rno, 1, :tdt, :cno,
                    :desc, '176', :dno, 1, :ddt, :ddt,
                    'BHT', 1.0, :base, 0, :tot, 0,
                    :vflg, :vrat, :vamt, 'Y', 'N', :vpr
                )
            """),
            {
                "yar": yar, "cmp": cmp_code, "brn": brn_code, "dep": dept_code,
                "rno": rno, "tdt": tax_dt, "cno": cno, "desc": desc,
                "dno": doc_no, "ddt": doc_date, "base": base_amt, "tot": tot_amt,
                "vflg": vat_flag, "vrat": vat_rate, "vamt": vat_amt, "vpr": vpr,
            },
        )

    # 2. Sync BIKPV2 (Withholding Tax / ภงด. — SCRN04)
    db.execute(
        text("""
            DELETE FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn
              AND TRIM("DCDPV2") = '421' AND "DNOPV2" = :dno
        """),
        base_params,
    )
    pv = payload.get("wht") or {}
    if pv.get("enabled") and float(pv.get("wht_amount") or 0) > 0:
        wht_dt = parse_date_fn(pv.get("wht_date")) or doc_date
        wht_doc = (str(pv.get("wht_doc_no") or "").strip() or f"421-{str(doc_no).zfill(6)}")[:15]
        tpi = (str(pv.get("income_type") or "06").strip())[:2]
        wht_rate = round(float(pv.get("wht_rate") or 0), 2)
        wht_base = round(float(pv.get("wht_base_amount") or prep["amount"]), 2)
        wht_amt = round(float(pv.get("wht_amount") or 0), 2)
        payer = (str(pv.get("payer_name") or payload.get("customer_name") or "").strip())[:50]
        db.execute(
            text("""
                INSERT INTO iszdta."BIKPV2" (
                    "STSPV2", "YARPV2", "CMPPV2", "BRNPV2", "IDTPV2",
                    "DCDPV2", "DNOPV2", "SEQPV2", "DEPPV2", "VNOPV2",
                    "TNMPV2", "TAXPV2", "TDTPV2", "WTHPV2", "TPIPV2",
                    "VPCPV2", "VAMPV2", "AMTPV2", "RDCPV2", "RDNPV2", "RSEPV2", "RDTPV2"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :ddt,
                    '421', :dno, 1, :dep, :vno,
                    :payer, :tdoc, :tdt, 'R', :tpi,
                    :rate, :wamt, :base, '421', :dno, 1, :ddt
                )
            """),
            {
                "yar": yar, "cmp": cmp_code, "brn": brn_code, "ddt": doc_date,
                "dno": doc_no, "dep": dept_code, "vno": cno[:5],
                "payer": payer, "tdoc": wht_doc, "tdt": wht_dt, "tpi": tpi,
                "rate": wht_rate, "wamt": wht_amt, "base": wht_base,
            },
        )

    # 3. Record Print Spool Queue (BIKSPP — CONPRT)
    db.execute(
        text("""
            DELETE FROM iszdta."BIKSPP"
            WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn
              AND TRIM("DCDSPP") = '421' AND "ORDSPP" = :dno
        """),
        {"cmp": cmp_code, "brn": brn_code, "dno": doc_no},
    )
    db.execute(
        text("""
            INSERT INTO iszdta."BIKSPP" (
                "CMPSPP", "BRNSPP", "DCDSPP", "ORDSPP", "DTESPP", "TIMSPP", "USRSPP", "STSSPP"
            ) VALUES (
                :cmp, :brn, '421', :dno, :dte, :tim, :usr, 'A'
            )
        """),
        {"cmp": cmp_code, "brn": brn_code, "dno": doc_no, "dte": doc_date, "tim": cur_time, "usr": usr},
    )


def void_deposit_tax_wht_and_spool(
    db: Session, doc_year: int, company_code: str, branch_code: str, doc_no: int
) -> None:
    params = {"yar": doc_year, "cmp": company_code, "brn": branch_code, "dno": doc_no}
    db.execute(
        text('UPDATE iszdta."BIKSV1" SET "STSSV1" = \'I\' WHERE "YARSV1" = :yar AND TRIM("CMPSV1") = :cmp AND TRIM("BRNSV1") = :brn AND TRIM("RCDSV1") = \'176\' AND "RDNSV1" = :dno'),
        params,
    )
    db.execute(
        text('UPDATE iszdta."BIKPV2" SET "STSPV2" = \'I\' WHERE "YARPV2" = :yar AND TRIM("CMPPV2") = :cmp AND TRIM("BRNPV2") = :brn AND TRIM("DCDPV2") = \'421\' AND "DNOPV2" = :dno'),
        params,
    )
    db.execute(
        text('UPDATE iszdta."BIKSPP" SET "STSSPP" = \'I\' WHERE TRIM("CMPSPP") = :cmp AND TRIM("BRNSPP") = :brn AND TRIM("DCDSPP") = \'421\' AND "ORDSPP" = :dno'),
        {"cmp": company_code, "brn": branch_code, "dno": doc_no},
    )
