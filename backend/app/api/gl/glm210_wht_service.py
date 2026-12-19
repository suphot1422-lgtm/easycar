"""
GLM210 Sub-Ledger Service for Withholding Tax (LINK#=5 Payable SCRN21-22 & LINK#=6 Receivable SCRN27-28)
Replicates AS/400 R017, RCPTN3, R018, R019, RCPTN4, R020, GENVOU, ADDVOU:
  - LINK#=5 -> DCDPV2=doc_code, DNOPV2=doc_no, SEQPV2=seq_no, WTHPV2='A'/'B'/'C', RDCPV2='W03'/'W53'/'W01', RDNPV2=BIKNB1
  - LINK#=6 -> DCDPV2=doc_code, DNOPV2=doc_no, SEQPV2=seq_no, WTHPV2='R', TDTPV2=cert_date, TAXPV2 dup check
"""
from datetime import date
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ddmmyy_to_yymmdd,
    get_account_row,
    make_compact_account_code,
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


def _today_yymmdd() -> int:
    t = date.today()
    return (t.year % 100) * 10000 + t.month * 100 + t.day


def wht_type_to_doc_code(wht_type: str) -> str:
    w = (wht_type or "").strip().upper()
    if w in ("A", "W03", "3", "PND3"):
        return "W03"
    if w in ("C", "W01", "1", "PND1"):
        return "W01"
    return "W53"


def doc_code_to_wht_flag(val: str) -> str:
    v = (val or "").strip().upper()
    if v in ("A", "W03", "3", "PND3"):
        return "A"
    if v in ("C", "W01", "1", "PND1"):
        return "C"
    if v == "R":
        return "R"
    return "B"


def default_wht_type_from_account(account_code: str) -> str:
    s = (account_code or "").replace("-", "").strip()
    if s.startswith("5802"):
        return "A"
    if s.startswith("5801"):
        return "C"
    return "B"


def preview_next_wht_no(
    db: Session,
    year2: int,
    company_code: str,
    branch_code: str,
    period: int,
    wht_type: str = "B",
) -> Dict[str, Any]:
    cmp = (company_code or "99").strip() or "99"
    brn = (branch_code or "00").strip() or "00"
    prd = max(1, min(12, int(period or 1)))
    dcd = wht_type_to_doc_code(wht_type)
    col = f'"N{prd:02d}NB1"'

    row = db.execute(
        text(
            f"""
            SELECT {col} FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yr AND TRIM(COALESCE("CMPNB1", '')) = :cmp
              AND TRIM(COALESCE("BRNNB1", '')) = :brn AND TRIM(COALESCE("DCDNB1", '')) = :dcd
            LIMIT 1
            """
        ),
        {"yr": int(year2), "cmp": cmp, "brn": brn, "dcd": dcd},
    ).fetchone()
    if row is None and brn != "00":
        row = db.execute(
            text(
                f"""
                SELECT {col} FROM iszdta."BIKNB1"
                WHERE "YARNB1" = :yr AND TRIM(COALESCE("CMPNB1", '')) = :cmp
                  AND TRIM(COALESCE("BRNNB1", '')) = '00' AND TRIM(COALESCE("DCDNB1", '')) = :dcd
                LIMIT 1
                """
            ),
            {"yr": int(year2), "cmp": cmp, "dcd": dcd},
        ).fetchone()
    cur_val = int(row[0] or 0) if row is not None else 0
    next_no = (cur_val + 1) if cur_val > 0 else (prd * 10000 + 1)
    return {
        "wht_doc_code": dcd,
        "next_no": next_no,
        "next_no_formatted": str(next_no).zfill(6),
    }


