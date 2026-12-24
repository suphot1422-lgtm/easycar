from __future__ import annotations

import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

VOUCHER_TYPES: Dict[str, Dict[str, str]] = {
    "1": {"label": "1 — จอง", "short_label": "จอง", "txt": "รับเงินจอง", "rectp": "01"},
    "2": {"label": "2 — ดาวน์", "short_label": "ดาวน์", "txt": "รับเงินดาวน์", "rectp": "02"},
    "3": {"label": "3 — งวดแรก", "short_label": "งวดแรก", "txt": "รับเงินงวดแรก", "rectp": "05"},
    "4": {"label": "4 — ประกันภัย", "short_label": "ประกันภัย", "txt": "รับเงินประกันภัย", "rectp": "03"},
    "5": {"label": "5 — ประดับยนต์", "short_label": "ประดับยนต์", "txt": "รับเงินประดับยนต์", "rectp": "25"},
    "6": {"label": "6 — จดทะเบียน(VAT)", "short_label": "จดทะเบียน(VAT)", "txt": "รับเงินมัดจำจดทะเบียน(VAT)", "rectp": "28"},
    "7": {"label": "7 — ประกันภัย(VAT)", "short_label": "ประกันภัย(VAT)", "txt": "รับเงินประกันภัย(VAT)", "rectp": "29"},
    "8": {"label": "8 — แจ้งย้าย(VAT)", "short_label": "แจ้งย้าย(VAT)", "txt": "รับเงินแจ้งย้าย(VAT)", "rectp": "30"},
    "9": {"label": "9 — ซัพดาวน์", "short_label": "ซัพดาวน์", "txt": "รับเงินซัปดาวน์(NO VAT)", "rectp": "31"},
    "A": {"label": "A — มัดจำชุดจดทะเบียน", "short_label": "มัดจำชุดจดทะเบียน", "txt": "รับเงินมัดจำชุดจดทะเบียน", "rectp": "32"},
}

PAYMENT_TYPES: Dict[str, str] = {
    "1": "1 — สด",
    "2": "2 — เงินโอน",
    "3": "3 — เช็ค",
    "4": "4 — บัตรเครดิต",
}


def parse_date_to_as400(date_str: Optional[str]) -> Optional[int]:
    if not date_str:
        return None
    s = str(date_str).strip()
    if not s:
        return None
    if s.isdigit():
        if len(s) == 6:
            return int(s)
        if len(s) == 8:
            return int(s[2:])
    parts = s.replace("-", "/").split("/")
    if len(parts) == 3:
        if len(parts[0]) == 4:  # YYYY-MM-DD
            y = int(parts[0]) % 100
            m = int(parts[1])
            d = int(parts[2])
            return y * 10000 + m * 100 + d
        else:  # DD/MM/YY or DD/MM/YYYY
            d = int(parts[0])
            m = int(parts[1])
            y = int(parts[2])
            if y > 2400:
                y -= 543
            y = y % 100
            return y * 10000 + m * 100 + d
    return None


def format_as400_date(val: Any) -> str:
    if val is None:
        return ""
    try:
        n = int(val)
    except (ValueError, TypeError):
        return ""
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _active_cond(col: str) -> str:
    return f'({col} IS NULL OR TRIM({col}) = \'\' OR TRIM({col}) = \'A\')'


def _get_next_biknb1_doc(
    db: Session, company_code: str, branch_code: str, doc_code: str, date_int: int
) -> int:
    s = str(date_int).zfill(6)
    yar = int(s[0:2])
    mon = int(s[2:4])
    if mon < 1 or mon > 12:
        raise HTTPException(status_code=400, detail="เดือนของวันที่เอกสารไม่ถูกต้อง")
    col = f"N{mon:02d}NB1"
    dcd = doc_code.strip()

    row = db.execute(
        text(f"""
            SELECT "{col}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
            FOR UPDATE
        """),
        {"cmp": company_code, "brn": branch_code, "dcd": dcd, "yar": yar},
    ).mappings().first()

    if not row:
        init_vals = {f"n{m:02d}": m * 10000 for m in range(1, 13)}
        default_start = mon * 10000 + 1
        init_vals[f"n{mon:02d}"] = default_start
        db.execute(
            text("""
                INSERT INTO iszdta."BIKNB1" (
                    "STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1",
                    "N01NB1", "N02NB1", "N03NB1", "N04NB1", "N05NB1", "N06NB1",
                    "N07NB1", "N08NB1", "N09NB1", "N10NB1", "N11NB1", "N12NB1"
                ) VALUES (
                    'A', :cmp, :brn, :dcd, :yar,
                    :n01, :n02, :n03, :n04, :n05, :n06,
                    :n07, :n08, :n09, :n10, :n11, :n12
                )
            """),
            {"cmp": company_code, "brn": branch_code, "dcd": dcd, "yar": yar, **init_vals},
        )
        return default_start

    base_val = mon * 10000
    cur_val = int(row["cur_no"] or 0)
    next_no = (cur_val if cur_val >= base_val else base_val) + 1
    db.execute(
        text(f"""
            UPDATE iszdta."BIKNB1"
            SET "{col}" = :num
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = :dcd AND "YARNB1" = :yar
        """),
        {"cmp": company_code, "brn": branch_code, "dcd": dcd, "yar": yar, "num": next_no},
    )
    return next_no


def get_next_biknb1_421(
    db: Session, company_code: str, branch_code: str, date_int: int
) -> int:
    return _get_next_biknb1_doc(db, company_code, branch_code, "421", date_int)


def peek_next_biknb1_421(
    db: Session, company_code: str, branch_code: str, doc_date: Optional[str] = None
) -> Dict[str, Any]:
    """Read-only preview of next 421 voucher number from BIKNB1 (never increments!)."""
    dt_int = parse_date_to_as400(doc_date) or int(datetime.datetime.now().strftime("%y%m%d"))
    s = str(dt_int).zfill(6)
    yar = int(s[0:2])
    mon = int(s[2:4])
    if mon < 1 or mon > 12:
        mon = datetime.datetime.now().month
    col = f"N{mon:02d}NB1"
    row = db.execute(
        text(f"""
            SELECT "{col}" AS cur_no
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '421' AND "YARNB1" = :yar
            LIMIT 1
        """),
        {"cmp": company_code.strip(), "brn": branch_code.strip(), "yar": yar},
    ).mappings().first()
    base_val = mon * 10000
    cur_val = int(row["cur_no"] or 0) if row else 0
    next_no = (cur_val if cur_val >= base_val else base_val) + 1
    return {
        "next_doc_no": next_no,
        "next_doc_no_formatted": str(next_no).zfill(6),
        "doc_year": yar,
        "period": f"{mon:02d}/{yar:02d}",
    }


def check_duplicate_transfer_ref(
    db: Session,
    company_code: str,
    bank_code: str,
    ref_no: str,
    exclude_doc_no: Optional[int] = None,
    exclude_year: Optional[int] = None,
    exclude_branch: Optional[str] = None,
) -> Dict[str, Any]:
    """AS/400 SCRN01 DUPNO: check duplicate transfer reference in BIKRT4."""
    ref = (ref_no or "").strip()
    bak = (bank_code or "").strip()
    if not ref or not bak:
        return {"duplicate": False}
    ex_cond = ""
    params: Dict[str, Any] = {"cmp": company_code.strip(), "bak": bak, "ref": ref}
    if exclude_doc_no is not None:
        ex_parts = ['"DNORT4" = :ex_dno', 'TRIM("CMPRT4") = :cmp']
        params["ex_dno"] = exclude_doc_no
        if exclude_year is not None:
            ex_parts.append('"YARRT4" = :ex_yar')
            params["ex_yar"] = exclude_year
        if exclude_branch is not None:
            ex_parts.append('TRIM("BRNRT4") = :ex_brn')
            params["ex_brn"] = exclude_branch.strip()
        ex_cond = f'AND NOT ({" AND ".join(ex_parts)})'
    dup = db.execute(
        text(f"""
            SELECT "YARRT4" AS doc_year, "DNORT4" AS doc_no
            FROM iszdta."BIKRT4"
            WHERE TRIM("CMPRT4") = :cmp AND TRIM("BAKRT4") = :bak AND TRIM("REFRT4") = :ref
              AND "DCDRT4" = '176' AND COALESCE(TRIM("STSRT4"), 'A') IN ('A', '')
              {ex_cond}
            LIMIT 1
        """),
        params,
    ).mappings().first()
    if dup:
        return {
            "duplicate": True,
            "doc_no": int(dup["doc_no"]),
            "doc_year": int(dup["doc_year"]),
            "label": f"{int(dup['doc_year']):02d}/{int(dup['doc_no']):06d}",
        }
    return {"duplicate": False}


def get_order_campaigns(
    db: Session,
    company_code: str,
    branch_code: str,
    ref_year: int,
    order_no: int,
) -> List[Dict[str, Any]]:
    """AS/400 CRM220 F10 GENCAM: pull campaign/coupon rows (ABBCDE='CPN') from BIKOM5."""
    rows = db.execute(
        text("""
            SELECT
                m."YAROM5" AS ref_year,
                TRIM(COALESCE(m."DEPOM5", '01')) AS dept_code,
                TRIM(m."DCDOM5") AS ref_doc_code,
                m."ORDOM5" AS ref_doc_no,
                m."SEQOM5" AS ref_seq,
                TRIM(COALESCE(m."FPDOM5", '')) AS receipt_type,
                TRIM(COALESCE(tr."TNMCDE", m."FPDOM5")) AS receipt_type_name,
                (COALESCE(m."FQ1OM5", 0) * COALESCE(m."FU1OM5", 0)) AS amount
            FROM iszdta."BIKOM5" m
            JOIN iszdta."BIKCDE" tr
              ON tr."CIDCDE" = 'TR'
             AND TRIM(tr."CNOCDE") = TRIM(m."FPDOM5")
             AND TRIM(COALESCE(tr."ABBCDE", '')) = 'CPN'
            WHERE m."YAROM5" = :yar
              AND TRIM(m."CMPOM5") = :cmp
              AND TRIM(m."BRNOM5") = :brn
              AND TRIM(m."DCDOM5") = '102'
              AND m."ORDOM5" = :ord
              AND COALESCE(m."SEQOM5", 0) > 0
              AND COALESCE(TRIM(m."STSOM5"), 'A') = 'A'
            ORDER BY m."SEQOM5" ASC
        """),
        {"yar": ref_year, "cmp": company_code.strip(), "brn": branch_code.strip(), "ord": order_no},
    ).mappings().all()
    return [
        {
            "ref_year": int(r["ref_year"] or 0),
            "dept_code": r["dept_code"] or "01",
            "ref_doc_code": r["ref_doc_code"] or "102",
            "ref_doc_no": int(r["ref_doc_no"] or 0),
            "ref_seq": int(r["ref_seq"] or 0),
            "receipt_type": r["receipt_type"],
            "receipt_type_name": r["receipt_type_name"],
            "amount": float(r["amount"] or 0),
            "is_coupon": True,
        }
        for r in rows
    ]


