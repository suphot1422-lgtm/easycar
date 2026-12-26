"""
PMM120 Service — รับเงินค่าต่อประกันปีถัดไป / ใบรับเงินแทน (BIKRT4 + BIKAM4 + BIKAM5 + BIKPMT + BIKYM1 + GSKGT1 + BIKNB1)
Blueprint: AS/400 ISZLIB/PMTSRC (PMM120 / PMM120C / PMM120S)
"""
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from .pmm110_service import _cur_yymmdd_hhmmss, _fmt_yymmdd_to_ddmmyy, _next_biknb1_number, _parse_ddmmyy_to_yymmdd


def get_pmm120_lookups(db: Session) -> Dict[str, Any]:
    companies = db.execute(
        text('''
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1' AND TRIM("CIDCDE") = 'CM'
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY 1
        ''')
    ).mappings().fetchall()
    branches = db.execute(
        text('''
            SELECT TRIM("CNOCDE") AS full_code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1' AND TRIM("CIDCDE") = 'BN'
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY 1
        ''')
    ).mappings().fetchall()
    banks = db.execute(
        text('''
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name,
                   TRIM(COALESCE("AC1CDE", '')) AS gl_acc
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1' AND TRIM("CIDCDE") = 'BK'
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY 1
        ''')
    ).mappings().fetchall()
    departments = db.execute(
        text('''
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1' AND TRIM("CIDCDE") = 'DP'
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY 1
        ''')
    ).mappings().fetchall()
    receipt_types = db.execute(
        text('''
            SELECT TRIM("CNOCDE") AS code, TRIM(COALESCE("TNMCDE", '')) AS name,
                   TRIM(COALESCE("ABBCDE", '')) AS abb, TRIM(COALESCE("AC1CDE", '')) AS gl_acc
            FROM iszdta."BIKCDE"
            WHERE TRIM(COALESCE("FMTCDE", '1')) = '1' AND TRIM("CIDCDE") = 'TR'
              AND COALESCE(TRIM("STSCDE"), 'A') <> 'I'
            ORDER BY 1
        ''')
    ).mappings().fetchall()
    return {
        "companies": [dict(r) for r in companies],
        "branches": [
            {
                "company_code": r["full_code"][:2],
                "code": r["full_code"][2:4],
                "full_code": r["full_code"],
                "name": r["name"],
            }
            for r in branches
            if len(r["full_code"]) >= 4
        ],
        "banks": [dict(r) for r in banks],
        "departments": [dict(r) for r in departments],
        "receipt_types": [dict(r) for r in receipt_types],
        "payment_types": [
            {"code": "1", "name": "เงินสด"},
            {"code": "2", "name": "เช็ค / โอน"},
            {"code": "3", "name": "เช็คต่างสาขา"},
            {"code": "4", "name": "โอนเงิน / อื่นๆ"},
        ],
    }