def _row_to_wht_dict(r: Any, fallback_seq: int = 0) -> Dict[str, Any]:
    wflg = (r["WTHPV2"] or "").strip().upper()
    is_recv = wflg == "R"
    lt = "6" if is_recv else "5"
    acc_compact = make_compact_account_code(r["AGPPV2"], r["ASGPV2"], r["ATPPV2"], r["ARNPV2"])
    rdt_pay = int(r["IDTPV2"] or 0)
    tdt_cert = int(r["TDTPV2"] or 0)
    return {
        "link_type": lt,
        "status": normalize_status(r["STSPV2"]),
        "branch_code": (r["BRNPV2"] or "").strip(),
        "dept_code": (r["DEPPV2"] or "").strip(),
        "pay_date": yymmdd_to_ddmmyy(rdt_pay),
        "tax_invoice_date": yymmdd_to_ddmmyy(rdt_pay),
        "cert_date": yymmdd_to_ddmmyy(tdt_cert),
        "account_code": acc_compact,
        "account_name": (r["ANMPV2"] or "").strip(),
        "payee_name": (r["TNMPV2"] or "").strip(),
        "partner_name": (r["TNMPV2"] or "").strip(),
        "partner_code": (r["VNOPV2"] or "").strip(),
        "address1": (r["TA1PV2"] or "").strip(),
        "address2": (r["TA2PV2"] or "").strip(),
        "address3": (r["TA3PV2"] or "").strip(),
        "address4": (r["TA4PV2"] or "").strip(),
        "tax_id": (r["TAXPV2"] or "").strip(),
        "wht_type": "R" if is_recv else doc_code_to_wht_flag(wflg),
        "wht_doc_code": (r["RDCPV2"] or "").strip(),
        "wht_doc_no": int(r["RDNPV2"] or 0),
        "expense_type": (r["TPIPV2"] or "").strip(),
        "wht_rate": float(r["VPCPV2"] or 0),
        "base_amount": round(float(r["AMTPV2"] or 0), 2),
        "wht_amount": round(float(r["VAMPV2"] or 0), 2),
        "seq": fallback_seq or int(r["SEQPV2"] or 0),
    }


def load_wht_subledgers(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
    allowed_branches: Optional[List[str]] = None,
) -> Dict[int, Dict[str, Any]]:
    out: Dict[int, Dict[str, Any]] = {}
    brns = list(dict.fromkeys([b.strip() for b in [brn, *(allowed_branches or [])] if b and b.strip()]))
    params: Dict[str, Any] = {"yr": int(year), "cmp": cmp, "dcd": dcd, "dno": int(doc_no), "brns": brns}

    rows = db.execute(
        text(
            """
            SELECT * FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = ANY(:brns)
              AND TRIM(COALESCE("DCDPV2", '')) = :dcd AND "DNOPV2" = :dno
            ORDER BY "SEQPV2" ASC
            """
        ),
        params,
    ).mappings().fetchall()
    for r in rows:
        seq = int(r["SEQPV2"] or 0)
        if seq > 0:
            item = _row_to_wht_dict(r, seq)
            out[seq] = item

    # Legacy fallback for earlier web-inserted rows where DCDPV2/RDCPV2 were swapped
    legacy_rows = db.execute(
        text(
            """
            SELECT * FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = ANY(:brns)
              AND TRIM(COALESCE("RDCPV2", '')) = :dcd AND "RDNPV2" = :dno
              AND TRIM(COALESCE("DCDPV2", '')) IN ('W01', 'W03', 'W53')
            ORDER BY "RSEPV2" ASC
            """
        ),
        params,
    ).mappings().fetchall()
    for r in legacy_rows:
        seq = int(r["RSEPV2"] or 0)
        if seq > 0 and seq not in out:
            item = _row_to_wht_dict(r, seq)
            item["wht_doc_code"] = (r["DCDPV2"] or "").strip()
            item["wht_doc_no"] = int(r["DNOPV2"] or 0)
            out[seq] = item
    return out