def edit_172_bank_cheque(
    db: Session,
    doc_no: int,
    bank_code: str,
    cheque_no: str,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    doc_year: Optional[int] = None,
) -> Dict[str, Any]:
    """AS/400 CRM220 F9 EDT172: update bank (BIKCDE CID='BA') and cheque/ref on BIKAM5."""
    bak = (bank_code or "").strip()[:3]
    chq = (cheque_no or "").strip()[:18]
    if not bak or not chq:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสธนาคารและเลขที่เช็ค/อ้างอิงให้ครบถ้วน")
    ba_row = db.execute(
        text('SELECT TRIM("CNOCDE") FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'BA\' AND TRIM("CNOCDE") = :bak LIMIT 1'),
        {"bak": bak},
    ).fetchone()
    if not ba_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสธนาคารมาตรฐาน ({bak})")

    detail = get_deposit_detail(db, doc_no, company_code=company_code, branch_code=branch_code, doc_year=doc_year)
    rt4_rows = db.execute(
        text("""
            SELECT TRIM("CMPRT4") AS cmp, TRIM("BRNRT4") AS brn, TRIM("CNORT4") AS cno,
                   TRIM(COALESCE("RDCRT4", '')) AS rdc, COALESCE("RDNRT4", 0) AS rdn,
                   COALESCE("RDTRT4", 0) AS rdt
            FROM iszdta."BIKRT4"
            WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
              AND "DCDRT4" = '171' AND "DNORT4" = :dno
        """),
        {"yar": detail["doc_year"], "cmp": detail["company_code"], "brn": detail["branch_code"], "dno": doc_no},
    ).mappings().all()

    updated = 0
    for r in rt4_rows:
        rdn_pad = str(int(r["rdn"])).zfill(6) if r["rdn"] else ""
        res = db.execute(
            text("""
                UPDATE iszdta."BIKAM5"
                SET "BNKAM5" = :bak, "NTEAM5" = :chq, "SERAM5" = :chq
                WHERE TRIM("CMPAM5") = :cmp AND TRIM("BRNAM5") = :brn
                  AND TRIM("CNOAM5") = :cno AND TRIM(COALESCE("RDCAM5", '')) = :rdc
                  AND TRIM(COALESCE("RDNAM5", '')) IN (:rdn_pad, :rdn_raw)
                  AND COALESCE("RDTAM5", 0) = :rdt
            """),
            {
                "bak": bak, "chq": chq, "cmp": r["cmp"], "brn": r["brn"],
                "cno": r["cno"], "rdc": r["rdc"], "rdn_pad": rdn_pad,
                "rdn_raw": str(int(r["rdn"])) if r["rdn"] else "", "rdt": int(r["rdt"]),
            },
        )
        updated += res.rowcount or 0
    db.commit()
    return {
        "success": True,
        "doc_no": doc_no,
        "updated_rows": updated,
        "message": f"แก้ไขธนาคาร ({bak}) และเลขที่เช็ค/อ้างอิง ({chq}) เรียบร้อยแล้ว",
    }