def list_pmm120_receipts(
    db: Session,
    company_code: str = "88",
    branch_code: str = "ALL",
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    status: str = "ALL",
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 10,
) -> Dict[str, Any]:
    conds = ['TRIM(COALESCE(r."DCDRT4", \'\')) = \'176\'']
    params: Dict[str, Any] = {}
    if company_code and company_code != "ALL":
        conds.append('TRIM(COALESCE(r."CMPRT4", \'\')) = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(COALESCE(r."BRNRT4", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if status and status != "ALL":
        conds.append('COALESCE(NULLIF(TRIM(r."STSRT4"), \'\'), \'A\') = :sts')
        params["sts"] = status.strip()
    f_ymd = _parse_ddmmyy_to_yymmdd(from_date)
    t_ymd = _parse_ddmmyy_to_yymmdd(to_date)
    if f_ymd > 0:
        conds.append('COALESCE(r."IDTRT4", 0) >= :fdt')
        params["fdt"] = f_ymd
    if t_ymd > 0:
        conds.append('COALESCE(r."IDTRT4", 0) <= :tdt')
        params["tdt"] = t_ymd
    if search and search.strip():
        conds.append('(CAST(COALESCE(r."DNORT4", 0) AS TEXT) ILIKE :q OR TRIM(COALESCE(r."CNORT4", \'\')) ILIKE :q OR TRIM(COALESCE(r."NARRT4", \'\')) ILIKE :q)')
        params["q"] = f"%{search.strip()}%"

    where_sql = " AND ".join(conds)
    tot_row = db.execute(
        text(f'SELECT COUNT(*) AS cnt, COALESCE(SUM(CASE WHEN TRIM(COALESCE(r."STSRT4", \'A\')) <> \'I\' THEN COALESCE(r."AMTRT4", 0) ELSE 0 END), 0) AS amt FROM iszdta."BIKRT4" r WHERE {where_sql}'),
        params,
    ).mappings().first()

    offset = max(0, (page - 1) * limit)
    rows = db.execute(
        text(f'''
            SELECT
                COALESCE(NULLIF(TRIM(r."STSRT4"), ''), 'A') AS status,
                COALESCE(r."YARRT4", 0) AS doc_year,
                TRIM(COALESCE(r."CMPRT4", '')) AS company_code,
                TRIM(COALESCE(r."BRNRT4", '')) AS branch_code,
                COALESCE(r."DNORT4", 0) AS doc_no,
                COALESCE(r."IDTRT4", 0) AS doc_date,
                TRIM(COALESCE(r."CNORT4", '')) AS customer_code,
                TRIM(COALESCE(r."TYPRT4", '1')) AS payment_type,
                TRIM(COALESCE(r."BAKRT4", '')) AS bank_code,
                TRIM(COALESCE(r."NOTRT4", '')) AS cheque_no,
                COALESCE(r."DDTRT4", 0) AS due_date,
                COALESCE(r."AMTRT4", 0) AS amount,
                TRIM(COALESCE(r."NARRT4", '')) AS narration,
                TRIM(COALESCE(c."TNMCM1", '')) AS cm1_name
            FROM iszdta."BIKRT4" r
            LEFT JOIN iszdta."BIKCM1" c ON TRIM(c."CNOCM1") = TRIM(r."CNORT4")
            WHERE {where_sql}
            ORDER BY r."IDTRT4" DESC, r."DNORT4" DESC
            LIMIT :lim OFFSET :off
        '''),
        {**params, "lim": limit, "off": offset},
    ).mappings().fetchall()

    items = []
    for r in rows:
        cno = r["customer_code"]
        cname = r["cm1_name"]
        if not cname and cno.startswith("1") and len(cno) >= 2 and cno[1:].isdigit():
            m = db.execute(
                text('SELECT TRIM(COALESCE("FNMMAS", \'\')) || \' \' || TRIM(COALESCE("LNMMAS", \'\')) FROM iszdta."BIKMAS" WHERE "EPNMAS" = :epn LIMIT 1'),
                {"epn": int(cno[1:])},
            ).scalar()
            cname = (m or "").strip()
        items.append({
            "status": r["status"],
            "status_name": "ยกเลิก" if r["status"] == "I" else "ปกติ",
            "doc_year": int(r["doc_year"] or 0),
            "company_code": r["company_code"],
            "branch_code": r["branch_code"],
            "doc_no": int(r["doc_no"] or 0),
            "doc_date": _fmt_yymmdd_to_ddmmyy(r["doc_date"]),
            "customer_code": cno,
            "customer_name": cname or cno,
            "payment_type": r["payment_type"],
            "bank_code": r["bank_code"],
            "cheque_no": r["cheque_no"],
            "due_date": _fmt_yymmdd_to_ddmmyy(r["due_date"]),
            "amount": float(r["amount"] or 0),
            "narration": r["narration"],
            "is_cancellable": r["status"] != "I",
        })
    return {
        "items": items,
        "total": int(tot_row["cnt"] or 0) if tot_row else 0,
        "total_amount": float(tot_row["amt"] or 0) if tot_row else 0.0,
    }


def list_pmm120_open_receivables(
    db: Session,
    customer_code: str,
    company_code: str = "88",
    branch_code: str = "00",
    search: Optional[str] = None,
) -> List[Dict[str, Any]]:
    conds = [
        'COALESCE(NULLIF(TRIM(a."STSAM4"), \'\'), \'A\') = \'A\'',
        'TRIM(a."CNOAM4") = :cno',
        'COALESCE(a."BALAM4", 0) > 0',
        'COALESCE(TRIM(a."PRCAM4"), \'U\') <> \'P\'',
    ]
    params: Dict[str, Any] = {"cno": customer_code.strip()}
    if company_code and company_code != "ALL":
        conds.append('TRIM(a."CMPAM4") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code != "ALL":
        conds.append('TRIM(a."BRNAM4") = :brn')
        params["brn"] = branch_code.strip()
    if search and search.strip():
        conds.append('(CAST(COALESCE(a."DNOAM4", 0) AS TEXT) ILIKE :q OR CAST(COALESCE(a."ORDAM4", 0) AS TEXT) ILIKE :q OR TRIM(COALESCE(a."SERAM4", \'\')) ILIKE :q)')
        params["q"] = f"%{search.strip()}%"

    rows = db.execute(
        text(f'''
            SELECT
                COALESCE(a."YARAM4", 0) AS ref_year,
                TRIM(COALESCE(a."CMPAM4", '')) AS ref_company,
                TRIM(COALESCE(a."BRNAM4", '')) AS ref_branch,
                TRIM(COALESCE(a."DCDAM4", '')) AS ref_doc_code,
                COALESCE(a."DNOAM4", 0) AS ref_doc_no,
                COALESCE(a."SEQAM4", 0) AS ref_seq,
                COALESCE(a."IDTAM4", 0) AS ref_date,
                TRIM(COALESCE(a."DEPAM4", '01')) AS dept_code,
                COALESCE(a."AMTAM4", 0) AS original_amount,
                COALESCE(a."BALAM4", 0) AS balance_amount,
                COALESCE(a."ORDAM4", 0) AS order_no,
                TRIM(COALESCE(a."SERAM4", '')) AS chassis_no,
                TRIM(COALESCE(a."NTEAM4", '')) AS ins_code,
                TRIM(COALESCE(a."ABBAM4", '')) AS abb
            FROM iszdta."BIKAM4" a
            WHERE {" AND ".join(conds)}
            ORDER BY a."IDTAM4" DESC, a."DNOAM4" DESC
            LIMIT 100
        '''),
        params,
    ).mappings().fetchall()
    return [
        {
            "ref_year": int(r["ref_year"]),
            "ref_company": r["ref_company"],
            "ref_branch": r["ref_branch"],
            "ref_doc_code": r["ref_doc_code"],
            "ref_doc_no": int(r["ref_doc_no"]),
            "ref_seq": int(r["ref_seq"]),
            "ref_date": _fmt_yymmdd_to_ddmmyy(r["ref_date"]),
            "dept_code": r["dept_code"],
            "original_amount": float(r["original_amount"]),
            "balance_amount": float(r["balance_amount"]),
            "order_no": int(r["order_no"]),
            "chassis_no": r["chassis_no"],
            "ins_code": r["ins_code"],
            "abb": r["abb"],
        }
        for r in rows
    ]


def save_pmm120_receipt(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 PMM120 PRCRTN: BIKNB1('421') -> BIKRT4(176/171) -> BIKAM4 -> BIKAM5 -> BIKPMT('3'->'4') -> BIKYM1('602')."""
    cmp_c = str(payload.get("company_code") or "88").strip()[:2]
    brn = str(payload.get("branch_code") or "00").strip()[:2]
    cno = str(payload.get("customer_code") or "").strip()[:7]
    if not cno:
        raise HTTPException(status_code=400, detail="กรุณาเลือกลูกค้า")

    doc_date_ymd = _parse_ddmmyy_to_yymmdd(payload.get("doc_date"))
    yy, mm, cur_ymd, _ = _cur_yymmdd_hhmmss()
    if doc_date_ymd <= 0:
        doc_date_ymd = cur_ymd
    period_str = str(payload.get("period") or "").strip()
    if "/" in period_str:
        parts = period_str.split("/")
        perd_mm = int(parts[0]) if parts[0].isdigit() else mm
        perd_yy = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else yy
    else:
        perd_yy, perd_mm = doc_date_ymd // 10000, (doc_date_ymd // 100) % 100

    ptp = str(payload.get("payment_type") or "1").strip()[:1]
    bkcd = str(payload.get("bank_code") or "").strip()[:3]
    chq_no = str(payload.get("cheque_no") or "").strip()[:8]
    due_ymd = _parse_ddmmyy_to_yymmdd(payload.get("due_date")) if ptp in {"2", "3"} else 0
    nar = str(payload.get("narration") or "").strip()[:60]
    pamt = float(payload.get("amount") or 0)
    if pamt <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุยอดรับเงินมากกว่า 0")
    if ptp in {"2", "3"} and not chq_no:
        raise HTTPException(status_code=400, detail="กรุณาระบุเลขที่เช็ค / อ้างอิง")

    items = payload.get("items") or []
    try:
        vno = _next_biknb1_number(db, perd_yy, perd_mm, cmp_c, brn, "421", increment=True)

        # 1. BIKRT4 Header (DCDRT4 = '176', SEQRT4 = 1)
        db.execute(
            text('''
                INSERT INTO iszdta."BIKRT4" (
                    "STSRT4", "YARRT4", "CMPRT4", "BRNRT4", "CNORT4", "DEPRT4",
                    "PTPRT4", "IDTRT4", "DCDRT4", "DNORT4", "SEQRT4",
                    "CYTRT4", "CYRRT4", "TYPRT4", "ATPRT4", "CATRT4", "AMTRT4",
                    "DDTRT4", "BAKRT4", "NOTRT4", "NARRT4"
                ) VALUES (
                    'A', :yar, :cmp, :brn, :cno, '01',
                    'P', :idt, '176', :dno, 1,
                    'BHT', 1.0000, :ptp, 'C', :amt, :amt,
                    :ddt, :bak, :not_no, :nar
                )
            '''),
            {
                "yar": perd_yy, "cmp": cmp_c, "brn": brn, "cno": cno,
                "idt": doc_date_ymd, "dno": vno, "ptp": ptp, "amt": pamt,
                "ddt": due_ymd, "bak": bkcd, "not_no": chq_no, "nar": nar,
            },
        )

        # 2. Allocation lines (BIKRT4 '171' + BIKAM4 deduction + BIKPMT '3'->'4' + BIKYM1 '602')
        for idx, it in enumerate(items, start=1):
            it_amt = float(it.get("amount") or 0)
            if it_amt <= 0:
                continue
            ref_yar = int(it.get("ref_year") or perd_yy)
            ref_dcd = str(it.get("ref_doc_code") or "123").strip()[:3]
            ref_dno = int(it.get("ref_doc_no") or 0)
            ref_seq = int(it.get("ref_seq") or 1)
            dep = str(it.get("dept_code") or "01").strip()[:2]
            rectp = str(it.get("receipt_type") or "23").strip()[:3]

            db.execute(
                text('''
                    INSERT INTO iszdta."BIKRT4" (
                        "STSRT4", "YARRT4", "CMPRT4", "BRNRT4", "CNORT4", "DEPRT4",
                        "PTPRT4", "IDTRT4", "DCDRT4", "DNORT4", "SEQRT4",
                        "CYTRT4", "CYRRT4", "TYPRT4", "ATPRT4", "CATRT4", "AMTRT4",
                        "DDTRT4", "BAKRT4", "NOTRT4", "RGCRT4", "RGDRT4", "RGSRT4", "RADRT4", "NARRT4"
                    ) VALUES (
                        'A', :yar, :cmp, :brn, :cno, :dep,
                        'C', :idt, '171', :dno, :seq,
                        'BHT', 1.0000, :ptp, 'C', :amt, :amt,
                        :ddt, :bak, :not_no, :rdc, :rdn, :rsq, :ref_yar, :nar
                    )
                '''),
                {
                    "yar": perd_yy, "cmp": cmp_c, "brn": brn, "cno": cno, "dep": dep,
                    "idt": doc_date_ymd, "dno": vno, "seq": idx, "ptp": ptp, "amt": it_amt,
                    "ddt": due_ymd, "bak": bkcd, "not_no": chq_no,
                    "rdc": ref_dcd, "rdn": ref_dno, "rsq": ref_seq, "ref_yar": ref_yar,
                    "nar": f"{rectp} {nar}".strip()[:60],
                },
            )

            if ref_dno > 0:
                am4 = db.execute(
                    text('''
                        SELECT COALESCE("BALAM4", 0) AS bal, TRIM(COALESCE("SERAM4", '')) AS ser,
                               TRIM(COALESCE("NTEAM4", '')) AS ins_code
                        FROM iszdta."BIKAM4"
                        WHERE "YARAM4" = :yar AND TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
                          AND TRIM("DCDAM4") = :dcd AND "DNOAM4" = :dno AND "SEQAM4" = :seq
                        FOR UPDATE
                    '''),
                    {"yar": ref_yar, "cmp": cmp_c, "brn": brn, "dcd": ref_dcd, "dno": ref_dno, "seq": ref_seq},
                ).mappings().first()
                if am4:
                    new_bal = max(0.0, round(float(am4["bal"]) - it_amt, 2))
                    new_prc = "P" if new_bal == 0 else "U"
                    db.execute(
                        text('''
                            UPDATE iszdta."BIKAM4"
                            SET "BALAM4" = :bal, "BCYAM4" = :bal, "PRCAM4" = :prc
                            WHERE "YARAM4" = :yar AND TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
                              AND TRIM("DCDAM4") = :dcd AND "DNOAM4" = :dno AND "SEQAM4" = :seq
                        '''),
                        {"bal": new_bal, "prc": new_prc, "yar": ref_yar, "cmp": cmp_c, "brn": brn, "dcd": ref_dcd, "dno": ref_dno, "seq": ref_seq},
                    )
                    # Update BIKPMT STSPMT / ST0PMT '3' -> '4'
                    if am4["ser"]:
                        db.execute(
                            text('''
                                UPDATE iszdta."BIKPMT"
                                SET "STSPMT" = CASE WHEN TRIM(COALESCE("STSPMT", '')) = '3' THEN '4' ELSE "STSPMT" END,
                                    "ST0PMT" = CASE WHEN TRIM(COALESCE("ST0PMT", '')) = '3' THEN '4' ELSE "ST0PMT" END
                                WHERE TRIM("CMPPMT") = '99' AND TRIM("BRNPMT") = :brn
                                  AND TRIM("CNOPMT") = :cno AND TRIM("SERPMT") = :ser
                            '''),
                            {"brn": brn, "cno": cno, "ser": am4["ser"]},
                        )

        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกใบรับเงินต่อประกันได้: {str(exc)}")

    return {"status": "success", "doc_no": vno, "message": f"บันทึกใบรับเงินต่อประกันเลขที่ {vno:06d} เรียบร้อยแล้ว"}


def cancel_pmm120_receipt(db: Session, doc_no: int, company_code: str = "88", branch_code: str = "00", doc_year: int = 26) -> Dict[str, Any]:
    """AS/400 PMM120 RTNCAN: restore BIKAM4 balance & PRCAM4='U', revert BIKPMT '4'->'3', mark BIKRT4 'I'."""
    _, _, cur_ymd, _ = _cur_yymmdd_hhmmss()
    try:
        allocs = db.execute(
            text('''
                SELECT "RGCRT4", "RGDRT4", "RGSRT4", "RADRT4", COALESCE("AMTRT4", 0) AS amt, TRIM(COALESCE("CNORT4", '')) AS cno
                FROM iszdta."BIKRT4"
                WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn
                  AND "DNORT4" = :dno AND TRIM("DCDRT4") = '171' AND COALESCE(TRIM("STSRT4"), 'A') <> 'I'
            '''),
            {"yar": doc_year, "cmp": company_code.strip(), "brn": branch_code.strip(), "dno": doc_no},
        ).mappings().fetchall()

        for a in allocs:
            rdn = int(a["RGDRT4"] or 0)
            if rdn > 0:
                ref_yar = int(a["RADRT4"] or doc_year)
                ref_dcd = str(a["RGCRT4"] or "123").strip()
                ref_seq = int(a["RGSRT4"] or 1)
                amt = float(a["amt"] or 0)
                am4 = db.execute(
                    text('''
                        UPDATE iszdta."BIKAM4"
                        SET "BALAM4" = COALESCE("BALAM4", 0) + :amt,
                            "BCYAM4" = COALESCE("BCYAM4", 0) + :amt,
                            "PRCAM4" = 'U'
                        WHERE "YARAM4" = :yar AND TRIM("CMPAM4") = :cmp AND TRIM("BRNAM4") = :brn
                          AND TRIM("DCDAM4") = :dcd AND "DNOAM4" = :dno AND "SEQAM4" = :seq
                        RETURNING TRIM(COALESCE("SERAM4", '')) AS ser
                    '''),
                    {"amt": amt, "yar": ref_yar, "cmp": company_code.strip(), "brn": branch_code.strip(), "dcd": ref_dcd, "dno": rdn, "seq": ref_seq},
                ).mappings().first()
                if am4 and am4["ser"]:
                    db.execute(
                        text('''
                            UPDATE iszdta."BIKPMT"
                            SET "STSPMT" = CASE WHEN TRIM(COALESCE("STSPMT", '')) = '4' THEN '3' ELSE "STSPMT" END,
                                "ST0PMT" = CASE WHEN TRIM(COALESCE("ST0PMT", '')) = '4' THEN '3' ELSE "ST0PMT" END
                            WHERE TRIM("CMPPMT") = '99' AND TRIM("BRNPMT") = :brn
                              AND TRIM("CNOPMT") = :cno AND TRIM("SERPMT") = :ser
                        '''),
                        {"brn": branch_code.strip(), "cno": a["cno"], "ser": am4["ser"]},
                    )

        db.execute(
            text('''
                UPDATE iszdta."BIKRT4"
                SET "STSRT4" = 'I', "TCFRT4" = 'Y', "DDTRT4" = :ddt
                WHERE "YARRT4" = :yar AND TRIM("CMPRT4") = :cmp AND TRIM("BRNRT4") = :brn AND "DNORT4" = :dno
            '''),
            {"ddt": cur_ymd, "yar": doc_year, "cmp": company_code.strip(), "brn": branch_code.strip(), "dno": doc_no},
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถยกเลิกใบรับเงินได้: {str(exc)}")

    return {"status": "success", "message": f"ยกเลิกใบรับเงินเลขที่ {doc_no:06d} และคืนยอดค้างชำระเรียบร้อยแล้ว"}