def delete_existing_wht_links(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
    allowed_branches: Optional[List[str]] = None,
) -> Dict[Tuple[int, str], int]:
    brns = list(dict.fromkeys([b.strip() for b in [brn, *(allowed_branches or [])] if b and b.strip()]))
    params: Dict[str, Any] = {"yr": int(year), "cmp": cmp, "dcd": dcd, "dno": int(doc_no), "brns": brns}
    preserved: Dict[Tuple[int, str], int] = {}

    existing = db.execute(
        text(
            """
            SELECT "SEQPV2", TRIM(COALESCE("WTHPV2", '')) AS wflg,
                   TRIM(COALESCE("RDCPV2", '')) AS rdcd, COALESCE("RDNPV2", 0) AS rdno
            FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = ANY(:brns)
              AND TRIM(COALESCE("DCDPV2", '')) = :dcd AND "DNOPV2" = :dno
            """
        ),
        params,
    ).mappings().fetchall()
    for r in existing:
        seq = int(r["SEQPV2"] or 0)
        rdcd = (r["rdcd"] or "").strip().upper()
        rdno = int(r["rdno"] or 0)
        if seq > 0 and r["wflg"] != "R" and rdcd in ("W01", "W03", "W53") and rdno > 0:
            preserved[(seq, rdcd)] = rdno

    # Legacy preserved check
    legacy = db.execute(
        text(
            """
            SELECT "RSEPV2", TRIM(COALESCE("DCDPV2", '')) AS wdcd, COALESCE("DNOPV2", 0) AS wno
            FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = ANY(:brns)
              AND TRIM(COALESCE("RDCPV2", '')) = :dcd AND "RDNPV2" = :dno
              AND TRIM(COALESCE("DCDPV2", '')) IN ('W01', 'W03', 'W53')
            """
        ),
        params,
    ).mappings().fetchall()
    for r in legacy:
        seq = int(r["RSEPV2"] or 0)
        wdcd = (r["wdcd"] or "").strip().upper()
        wno = int(r["wno"] or 0)
        if seq > 0 and wdcd and wno > 0 and (seq, wdcd) not in preserved:
            preserved[(seq, wdcd)] = wno

    db.execute(
        text(
            """
            DELETE FROM iszdta."BIKPV2"
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = ANY(:brns)
              AND (
                (TRIM(COALESCE("DCDPV2", '')) = :dcd AND "DNOPV2" = :dno)
                OR (TRIM(COALESCE("RDCPV2", '')) = :dcd AND "RDNPV2" = :dno
                    AND TRIM(COALESCE("DCDPV2", '')) IN ('W01', 'W03', 'W53'))
              )
            """
        ),
        params,
    )
    return preserved


def cancel_wht_links(
    db: Session, year: int, cmp: str, brn: str, dcd: str, doc_no: int,
    allowed_branches: Optional[List[str]] = None,
) -> None:
    brns = list(dict.fromkeys([b.strip() for b in [brn, *(allowed_branches or [])] if b and b.strip()]))
    db.execute(
        text(
            """
            UPDATE iszdta."BIKPV2"
            SET "STSPV2" = 'I'
            WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
              AND TRIM(COALESCE("BRNPV2", '')) = ANY(:brns)
              AND (
                (TRIM(COALESCE("DCDPV2", '')) = :dcd AND "DNOPV2" = :dno)
                OR (TRIM(COALESCE("RDCPV2", '')) = :dcd AND "RDNPV2" = :dno
                    AND TRIM(COALESCE("DCDPV2", '')) IN ('W01', 'W03', 'W53'))
              )
            """
        ),
        {"yr": int(year), "cmp": cmp, "dcd": dcd, "dno": int(doc_no), "brns": brns},
    )