def get_init_lookups(db: Session) -> Dict[str, Any]:
    cm_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'CM' AND TRIM("CNOCDE") IN ('99', '88')
        ORDER BY "CNOCDE" DESC
    """)).mappings().all()

    bn_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BN' AND "CNOCDE" IS NOT NULL
        ORDER BY "CNOCDE"
    """)).mappings().all()

    dp_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'DP' AND "CNOCDE" IS NOT NULL
        ORDER BY "CNOCDE"
    """)).mappings().all()

    bk_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name, COALESCE("VA1CDE", 0) AS gl_acc
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BK' AND "CNOCDE" IS NOT NULL
        ORDER BY "CNOCDE"
    """)).mappings().all()

    tr_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name,
               TRIM(COALESCE("ABBCDE", '')) AS abb, COALESCE("VA1CDE", 0) AS gl_acc
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'TR' AND "CNOCDE" IS NOT NULL
        ORDER BY "CNOCDE"
    """)).mappings().all()

    ba_rows = db.execute(text("""
        SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
        FROM iszdta."BIKCDE"
        WHERE "CIDCDE" = 'BA' AND TRIM(COALESCE("CNOCDE", '')) != ''
        ORDER BY "CNOCDE"
    """)).mappings().all()

    return {
        "companies": [{"code": r["code"], "name": r["name"]} for r in cm_rows],
        "branches": [
            {
                "company_code": r["code"][:2],
                "code": r["code"][2:4],
                "full_code": r["code"],
                "name": r["name"],
            }
            for r in bn_rows
            if len(r["code"]) >= 4 and r["code"][:2] in ("99", "88")
        ],
        "departments": [{"code": r["code"], "name": r["name"]} for r in dp_rows],
        "banks": [{"code": r["code"], "name": r["name"], "gl_acc": str(int(r["gl_acc"]))} for r in bk_rows],
        "std_banks": [{"code": r["code"], "name": r["name"]} for r in ba_rows],
        "receipt_types": [
            {"code": r["code"], "name": r["name"], "abb": r["abb"], "is_coupon": r["abb"] == "CPN", "gl_acc": str(int(r["gl_acc"]))}
            for r in tr_rows
        ],
        "voucher_types": [
            {"code": k, "name": v["label"], "short_name": v["short_label"], "txt": v["txt"], "rectp": v["rectp"]}
            for k, v in VOUCHER_TYPES.items()
        ],
        "payment_types": [
            {"code": k, "name": v} for k, v in PAYMENT_TYPES.items()
        ],
    }


def search_customers(
    db: Session,
    search: Optional[str] = None,
    customer_type: str = "ALL",
    limit: int = 50,
) -> List[Dict[str, Any]]:
    s = f"%{search.strip()}%" if search and search.strip() else None
    results: List[Dict[str, Any]] = []

    if customer_type in ("ALL", "2"):
        cond = ['TRIM(c."CNOCM1") != \'\'']
        params: Dict[str, Any] = {"lim": limit}
        if s:
            cond.append('(c."CNOCM1" ILIKE :s OR c."TNMCM1" ILIKE :s)')
            params["s"] = s
        rows = db.execute(
            text(f"""
                SELECT
                    TRIM(c."CNOCM1") AS customer_code,
                    TRIM(COALESCE(c."TNMCM1", '')) AS customer_name,
                    TRIM(COALESCE(c."TA1CM1", '')) AS address1,
                    TRIM(COALESCE(c."TA2CM1", '')) AS address2,
                    '' AS phone,
                    '' AS tax_id,
                    '2' AS customer_type
                FROM iszdta."BIKCM1" c
                WHERE {" AND ".join(cond)}
                ORDER BY c."CNOCM1"
                LIMIT :lim
            """),
            params,
        ).mappings().all()
        results.extend(dict(r) for r in rows)

    if customer_type in ("ALL", "1"):
        cond = ['m."EPNMAS" IS NOT NULL']
        params = {"lim": limit}
        if s:
            cond.append('((COALESCE(TRIM(m."ETYMAS"), \'1\') || LPAD(CAST(m."EPNMAS" AS TEXT), 6, \'0\')) ILIKE :s OR m."FNMMAS" ILIKE :s OR m."LNMMAS" ILIKE :s)')
            params["s"] = s
        rows = db.execute(
            text(f"""
                SELECT DISTINCT ON (m."EPNMAS")
                    COALESCE(TRIM(m."ETYMAS"), '1') || LPAD(CAST(m."EPNMAS" AS TEXT), 6, '0') AS customer_code,
                    TRIM(COALESCE(m."FNMMAS", '') || ' ' || COALESCE(m."LNMMAS", '')) AS customer_name,
                    TRIM(COALESCE(m."AD1MAS", '')) AS address1,
                    TRIM(COALESCE(m."AD2MAS", '')) AS address2,
                    TRIM(COALESCE(m."PHNMAS", '')) AS phone,
                    TRIM(COALESCE(e."CDNECI", '')) AS tax_id,
                    '1' AS customer_type
                FROM iszdta."BIKMAS" m
                LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
                WHERE {" AND ".join(cond)}
                ORDER BY m."EPNMAS" DESC
                LIMIT :lim
            """),
            params,
        ).mappings().all()
        results.extend(dict(r) for r in rows)

    return results[:limit]


def search_receivables(
    db: Session,
    customer_code: str,
    company_code: str = "99",
    branch_code: str = "00",
    search: Optional[str] = None,
) -> List[Dict[str, Any]]:
    cond = [
        _active_cond('a."STSAM4"'),
        'TRIM(a."CNOAM4") = :cno',
        'COALESCE(a."BALAM4", 0) > 0',
        'COALESCE(TRIM(a."PRCAM4"), \'U\') != \'P\'',
    ]
    params: Dict[str, Any] = {"cno": customer_code.strip()}
    if branch_code and branch_code != "ALL":
        cond.append('TRIM(a."BRNAM4") = :brn')
        params["brn"] = branch_code.strip()
    if search and search.strip():
        cond.append('(CAST(a."DNOAM4" AS TEXT) ILIKE :s OR CAST(COALESCE(a."ORDAM4", 0) AS TEXT) ILIKE :s OR TRIM(COALESCE(o."SEROT5", \'\')) ILIKE :s)')
        params["s"] = f"%{search.strip()}%"

    rows = db.execute(
        text(f"""
            SELECT
                a."YARAM4" AS ref_year,
                TRIM(a."CMPAM4") AS ref_company,
                TRIM(a."BRNAM4") AS ref_branch,
                TRIM(a."DCDAM4") AS ref_doc_code,
                a."DNOAM4" AS ref_doc_no,
                COALESCE(CAST(a."ORDAM4" AS TEXT), '') AS order_no,
                COALESCE(a."SEQAM4", 0) AS ref_seq,
                a."IDTAM4" AS ref_date,
                TRIM(COALESCE(a."DEPAM4", '01')) AS dept_code,
                COALESCE(TRIM(d."TNMCDE"), '') AS dept_name,
                COALESCE(a."AMTAM4", 0) AS original_amount,
                COALESCE(a."BALAM4", 0) AS balance_amount,
                TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
                COALESCE(TRIM(p."TN1PM1"), TRIM(COALESCE(o."PRDOT5", ''))) AS model_name,
                COALESCE(TRIM(col."TNMCDE"), '') AS color_name,
                COALESCE(TRIM(om."APPOM5"), '') AS app_status
            FROM iszdta."BIKAM4" a
            LEFT JOIN iszdta."BIKCDE" d ON d."CIDCDE" = 'DP' AND TRIM(d."CNOCDE") = TRIM(a."DEPAM4")
            LEFT JOIN iszdta."BIKOT5" o ON o."YAROT5" = a."YARAM4" AND o."CMPOT5" = a."CMPAM4" AND o."BRNOT5" = a."BRNAM4" AND o."ORDOT5" = a."DNOAM4" AND o."SEQOT5" = 0
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
            LEFT JOIN iszdta."BIKOM5" om ON om."YAROM5" = a."YARAM4" AND om."CMPOM5" = a."CMPAM4" AND om."BRNOM5" = a."BRNAM4" AND om."DCDOM5" = '102' AND om."ORDOM5" = a."DNOAM4" AND om."SEQOM5" = 0
            WHERE {" AND ".join(cond)}
            ORDER BY a."IDTAM4" DESC, a."DNOAM4" DESC
            LIMIT 100
        """),
        params,
    ).mappings().all()

    out = []
    for r in rows:
        item = dict(r)
        item["ref_year"] = int(item["ref_year"] or 0)
        item["ref_doc_no"] = int(item["ref_doc_no"] or 0)
        item["ref_seq"] = int(item["ref_seq"] or 0)
        item["ref_date_formatted"] = format_as400_date(item["ref_date"])
        item["original_amount"] = float(item["original_amount"])
        item["balance_amount"] = float(item["balance_amount"])
        out.append(item)
    return out


def list_deposits(
    db: Session,
    company_code: str = "99",
    branch_code: str = "ALL",
    department_code: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    status: str = "ALL",
    action_mode: str = "ALL",
    payment_type: str = "ALL",
    receipt_type: str = "ALL",
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    cond = ['r."DCDRT4" = \'176\'']
    params: Dict[str, Any] = {"limit": limit, "offset": (page - 1) * limit}

    if company_code and company_code != "ALL":
        cond.append('TRIM(r."CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        cond.append('TRIM(r."BRNRT4") = :brn')
        params["brn"] = branch_code.strip()
    if department_code and department_code != "ALL":
        cond.append('EXISTS (SELECT 1 FROM iszdta."BIKRT4" d WHERE d."YARRT4"=r."YARRT4" AND d."CMPRT4"=r."CMPRT4" AND d."BRNRT4"=r."BRNRT4" AND d."DNORT4"=r."DNORT4" AND d."DCDRT4"=\'171\' AND TRIM(d."DEPRT4")=:dep)')
        params["dep"] = department_code.strip()

    if status == "A":
        cond.append(_active_cond('r."STSRT4"'))
    elif status in ("I", "C"):
        cond.append('TRIM(COALESCE(r."STSRT4", \'\')) IN (\'I\', \'C\')')

    if payment_type and payment_type != "ALL":
        cond.append('TRIM(COALESCE(r."NTYRT4", \'\')) = :ptp')
        params["ptp"] = payment_type.strip()
    if receipt_type and receipt_type != "ALL":
        cond.append('TRIM(COALESCE(r."PTYRT4", \'\')) = :rtyp')
        params["rtyp"] = receipt_type.strip()

    f_date = parse_date_to_as400(from_date)
    if f_date:
        cond.append('r."IDTRT4" >= :f_date')
        params["f_date"] = f_date
    t_date = parse_date_to_as400(to_date)
    if t_date:
        cond.append('r."IDTRT4" <= :t_date')
        params["t_date"] = t_date

    if search and search.strip():
        cond.append("""(
            CAST(r."DNORT4" AS TEXT) ILIKE :s
            OR r."CNORT4" ILIKE :s
            OR c."TNMCM1" ILIKE :s
            OR r."NOTRT4" ILIKE :s
            OR r."REFRT4" ILIKE :s
            OR r."NARRT4" ILIKE :s
            OR COALESCE(o."SEROT5", '') ILIKE :s
        )""")
        params["s"] = f"%{search.strip()}%"

    approved_exists_sql = """
        EXISTS (
            SELECT 1 FROM iszdta."BIKRT4" d
            JOIN iszdta."BIKOM5" om
              ON om."YAROM5" = d."RDTRT4"
             AND om."CMPOM5" = d."CMPRT4"
             AND om."BRNOM5" = d."BRNRT4"
             AND om."DCDOM5" = d."RDCRT4"
             AND om."ORDOM5" = d."RDNRT4"
             AND om."SEQOM5" = 0
            WHERE d."YARRT4" = r."YARRT4"
              AND d."CMPRT4" = r."CMPRT4"
              AND d."BRNRT4" = r."BRNRT4"
              AND d."DNORT4" = r."DNORT4"
              AND d."DCDRT4" = '171'
              AND COALESCE(TRIM(d."STSRT4"), 'A') IN ('A', '')
              AND COALESCE(TRIM(r."PTYRT4"), '') NOT IN ('5', '6', '7', '8', '9', 'A')
              AND TRIM(COALESCE(om."APPOM5", '')) = 'Y'
        )
    """
    is_active_expr = _active_cond('r."STSRT4"')
    if action_mode == "EDITABLE":
        cond.append(f"({is_active_expr} AND NOT {approved_exists_sql})")
    elif action_mode == "VIEW_ONLY":
        cond.append(f"(NOT {is_active_expr} OR {approved_exists_sql})")

    where_clause = " AND ".join(cond)
    has_search = bool(search and search.strip())

    if has_search:
        totals = db.execute(
            text(f"""
                SELECT COUNT(*) AS total_count,
                       COALESCE(SUM(CASE WHEN {is_active_expr} THEN COALESCE(r."AMTRT4", 0) ELSE 0 END), 0) AS total_amount
                FROM iszdta."BIKRT4" r
                LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
                LEFT JOIN iszdta."BIKOT5" o ON o."YAROT5" = r."RDTRT4" AND o."CMPOT5" = r."CMPRT4" AND o."BRNOT5" = r."BRNRT4" AND o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
                WHERE {where_clause}
            """),
            params,
        ).mappings().first()
    else:
        totals = db.execute(
            text(f"""
                SELECT COUNT(*) AS total_count,
                       COALESCE(SUM(CASE WHEN {is_active_expr} THEN COALESCE(r."AMTRT4", 0) ELSE 0 END), 0) AS total_amount
                FROM iszdta."BIKRT4" r
                WHERE {where_clause}
            """),
            params,
        ).mappings().first()

    from_source = (
        f'(SELECT * FROM iszdta."BIKRT4" r WHERE {where_clause} ORDER BY r."IDTRT4" DESC, r."DNORT4" DESC LIMIT :limit OFFSET :offset) r'
        if not has_search
        else 'iszdta."BIKRT4" r'
    )
    outer_where = "1=1" if not has_search else where_clause
    outer_limit = "" if not has_search else "LIMIT :limit OFFSET :offset"

    rows = db.execute(
        text(f"""
            SELECT
                CASE WHEN {is_active_expr} THEN 'A' ELSE 'I' END AS status,
                r."YARRT4" AS doc_year,
                TRIM(r."CMPRT4") AS company_code,
                TRIM(r."BRNRT4") AS branch_code,
                r."DNORT4" AS doc_no,
                r."IDTRT4" AS doc_date,
                TRIM(COALESCE(r."DEPRT4", '01')) AS department_code,
                COALESCE(TRIM(dp."TNMCDE"), '') AS department_name,
                TRIM(COALESCE(r."CNORT4", '')) AS customer_code,
                COALESCE(
                    NULLIF(TRIM(c."TNMCM1"), ''),
                    NULLIF(TRIM(m."FNMMAS") || ' ' || TRIM(m."LNMMAS"), ' '),
                    NULLIF(TRIM(r."NARRT4"), ''),
                    TRIM(r."CNORT4")
                ) AS customer_name,
                TRIM(COALESCE(r."PTYRT4", '1')) AS voucher_type,
                TRIM(COALESCE(r."TYPRT4", '01')) AS receipt_type,
                COALESCE(TRIM(tr."TNMCDE"), '') AS receipt_type_name,
                TRIM(COALESCE(r."NTYRT4", '1')) AS payment_type,
                TRIM(COALESCE(r."PINRT4", '')) AS cheque_in_type,
                TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
                COALESCE(TRIM(bk."TNMCDE"), '') AS bank_name,
                TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
                r."DDTRT4" AS due_date,
                TRIM(COALESCE(r."REFRT4", '')) AS ref_no,
                COALESCE(r."AMTRT4", 0) AS amount,
                TRIM(COALESCE(r."CTPRT4", '')) AS print_flag,
                TRIM(COALESCE(r."NARRT4", '')) AS narration,
                r."RDNRT4" AS order_no,
                TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
                ({approved_exists_sql}) AS is_approved_locked
            FROM {from_source}
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKMAS" m
              ON TRIM(m."CMPMAS") = TRIM(r."CMPRT4")
             AND TRIM(m."DIVMAS") = TRIM(r."BRNRT4")
             AND TRIM(m."ETYMAS") = '1'
             AND m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(r."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            LEFT JOIN iszdta."BIKCDE" dp ON dp."CIDCDE" = 'DP' AND TRIM(dp."CNOCDE") = TRIM(r."DEPRT4")
            LEFT JOIN iszdta."BIKCDE" tr ON tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(r."TYPRT4")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT4")
            LEFT JOIN iszdta."BIKOT5" o ON o."YAROT5" = r."RDTRT4" AND o."CMPOT5" = r."CMPRT4" AND o."BRNOT5" = r."BRNRT4" AND o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
            WHERE {outer_where}
            ORDER BY r."IDTRT4" DESC, r."DNORT4" DESC
            {outer_limit}
        """),
        params,
    ).mappings().all()

    items = []
    for r in rows:
        it = dict(r)
        it["doc_year"] = int(it["doc_year"] or 0)
        it["doc_no"] = int(it["doc_no"] or 0)
        it["order_no"] = int(it["order_no"] or 0)
        it["amount"] = float(it["amount"] or 0)
        it["doc_date_formatted"] = format_as400_date(it["doc_date"])
        it["due_date_formatted"] = format_as400_date(it["due_date"])
        it["status_name"] = "ปกติ" if it["status"] == "A" else "ยกเลิก"
        vt = VOUCHER_TYPES.get(it["voucher_type"])
        it["voucher_type_name"] = vt["label"] if vt else (it["receipt_type_name"] or it["voucher_type"])
        it["payment_type_name"] = PAYMENT_TYPES.get(it["payment_type"], it["payment_type"])
        locked = bool(it["is_approved_locked"]) or it["status"] != "A"
        it["is_editable"] = not locked
        it["is_cancellable"] = not locked
        items.append(it)

    return {
        "total": int(totals["total_count"]) if totals else 0,
        "total_amount": round(float(totals["total_amount"]) if totals else 0.0, 2),
        "items": items,
        "page": page,
        "limit": limit,
    }


def get_deposit_detail(
    db: Session,
    doc_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    doc_year: Optional[int] = None,
) -> Dict[str, Any]:
    cond = ['r."DCDRT4" = \'176\'', 'r."DNORT4" = :dno']
    params: Dict[str, Any] = {"dno": doc_no}
    if company_code:
        cond.append('TRIM(r."CMPRT4") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code:
        cond.append('TRIM(r."BRNRT4") = :brn')
        params["brn"] = branch_code.strip()
    if doc_year is not None:
        cond.append('r."YARRT4" = :yar')
        params["yar"] = doc_year

    head = db.execute(
        text(f"""
            SELECT
                CASE WHEN {_active_cond('r."STSRT4"')} THEN 'A' ELSE 'I' END AS status,
                r."YARRT4" AS doc_year,
                TRIM(r."CMPRT4") AS company_code,
                COALESCE(TRIM(cm."TNMCDE"), '') AS company_name,
                TRIM(r."BRNRT4") AS branch_code,
                COALESCE(TRIM(bn."TNMCDE"), '') AS branch_name,
                r."DNORT4" AS doc_no,
                r."IDTRT4" AS doc_date,
                TRIM(COALESCE(r."DEPRT4", '01')) AS department_code,
                TRIM(COALESCE(r."CNORT4", '')) AS customer_code,
                COALESCE(
                    NULLIF(TRIM(c."TNMCM1"), ''),
                    NULLIF(TRIM(m."FNMMAS") || ' ' || TRIM(m."LNMMAS"), ' '),
                    TRIM(r."CNORT4")
                ) AS customer_name,
                COALESCE(TRIM(c."TA1CM1"), TRIM(m."AD1MAS"), '') AS customer_address1,
                COALESCE(TRIM(c."TA2CM1"), TRIM(m."AD2MAS"), '') AS customer_address2,
                COALESCE(TRIM(e."CDNECI"), '') AS customer_tax_id,
                TRIM(COALESCE(r."PTYRT4", '1')) AS voucher_type,
                TRIM(COALESCE(r."TYPRT4", '01')) AS receipt_type,
                COALESCE(TRIM(tr."TNMCDE"), '') AS receipt_type_name,
                TRIM(COALESCE(r."NTYRT4", '1')) AS payment_type,
                TRIM(COALESCE(r."PINRT4", '')) AS cheque_in_type,
                TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
                COALESCE(TRIM(bk."TNMCDE"), '') AS bank_name,
                TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
                r."DDTRT4" AS due_date,
                TRIM(COALESCE(r."REFRT4", '')) AS ref_no,
                COALESCE(r."AMTRT4", 0) AS amount,
                TRIM(COALESCE(r."CTPRT4", '')) AS print_flag,
                TRIM(COALESCE(r."NARRT4", '')) AS narration,
                r."RDNRT4" AS order_no,
                TRIM(COALESCE(o."SEROT5", '')) AS chassis_no,
                TRIM(COALESCE(o."STYOT5", '')) AS engine_no,
                COALESCE(TRIM(p."TN1PM1"), '') AS model_name,
                COALESCE(TRIM(col."TNMCDE"), '') AS color_name
            FROM iszdta."BIKRT4" r
            LEFT JOIN iszdta."BIKCDE" cm ON cm."CIDCDE" = 'CM' AND TRIM(cm."CNOCDE") = TRIM(r."CMPRT4")
            LEFT JOIN iszdta."BIKCDE" bn ON bn."CIDCDE" = 'BN' AND TRIM(bn."CNOCDE") = TRIM(r."CMPRT4") || TRIM(r."BRNRT4")
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(r."CNORT4") = TRIM(c."CNOCM1")
            LEFT JOIN iszdta."BIKMAS" m
              ON TRIM(m."CMPMAS") = TRIM(r."CMPRT4")
             AND TRIM(m."DIVMAS") = TRIM(r."BRNRT4")
             AND TRIM(m."ETYMAS") = '1'
             AND m."EPNMAS" = CAST(NULLIF(REGEXP_REPLACE(SUBSTRING(TRIM(r."CNORT4"), 2), '[^0-9]', '', 'g'), '') AS NUMERIC)
            LEFT JOIN iszdta."BIKECI" e ON e."EPNECI" = m."EPNMAS" AND (e."CDCECI" = '001' OR e."CDCECI" IS NULL)
            LEFT JOIN iszdta."BIKCDE" tr ON tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(r."TYPRT4")
            LEFT JOIN iszdta."BIKCDE" bk ON bk."CIDCDE" = 'BK' AND TRIM(bk."CNOCDE") = TRIM(r."BAKRT4")
            LEFT JOIN iszdta."BIKOT5" o ON o."YAROT5" = r."RDTRT4" AND o."CMPOT5" = r."CMPRT4" AND o."BRNOT5" = r."BRNRT4" AND o."ORDOT5" = r."RDNRT4" AND o."SEQOT5" = 0
            LEFT JOIN iszdta."BIKPM1" p ON TRIM(o."PRDOT5") = TRIM(p."ITNPM1")
            LEFT JOIN iszdta."BIKCDE" col ON col."CIDCDE" = 'IC' AND TRIM(col."CNOCDE") = TRIM(o."COLOT5")
            WHERE {" AND ".join(cond)}
            ORDER BY r."YARRT4" DESC
            LIMIT 1
        """),
        params,
    ).mappings().first()

    if not head:
        raise HTTPException(status_code=404, detail=f"ไม่พบใบรับเงินเลขที่ {doc_no}")

    data = dict(head)
    data["doc_year"] = int(data["doc_year"] or 0)
    data["doc_no"] = int(data["doc_no"] or 0)
    data["order_no"] = int(data["order_no"] or 0)
    data["amount"] = float(data["amount"] or 0)
    data["doc_date_formatted"] = format_as400_date(data["doc_date"])
    data["due_date_formatted"] = format_as400_date(data["due_date"])
    data["status_name"] = "ปกติ" if data["status"] == "A" else "ยกเลิก"
    vt = VOUCHER_TYPES.get(data["voucher_type"])
    data["voucher_type_name"] = vt["label"] if vt else (data["receipt_type_name"] or data["voucher_type"])
    data["payment_type_name"] = PAYMENT_TYPES.get(data["payment_type"], data["payment_type"])
    data["customer_type"] = "1" if data["customer_code"].startswith("1") else "2"

    item_rows = db.execute(
        text("""
            SELECT
                d."SEQRT4" AS seq,
                TRIM(COALESCE(d."DEPRT4", '01')) AS dept_code,
                COALESCE(TRIM(dp."TNMCDE"), '') AS dept_name,
                d."RDTRT4" AS ref_year,
                TRIM(COALESCE(d."RDCRT4", '')) AS ref_doc_code,
                COALESCE(d."RDNRT4", 0) AS ref_doc_no,
                COALESCE(d."RSQRT4", 0) AS ref_seq,
                TRIM(COALESCE(d."TYPRT4", '01')) AS receipt_type,
                COALESCE(TRIM(tr."TNMCDE"), '') AS receipt_type_name,
                TRIM(COALESCE(d."CPSRT4", '')) AS cps_flag,
                COALESCE(d."AMTRT4", 0) AS amount,
                TRIM(COALESCE(d."PTPRT4", 'A')) AS post_type,
                COALESCE(TRIM(om."APPOM5"), '') AS app_status,
                TRIM(COALESCE(o."SEROT5", '')) AS chassis_no
            FROM iszdta."BIKRT4" d
            LEFT JOIN iszdta."BIKCDE" dp ON dp."CIDCDE" = 'DP' AND TRIM(dp."CNOCDE") = TRIM(d."DEPRT4")
            LEFT JOIN iszdta."BIKCDE" tr ON tr."CIDCDE" = 'TR' AND TRIM(tr."CNOCDE") = TRIM(d."TYPRT4")
            LEFT JOIN iszdta."BIKOM5" om
              ON om."YAROM5" = d."RDTRT4" AND om."CMPOM5" = d."CMPRT4" AND om."BRNOM5" = d."BRNRT4"
             AND om."DCDOM5" = d."RDCRT4" AND om."ORDOM5" = d."RDNRT4" AND om."SEQOM5" = 0
            LEFT JOIN iszdta."BIKOT5" o
              ON o."YAROT5" = d."RDTRT4" AND o."CMPOT5" = d."CMPRT4" AND o."BRNOT5" = d."BRNRT4"
             AND o."ORDOT5" = d."RDNRT4" AND o."SEQOT5" = 0
            WHERE d."YARRT4" = :yar AND TRIM(d."CMPRT4") = :cmp AND TRIM(d."BRNRT4") = :brn
              AND d."DCDRT4" = '171' AND d."DNORT4" = :dno
            ORDER BY d."SEQRT4" ASC
        """),
        {"yar": data["doc_year"], "cmp": data["company_code"], "brn": data["branch_code"], "dno": data["doc_no"]},
    ).mappings().all()

    items = []
    is_approved_locked = False
    for r in item_rows:
        it = dict(r)
        it["seq"] = int(it["seq"] or 0)
        it["ref_year"] = int(it["ref_year"] or 0)
        it["ref_doc_no"] = int(it["ref_doc_no"] or 0)
        it["ref_seq"] = int(it["ref_seq"] or 0)
        it["amount"] = float(it["amount"] or 0)
        it["is_coupon"] = it["cps_flag"] == "CPN"
        if it["app_status"] == "Y" and data["voucher_type"] not in ("5", "6", "7", "8", "9", "A"):
            is_approved_locked = True
        items.append(it)

    data["items"] = items
    data["is_approved_locked"] = is_approved_locked
    data["is_editable"] = (data["status"] == "A") and not is_approved_locked
    data["is_cancellable"] = (data["status"] == "A") and not is_approved_locked

    gl_rows = db.execute(
        text("""
            SELECT
                g."SEQGT1" AS seq,
                TRIM(COALESCE(g."PFXGT1", '')) AS prefix,
                TRIM(COALESCE(g."AGPGT1", '')) || '-' || TRIM(COALESCE(g."ASGGT1", '')) || '-' || TRIM(COALESCE(g."ATPGT1", '')) || '-' || TRIM(COALESCE(g."ARNGT1", '')) AS account_code,
                COALESCE(TRIM(a."TNMAC1"), '') AS account_name,
                TRIM(COALESCE(g."DCRGT1", 'D')) AS drcr,
                COALESCE(g."AMTGT1", 0) AS amount,
                TRIM(COALESCE(g."CHQGT1", '')) AS cheque_no,
                TRIM(COALESCE(g."NARGT1", '')) AS narration
            FROM iszdta."GSKGT1" g
            LEFT JOIN iszdta."GSKAC1" a
              ON TRIM(a."CMPAC1") = TRIM(g."CMPGT1")
             AND TRIM(a."AGPAC1") = TRIM(g."AGPGT1")
             AND TRIM(a."ASGAC1") = TRIM(g."ASGGT1")
             AND TRIM(a."ATPAC1") = TRIM(g."ATPGT1")
             AND TRIM(a."ARNAC1") = TRIM(g."ARNGT1")
            WHERE g."YARGT1" = :yar AND TRIM(g."CMPGT1") = :cmp AND TRIM(g."BRNGT1") = :brn
              AND g."DCDGT1" = '421' AND g."DNOGT1" = :dno
            ORDER BY g."SEQGT1" ASC
        """),
        {"yar": data["doc_year"], "cmp": data["company_code"], "brn": data["branch_code"], "dno": data["doc_no"]},
    ).mappings().all()

    data["gl_entries"] = [
        {
            "seq": int(g["seq"] or 0),
            "prefix": g["prefix"],
            "account_code": g["account_code"],
            "account_name": g["account_name"],
            "debit_amount": float(g["amount"]) if g["drcr"] == "D" else 0.0,
            "credit_amount": float(g["amount"]) if g["drcr"] == "C" else 0.0,
            "cheque_no": g["cheque_no"],
            "status": "A",
            "narration": g["narration"],
        }
        for g in gl_rows
    ]
    from app.api.car_sales.crm220c_tax_service import fetch_deposit_tax_wht
    tax_wht = fetch_deposit_tax_wht(
        db, data["doc_year"], data["company_code"], data["branch_code"], data["doc_no"], format_as400_date
    )
    data["sales_tax"] = tax_wht["sales_tax"]
    data["wht"] = tax_wht["wht"]
    s_dt = str(int(data.get("doc_date") or 0)).zfill(6)
    data["period"] = f"{s_dt[2:4]}/{s_dt[0:2]}" if int(data.get("doc_date") or 0) > 0 else ""
    return data


def _validate_and_prepare(
    db: Session,
    payload: Dict[str, Any],
    exclude_doc_no: Optional[int] = None,
    exclude_year: Optional[int] = None,
    exclude_branch: Optional[str] = None,
) -> Dict[str, Any]:
    cmp_code = str(payload.get("company_code") or "99").strip()[:2]
    brn_code = str(payload.get("branch_code") or "00").strip()[:2]
    doc_date = parse_date_to_as400(payload.get("doc_date"))
    if not doc_date:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่รับเงินให้ถูกต้อง")

    customer_code = str(payload.get("customer_code") or "").strip()[:7]
    if not customer_code:
        raise HTTPException(status_code=400, detail="กรุณาระบุรหัสลูกค้า")

    voucher_type = str(payload.get("voucher_type") or "1").strip()[:1].upper()
    if voucher_type not in VOUCHER_TYPES:
        raise HTTPException(status_code=400, detail="ประเภทใบรับเงินไม่ถูกต้อง")

    payment_type = str(payload.get("payment_type") or "1").strip()[:1]
    if payment_type not in PAYMENT_TYPES:
        raise HTTPException(status_code=400, detail="วิธีการชำระเงินไม่ถูกต้อง")

    amount = round(float(payload.get("amount") or 0), 2)
    if amount <= 0:
        raise HTTPException(status_code=400, detail="จำนวนเงินรับต้องมากกว่า 0")

    bank_code = str(payload.get("bank_code") or "").strip()[:3]
    cheque_no = str(payload.get("cheque_no") or "").strip()[:8]
    ref_no = str(payload.get("ref_no") or "").strip()[:20]
    cheque_in_type = str(payload.get("cheque_in_type") or "").strip()[:1]
    due_date = parse_date_to_as400(payload.get("due_date")) or 0

    if payment_type in ("1", "4"):
        if not bank_code:
            bank_code = "SB2" if brn_code == "02" else "SSR"
        if bank_code == "SCS":
            raise HTTPException(status_code=400, detail="ไม่สามารถใช้รหัสธนาคาร SCS สำหรับการรับเงินสด/บัตรเครดิตได้")
        cheque_in_type = ""
        cheque_no = ""
        due_date = 0
    else:
        if not bank_code or bank_code == "SCS":
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชีธนาคารที่ถูกต้อง")
        if not cheque_no:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค / เลขที่อ้างอิง")
        if not due_date:
            due_date = doc_date
        if cheque_in_type not in ("L", "U"):
            cheque_in_type = "L"
        if exclude_doc_no is None:
            dup_am1 = db.execute(
                text("""
                    SELECT "DNOAM1" FROM iszdta."BIKAM1"
                    WHERE TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn
                      AND TRIM("BNKAM1") = :bak AND TRIM("NTEAM1") = :chq
                      AND COALESCE(TRIM("STSAM1"), 'A') IN ('A', '')
                    LIMIT 1
                """),
                {"cmp": cmp_code, "brn": brn_code, "bak": bank_code, "chq": cheque_no},
            ).fetchone()
            if dup_am1:
                raise HTTPException(
                    status_code=400,
                    detail=f"เลขที่เช็ค {cheque_no} ธนาคาร {bank_code} ซ้ำในระบบ (เอกสาร {str(dup_am1[0]).strip()})",
                )

    if payment_type == "2":
        if not ref_no:
            raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่อ้างอิงเช็คโอน / ใบโอน")
        ex_cond = ""
        dup_params: Dict[str, Any] = {"cmp": cmp_code, "bak": bank_code, "ref": ref_no}
        if exclude_doc_no is not None:
            ex_parts = ['"DNORT4" = :ex_dno', 'TRIM("CMPRT4") = :cmp']
            dup_params["ex_dno"] = exclude_doc_no
            if exclude_year is not None:
                ex_parts.append('"YARRT4" = :ex_yar')
                dup_params["ex_yar"] = exclude_year
            if exclude_branch is not None:
                ex_parts.append('TRIM("BRNRT4") = :ex_brn')
                dup_params["ex_brn"] = exclude_branch.strip()
            ex_cond = f'AND NOT ({" AND ".join(ex_parts)})'
        dup = db.execute(
            text(f"""
                SELECT "YARRT4", "DNORT4"
                FROM iszdta."BIKRT4"
                WHERE TRIM("CMPRT4") = :cmp AND TRIM("BAKRT4") = :bak AND TRIM("REFRT4") = :ref
                  AND "DCDRT4" = '176' AND COALESCE(TRIM("STSRT4"), 'A') IN ('A', '')
                  {ex_cond}
                LIMIT 1
            """),
            dup_params,
        ).mappings().first()
        if dup:
            raise HTTPException(
                status_code=400,
                detail=f"เลขที่อ้างอิงเช็คโอนซ้ำกับใบรับเงินเลขที่ {int(dup['DNORT4'])}/{int(dup['YARRT4'])}",
            )

    raw_items = payload.get("items") or []
    if not raw_items:
        raw_items = [{
            "dept_code": str(payload.get("department_code") or "01").strip()[:2],
            "receipt_type": VOUCHER_TYPES[voucher_type]["rectp"],
            "amount": amount,
            "ref_year": 0,
            "ref_doc_code": "",
            "ref_doc_no": 0,
            "ref_seq": 0,
        }]

    tr_map = {
        r["code"]: r
        for r in db.execute(text('SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("ABBCDE", \'\')) AS abb FROM iszdta."BIKCDE" WHERE "CIDCDE" = \'TR\'')).mappings().all()
    }

    items = []
    net_alloc = 0.0
    for idx, it in enumerate(raw_items, 1):
        rc_type = str(it.get("receipt_type") or VOUCHER_TYPES[voucher_type]["rectp"]).strip()[:3]
        it_amt = round(float(it.get("amount") or 0), 2)
        if it_amt <= 0:
            raise HTTPException(status_code=400, detail=f"รายการที่ {idx}: จำนวนเงินต้องมากกว่า 0")
        tr_info = tr_map.get(rc_type, {})
        is_cpn = tr_info.get("abb") == "CPN" or bool(it.get("is_coupon"))
        net_alloc += (-it_amt if is_cpn else it_amt)
        items.append({
            "seq": idx,
            "dept_code": str(it.get("dept_code") or payload.get("department_code") or "01").strip()[:2],
            "receipt_type": rc_type,
            "cps_flag": "CPN" if is_cpn else "",
            "amount": it_amt,
            "ref_year": int(it.get("ref_year") or 0),
            "ref_doc_code": str(it.get("ref_doc_code") or "").strip()[:3],
            "ref_doc_no": int(it.get("ref_doc_no") or 0),
            "ref_seq": int(it.get("ref_seq") or 0),
        })

    if round(net_alloc, 2) != round(amount, 2):
        raise HTTPException(
            status_code=400,
            detail=f"ยอดรวมรายการรับ ({net_alloc:,.2f} บาท) ไม่ตรงกับยอดรับเงิน ({amount:,.2f} บาท)",
        )

    customer_name = str(payload.get("customer_name") or "").strip()
    book_ref_no = str(payload.get("book_ref_no") or "").strip()[:15]
    narration = str(payload.get("narration") or "").strip()[:50]
    if not narration:
        # AS/400 CRM220.src L1791-1841: REF# + TXT(RTYP#) + VDNM1$
        parts = [p for p in [book_ref_no, VOUCHER_TYPES[voucher_type]["txt"], customer_name] if p]
        narration = " ".join(parts).strip()[:50]

    return {
        "company_code": cmp_code,
        "branch_code": brn_code,
        "doc_year": int(str(doc_date).zfill(6)[:2]),
        "doc_month": int(str(doc_date).zfill(6)[2:4]),
        "doc_date": doc_date,
        "customer_code": customer_code,
        "customer_name": customer_name,
        "voucher_type": voucher_type,
        "rectp": VOUCHER_TYPES[voucher_type]["rectp"],
        "payment_type": payment_type,
        "cheque_in_type": cheque_in_type,
        "bank_code": bank_code,
        "cheque_no": cheque_no,
        "due_date": due_date,
        "ref_no": ref_no,
        "amount": amount,
        "narration": narration,
        "items": items,
    }


def _split_acc(acc_str: str) -> tuple[str, str, str, str]:
    digits = "".join(ch for ch in str(acc_str or "") if ch.isdigit())
    digits = digits.zfill(6)
    return digits[0], digits[1], digits[2:4], digits[4:6]


def _insert_voucher_rows(db: Session, doc_no: int, prep: Dict[str, Any], gl_entries: Optional[List[Dict[str, Any]]] = None) -> None:
    first_it = prep["items"][0]
    db.execute(
        text("""
            INSERT INTO iszdta."BIKRT4" (
                "STSRT4", "YARRT4", "CMPRT4", "BRNRT4", "CNORT4",
                "RDCRT4", "RDNRT4", "RSQRT4", "RDTRT4", "DEPRT4",
                "PTPRT4", "IDTRT4", "DCDRT4", "DNORT4", "SEQRT4",
                "CYTRT4", "CYRRT4", "TYPRT4", "ATPRT4", "CATRT4", "AMTRT4",
                "CPSRT4", "DDTRT4", "PINRT4", "BAKRT4", "NOTRT4",
                "NTYRT4", "TGLRT4", "RGCRT4", "RGDRT4", "RGSRT4",
                "TCFRT4", "PTYRT4", "REFRT4", "NARRT4"
            ) VALUES (
                'A', :yar, :cmp, :brn, :cno,
                :rdc, :rdn, :rsq, :rdt, :dep,
                'P', :idt, '176', :dno, 1,
                'BHT', 1, :typ, 'C', :amt, :amt,
                '', :ddt, :pin, :bak, :not_no,
                :nty, 'N', '421', :dno, 1,
                'N', :pty, :ref, :nar
            )
        """),
        {
            "yar": prep["doc_year"], "cmp": prep["company_code"], "brn": prep["branch_code"],
            "cno": prep["customer_code"], "rdc": first_it["ref_doc_code"], "rdn": first_it["ref_doc_no"],
            "rsq": first_it["ref_seq"], "rdt": first_it["ref_year"], "dep": first_it["dept_code"],
            "idt": prep["doc_date"], "dno": doc_no, "typ": prep["rectp"], "amt": prep["amount"],
            "ddt": prep["due_date"], "pin": prep["cheque_in_type"], "bak": prep["bank_code"],
            "not_no": prep["cheque_no"], "nty": prep["payment_type"], "pty": prep["voucher_type"],
            "ref": prep["ref_no"], "nar": prep["narration"],
        },
    )

    for it in prep["items"]:
        is_linked = it["ref_doc_no"] > 0 and it["ref_doc_code"] != ""
        ptp = "C" if is_linked else "A"
        db.execute(
            text("""
                INSERT INTO iszdta."BIKRT4" (
                    "STSRT4", "YARRT4", "CMPRT4", "BRNRT4", "CNORT4",
                    "RDCRT4", "RDNRT4", "RSQRT4", "RDTRT4", "DEPRT4",
                    "PTPRT4", "IDTRT4", "DCDRT4", "DNORT4", "SEQRT4",
                    "CYTRT4", "CYRRT4", "TYPRT4", "ATPRT4", "CATRT4", "AMTRT4",
                    "CPSRT4", "DDTRT4", "PINRT4", "BAKRT4", "NOTRT4",
                    "NTYRT4", "TGLRT4", "RGCRT4", "RGDRT4", "RGSRT4",
                    "TCFRT4", "PTYRT4", "REFRT4", "NARRT4"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :cno,
                    :rdc, :rdn, :rsq, :rdt, :dep,
                    :ptp, :idt, '171', :dno, :seq,
                    'BHT', 1, :typ, 'C', :amt, :amt,
                    :cps, :ddt, :pin, :bak, :not_no,
                    :nty, 'N', '421', :dno, 1,
                    'N', :pty, :ref, :nar
                )
            """),
            {
                "yar": prep["doc_year"], "cmp": prep["company_code"], "brn": prep["branch_code"],
                "cno": prep["customer_code"], "rdc": it["ref_doc_code"], "rdn": it["ref_doc_no"],
                "rsq": it["ref_seq"], "rdt": it["ref_year"], "dep": it["dept_code"],
                "ptp": ptp, "idt": prep["doc_date"], "dno": doc_no, "seq": it["seq"],
                "typ": it["receipt_type"], "amt": it["amount"], "cps": it["cps_flag"],
                "ddt": prep["due_date"], "pin": prep["cheque_in_type"], "bak": prep["bank_code"],
                "not_no": prep["cheque_no"], "nty": prep["payment_type"], "pty": prep["voucher_type"],
                "ref": prep["ref_no"], "nar": prep["narration"],
            },
        )

        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM5" (
                    "STSAM5", "YARAM5", "CNOAM5", "CMPAM5", "RDTAM5", "RDCAM5", "RDNAM5", "RSQAM5",
                    "BRNAM5", "DEPAM5", "PRTAM5", "IDTAM5", "DCDAM5", "DNOAM5", "SEQAM5",
                    "ATPAM5", "ACYAM5", "AMTAM5", "TYPAM5", "CDTAM5", "PAYAM5", "BNKAM5",
                    "NTEAM5", "NTPAM5", "DDTAM5", "ABBAM5"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :rdt, :rdc, :rdn, :rsq,
                    :brn, :dep, 'Y', :idt, '171', :dno, :seq,
                    'C', :amt, :amt, :typ, :ddt, :pin, :bak,
                    :not_no, :nty, 0, ''
                )
            """),
            {
                "yar": prep["doc_year"], "cno": prep["customer_code"], "cmp": prep["company_code"],
                "rdt": it["ref_year"], "rdc": it["ref_doc_code"],
                "rdn": str(it["ref_doc_no"]).zfill(6) if it["ref_doc_no"] else "",
                "rsq": it["ref_seq"], "brn": prep["branch_code"], "dep": it["dept_code"],
                "idt": prep["doc_date"], "dno": doc_no, "seq": it["seq"],
                "amt": it["amount"], "typ": it["receipt_type"], "ddt": prep["due_date"],
                "pin": prep["cheque_in_type"], "bak": prep["bank_code"],
                "not_no": prep["cheque_no"], "nty": prep["payment_type"],
            },
        )

        if is_linked and it["cps_flag"] != "CPN" and it["receipt_type"] != "97":
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM4"
                    SET "BALAM4" = GREATEST(COALESCE("BALAM4", 0) - :amt, 0),
                        "BCYAM4" = GREATEST(COALESCE("BCYAM4", 0) - :amt, 0),
                        "PRCAM4" = CASE WHEN COALESCE("BALAM4", 0) - :amt <= 0 THEN 'P' ELSE 'U' END
                    WHERE "YARAM4" = :ryar AND TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
                      AND TRIM("DCDAM4") = :rdc AND "DNOAM4" = :rdn AND "SEQAM4" = :rsq
                      AND COALESCE(TRIM("STSAM4"), 'A') IN ('A', '')
                """),
                {
                    "amt": it["amount"], "ryar": it["ref_year"], "cmp": prep["company_code"],
                    "brn": prep["branch_code"], "rdc": it["ref_doc_code"],
                    "rdn": it["ref_doc_no"], "rsq": it["ref_seq"],
                },
            )

    if prep["payment_type"] in ("2", "3"):
        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM5" (
                    "STSAM5", "YARAM5", "CNOAM5", "CMPAM5", "RDTAM5", "RDCAM5", "RDNAM5", "RSQAM5",
                    "BRNAM5", "DEPAM5", "PRTAM5", "IDTAM5", "DCDAM5", "DNOAM5", "SEQAM5",
                    "ATPAM5", "ACYAM5", "AMTAM5", "TYPAM5", "CDTAM5", "PAYAM5", "BNKAM5",
                    "NTEAM5", "NTPAM5", "DDTAM5", "ABBAM5"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :rdt, :rdc, :rdn, :rsq,
                    :brn, :dep, 'Y', :idt, '175', :dno, 1,
                    'C', :amt, :amt, :typ, :ddt, :pin, :bak,
                    :not_no, :nty, 0, ''
                )
            """),
            {
                "yar": prep["doc_year"], "cno": prep["customer_code"], "cmp": prep["company_code"],
                "rdt": first_it["ref_year"], "rdc": first_it["ref_doc_code"],
                "rdn": str(first_it["ref_doc_no"]).zfill(6) if first_it["ref_doc_no"] else "",
                "rsq": first_it["ref_seq"], "brn": prep["branch_code"], "dep": first_it["dept_code"],
                "idt": prep["doc_date"], "dno": doc_no, "amt": prep["amount"],
                "typ": prep["rectp"], "ddt": prep["due_date"], "pin": prep["cheque_in_type"],
                "bak": prep["bank_code"], "not_no": prep["cheque_no"], "nty": prep["payment_type"],
            },
        )


