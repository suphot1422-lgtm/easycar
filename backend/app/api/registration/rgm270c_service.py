"""
Service layer for RGM270C — Cheque Clearing (BIKYM5 -> BIKRT7 + BIKNB1 '991' + GSKGT1/GSKGMM).
"""
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.api.registration.reg_common import (
    f,
    fmt_doc,
    fmt_ymd,
    i,
    insert_gl_line,
    load_bikcde_map,
    load_customer_cache,
    load_gl_account_names,
    next_biknb1_doc_no,
    parse_dmy_to_ymd_greg,
    s,
)


def list_cleared_cheques(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    bank_code: Optional[str] = "ALL",
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Screen 1: List cleared cheques from BIKYM5 (PRTYM5 != 'Y') enriched with BIKRT7 and GL 991."""
    f_ymd = parse_dmy_to_ymd_greg(date_from)
    t_ymd = parse_dmy_to_ymd_greg(date_to)

    bk_map = load_bikcde_map(db, "BK")
    cm_map = load_bikcde_map(db, "CM")
    resolve_cust = load_customer_cache(db)

    rt7_map: Dict[Tuple[int, str, str, str, int], Dict[str, Any]] = {}
    for r in db.execute(text("""
        SELECT "YARRT7", TRIM(COALESCE("CMPRT7", '')), TRIM(COALESCE("BRNRT7", '')),
               TRIM(COALESCE("DCDRT7", '')), "DNORT7", "IDTRT7",
               TRIM(COALESCE("NOTRT7", '')), TRIM(COALESCE("TGLRT7", ''))
        FROM iszdta."BIKRT7"
    """)).fetchall():
        rt7_map[(i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]))] = {
            "idt": i(r[5]), "not": s(r[6]), "tgl": s(r[7]),
        }

    gl_map: Dict[Tuple[str, str, str, str, int], int] = {}
    gl_map_fallback: Dict[Tuple[str, str, str, str], int] = {}
    for r in db.execute(text("""
        SELECT TRIM(COALESCE("CMPGT1", '')), TRIM(COALESCE("BRNGT1", '')),
               TRIM(COALESCE("RCDGT1", '')), TRIM(COALESCE("RNOGT1", '')), "RDTGT1", "DNOGT1"
        FROM iszdta."GSKGT1"
        WHERE TRIM(COALESCE("DCDGT1", '')) = '991'
          AND TRIM(COALESCE("STSGT1", 'A')) != 'I'
    """)).fetchall():
        gl_map[(s(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]))] = i(r[5])
        gl_map_fallback[(s(r[0]), s(r[1]), s(r[2]), s(r[3]))] = i(r[5])

    conds = [
        'TRIM(COALESCE("PRTYM5", \'\')) != \'Y\'',
        'TRIM(COALESCE("STSYM5", \'A\')) != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPYM5") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNYM5") = :brn')
        params["brn"] = branch_code.strip()
    if bank_code and bank_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("BNKYM5", \'\')) = :bnk')
        params["bnk"] = bank_code.strip()
    if f_ymd:
        conds.append('"DDTYM5" >= :f_ymd')
        params["f_ymd"] = f_ymd
    if t_ymd:
        conds.append('"DDTYM5" <= :t_ymd')
        params["t_ymd"] = t_ymd

    rows = db.execute(
        text(f"""
            SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
                   TRIM(COALESCE("DCDYM5", '')), "DNOYM5", "SEQYM5",
                   "IDTYM5", "CDTYM5", "DDTYM5",
                   TRIM(COALESCE("BNKYM5", '')), TRIM(COALESCE("NTEYM5", '')),
                   TRIM(COALESCE("CNOYM5", '')), TRIM(COALESCE("SERYM5", '')),
                   COALESCE("AMTYM5", 0)
            FROM iszdta."BIKYM5"
            WHERE {" AND ".join(conds)}
            ORDER BY "DDTYM5" DESC, "YARYM5" DESC, "DNOYM5" DESC
        """),
        params,
    ).fetchall()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        yar, cmpc, brnc, dcd, dno, seq = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5])
        idt, cdt, ddt = i(r[6]), i(r[7]), i(r[8])
        bnk, nte, cno, ser, amt = s(r[9]), s(r[10]), s(r[11]), s(r[12]), f(r[13])
        rt7 = rt7_map.get((yar, cmpc, brnc, dcd, dno))
        cheque_no = nte or (rt7["not"] if rt7 else "") or fmt_doc(dno)
        cust = resolve_cust(cno, brnc, cmpc)
        bname = bk_map.get(bnk, {}).get("tnm") or bnk
        cname = cm_map.get(cmpc, {}).get("tnm") or ("บัญชีผู้บริหาร" if cmpc == "88" else "บ.ระยองอีซูซุเซลส์ จก." if cmpc == "99" else cmpc)
        gl_no = (
            gl_map.get((cmpc, brnc, dcd, fmt_doc(dno), idt))
            or gl_map.get((cmpc, brnc, dcd, str(dno), idt))
            or gl_map_fallback.get((cmpc, brnc, dcd, fmt_doc(dno)))
            or gl_map_fallback.get((cmpc, brnc, dcd, str(dno)))
        )

        item = {
            "yar": yar,
            "company_code": cmpc,
            "company_name": cname,
            "branch_code": brnc,
            "doc_code": dcd,
            "doc_no": fmt_doc(dno),
            "doc_no_num": dno,
            "seq_no": seq,
            "doc_date": fmt_ymd(idt),
            "cheque_date": fmt_ymd(cdt),
            "clear_date": fmt_ymd(ddt or (rt7["idt"] if rt7 else 0)),
            "bank_code": bnk,
            "bank_name": bname,
            "cheque_no": cheque_no,
            "customer_code": cno,
            "customer_name": cust["name"] or cno,
            "chassis_no": ser,
            "amount": amt,
            "gl_doc_no": fmt_doc(gl_no) if gl_no else "",
            "status_label": "หักบัญชีแล้ว",
        }
        if q:
            hay = " ".join(
                str(item[k]) for k in ("cheque_no", "doc_no", "customer_code", "customer_name", "chassis_no", "bank_code", "bank_name")
            ).lower()
            if q not in hay:
                continue
        items.append(item)

    return {
        "items": items,
        "total": len(items),
        "total_amount": sum(it["amount"] for it in items),
    }


def list_pending_cheques(
    db: Session,
    company_code: Optional[str] = "ALL",
    branch_code: Optional[str] = "ALL",
    bank_code: Optional[str] = "ALL",
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """Screen 2: List uncleared cheques from BIKYM5 (PRTYM5 = 'Y')."""
    bk_map = load_bikcde_map(db, "BK")
    resolve_cust = load_customer_cache(db)

    conds = [
        'TRIM(COALESCE("PRTYM5", \'\')) = \'Y\'',
        'TRIM(COALESCE("STSYM5", \'A\')) != \'I\'',
    ]
    params: Dict[str, Any] = {}
    if company_code and company_code not in ("ALL", ""):
        conds.append('TRIM("CMPYM5") = :cmp')
        params["cmp"] = company_code.strip()
    if branch_code and branch_code not in ("ALL", ""):
        conds.append('TRIM("BRNYM5") = :brn')
        params["brn"] = branch_code.strip()
    if bank_code and bank_code not in ("ALL", ""):
        conds.append('TRIM(COALESCE("BNKYM5", \'\')) = :bnk')
        params["bnk"] = bank_code.strip()

    rows = db.execute(
        text(f"""
            SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
                   TRIM(COALESCE("DCDYM5", '')), "DNOYM5", "SEQYM5",
                   "IDTYM5", "CDTYM5",
                   TRIM(COALESCE("BNKYM5", '')), TRIM(COALESCE("NTEYM5", '')),
                   TRIM(COALESCE("NTYYM5", '')), TRIM(COALESCE("CNOYM5", '')),
                   TRIM(COALESCE("SERYM5", '')), COALESCE("AMTYM5", 0)
            FROM iszdta."BIKYM5"
            WHERE {" AND ".join(conds)}
            ORDER BY "CDTYM5" ASC, TRIM("BNKYM5") ASC, TRIM("NTEYM5") ASC, "DNOYM5" ASC
        """),
        params,
    ).fetchall()

    q = (search or "").strip().lower()
    items: List[Dict[str, Any]] = []
    for r in rows:
        yar, cmpc, brnc, dcd, dno, seq = i(r[0]), s(r[1]), s(r[2]), s(r[3]), i(r[4]), i(r[5])
        idt, cdt, bnk, nte, nty = i(r[6]), i(r[7]), s(r[8]), s(r[9]), s(r[10])
        cno, ser, amt = s(r[11]), s(r[12]), f(r[13])
        cust = resolve_cust(cno, brnc, cmpc)
        bname = bk_map.get(bnk, {}).get("tnm") or bnk
        item = {
            "yar": yar,
            "company_code": cmpc,
            "branch_code": brnc,
            "doc_code": dcd,
            "doc_no": fmt_doc(dno),
            "doc_no_num": dno,
            "seq_no": seq,
            "doc_date": fmt_ymd(idt),
            "cheque_date": fmt_ymd(cdt),
            "cheque_date_num": cdt,
            "bank_code": bnk,
            "bank_name": bname,
            "cheque_no": nte,
            "nty_code": nty,
            "customer_code": cno,
            "customer_name": cust["name"] or cno,
            "chassis_no": ser,
            "amount": amt,
        }
        if q:
            hay = " ".join(
                str(item[k]) for k in ("cheque_no", "doc_no", "customer_code", "customer_name", "chassis_no", "bank_code", "bank_name")
            ).lower()
            if q not in hay:
                continue
        items.append(item)

    return {
        "items": items,
        "total": len(items),
        "total_amount": sum(it["amount"] for it in items),
    }


def get_cleared_cheque_detail(
    db: Session,
    yar: int,
    cmp_code: str,
    brn_code: str,
    dcd: str,
    dno: int,
    seq_no: int = 1,
) -> Dict[str, Any]:
    """Fetch BIKYM5 + BIKRT7 + GSKGT1 ('991') lines for a cleared cheque."""
    bk_map = load_bikcde_map(db, "BK")
    cm_map = load_bikcde_map(db, "CM")
    resolve_cust = load_customer_cache(db)

    ym5 = db.execute(
        text("""
            SELECT "YARYM5", TRIM(COALESCE("CMPYM5", '')), TRIM(COALESCE("BRNYM5", '')),
                   TRIM(COALESCE("DCDYM5", '')), "DNOYM5", "SEQYM5",
                   "IDTYM5", "CDTYM5", "DDTYM5",
                   TRIM(COALESCE("BNKYM5", '')), TRIM(COALESCE("NTEYM5", '')),
                   TRIM(COALESCE("CNOYM5", '')), TRIM(COALESCE("SERYM5", '')),
                   COALESCE("AMTYM5", 0), TRIM(COALESCE("PRTYM5", ''))
            FROM iszdta."BIKYM5"
            WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
              AND TRIM("DCDYM5") = :dcd AND "DNOYM5" = :dno AND "SEQYM5" = :seq
            LIMIT 1
        """),
        {"yar": yar, "cmp": cmp_code.strip(), "brn": brn_code.strip(), "dcd": dcd.strip(), "dno": dno, "seq": seq_no},
    ).fetchone()
    if not ym5:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลเช็คในระบบ")

    cno = s(ym5[11])
    cmpc = s(ym5[1])
    brnc = s(ym5[2])
    bnk = s(ym5[9])
    idt = i(ym5[6])
    cust = resolve_cust(cno, brnc, cmpc)
    cname = cm_map.get(cmpc, {}).get("tnm") or ("บัญชีผู้บริหาร" if cmpc == "88" else "บ.ระยองอีซูซุเซลส์ จก." if cmpc == "99" else cmpc)

    gl_rows = db.execute(
        text("""
            SELECT "DNOGT1", "SEQGT1", "DDTGT1",
                   TRIM(COALESCE("PFXGT1", '')),
                   TRIM(COALESCE("AGPGT1", '')) || TRIM(COALESCE("ASGGT1", '')) ||
                   TRIM(COALESCE("ATPGT1", '')) || TRIM(COALESCE("ARNGT1", '')),
                   TRIM(COALESCE("DCRGT1", '')), COALESCE("AMTGT1", 0),
                   TRIM(COALESCE("NARGT1", ''))
            FROM iszdta."GSKGT1"
            WHERE TRIM("CMPGT1") = :cmp AND TRIM("BRNGT1") = :brn
              AND TRIM(COALESCE("DCDGT1", '')) = '991'
              AND TRIM(COALESCE("RCDGT1", '')) = :dcd
              AND TRIM(COALESCE("RNOGT1", '')) IN (:rno_pad, :rno_raw)
              AND ("RDTGT1" = :idt OR COALESCE("RDTGT1", 0) = 0)
              AND TRIM(COALESCE("STSGT1", 'A')) != 'I'
            ORDER BY "DNOGT1" ASC, "SEQGT1" ASC
        """),
        {"cmp": cmpc, "brn": brnc, "dcd": dcd.strip(), "rno_pad": fmt_doc(dno), "rno_raw": str(dno), "idt": idt},
    ).fetchall()

    acct_names = load_gl_account_names(db, cmpc, [s(g[4]) for g in gl_rows])
    gl_fallback = {"028999": "เช็คจ่ายรอตัดบัญชี", "020210": "เงินฝากธนาคาร"}
    gl_lines = [
        {
            "gl_doc_no": fmt_doc(g[0]),
            "seq": i(g[1]),
            "doc_date": fmt_ymd(g[2]),
            "prefix": s(g[3]),
            "account_code": s(g[4]),
            "account_name": acct_names.get(s(g[4])) or gl_fallback.get(s(g[4]), s(g[4])),
            "dcr": s(g[5]),
            "debit": f(g[6]) if s(g[5]) == "D" else 0.0,
            "credit": f(g[6]) if s(g[5]) == "C" else 0.0,
            "narrative": s(g[7]),
        }
        for g in gl_rows
    ]

    return {
        "cheque": {
            "yar": i(ym5[0]),
            "company_code": cmpc,
            "company_name": cname,
            "branch_code": brnc,
            "doc_code": s(ym5[3]),
            "doc_no": fmt_doc(ym5[4]),
            "seq_no": i(ym5[5]),
            "doc_date": fmt_ymd(ym5[6]),
            "cheque_date": fmt_ymd(ym5[7]),
            "clear_date": fmt_ymd(ym5[8]),
            "bank_code": bnk,
            "bank_name": bk_map.get(bnk, {}).get("tnm") or bnk,
            "cheque_no": s(ym5[10]) or fmt_doc(ym5[4]),
            "customer_code": cno,
            "customer_name": cust["name"] or cno,
            "chassis_no": s(ym5[12]),
            "amount": f(ym5[13]),
            "status_label": "รอหักบัญชี" if s(ym5[14]) == "Y" else "หักบัญชีแล้ว",
        },
        "gl_lines": gl_lines,
    }


def clear_cheques_batch(
    db: Session,
    clear_date: str,
    selected_items: List[Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Execute RGM270 batch cheque clearing in one atomic transaction:
    1) Update BIKYM5 (PRTYM5='N', PRCYM5='P', CQPYM5='P', CQSYM5='P', DDTYM5=su_ymd, FLGYM5='N')
    2) Upsert BIKRT7 (STSRT7='A', IDTRT7=su_ymd, DDTRT7=CDTYM5, NOTRT7=NTEYM5, TGLRT7='Y', TCFRT7='Y')
    3) Increment BIKNB1 ('991') and post Dr 028999 / Cr 020210 to GSKGT1 + GSKGMM
    """
    su_ymd = parse_dmy_to_ymd_greg(clear_date)
    if not su_ymd or su_ymd <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุวันที่หักบัญชีที่ถูกต้อง (DD/MM/YY)")
    if not selected_items:
        raise HTTPException(status_code=400, detail="กรุณาเลือกเช็คอย่างน้อย 1 รายการ")

    su_yy = su_ymd // 10000
    su_mm = (su_ymd // 100) % 100
    if su_mm < 1 or su_mm > 12:
        raise HTTPException(status_code=400, detail="เดือนของวันที่หักบัญชีไม่ถูกต้อง")

    resolve_cust = load_customer_cache(db)
    gl_doc_nos: List[str] = []
    total_amt = 0.0

    for item in selected_items:
        yar = i(item.get("yar"))
        cmp_c = s(item.get("company_code"))
        brn_c = s(item.get("branch_code"))
        dcd = s(item.get("doc_code"))
        dno = i(item.get("doc_no_num") or item.get("doc_no"))
        seq = i(item.get("seq_no") or 1)

        row = db.execute(
            text("""
                SELECT TRIM(COALESCE("PRTYM5", '')), TRIM(COALESCE("CNOYM5", '')),
                       "IDTYM5", "CDTYM5", TRIM(COALESCE("BNKYM5", '')),
                       TRIM(COALESCE("NTEYM5", '')), TRIM(COALESCE("NTYYM5", '')),
                       TRIM(COALESCE("PAYYM5", '')), TRIM(COALESCE("CYTYM5", 'BHT')),
                       COALESCE("CYRYM5", 1), TRIM(COALESCE("ATPYM5", 'C')),
                       COALESCE("AMTYM5", 0), TRIM(COALESCE("STSYM5", 'A'))
                FROM iszdta."BIKYM5"
                WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
                  AND TRIM("DCDYM5") = :dcd AND "DNOYM5" = :dno AND "SEQYM5" = :seq
                FOR UPDATE
            """),
            {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq},
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"ไม่พบข้อมูลเช็คเลขที่เอกสาร {dno}")
        if s(row[0]) != "Y":
            raise HTTPException(status_code=400, detail=f"เช็คเลขที่เอกสาร {dno} ถูกหักบัญชีไปแล้ว")

        cno, idt, cdt, bnk, nte, nty, pay, cyt, cyr, atp, amt, sts = (
            s(row[1]), i(row[2]), i(row[3]), s(row[4]), s(row[5]), s(row[6]),
            s(row[7]), s(row[8]) or "BHT", f(row[9]) or 1.0, s(row[10]) or "C",
            f(row[11]), s(row[12]) or "A",
        )

        # 1) Update BIKYM5
        db.execute(
            text("""
                UPDATE iszdta."BIKYM5"
                SET "PRTYM5" = 'N', "PRCYM5" = 'P', "CQPYM5" = 'P',
                    "CQSYM5" = 'P', "DDTYM5" = :su_ymd, "FLGYM5" = 'N'
                WHERE "YARYM5" = :yar AND TRIM("CMPYM5") = :cmp AND TRIM("BRNYM5") = :brn
                  AND TRIM("DCDYM5") = :dcd AND "DNOYM5" = :dno AND "SEQYM5" = :seq
            """),
            {"su_ymd": su_ymd, "yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno, "seq": seq},
        )

        # 2) Upsert BIKRT7
        rt7_exists = db.execute(
            text("""
                SELECT COUNT(*) FROM iszdta."BIKRT7"
                WHERE "YARRT7" = :yar AND TRIM("CMPRT7") = :cmp AND TRIM("BRNRT7") = :brn
                  AND TRIM("DCDRT7") = :dcd AND "DNORT7" = :dno AND "SEQRT7" = 1
            """),
            {"yar": yar, "cmp": cmp_c, "brn": brn_c, "dcd": dcd, "dno": dno},
        ).scalar() or 0

        rt7_params = {
            "sts": sts[:1], "yar": yar, "cmp": cmp_c[:2], "brn": brn_c[:2],
            "cno": cno[:7], "idt": su_ymd, "dcd": dcd[:3], "dno": dno,
            "cyt": cyt[:3], "cyr": cyr, "atp": atp[:1], "amt": amt,
            "ddt": cdt, "pin": pay[:1], "bak": bnk[:3], "nte": nte[:8], "nty": nty[:1],
        }
        if rt7_exists > 0:
            db.execute(text("""
                UPDATE iszdta."BIKRT7"
                SET "STSRT7"=:sts,"CNORT7"=:cno,"REGRT7"='',"RGNRT7"=0,"PRVRT7"='',"RORRT7"=0,
                    "DEPRT7"='01',"PTPRT7"='C',"IDTRT7"=:idt,"CYTRT7"=:cyt,"CYRRT7"=:cyr,
                    "TYPRT7"='',"ATPRT7"=:atp,"CATRT7"=:amt,"AMTRT7"=:amt,"CTPRT7"='',
                    "DDTRT7"=:ddt,"PINRT7"=:pin,"BAKRT7"=:bak,"NOTRT7"=:nte,"NTYRT7"=:nty,
                    "TGLRT7"='Y',"TCFRT7"='Y'
                WHERE "YARRT7"=:yar AND TRIM("CMPRT7")=:cmp AND TRIM("BRNRT7")=:brn
                  AND TRIM("DCDRT7")=:dcd AND "DNORT7"=:dno AND "SEQRT7"=1
            """), rt7_params)
        else:
            db.execute(text("""
                INSERT INTO iszdta."BIKRT7" (
                    "STSRT7","YARRT7","CMPRT7","BRNRT7","CNORT7","REGRT7","RGNRT7","PRVRT7",
                    "RORRT7","DEPRT7","PTPRT7","IDTRT7","DCDRT7","DNORT7","SEQRT7","CYTRT7",
                    "CYRRT7","TYPRT7","ATPRT7","CATRT7","AMTRT7","CTPRT7","DDTRT7","PINRT7",
                    "BAKRT7","NOTRT7","NTYRT7","TGLRT7","TCFRT7"
                ) VALUES (
                    :sts,:yar,:cmp,:brn,:cno,'',0,'',
                    0,'01','C',:idt,:dcd,:dno,1,:cyt,
                    :cyr,'',:atp,:amt,:amt,'',:ddt,:pin,
                    :bak,:nte,:nty,'Y','Y'
                )
            """), rt7_params)

        # 3) BIKNB1 ('991') + GL lines (Dr 028999 / Cr 020210)
        if amt != 0:
            gl_dno = next_biknb1_doc_no(db, su_yy, cmp_c, brn_c, "991", su_mm, commit_increment=True)
            cust_name = resolve_cust(cno, brn_c, cmp_c)["name"] or cno
            nar = f"จ่ายชำระหนี้ {cust_name}"
            pfx = f"{brn_c}00"
            for seq_gl, acct, dcr in ((1, "028999", "D"), (2, "020210", "C")):
                insert_gl_line(
                    db, yar=su_yy, cmp_code=cmp_c, brn_code=brn_c, prd=su_mm,
                    dcd="991", dno=gl_dno, seq=seq_gl, ddt=su_ymd, pfx=pfx,
                    acct_code=acct, dcr=dcr, amt=amt, nar=nar,
                    rvc=cno, rcd=dcd, rno=fmt_doc(dno), rsq=0, rdt=idt, chq=nte,
                )
            gl_doc_nos.append(fmt_doc(gl_dno))
        total_amt += amt

    db.commit()
    return {
        "success": True,
        "cleared_count": len(selected_items),
        "gl_doc_nos": gl_doc_nos,
        "total_amount": total_amt,
        "message": f"บันทึกหักบัญชีเช็คจำนวน {len(selected_items)} ฉบับ สำเร็จเรียบร้อยแล้ว",
    }