def write_wht_subledger(
    db: Session,
    v: Dict[str, Any],
    doc_no: int,
    ln: Dict[str, Any],
    sl: Dict[str, Any],
    ltype: str,
    preserved_wht: Optional[Dict[Tuple[int, str], int]] = None,
) -> List[Dict[str, Any]]:
    from app.api.gl.glm210_service import allocate_biknb1

    sts = normalize_status(sl.get("status") or ln.get("status") or "A")
    line_brn = ln["prefix_code"][:2] if len(ln["prefix_code"]) >= 2 else v["branch_code"]
    line_dep = ln["prefix_code"][2:4] if len(ln["prefix_code"]) >= 4 else "00"
    brn2 = str(sl.get("branch_code") or line_brn)[:2]
    dep2 = str(sl.get("dept_code") or line_dep)[:2]

    today_dt = _today_yymmdd()
    pay_dt = _parse_yymmdd(sl.get("pay_date") or sl.get("tax_invoice_date"), "วันที่จ่ายเงิน", v["doc_date"])
    if pay_dt > today_dt:
        raise HTTPException(status_code=400, detail="วันที่จ่ายเงินต้องไม่เกินวันที่ปัจจุบัน")

    line_acc = make_compact_account_code(ln["agp"], ln["asg"], ln["atp"], ln["arn"])
    acc_str = str(sl.get("account_code") or line_acc).strip()
    agp, asg, atp, arn = parse_account_parts(acc_str)
    if not arn:
        agp, asg, atp, arn = ln["agp"], ln["asg"], ln["atp"], ln["arn"]
    acc_row = get_account_row(db, v["company_code"], agp, asg, atp, arn)
    if not acc_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบัญชี {acc_str} ในผังบัญชี")
    anm = str(sl.get("account_name") or acc_row.get("thai_name") or "")[:40]

    payee_name = str(sl.get("payee_name") or sl.get("partner_name") or "").strip()[:50]
    if not payee_name:
        raise HTTPException(status_code=400, detail="กรุณาระบุชื่อผู้รับเงิน / ผู้ถูกหักภาษี")
    addr1 = str(sl.get("address1") or "").strip()[:50]
    if not addr1:
        raise HTTPException(status_code=400, detail="กรุณาระบุที่อยู่บรรทัดที่ 1")
    addr2 = str(sl.get("address2") or "").strip()[:50]
    addr3 = str(sl.get("address3") or "").strip()[:50] if ltype == "5" else ""
    addr4 = str(sl.get("address4") or v.get("customer_name") or "").strip()[:50] if ltype == "5" else ""

    tax_id = str(sl.get("tax_id") or "").strip()[:15]
    if not tax_id:
        raise HTTPException(
            status_code=400,
            detail="กรุณาระบุเลขที่หนังสือรับรองที่ถูกหัก" if ltype == "6" else "กรุณาระบุเลขประจำตัวผู้เสียภาษี",
        )

    tpi = str(sl.get("expense_type") or sl.get("income_type") or "").strip()[:2]
    if not tpi:
        raise HTTPException(status_code=400, detail="กรุณาเลือกประเภทเงินได้")
    tpi_row = db.execute(
        text('SELECT COALESCE("VA2CDE", 0) AS pct FROM iszdta."BIKCDE" WHERE TRIM("FMTCDE")=\'1\' AND TRIM("CIDCDE")=\'PT\' AND TRIM("CNOCDE")=:t LIMIT 1'),
        {"t": tpi},
    ).mappings().first()
    if not tpi_row:
        raise HTTPException(status_code=400, detail=f"ไม่พบรหัสประเภทเงินได้ '{tpi}'")

    pct = round(float(sl.get("wht_rate") if sl.get("wht_rate") is not None else tpi_row["pct"] or 0), 1)
    if pct <= 0:
        raise HTTPException(status_code=400, detail="อัตราภาษีหัก ณ ที่จ่ายต้องมากกว่า 0%")
    base_amt = round(float(sl.get("base_amount") or 0), 2)
    if base_amt == 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนเงินที่จ่าย (ไม่รวม VAT)")
    wht_amt = round(float(sl.get("wht_amount") if sl.get("wht_amount") is not None else ln["amount"]), 2)
    if sts == "A" and abs(abs(wht_amt) - float(ln["amount"])) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"ยอดภาษีหัก ณ ที่จ่าย ({wht_amt:,.2f}) ต้องเท่ากับยอดบรรทัดบัญชี ({ln['amount']:,.2f})",
        )

    vno_short = payee_name[6:11] if len(payee_name) > 6 else payee_name[:5]

    if ltype == "5":
        wflg = doc_code_to_wht_flag(str(sl.get("wht_type") or sl.get("wht_doc_code") or default_wht_type_from_account(acc_str)))
        rdcd = wht_type_to_doc_code(wflg)
        wno = (preserved_wht or {}).get((ln["seq_no"], rdcd)) or 0
        if wno <= 0:
            wno = allocate_biknb1(db, v["year"], v["company_code"], brn2, rdcd, v["period"])
        tdt_val, rdc_col, rdn_col, rse_col, rdt_col = 0, rdcd, wno, 0, pay_dt
        ref_out = {"link_type": "5", "wht_doc_code": rdcd, "wht_doc_no": str(wno).zfill(6)}
    else:
        cert_dt = _parse_yymmdd(sl.get("cert_date") or pay_dt, "วันที่หนังสือรับรอง", pay_dt)
        if cert_dt <= 0 or cert_dt > today_dt:
            raise HTTPException(status_code=400, detail="วันที่หนังสือรับรองต้องถูกต้องและไม่เกินวันที่ปัจจุบัน")
        dup_tax = db.execute(
            text(
                """
                SELECT COUNT(*) FROM iszdta."BIKPV2"
                WHERE "YARPV2" = :yr AND TRIM(COALESCE("CMPPV2", '')) = :cmp
                  AND TRIM(COALESCE("BRNPV2", '')) = :brn AND TRIM(COALESCE("TAXPV2", '')) = :tax
                  AND COALESCE(NULLIF(TRIM("STSPV2"), ''), 'A') != 'I'
                """
            ),
            {"yr": v["year"], "cmp": v["company_code"], "brn": v["branch_code"], "tax": tax_id},
        ).scalar() or 0
        if dup_tax > 0:
            raise HTTPException(status_code=400, detail=f"เลขที่หนังสือรับรองที่ถูกหัก '{tax_id}' มีอยู่แล้วในระบบ")
        wflg = "R"
        tdt_val, rdc_col, rdn_col, rse_col, rdt_col = cert_dt, v["doc_code"], doc_no, ln["seq_no"], cert_dt
        ref_out = {"link_type": "6", "pis_tax_no": tax_id}

    db.execute(
        text(
            """
            INSERT INTO iszdta."BIKPV2" (
                "STSPV2", "YARPV2", "CMPPV2", "BRNPV2", "IDTPV2", "DCDPV2", "DNOPV2", "SEQPV2",
                "DEPPV2", "VNOPV2", "REGPV2", "AREPV2", "SUBPV2", "AMPPV2", "VTPPV2",
                "AGPPV2", "ASGPV2", "ATPPV2", "ARNPV2", "ANMPV2",
                "TNMPV2", "TA1PV2", "TA2PV2", "TA3PV2", "TA4PV2", "TAXPV2",
                "TDTPV2", "WTHPV2", "TPIPV2", "VPCPV2", "VAMPV2", "AMTPV2",
                "RDCPV2", "RDNPV2", "RSEPV2", "RDTPV2"
            ) VALUES (
                :sts, :yar, :cmp, :brn, :idt, :dcd, :dno, :seq,
                :dep, :vno, '', '', '', '', '',
                :agp, :asg, :atp, :arn, :anm,
                :tnm, :ta1, :ta2, :ta3, :ta4, :tax,
                :tdt, :wflg, :tpi, :vpc, :vam, :amt,
                :rdc, :rdn, :rse, :rdt
            )
            """
        ),
        {
            "sts": sts, "yar": v["year"], "cmp": v["company_code"], "brn": brn2,
            "idt": pay_dt, "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"],
            "dep": dep2, "vno": vno_short, "agp": agp, "asg": asg, "atp": atp, "arn": arn, "anm": anm,
            "tnm": payee_name, "ta1": addr1, "ta2": addr2, "ta3": addr3, "ta4": addr4, "tax": tax_id,
            "tdt": tdt_val, "wflg": wflg, "tpi": tpi, "vpc": pct, "vam": wht_amt, "amt": base_amt,
            "rdc": rdc_col, "rdn": rdn_col, "rse": rse_col, "rdt": rdt_col,
        },
    )
    return [ref_out]