def _require_bikcde_gl_acc(db: Session, cid: str, code: str, label: str) -> str:
    row = db.execute(
        text('SELECT "VA1CDE" AS acc FROM iszdta."BIKCDE" WHERE "CIDCDE" = :cid AND TRIM("CNOCDE") = :code LIMIT 1'),
        {"cid": cid, "code": code.strip()},
    ).mappings().first()
    acc_val = int(row["acc"]) if (row and row["acc"] is not None) else 0
    if acc_val <= 0:
        raise HTTPException(
            status_code=400,
            detail=f"ไม่พบการตั้งค่าผังบัญชีสำหรับ{label} ({code.strip()})",
        )
    return str(acc_val).zfill(6)


def _write_gl_rows(
    db: Session,
    doc_no: int,
    prep: Dict[str, Any],
    gl_entries: Optional[List[Dict[str, Any]]] = None,
    user_id: str = "WEBSYS",
) -> None:
    usr = (user_id or "WEBSYS").strip()[:10]
    now = datetime.datetime.now()
    cur_time = int(now.strftime("%H%M%S"))
    if not gl_entries:
        dr_acc = _require_bikcde_gl_acc(db, "BK", prep["bank_code"], "บัญชีธนาคาร/เงินสด")
        cr_acc = _require_bikcde_gl_acc(db, "TR", prep["rectp"], "ประเภทรายการรับเงิน")

        gl_entries = [
            {"prefix": "0000", "account_code": dr_acc, "debit_amount": prep["amount"], "credit_amount": 0.0, "narration": prep["narration"]},
            {"prefix": f"00{prep['items'][0]['dept_code']}", "account_code": cr_acc, "debit_amount": 0.0, "credit_amount": prep["amount"], "narration": prep["narration"]},
        ]

    seq = 1
    for g in gl_entries:
        if (str(g.get("status") or "A").strip().upper()) == "I":
            continue
        dbt = round(float(g.get("debit_amount") or 0), 2)
        crt = round(float(g.get("credit_amount") or 0), 2)
        if dbt <= 0 and crt <= 0:
            continue
        drcr = "D" if dbt > 0 else "C"
        amt = dbt if dbt > 0 else crt
        agp, asg, atp, arn = _split_acc(g.get("account_code") or "")
        pfx = str(g.get("prefix") or "0000").strip()[:6]
        nar = str(g.get("narration") or prep["narration"])[:50]
        line_chq = str(g.get("cheque_no") or prep["cheque_no"] or "").strip()[:10]

        for tbl, col_pfx in [("GSKGT1", "GT1"), ("GSKGMM", "GMM")]:
            db.execute(
                text(f"""
                    INSERT INTO iszdta."{tbl}" (
                        "STS{col_pfx}", "YAR{col_pfx}", "CMP{col_pfx}", "BRN{col_pfx}", "PRD{col_pfx}",
                        "DCD{col_pfx}", "DNO{col_pfx}", "SEQ{col_pfx}", "DDT{col_pfx}", "NAR{col_pfx}",
                        "RVC{col_pfx}", "RCD{col_pfx}", "RNO{col_pfx}", "RSQ{col_pfx}", "RDT{col_pfx}",
                        "PFX{col_pfx}", "AGP{col_pfx}", "ASG{col_pfx}", "ATP{col_pfx}", "ARN{col_pfx}",
                        "DCR{col_pfx}", "AMT{col_pfx}", "CHQ{col_pfx}",
                        "BAT{col_pfx}", "BNO{col_pfx}", "LNK{col_pfx}",
                        "USR{col_pfx}", "UDT{col_pfx}", "TIM{col_pfx}"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :prd,
                        '421', :dno, :seq, :ddt, :nar,
                        :rvc, '176', :rno, 1, :rdt,
                        :pfx, :agp, :asg, :atp, :arn,
                        :drcr, :amt, :chq,
                        0, 0, 'N', :usr, :udt, :tim
                    )
                """),
                {
                    "yar": prep["doc_year"], "cmp": prep["company_code"], "brn": prep["branch_code"],
                    "prd": prep["doc_month"], "dno": doc_no, "seq": seq,
                    "ddt": prep["doc_date"], "nar": nar, "rvc": prep["customer_code"],
                    "rno": str(doc_no).zfill(6), "rdt": prep["doc_date"],
                    "pfx": pfx, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                    "drcr": drcr, "amt": amt, "chq": line_chq,
                    "usr": usr, "udt": prep["doc_date"], "tim": cur_time,
                },
            )
        seq += 1


