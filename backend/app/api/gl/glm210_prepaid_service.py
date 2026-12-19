"""
GLM210 Sub-Ledger Service for Prepaid Expenses (LINK#=7 / SCRN39-40, SCRDA3/SCRN34)
Replicates AS/400 R021, R022, R023, R024, R025, EDIT05, R026, UP@GT3, UPDGT3, EDIT04, CHKDEL, FORNT@:
  - Uses iszdta."GSKGT3" (exact GSKGT1 30 cols + SSQGT3 sub-seq, SEQGT3 4,0)
  - UP@GT3 exact math: truncated monthly division + last installment absorbs remainder
  - UP@GT3 exact due-date progression: preserves day-of-month, Feb clamped to 28
  - LNKGT3='Y' rows are locked (already amortized/posted)
"""
import math
from datetime import date, datetime
from typing import Any, Dict, List
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.gl.gl_common import (
    ddmmyy_to_yymmdd,
    get_account_row,
    make_compact_account_code,
    normalize_prefix,
    normalize_status,
    org_unit_exists,
    parse_account_parts,
    split_prefix,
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


def _gskgt3_exists(db: Session) -> bool:
    return bool(db.execute(text('SELECT to_regclass(\'iszdta."GSKGT3"\')')).scalar())


def ensure_gskgt3_table(db: Session) -> None:
    if _gskgt3_exists(db):
        return
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS iszdta."GSKGT3" (
                "STSGT3" character(1),
                "YARGT3" numeric(2,0),
                "CMPGT3" character(2),
                "BRNGT3" character(2),
                "PRDGT3" numeric(2,0),
                "DCDGT3" character(3),
                "DNOGT3" numeric(6,0),
                "SEQGT3" numeric(4,0),
                "SSQGT3" numeric(3,0),
                "BATGT3" numeric(13,2),
                "DDTGT3" numeric(6,0),
                "NARGT3" character(60),
                "RVCGT3" character(7),
                "RCDGT3" character(3),
                "RNOGT3" character(15),
                "RSQGT3" numeric(3,0),
                "RDTGT3" numeric(6,0),
                "PFXGT3" character(6),
                "AGPGT3" character(1),
                "ASGGT3" character(1),
                "ATPGT3" character(2),
                "ARNGT3" character(3),
                "DCRGT3" character(1),
                "AMTGT3" numeric(13,2),
                "CHQGT3" character(12),
                "BNOGT3" numeric(6,0),
                "VATGT3" character(1),
                "LNKGT3" character(1),
                "USRGT3" character(10),
                "UDTGT3" numeric(6,0),
                "TIMGT3" numeric(6,0)
            )
            """
        )
    )
    db.execute(
        text(
            """
            CREATE INDEX IF NOT EXISTS "IDX_GSKGT3_KEY"
            ON iszdta."GSKGT3" ("YARGT3", "CMPGT3", "BRNGT3", "PRDGT3", "DCDGT3", "DNOGT3", "SEQGT3", "SSQGT3")
            """
        )
    )


def _advance_due_dates(start_yymmdd: int, num_months: int) -> List[int]:
    """Replicate AS/400 UP@GT3 date step: preserve original day, clamp Feb to 28."""
    s = str(int(start_yymmdd)).zfill(6)
    yy, mm, orig_dd = int(s[0:2]), int(s[2:4]), int(s[4:6])
    out: List[int] = []
    cur_yy, cur_mm, cur_dd = yy, mm, orig_dd
    for i in range(num_months):
        if i > 0:
            cur_mm += 1
            if cur_mm >= 13:
                cur_mm = 1
                cur_yy = (cur_yy + 1) % 100
            cur_dd = orig_dd
            if cur_mm == 2 and cur_dd > 28:
                cur_dd = 28
            elif cur_mm in (4, 6, 9, 11) and cur_dd > 30:
                cur_dd = 30
            elif cur_dd > 31:
                cur_dd = 31
        out.append(cur_yy * 10000 + cur_mm * 100 + cur_dd)
    return out


def generate_prepaid_schedule_items(
    total_amount: float,
    exp_prefix: str,
    exp_account: str,
    vendor_code: str,
    start_yymmdd: int,
    num_months: int,
    narration: str,
) -> List[Dict[str, Any]]:
    n = int(num_months or 0)
    if n <= 0:
        raise HTTPException(status_code=400, detail="กรุณาระบุจำนวนงวดมากกว่า 0")
    tot = round(float(total_amount or 0), 2)
    wamtx = math.floor((tot * 100.0) / n) / 100.0
    diff = round(tot - round(wamtx * n, 2), 2)
    wamty = round(wamtx + diff, 2)
    due_dates = _advance_due_dates(start_yymmdd, n)
    items: List[Dict[str, Any]] = []
    for idx in range(n):
        amt = wamty if idx == n - 1 else wamtx
        dt_int = due_dates[idx]
        items.append(
            {
                "sub_seq": idx + 1,
                "status": "A",
                "prefix_code": normalize_prefix(exp_prefix)[:6],
                "account_code": exp_account,
                "cheque_no": "",
                "invoice_no": "",
                "partner_code": vendor_code,
                "amount": round(amt, 2),
                "due_date": yymmdd_to_ddmmyy(dt_int),
                "narration": narration[:60],
                "is_posted": False,
            }
        )
    return items


def load_prepaid_subledgers(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
) -> Dict[int, Dict[str, Any]]:
    if not _gskgt3_exists(db):
        return {}
    rows = db.execute(
        text(
            """
            SELECT g.*, TRIM(COALESCE(a."TNMAC1", '')) AS acc_tnm, TRIM(COALESCE(a."ENMAC1", '')) AS acc_enm
            FROM iszdta."GSKGT3" g
            LEFT JOIN iszdta."GSKAC1" a
              ON TRIM(COALESCE(g."CMPGT3", '')) = TRIM(COALESCE(a."CMPAC1", ''))
             AND TRIM(COALESCE(g."AGPGT3", '')) = TRIM(COALESCE(a."AGPAC1", ''))
             AND TRIM(COALESCE(g."ASGGT3", '')) = TRIM(COALESCE(a."ASGAC1", ''))
             AND TRIM(COALESCE(g."ATPGT3", '')) = TRIM(COALESCE(a."ATPAC1", ''))
             AND TRIM(COALESCE(g."ARNGT3", '')) = TRIM(COALESCE(a."ARNAC1", ''))
            WHERE g."YARGT3" = :yr
              AND TRIM(COALESCE(g."CMPGT3", '')) = :cmp
              AND TRIM(COALESCE(g."BRNGT3", '')) = :brn
              AND TRIM(COALESCE(g."DCDGT3", '')) = :dcd
              AND g."DNOGT3" = :dno
            ORDER BY g."SEQGT3" ASC, g."SSQGT3" ASC
            """
        ),
        {"yr": int(year), "cmp": cmp, "brn": brn, "dcd": dcd, "dno": int(doc_no)},
    ).mappings().fetchall()
    if not rows:
        return {}

    grouped: Dict[int, List[Dict[str, Any]]] = {}
    for r in rows:
        seq = int(r["SEQGT3"] or 0)
        if seq <= 0:
            continue
        acc_compact = make_compact_account_code(r["AGPGT3"], r["ASGGT3"], r["ATPGT3"], r["ARNGT3"])
        due_int = int(r["BNOGT3"] or 0)
        grouped.setdefault(seq, []).append(
            {
                "sub_seq": int(r["SSQGT3"] or 1),
                "status": normalize_status(r["STSGT3"]),
                "prefix_code": (r["PFXGT3"] or "").strip(),
                "account_code": acc_compact,
                "account_name": (r["acc_tnm"] or r["acc_enm"] or "").strip(),
                "partner_code": (r["RVCGT3"] or "").strip(),
                "invoice_no": (r["RNOGT3"] or "").strip(),
                "cheque_no": (r["CHQGT3"] or "").strip(),
                "amount": round(float(r["AMTGT3"] or 0), 2),
                "due_date": yymmdd_to_ddmmyy(due_int),
                "narration": (r["NARGT3"] or "").strip(),
                "is_posted": (r["LNKGT3"] or "").strip().upper() == "Y",
            }
        )

    out: Dict[int, Dict[str, Any]] = {}
    for seq, items in grouped.items():
        first = items[0]
        out[seq] = {
            "link_type": "7",
            "prefix_code": first["prefix_code"],
            "account_code": first["account_code"],
            "account_name": first["account_name"],
            "partner_code": first["partner_code"],
            "start_date": first["due_date"],
            "num_months": len(items),
            "narration": first["narration"],
            "prepaid_items": items,
        }
    return out


def delete_existing_prepaid_links(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
) -> Dict[int, Dict[int, float]]:
    """Delete unposted GSKGT3 rows on PUT and return locked posted {sub_seq: active_db_amount} keyed by GL seq."""
    if not _gskgt3_exists(db):
        return {}
    params = {"yr": int(year), "cmp": cmp, "brn": brn, "dcd": dcd, "dno": int(doc_no)}
    posted_rows = db.execute(
        text(
            """
            SELECT "SEQGT3", "SSQGT3", COALESCE(NULLIF(TRIM("STSGT3"), ''), 'A') AS sts,
                   COALESCE("AMTGT3", 0) AS amt
            FROM iszdta."GSKGT3"
            WHERE "YARGT3" = :yr AND TRIM(COALESCE("CMPGT3", '')) = :cmp
              AND TRIM(COALESCE("BRNGT3", '')) = :brn AND TRIM(COALESCE("DCDGT3", '')) = :dcd
              AND "DNOGT3" = :dno AND UPPER(TRIM(COALESCE("LNKGT3", 'N'))) = 'Y'
            """
        ),
        params,
    ).fetchall()
    locked: Dict[int, Dict[int, float]] = {}
    for r in posted_rows:
        seq = int(r[0] or 0)
        ssq = int(r[1] or 0)
        sts = normalize_status(r[2] or "A")
        amt = round(float(r[3] or 0), 2) if sts == "A" else 0.0
        locked.setdefault(seq, {})[ssq] = amt

    db.execute(
        text(
            """
            DELETE FROM iszdta."GSKGT3"
            WHERE "YARGT3" = :yr AND TRIM(COALESCE("CMPGT3", '')) = :cmp
              AND TRIM(COALESCE("BRNGT3", '')) = :brn AND TRIM(COALESCE("DCDGT3", '')) = :dcd
              AND "DNOGT3" = :dno AND UPPER(TRIM(COALESCE("LNKGT3", 'N'))) != 'Y'
            """
        ),
        params,
    )
    return locked


def cancel_prepaid_links(
    db: Session,
    year: int,
    cmp: str,
    brn: str,
    dcd: str,
    doc_no: int,
) -> None:
    """AS/400 CHKDEL + FORNT@: physically delete GSKGT3 rows if no row has LNKGT3='Y'."""
    if not _gskgt3_exists(db):
        return
    params = {"yr": int(year), "cmp": cmp, "brn": brn, "dcd": dcd, "dno": int(doc_no)}
    posted_cnt = db.execute(
        text(
            """
            SELECT COUNT(*) FROM iszdta."GSKGT3"
            WHERE "YARGT3" = :yr AND TRIM(COALESCE("CMPGT3", '')) = :cmp
              AND TRIM(COALESCE("BRNGT3", '')) = :brn AND TRIM(COALESCE("DCDGT3", '')) = :dcd
              AND "DNOGT3" = :dno AND UPPER(TRIM(COALESCE("LNKGT3", 'N'))) = 'Y'
            """
        ),
        params,
    ).scalar() or 0
    if posted_cnt == 0:
        db.execute(
            text(
                """
                DELETE FROM iszdta."GSKGT3"
                WHERE "YARGT3" = :yr AND TRIM(COALESCE("CMPGT3", '')) = :cmp
                  AND TRIM(COALESCE("BRNGT3", '')) = :brn AND TRIM(COALESCE("DCDGT3", '')) = :dcd
                  AND "DNOGT3" = :dno
                """
            ),
            params,
        )


def write_prepaid_subledger(
    db: Session,
    v: Dict[str, Any],
    doc_no: int,
    ln: Dict[str, Any],
    sl: Dict[str, Any],
    locked_subseqs: Dict[int, Dict[int, float]],
    udt: int,
    tim: int,
) -> List[Dict[str, Any]]:
    if ln.get("debit_credit") != "D":
        raise HTTPException(status_code=400, detail="ค่าใช้จ่ายจ่ายล่วงหน้าเชื่อมโยงได้เฉพาะบรรทัดด้านเดบิตเท่านั้น")
    ensure_gskgt3_table(db)

    items = sl.get("prepaid_items")
    if not isinstance(items, list) or len(items) == 0:
        st_dt = _parse_yymmdd(sl.get("start_date"), "วันที่ตัดจ่ายงวดแรก", v["doc_date"])
        if st_dt < v["doc_date"]:
            raise HTTPException(status_code=400, detail="วันที่ตัดจ่ายงวดแรกต้องไม่น้อยกว่าวันที่เอกสารใบสำคัญ")
        n_m = int(sl.get("num_months") or 0)
        exp_pfx = normalize_prefix(str(sl.get("prefix_code") or ln["prefix_code"]))
        exp_acc = str(sl.get("account_code") or "").strip()
        if not exp_acc:
            raise HTTPException(status_code=400, detail="กรุณาระบุรหัสบัญชีค่าใช้จ่ายสำหรับตัดจ่ายล่วงหน้า")
        vno = str(sl.get("partner_code") or ln.get("ref_code") or v.get("ref_code") or "").strip().upper()[:7]
        nar = str(sl.get("narration") or ln.get("narration") or "").strip()
        items = generate_prepaid_schedule_items(float(ln["amount"]), exp_pfx, exp_acc, vno, st_dt, n_m, nar)

    locked_for_seq = locked_subseqs.get(ln["seq_no"], {})
    used_ssqs = set(locked_for_seq.keys())
    active_sum = round(sum(v for v in locked_for_seq.values() if v > 0), 2)
    active_cnt = sum(1 for v in locked_for_seq.values() if v > 0)
    for idx, it in enumerate(items, start=1):
        ssq = int(it.get("sub_seq") or idx)
        if it.get("is_posted") or ssq in locked_for_seq:
            continue
        if ssq in used_ssqs:
            ssq = max(used_ssqs, default=0) + 1
        used_ssqs.add(ssq)
        sts = normalize_status(it.get("status") or "A")
        amt = round(float(it.get("amount") or 0), 2)
        if sts == "A":
            active_sum += amt
            active_cnt += 1

        pfx = normalize_prefix(str(it.get("prefix_code") or ln["prefix_code"]))[:6]
        div_c, dep_c, sec_c = split_prefix(pfx)
        if not dep_c or not org_unit_exists(db, v["company_code"], div_c, dep_c, sec_c):
            raise HTTPException(status_code=400, detail=f"งวดที่ #{ssq}: ไม่พบรหัสหน่วยงานค่าใช้จ่าย '{pfx}'")
        agp, asg, atp, arn = parse_account_parts(str(it.get("account_code") or ""))
        if not arn or not get_account_row(db, v["company_code"], agp, asg, atp, arn):
            raise HTTPException(status_code=400, detail=f"งวดที่ #{ssq}: รหัสบัญชีค่าใช้จ่าย '{it.get('account_code')}' ไม่ถูกต้อง")
        due_dt = _parse_yymmdd(it.get("due_date"), f"วันที่ตัดจ่ายงวดที่ #{ssq}")
        if due_dt < v["doc_date"]:
            raise HTTPException(status_code=400, detail=f"งวดที่ #{ssq}: วันที่ตัดจ่ายต้องไม่น้อยกว่าวันที่เอกสารใบสำคัญ")
        if amt <= 0 and sts == "A":
            raise HTTPException(status_code=400, detail=f"งวดที่ #{ssq}: จำนวนเงินตัดจ่ายต้องมากกว่า 0")
        rvc = str(it.get("partner_code") or sl.get("partner_code") or ln.get("ref_code") or v.get("ref_code") or "").strip().upper()[:7]
        if rvc and sts == "A":
            v_short = rvc[:5]
            is_walkin = (len(v_short) == 5 and "99900" <= v_short <= "99999") or v_short in ("11111", "66666", "AMEND")
            if not is_walkin:
                ex_v = db.execute(
                    text('SELECT 1 FROM iszdta."BIKVM1" WHERE TRIM(COALESCE("VNOVM1", \'\')) = :v LIMIT 1'),
                    {"v": v_short},
                ).first()
                if not ex_v:
                    raise HTTPException(status_code=400, detail=f"งวดที่ #{ssq}: ไม่พบรหัสเจ้าหนี้ '{rvc}' ในระบบ")

        db.execute(
            text(
                """
                INSERT INTO iszdta."GSKGT3" (
                    "STSGT3", "YARGT3", "CMPGT3", "BRNGT3", "PRDGT3", "DCDGT3", "DNOGT3", "SEQGT3", "SSQGT3",
                    "BATGT3", "DDTGT3", "NARGT3", "RVCGT3", "RCDGT3", "RNOGT3", "RSQGT3", "RDTGT3",
                    "PFXGT3", "AGPGT3", "ASGGT3", "ATPGT3", "ARNGT3", "DCRGT3", "AMTGT3", "CHQGT3",
                    "BNOGT3", "VATGT3", "LNKGT3", "USRGT3", "UDTGT3", "TIMGT3"
                ) VALUES (
                    :sts, :yar, :cmp, :brn, :prd, :dcd, :dno, :seq, :ssq,
                    :bat, :ddt, :nar, :rvc, '602', :rno, 0, 0,
                    :pfx, :agp, :asg, :atp, :arn, 'D', :amt, :chq,
                    :due, 'N', 'N', :usr, :udt, :tim
                )
                """
            ),
            {
                "sts": sts, "yar": v["year"], "cmp": v["company_code"], "brn": v["branch_code"],
                "prd": v["period"], "dcd": v["doc_code"], "dno": doc_no, "seq": ln["seq_no"], "ssq": ssq,
                "bat": v["batch_amount"], "ddt": v["doc_date"], "nar": str(it.get("narration") or "")[:60],
                "rvc": rvc,
                "rno": str(it.get("invoice_no") or "")[:15],
                "pfx": pfx, "agp": agp, "asg": asg, "atp": atp, "arn": arn, "amt": amt,
                "chq": str(it.get("cheque_no") or "")[:12], "due": due_dt,
                "usr": v["user_id"], "udt": udt, "tim": tim,
            },
        )

    if active_cnt > 0 and abs(round(active_sum, 2) - round(float(ln["amount"]), 2)) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"ยอดรวมตารางตัดจ่าย ({active_sum:,.2f}) ต้องเท่ากับยอดบรรทัดค่าใช้จ่ายจ่ายล่วงหน้า ({ln['amount']:,.2f})",
        )
    return [{"link_type": "7", "installments": len(items), "total_amortized": round(active_sum, 2)}]


def auto_post_due_prepaid_vouchers(
    db: Session,
    company_code: str = "99",
    branch_code: str = "",
    user_id: str = "WEBUSER",
) -> Dict[str, Any]:
    """
    AS/400 GLM210 R001 -> CHKDUP -> RTN090 -> RTN091/RTNGT4 -> RTN092/RTNGT1 -> RTN093/RTNGT2:
    Automatically post due GSKGT3 prepaid amortization installments into GSKGT1/GSKGMM
    as doc_code '435' when entering GLM210 for company '99'.
    """
    cmp = (company_code or "").strip()
    if cmp != "99" or not _gskgt3_exists(db):
        return {"posted_count": 0, "vouchers": []}

    from app.api.gl.glm210_service import allocate_biknb1

    now = datetime.now()
    cur_yymmdd = int(now.strftime("%y%m%d"))
    cur_yy = int(now.strftime("%y"))
    cur_mm = int(now.strftime("%m"))
    udt = cur_yymmdd
    tim = int(now.strftime("%H%M%S"))
    usr = (user_id or "WEBUSER").strip()[:10]

    brn_filter = (branch_code or "").strip()
    if brn_filter:
        branches = [brn_filter]
    else:
        brn_rows = db.execute(
            text(
                """
                SELECT DISTINCT TRIM(COALESCE("BRNGT3", '')) AS brn
                FROM iszdta."GSKGT3"
                WHERE TRIM(COALESCE("CMPGT3", '')) = '99'
                  AND COALESCE(NULLIF(TRIM("STSGT3"), ''), 'A') = 'A'
                  AND UPPER(TRIM(COALESCE("LNKGT3", 'N'))) != 'Y'
                  AND "BNOGT3" > 0 AND "BNOGT3" <= :cur_dt
                ORDER BY brn ASC
                """
            ),
            {"cur_dt": cur_yymmdd},
        ).fetchall()
        branches = [str(r[0] or "").strip() for r in brn_rows if str(r[0] or "").strip()]

    if not branches:
        return {"posted_count": 0, "vouchers": []}

    sql_gt1 = text(
        """
        INSERT INTO iszdta."GSKGT1" (
            "STSGT1", "YARGT1", "CMPGT1", "BRNGT1", "PRDGT1", "DCDGT1", "DNOGT1", "SEQGT1",
            "BATGT1", "DDTGT1", "NARGT1", "RVCGT1", "RCDGT1", "RNOGT1", "RSQGT1", "RDTGT1",
            "PFXGT1", "AGPGT1", "ASGGT1", "ATPGT1", "ARNGT1", "DCRGT1", "AMTGT1", "CHQGT1",
            "BNOGT1", "VATGT1", "LNKGT1", "USRGT1", "UDTGT1", "TIMGT1"
        ) VALUES (
            'A', :yar, '99', :brn, :prd, '435', :dno, :seq,
            0, :ddt, :nar, :rvc, '602', '', 0, 0,
            :pfx, :agp, :asg, :atp, :arn, :dcr, :amt, '',
            0, 'N', 'N', :usr, :udt, :tim
        )
        """
    )
    sql_gmm = text(
        """
        INSERT INTO iszdta."GSKGMM" (
            "STSGMM", "YARGMM", "CMPGMM", "BRNGMM", "PRDGMM", "DCDGMM", "DNOGMM", "SEQGMM",
            "BATGMM", "NARGMM", "RVCGMM", "RCDGMM", "RNOGMM", "RSQGMM", "RDTGMM",
            "AGPGMM", "ASGGMM", "ATPGMM", "ARNGMM", "DDTGMM", "PFXGMM", "DCRGMM", "AMTGMM",
            "CHQGMM", "BNOGMM", "VATGMM", "LNKGMM", "USRGMM", "UDTGMM", "TIMGMM"
        ) VALUES (
            'A', :yar, '99', :brn, :prd, '435', :dno, :seq,
            0, :nar, :rvc, '602', '', 0, 0,
            :agp, :asg, :atp, :arn, :ddt, :pfx, :dcr, :amt,
            '', 0, 'N', 'N', :usr, :udt, :tim
        )
        """
    )

    created: List[Dict[str, Any]] = []
    try:
        for brn in branches:
            # CHKDUP (KGT103): skip branch if doc '435' already auto-posted today
            dup_today = db.execute(
                text(
                    """
                    SELECT 1 FROM iszdta."GSKGT1"
                    WHERE "YARGT1" = :yar AND TRIM(COALESCE("CMPGT1", '')) = '99'
                      AND TRIM(COALESCE("BRNGT1", '')) = :brn AND "PRDGT1" = :prd
                      AND TRIM(COALESCE("DCDGT1", '')) = '435' AND "DDTGT1" = :ddt
                      AND TRIM(COALESCE("VATGT1", 'N')) = 'N'
                    LIMIT 1
                    """
                ),
                {"yar": cur_yy, "brn": brn, "prd": cur_mm, "ddt": cur_yymmdd},
            ).first()
            if dup_today:
                continue

            due_rows = db.execute(
                text(
                    """
                    SELECT
                        "YARGT3" AS yar, TRIM(COALESCE("BRNGT3", '')) AS brn,
                        "PRDGT3" AS prd, TRIM(COALESCE("DCDGT3", '')) AS dcd,
                        "DNOGT3" AS dno, "SEQGT3" AS seq, "SSQGT3" AS ssq,
                        "BNOGT3" AS bno, TRIM(COALESCE("NARGT3", '')) AS nar,
                        TRIM(COALESCE("RVCGT3", '')) AS rvc, TRIM(COALESCE("PFXGT3", '')) AS pfx,
                        TRIM(COALESCE("AGPGT3", '')) AS agp, TRIM(COALESCE("ASGGT3", '')) AS asg,
                        TRIM(COALESCE("ATPGT3", '')) AS atp, TRIM(COALESCE("ARNGT3", '')) AS arn,
                        COALESCE("AMTGT3", 0) AS amt
                    FROM iszdta."GSKGT3"
                    WHERE TRIM(COALESCE("CMPGT3", '')) = '99'
                      AND TRIM(COALESCE("BRNGT3", '')) = :brn
                      AND COALESCE(NULLIF(TRIM("STSGT3"), ''), 'A') = 'A'
                      AND UPPER(TRIM(COALESCE("LNKGT3", 'N'))) != 'Y'
                      AND "BNOGT3" > 0 AND "BNOGT3" <= :cur_dt
                    ORDER BY "BNOGT3" ASC, "DCDGT3" ASC, "DNOGT3" ASC, "SEQGT3" ASC, "SSQGT3" ASC
                    FOR UPDATE
                    """
                ),
                {"brn": brn, "cur_dt": cur_yymmdd},
            ).mappings().fetchall()
            if not due_rows:
                continue

            groups: Dict[tuple, List[Dict[str, Any]]] = {}
            for r in due_rows:
                gkey = (int(r["bno"] or 0), str(r["dcd"] or ""), int(r["dno"] or 0))
                groups.setdefault(gkey, []).append(dict(r))

            for (bnogt3, _src_dcd, _src_dno), grp_rows in groups.items():
                s_bno = str(bnogt3).zfill(6)
                yy3 = int(s_bno[0:2])
                mm3 = int(s_bno[2:4])
                if mm3 < 1 or mm3 > 12:
                    continue
                doc_no = allocate_biknb1(db, yy3, "99", brn, "435", mm3)

                for r in grp_rows:
                    db.execute(
                        text(
                            """
                            UPDATE iszdta."GSKGT3" SET "LNKGT3" = 'Y'
                            WHERE "YARGT3" = :yar AND TRIM(COALESCE("CMPGT3", '')) = '99'
                              AND TRIM(COALESCE("BRNGT3", '')) = :brn AND "PRDGT3" = :prd
                              AND TRIM(COALESCE("DCDGT3", '')) = :dcd AND "DNOGT3" = :dno
                              AND "SEQGT3" = :seq AND "SSQGT3" = :ssq
                            """
                        ),
                        {
                            "yar": int(r["yar"]), "brn": brn, "prd": int(r["prd"]),
                            "dcd": str(r["dcd"]), "dno": int(r["dno"]),
                            "seq": int(r["seq"]), "ssq": int(r["ssq"]),
                        },
                    )

                agg: Dict[tuple, Dict[str, Any]] = {}
                for r in grp_rows:
                    akey = (str(r["pfx"]), str(r["agp"]), str(r["asg"]), str(r["atp"]), str(r["arn"]))
                    if akey not in agg:
                        agg[akey] = {"amt": 0.0, "nar": str(r["nar"])[:60], "rvc": str(r["rvc"])[:7]}
                    agg[akey]["amt"] = round(agg[akey]["amt"] + float(r["amt"] or 0), 2)

                sorted_keys = sorted(agg.keys())
                total_grp = 0.0
                dr_entries: List[Dict[str, Any]] = []
                seq_out = 0
                for pfx, agp, asg, atp, arn in sorted_keys:
                    info = agg[(pfx, agp, asg, atp, arn)]
                    amt = round(float(info["amt"]), 2)
                    if amt <= 0:
                        continue
                    seq_out += 1
                    total_grp = round(total_grp + amt, 2)
                    dr_params = {
                        "yar": yy3, "brn": brn, "prd": mm3, "dno": doc_no, "seq": seq_out,
                        "ddt": bnogt3, "nar": info["nar"], "rvc": info["rvc"],
                        "pfx": pfx, "agp": agp, "asg": asg, "atp": atp, "arn": arn,
                        "dcr": "D", "amt": amt, "usr": usr, "udt": udt, "tim": tim,
                    }
                    db.execute(sql_gt1, dr_params)
                    db.execute(sql_gmm, dr_params)
                    dr_entries.append(dr_params)

                for dr_p in dr_entries:
                    seq_out += 1
                    cr_params = {
                        **dr_p, "seq": seq_out,
                        "agp": "0", "asg": "9", "atp": "09", "arn": "00", "dcr": "C",
                    }
                    db.execute(sql_gt1, cr_params)
                    db.execute(sql_gmm, cr_params)

                if dr_entries:
                    created.append({
                        "doc_code": "435",
                        "doc_no": doc_no,
                        "branch_code": brn,
                        "doc_date": bnogt3,
                        "total_amount": total_grp,
                    })
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"posted_count": len(created), "vouchers": created}