def _reverse_bikam4_for_doc(db: Session, doc_year: int, company_code: str, branch_code: str, doc_no: int) -> None:
    rows = db.execute(
        text("""
            SELECT "RDTRT4", TRIM("RDCRT4") AS rdc, "RDNRT4", "RSQRT4",
                   TRIM(COALESCE("TYPRT4", '')) AS typ, TRIM(COALESCE("CPSRT4", '')) AS cps,
                   COALESCE("AMTRT4", 0) AS amt
            FROM iszdta."BIKRT4"
            WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
              AND "DCDRT4" = '171' AND "DNORT4" = :dno
              AND COALESCE(TRIM("STSRT4"), 'A') IN ('A', '')
        """),
        {"yar": doc_year, "cmp": company_code, "brn": branch_code, "dno": doc_no},
    ).mappings().all()

    for r in rows:
        if r["RDNRT4"] and r["rdc"] and r["cps"] != "CPN" and r["typ"] != "97":
            db.execute(
                text("""
                    UPDATE iszdta."BIKAM4"
                    SET "BALAM4" = COALESCE("BALAM4", 0) + :amt,
                        "BCYAM4" = COALESCE("BCYAM4", 0) + :amt,
                        "PRCAM4" = 'U'
                    WHERE "YARAM4" = :ryar AND TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
                      AND TRIM("DCDAM4") = :rdc AND "DNOAM4" = :rdn AND "SEQAM4" = :rsq
                      AND COALESCE(TRIM("STSAM4"), 'A') IN ('A', '')
                """),
                {
                    "amt": float(r["amt"]), "ryar": int(r["RDTRT4"] or 0), "cmp": company_code,
                    "brn": branch_code, "rdc": r["rdc"],
                    "rdn": int(r["RDNRT4"]), "rsq": int(r["RSQRT4"] or 0),
                },
            )


def create_deposit(db: Session, payload: Dict[str, Any], user_id: str = "WEBSYS") -> Dict[str, Any]:
    prep = _validate_and_prepare(db, payload)
    doc_no = get_next_biknb1_421(db, prep["company_code"], prep["branch_code"], prep["doc_date"])
    _insert_voucher_rows(db, doc_no, prep, payload.get("gl_entries"))
    _write_gl_rows(db, doc_no, prep, payload.get("gl_entries"), user_id=user_id)
    from app.api.car_sales.crm220c_tax_service import sync_deposit_tax_wht_and_spool
    sync_deposit_tax_wht_and_spool(db, payload, prep, doc_no, parse_date_to_as400, user_id=user_id)
    db.commit()
    return {
        "success": True,
        "doc_no": doc_no,
        "doc_year": prep["doc_year"],
        "company_code": prep["company_code"],
        "branch_code": prep["branch_code"],
        "amount": prep["amount"],
        "message": f"บันทึกใบรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว",
    }


def update_deposit(db: Session, doc_no: int, payload: Dict[str, Any], user_id: str = "WEBSYS") -> Dict[str, Any]:
    detail = get_deposit_detail(
        db, doc_no,
        company_code=payload.get("company_code"),
        branch_code=payload.get("branch_code"),
        doc_year=payload.get("doc_year"),
    )
    if not detail["is_editable"]:
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกยกเลิกหรืออนุมัติขายแล้ว ไม่สามารถแก้ไขได้")

    yar = detail["doc_year"]
    cmp_code = detail["company_code"]
    brn_code = detail["branch_code"]
    prep = _validate_and_prepare(
        db, payload, exclude_doc_no=doc_no, exclude_year=yar, exclude_branch=brn_code,
    )

    _reverse_bikam4_for_doc(db, yar, cmp_code, brn_code, doc_no)

    for tbl, dcd_col, dno_col, yar_col, cmp_col, brn_col in [
        ("BIKRT4", "DCDRT4", "DNORT4", "YARRT4", "CMPRT4", "BRNRT4"),
        ("BIKAM5", "DCDAM5", "DNOAM5", "YARAM5", "CMPAM5", "BRNAM5"),
        ("GSKGT1", "DCDGT1", "DNOGT1", "YARGT1", "CMPGT1", "BRNGT1"),
        ("GSKGMM", "DCDGMM", "DNOGMM", "YARGMM", "CMPGMM", "BRNGMM"),
    ]:
        dcd_cond = f'"{dcd_col}" IN (\'176\', \'171\')' if tbl == "BIKRT4" else (f'"{dcd_col}" IN (\'171\', \'175\')' if tbl == "BIKAM5" else f'"{dcd_col}" = \'421\'')
        db.execute(
            text(f'DELETE FROM iszdta."{tbl}" WHERE "{yar_col}" = :yar AND TRIM("{cmp_col}") = :cmp AND TRIM("{brn_col}") = :brn AND "{dno_col}" = :dno AND {dcd_cond}'),
            {"yar": yar, "cmp": cmp_code, "brn": brn_code, "dno": doc_no},
        )

    prep["doc_year"] = yar
    prep["company_code"] = cmp_code
    prep["branch_code"] = brn_code
    _insert_voucher_rows(db, doc_no, prep, payload.get("gl_entries"))
    _write_gl_rows(db, doc_no, prep, payload.get("gl_entries"), user_id=user_id)
    from app.api.car_sales.crm220c_tax_service import sync_deposit_tax_wht_and_spool
    sync_deposit_tax_wht_and_spool(db, payload, prep, doc_no, parse_date_to_as400, user_id=user_id)
    db.commit()
    return {
        "success": True,
        "doc_no": doc_no,
        "amount": prep["amount"],
        "message": f"แก้ไขใบรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว",
    }


def _write_retam5_credits(
    db: Session,
    rt4_rows: List[Dict[str, Any]],
    cmp_code: str,
    brn_code: str,
    cur_yar: int,
    cur_yymmdd: int,
) -> tuple[float, List[int]]:
    """AS/400 RETAM5: allocate BIKNB1 '901' and insert negative DCDAM5='172' rows."""
    tot_rt4 = 0.0
    credit_nos: List[int] = []
    for r in rt4_rows:
        wco_no = _get_next_biknb1_doc(db, cmp_code, brn_code, "901", cur_yymmdd)
        credit_nos.append(wco_no)
        amt = round(float(r["amt"] or 0), 2)
        tot_rt4 += (-amt if r["cps"] == "CPN" else amt)
        max_seq_row = db.execute(
            text("""
                SELECT COALESCE(MAX("SEQAM5"), 0) AS mx FROM iszdta."BIKAM5"
                WHERE "YARAM5" = :yar AND TRIM("CMPAM5") = :cmp AND TRIM("BRNAM5") = :brn
                  AND TRIM("DCDAM5") = '172' AND "DNOAM5" = :dno
            """),
            {"yar": cur_yar, "cmp": cmp_code, "brn": brn_code, "dno": wco_no},
        ).mappings().first()
        kk = int(max_seq_row["mx"] or 0) + 1
        db.execute(
            text("""
                INSERT INTO iszdta."BIKAM5" (
                    "STSAM5", "YARAM5", "CNOAM5", "CMPAM5", "RDTAM5", "RDCAM5", "RDNAM5", "RSQAM5",
                    "BRNAM5", "DEPAM5", "PRTAM5", "IDTAM5", "DCDAM5", "DNOAM5", "SEQAM5",
                    "ATPAM5", "ACYAM5", "AMTAM5", "TYPAM5", "CDTAM5", "PAYAM5", "BNKAM5",
                    "NTEAM5", "NTPAM5", "DDTAM5", "ABBAM5"
                ) VALUES (
                    'A', :yar, :cno, :cmp, :rdt, :rdc, :rdn, :rsq,
                    :brn, :dep, 'Y', :idt, '172', :dno, :seq,
                    'C', :neg_amt, :neg_amt, :typ, :cdt, :pay, :bnk,
                    :nte, :ntp, :ddt, ''
                )
            """),
            {
                "yar": cur_yar, "cno": r["cno"], "cmp": cmp_code,
                "rdt": int(r["rdt"] or 0), "rdc": r["rdc"],
                "rdn": str(int(r["rdn"])).zfill(6) if r["rdn"] else "",
                "rsq": int(r["rsq"] or 0), "brn": brn_code, "dep": r["dep"] or "01",
                "idt": cur_yymmdd, "dno": wco_no, "seq": kk,
                "neg_amt": -amt, "typ": r["typ"], "cdt": cur_yymmdd,
                "pay": r["pin"], "bnk": r["bak"], "nte": r["not_no"],
                "ntp": r["nty"], "ddt": cur_yymmdd,
            },
        )
    return round(abs(tot_rt4), 2), credit_nos


def _write_rtncan_gl(
    db: Session,
    detail: Dict[str, Any],
    rt4_rows: List[Dict[str, Any]],
    tot_rt4: float,
    wcx_no: int,
    cur_yar: int,
    cur_mon: int,
    cur_yymmdd: int,
    cur_time: int,
    user_id: str,
) -> int:
    """AS/400 RTNCAN/WR#GT1/WR@GT1: write balanced DCD='902' reversing rows into GSKGT1 & GSKGMM."""
    cmp_code = detail["company_code"]
    brn_code = detail["branch_code"]
    doc_no = detail["doc_no"]
    vtype = detail["voucher_type"]
    dep_code = (rt4_rows[0]["dep"] if rt4_rows else detail.get("department_code") or "01").strip()
    pfx = f"{brn_code}{dep_code}"[:4]
    nar = f"ยกเลิก {str(detail['doc_date']).zfill(6)[:2]}/{doc_no:06d} {detail.get('customer_name', '')}"[:50]
    rev_lines: List[tuple[str, str, str, float, str]] = []

    if vtype in ("1", "6", "7", "8", "9", "A") and tot_rt4 > 0:
        if vtype == "1":
            base_acc = "581000"
        else:
            tr_code = (rt4_rows[0]["typ"] if rt4_rows else VOUCHER_TYPES[vtype]["rectp"]).strip()
            base_acc = _require_bikcde_gl_acc(db, "TR", tr_code, "ประเภทรายการรับเงิน")
        base_amt = round(tot_rt4 / 1.07, 2)
        vat_amt = round(tot_rt4 - base_amt, 2)
        chq = detail.get("cheque_no") or ""
        rev_lines.append((pfx, base_acc, "D", base_amt, chq))
        if vat_amt > 0:
            rev_lines.append((pfx, "542000", "D", vat_amt, chq))
        rev_lines.append((pfx, "535600", "C", tot_rt4, chq))
    else:
        orig_rows = db.execute(
            text("""
                SELECT TRIM(COALESCE("PFXGT1", '0000')) AS pfx,
                       TRIM(COALESCE("AGPGT1", '')) || TRIM(COALESCE("ASGGT1", '')) || TRIM(COALESCE("ATPGT1", '')) || TRIM(COALESCE("ARNGT1", '')) AS acc,
                       TRIM(COALESCE("DCRGT1", 'D')) AS drcr,
                       COALESCE("AMTGT1", 0) AS amt,
                       TRIM(COALESCE("CHQGT1", '')) AS chq
                FROM iszdta."GSKGT1"
                WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
                  AND "DCDGT1" = '421' AND "DNOGT1" = :dno
                  AND COALESCE(TRIM("STSGT1"), 'A') IN ('A', '')
                ORDER BY "SEQGT1" ASC
            """),
            {"yar": detail["doc_year"], "cmp": cmp_code, "brn": brn_code, "dno": doc_no},
        ).mappings().all()
        for g in orig_rows:
            amt = round(float(g["amt"] or 0), 2)
            if amt > 0:
                swapped = "C" if g["drcr"] == "D" else "D"
                rev_lines.append((g["pfx"], g["acc"], swapped, amt, g["chq"]))

    seq = 1
    for l_pfx, l_acc, l_drcr, l_amt, l_chq in rev_lines:
        agp, asg, atp, arn = _split_acc(l_acc)
        for tbl, col_pfx in [("GSKGT1", "GT1"), ("GSKGMM", "GMM")]:
            db.execute(
                text(f"""
                    INSERT INTO iszdta."{tbl}" (
                        "STS{col_pfx}", "YAR{col_pfx}", "CMP{col_pfx}", "BRN{col_pfx}", "PRD{col_pfx}",
                        "DCD{col_pfx}", "DNO{col_pfx}", "SEQ{col_pfx}", "DDT{col_pfx}", "NAR{col_pfx}",
                        "RVC{col_pfx}", "RCD{col_pfx}", "RNO{col_pfx}", "RSQ{col_pfx}", "RDT{col_pfx}",
                        "PFX{col_pfx}", "AGP{col_pfx}", "ASG{col_pfx}", "ATP{col_pfx}", "ARN{col_pfx}",
                        "DCR{col_pfx}", "AMT{col_pfx}", "CHQ{col_pfx}",
                        "BAT{col_pfx}", "BNO{col_pfx}", "LNK{col_pfx}",
                        "USR{col_pfx}", "UDT{col_pfx}", "TIM{col_pfx}"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :prd,
                        '902', :dno, :seq, :ddt, :nar,
                        :rvc, '171', :rno, 1, :rdt,
                        :pfx, :agp, :asg, :atp, :arn,
                        :drcr, :amt, :chq,
                        0, 0, 'N', :usr, :udt, :tim
                    )
                """),
                {
                    "yar": cur_yar, "cmp": cmp_code, "brn": brn_code, "prd": cur_mon,
                    "dno": wcx_no, "seq": seq, "ddt": cur_yymmdd, "nar": nar,
                    "rvc": detail["customer_code"], "rno": str(doc_no).zfill(6),
                    "rdt": detail["doc_date"], "pfx": l_pfx,
                    "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                    "drcr": l_drcr, "amt": l_amt, "chq": l_chq,
                    "usr": user_id, "udt": cur_yymmdd, "tim": cur_time,
                },
            )
        seq += 1
    return len(rev_lines)


def cancel_deposit(
    db: Session,
    doc_no: int,
    company_code: Optional[str] = None,
    branch_code: Optional[str] = None,
    doc_year: Optional[int] = None,
    user_id: str = "WEBSYS",
) -> Dict[str, Any]:
    detail = get_deposit_detail(db, doc_no, company_code=company_code, branch_code=branch_code, doc_year=doc_year)
    if not detail["is_cancellable"]:
        raise HTTPException(status_code=400, detail="เอกสารนี้ถูกยกเลิกหรืออนุมัติขายแล้ว ไม่สามารถยกเลิกได้")

    usr = (user_id or "WEBSYS").strip()[:10]
    yar = detail["doc_year"]
    cmp_code = detail["company_code"]
    brn_code = detail["branch_code"]
    vtype = detail["voucher_type"]
    now = datetime.datetime.now()
    cur_yymmdd = int(now.strftime("%y%m%d"))
    cur_yar = int(now.strftime("%y"))
    cur_mon = now.month
    cur_time = int(now.strftime("%H%M%S"))

    rt4_rows = db.execute(
        text("""
            SELECT TRIM(COALESCE("CNORT4", '')) AS cno, "RDTRT4" AS rdt,
                   TRIM(COALESCE("RDCRT4", '')) AS rdc, "RDNRT4" AS rdn, "RSQRT4" AS rsq,
                   TRIM(COALESCE("DEPRT4", '01')) AS dep, TRIM(COALESCE("TYPRT4", '')) AS typ,
                   TRIM(COALESCE("CPSRT4", '')) AS cps, COALESCE("AMTRT4", 0) AS amt,
                   TRIM(COALESCE("PINRT4", '')) AS pin, TRIM(COALESCE("BAKRT4", '')) AS bak,
                   TRIM(COALESCE("NOTRT4", '')) AS not_no, TRIM(COALESCE("NTYRT4", '')) AS nty
            FROM iszdta."BIKRT4"
            WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
              AND "DCDRT4" = '171' AND "DNORT4" = :dno
              AND COALESCE(TRIM("STSRT4"), 'A') IN ('A', '')
            ORDER BY "SEQRT4" ASC
        """),
        {"yar": yar, "cmp": cmp_code, "brn": brn_code, "dno": doc_no},
    ).mappings().all()

    _reverse_bikam4_for_doc(db, yar, cmp_code, brn_code, doc_no)

    tot_rt4, credit_nos = _write_retam5_credits(db, rt4_rows, cmp_code, brn_code, cur_yar, cur_yymmdd)
    wcx_no = _get_next_biknb1_doc(db, cmp_code, brn_code, "902", cur_yymmdd)
    rev_count = _write_rtncan_gl(
        db, detail, rt4_rows, tot_rt4, wcx_no, cur_yar, cur_mon, cur_yymmdd, cur_time, usr,
    )

    params = {"yar": yar, "cmp": cmp_code, "brn": brn_code, "dno": doc_no}
    if vtype in ("1", "6", "7", "8", "9", "A"):
        db.execute(
            text('UPDATE iszdta."BIKRT4" SET "STSRT4" = \'I\', "TCFRT4" = \'Y\', "DDTRT4" = :ddt, "CTPRT4" = \'AA\', "RADRT4" = :rad WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn AND "DNORT4" = :dno AND "DCDRT4" = \'171\''),
            {**params, "ddt": cur_yymmdd, "rad": str(wcx_no)[:8]},
        )
        db.execute(
            text('UPDATE iszdta."BIKRT4" SET "STSRT4" = \'I\', "CTPRT4" = \'AA\', "RADRT4" = :rad WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn AND "DNORT4" = :dno AND "DCDRT4" = \'176\''),
            {**params, "rad": str(wcx_no)[:8]},
        )
        db.execute(
            text('UPDATE iszdta."BIKRT4" SET "STSRT4" = \'I\' WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn AND "DNORT4" = :dno AND "DCDRT4" = \'179\''),
            params,
        )
    else:
        db.execute(
            text('UPDATE iszdta."BIKRT4" SET "STSRT4" = \'I\', "TCFRT4" = \'Y\', "DDTRT4" = :ddt WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn AND "DNORT4" = :dno AND "DCDRT4" = \'171\''),
            {**params, "ddt": cur_yymmdd},
        )
        db.execute(
            text('UPDATE iszdta."BIKRT4" SET "STSRT4" = \'I\' WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn AND "DNORT4" = :dno AND "DCDRT4" IN (\'176\', \'179\')'),
            params,
        )

    db.execute(text('UPDATE iszdta."BIKAM5" SET "STSAM5" = \'I\' WHERE "YARAM5" = :yar AND TRIM("CMPAM5") = :cmp AND TRIM("BRNAM5") = :brn AND "DNOAM5" = :dno AND "DCDAM5" IN (\'171\', \'175\')'), params)
    db.execute(text('UPDATE iszdta."BIKAM1" SET "STSAM1" = \'I\' WHERE "YARAM1" = :yar AND TRIM("CMPAM1") = :cmp AND TRIM("BRNAM1") = :brn AND TRIM("DNOAM1") IN (:dno_str, :dno_pad) AND "DCDAM1" = \'175\''), {**params, "dno_str": str(doc_no), "dno_pad": str(doc_no).zfill(6)})
    if rev_count == 0:
        db.execute(text('UPDATE iszdta."GSKGT1" SET "STSGT1" = \'I\' WHERE "YARGT1" = :yar AND TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn AND "DNOGT1" = :dno AND "DCDGT1" = \'421\''), params)
        db.execute(text('UPDATE iszdta."GSKGMM" SET "STSGMM" = \'I\' WHERE "YARGMM" = :yar AND TRIM("CMPGMM") = :cmp AND TRIM("BRNGMM") = :brn AND "DNOGMM" = :dno AND "DCDGMM" = \'421\''), params)
    from app.api.car_sales.crm220c_tax_service import void_deposit_tax_wht_and_spool
    void_deposit_tax_wht_and_spool(db, yar, cmp_code, brn_code, doc_no)
    db.commit()
    return {
        "success": True,
        "doc_no": doc_no,
        "reversal_doc_no": wcx_no,
        "credit_doc_nos": credit_nos,
        "message": f"ยกเลิกใบรับเงินเลขที่ {doc_no} เรียบร้อยแล้ว (เอกสารกลับรายการ 902/{wcx_no})",
    }
