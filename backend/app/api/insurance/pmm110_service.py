"""
PMM110 Service — บันทึก/แก้ไข สถานะข้อมูลการต่อประกัน ปีถัดไป (BIKPMT + BIKAM4 + BIKNB1)
Blueprint: AS/400 ISZLIB/PMTSRC (PMM110 / PMM110C / PMM110S)
Tables: BIKPMT (U), BIKAM4 (U), BIKNB1 (U), BIKOM5 (I), BIKMAS (I), BIKCM1 (I), BIKSTY (I), BIKCDE (I)
"""
import math
from datetime import datetime
from typing import Any, Dict, List, Optional
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


STATUS_LABELS = {
    "1": "ปฏิเสธ",
    "2": "ดำเนินการ",
    "3": "อนุมัติ",
    "4": "ชำระแล้ว",
}


def _cur_yymmdd_hhmmss() -> tuple[int, int, int, int]:
    now = datetime.now()
    yy = now.year % 100
    mm = now.month
    ymd = int(f"{yy:02d}{mm:02d}{now.day:02d}")
    hms = int(f"{now.hour:02d}{now.minute:02d}{now.second:02d}")
    return yy, mm, ymd, hms


def _fmt_yymmdd_to_ddmmyy(val: Any) -> str:
    n = int(val or 0)
    if n <= 0:
        return ""
    s = str(n).zfill(6)
    if len(s) == 8:
        return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"


def _parse_ddmmyy_to_yymmdd(raw: Optional[str]) -> int:
    s = (raw or "").strip().replace("/", "").replace("-", "")
    if not s or s == "0":
        return 0
    if len(s) == 6 and s.isdigit():
        return int(f"{s[4:6]}{s[2:4]}{s[0:2]}")
    if len(s) == 8 and s.isdigit():
        return int(f"{s[6:8]}{s[2:4]}{s[0:2]}")
    return 0


def calc_as400_insurance_total(premium: float, stamp: float, discount_pct: float, is_prb: bool = False) -> float:
    """Exact AS/400 PMM110 ADDA14/24/34 formula: ceil_baht((premium + stamp)*1.07 - premium*pct/100)."""
    if is_prb and discount_pct >= 100:
        return 0.0
    if premium <= 0 and stamp <= 0:
        return 0.0
    disc = round((premium * discount_pct) / 100.0, 2)
    raw = round((premium + stamp) * 1.07 - disc, 2)
    if raw <= 0:
        return 0.0
    whole = math.floor(raw)
    if round(raw - whole, 2) != 0:
        return float(whole + 1)
    return float(whole)


def get_pmm110_lookups(db: Session) -> Dict[str, Any]:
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
    insurers = db.execute(
        text('''
            SELECT TRIM("CNOCM1") AS code, TRIM(COALESCE("TNMCM1", '')) AS name
            FROM iszdta."BIKCM1"
            WHERE TRIM(COALESCE("CTPCM1", '')) = '61'
              AND COALESCE(TRIM("STSCM1"), 'A') <> 'I'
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
        "insurers": [dict(r) for r in insurers],
        "statuses": [{"code": k, "name": v} for k, v in STATUS_LABELS.items()],
    }


def _next_biknb1_number(db: Session, year2: int, month: int, cmp: str, brn: str, dcd: str, increment: bool = True) -> int:
    col = f"N{month:02d}NB1"
    row = db.execute(
        text(f'''
            SELECT COALESCE("{col}", 0) AS cur_val
            FROM iszdta."BIKNB1"
            WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
            FOR UPDATE
        '''),
        {"yar": year2, "cmp": cmp, "brn": brn, "dcd": dcd},
    ).mappings().first()
    if not row:
        base = month * 10000
        if increment:
            db.execute(
                text(f'''
                    INSERT INTO iszdta."BIKNB1" ("STSNB1", "YARNB1", "CMPNB1", "BRNNB1", "DCDNB1", "{col}")
                    VALUES ('A', :yar, :cmp, :brn, :dcd, :val)
                '''),
                {"yar": year2, "cmp": cmp, "brn": brn, "dcd": dcd, "val": base + 1},
            )
        return base + 1
    nxt = int(row["cur_val"] or 0) + 1
    if nxt < month * 10000:
        nxt = month * 10000 + 1
    if increment:
        db.execute(
            text(f'''
                UPDATE iszdta."BIKNB1"
                SET "{col}" = :val
                WHERE "YARNB1" = :yar AND TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn AND TRIM("DCDNB1") = :dcd
            '''),
            {"val": nxt, "yar": year2, "cmp": cmp, "brn": brn, "dcd": dcd},
        )
    return nxt


def sync_orders_to_bikpmt(db: Session, company_code: str, branch_code: str, sale_month: int, sale_year: int, track_year: int) -> int:
    """AS/400 WRTPMT: sync approved BIKOM5 (SEQOM5=0) for sale_year/sale_month into BIKPMT."""
    max_seq = db.execute(
        text('''
            SELECT COALESCE(MAX("SEQPMT"), 0) FROM iszdta."BIKPMT"
            WHERE "YARPMT" = :yar AND "PRDPMT" = :prd AND "YPMPMT" = :ypm
              AND TRIM("CMPPMT") = :cmp AND TRIM("BRNPMT") = :brn
        '''),
        {"yar": sale_year, "prd": sale_month, "ypm": track_year, "cmp": company_code, "brn": branch_code},
    ).scalar() or 0

    om_rows = db.execute(
        text('''
            SELECT "DCDOM5", "APNOM5", "APDOM5", "ORDOM5", "ODTOM5", "CNOOM5", "SEROM5",
                   "ISDOM5", COALESCE("IVSOM5", 0) AS ivs, COALESCE("INTOM5", 0) AS int_amt,
                   COALESCE("ITSOM5", 0) AS its_amt
            FROM iszdta."BIKOM5"
            WHERE TRIM("CMPOM5") = :cmp AND TRIM("BRNOM5") = :brn
              AND COALESCE("SEQOM5", 0) = 0
              AND COALESCE("APDOM5", 0) > 0
              AND FLOOR("APDOM5" / 10000) = :yar
              AND MOD(FLOOR("APDOM5" / 100), 100) = :prd
            ORDER BY "APNOM5" ASC
        '''),
        {"cmp": company_code, "brn": branch_code, "yar": sale_year, "prd": sale_month},
    ).mappings().fetchall()

    inserted = 0
    cur_seq = int(max_seq)
    _, _, ymd, hms = _cur_yymmdd_hhmmss()
    for om in om_rows:
        exists = db.execute(
            text('''
                SELECT COUNT(*) FROM iszdta."BIKPMT"
                WHERE "YPMPMT" = :ypm AND "YARPMT" = :yar AND TRIM("CMPPMT") = :cmp
                  AND TRIM("BRNPMT") = :brn AND TRIM("DCDPMT") = :dcd AND "APNPMT" = :apn
            '''),
            {
                "ypm": track_year, "yar": sale_year, "cmp": company_code,
                "brn": branch_code, "dcd": str(om["DCDOM5"] or "").strip(), "apn": int(om["APNOM5"] or 0),
            },
        ).scalar()
        if exists and exists > 0:
            continue
        cno = str(om["CNOOM5"] or "").strip()
        fnm = ""
        if cno.startswith("1") and len(cno) >= 2 and cno[1:].isdigit():
            m = db.execute(
                text('SELECT TRIM(COALESCE("FNMMAS", \'\')) FROM iszdta."BIKMAS" WHERE "EPNMAS" = :epn LIMIT 1'),
                {"epn": int(cno[1:])},
            ).scalar()
            fnm = (m or "")[:15]
        elif cno:
            c = db.execute(
                text('SELECT TRIM(COALESCE("TNMCM1", \'\')) FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :cno LIMIT 1'),
                {"cno": cno},
            ).scalar()
            fnm = (c or "")[:15]

        cur_seq += 1
        its = float(om["its_amt"] or 0)
        isd = str(om["ISDOM5"] or "").strip()
        ivs = float(om["ivs"] or 0)
        db.execute(
            text('''
                INSERT INTO iszdta."BIKPMT" (
                    "ACTPMT", "YARPMT", "PRDPMT", "YPMPMT", "CMPPMT", "BRNPMT",
                    "DCDPMT", "APNPMT", "SEQPMT", "APDPMT", "ORDPMT", "ODTPMT",
                    "CNOPMT", "FNMPMT", "SERPMT", "STSPMT", "ISDPMT", "SMNPMT",
                    "IVSPMT", "INTPMT", "BDTPMT", "FDTPMT", "RDCPMT", "RDNPMT", "RDTPMT", "RSQPMT",
                    "PC1PMT", "ST1PMT", "ST0PMT", "IS1PMT", "SM1PMT", "IV2PMT", "IT3PMT",
                    "BD4PMT", "FD5PMT", "RD6PMT", "RD7PMT", "RD8PMT", "RS9PMT",
                    "PC2PMT", "ST2PMT", "DESPMT", "PRCPMT", "USRPMT", "UDTPMT", "TIMPMT"
                ) VALUES (
                    'A', :yar, :prd, :ypm, :cmp, :brn,
                    :dcd, :apn, :seq, :apd, :ord, :odt,
                    :cno, :fnm, :ser, '', :isd, '',
                    :ivs, :int_amt, 0, 0, '', 0, 0, 0,
                    0, 0, '', :is1, '', :iv2, :its,
                    0, 0, '', 0, 0, 0,
                    0, 0, '', 'Y', 'ADMIN', :ymd, :hms
                )
            '''),
            {
                "yar": sale_year, "prd": sale_month, "ypm": track_year,
                "cmp": company_code, "brn": branch_code,
                "dcd": str(om["DCDOM5"] or "").strip(), "apn": int(om["APNOM5"] or 0),
                "seq": cur_seq, "apd": int(om["APDOM5"] or 0),
                "ord": int(om["ORDOM5"] or 0), "odt": int(om["ODTOM5"] or 0),
                "cno": cno, "fnm": fnm, "ser": str(om["SEROM5"] or "").strip(),
                "isd": isd, "ivs": ivs, "int_amt": float(om["int_amt"] or 0),
                "is1": isd if its != 0 else "", "iv2": ivs if its != 0 else 0, "its": its,
                "ymd": ymd, "hms": hms,
            },
        )
        inserted += 1
    if inserted > 0:
        db.commit()
    return inserted


def list_pmm110_renewals(
    db: Session,
    company_code: str = "99",
    branch_code: str = "00",
    sale_month: Optional[int] = None,
    sale_year: Optional[int] = None,
    track_year: Optional[int] = None,
    search: Optional[str] = None,
    status_filter: Optional[str] = None,
    auto_sync: bool = False,
) -> Dict[str, Any]:
    synced = 0
    if auto_sync and sale_month and sale_year and track_year:
        synced = sync_orders_to_bikpmt(db, company_code.strip(), branch_code.strip(), sale_month, sale_year, track_year)

    conds = ['TRIM(COALESCE(p."CMPPMT", \'\')) = :cmp']
    params: Dict[str, Any] = {"cmp": company_code.strip()}
    if branch_code and branch_code.strip() != "ALL":
        conds.append('TRIM(COALESCE(p."BRNPMT", \'\')) = :brn')
        params["brn"] = branch_code.strip()
    if sale_year:
        conds.append('p."YARPMT" = :yar')
        params["yar"] = int(sale_year)
    if sale_month:
        conds.append('p."PRDPMT" = :prd')
        params["prd"] = int(sale_month)
    if track_year:
        conds.append('p."YPMPMT" = :ypm')
        params["ypm"] = int(track_year)
    if status_filter and status_filter != "ALL":
        conds.append('TRIM(COALESCE(p."STSPMT", \'\')) = :sts')
        params["sts"] = status_filter.strip()

    rows = db.execute(
        text(f'''
            SELECT
                p."YARPMT", p."PRDPMT", p."YPMPMT",
                TRIM(COALESCE(p."CMPPMT", '')) AS cmp,
                TRIM(COALESCE(p."BRNPMT", '')) AS brn,
                TRIM(COALESCE(p."DCDPMT", '')) AS dcd,
                COALESCE(p."APNPMT", 0) AS apn,
                COALESCE(p."SEQPMT", 0) AS seq,
                COALESCE(p."APDPMT", 0) AS apd,
                COALESCE(p."ORDPMT", 0) AS ord_no,
                TRIM(COALESCE(p."CNOPMT", '')) AS cno,
                TRIM(COALESCE(p."FNMPMT", '')) AS fnm,
                TRIM(COALESCE(p."SERPMT", '')) AS ser,
                TRIM(COALESCE(p."STSPMT", '')) AS sts1,
                TRIM(COALESCE(p."ISDPMT", '')) AS isd1,
                TRIM(COALESCE(p."SMNPMT", '')) AS sal1,
                COALESCE(p."IVSPMT", 0) AS ivs1,
                COALESCE(p."INTPMT", 0) AS int1,
                COALESCE(p."BDTPMT", 0) AS bdt1,
                COALESCE(p."FDTPMT", 0) AS fdt1,
                COALESCE(p."RDNPMT", 0) AS dno1,
                COALESCE(p."RDTPMT", 0) AS dte1,
                COALESCE(p."PC1PMT", 0) AS pct1,
                COALESCE(p."ST1PMT", 0) AS stp1,
                TRIM(COALESCE(p."PRCPMT", 'Y')) AS same_pay,
                TRIM(COALESCE(p."ST0PMT", '')) AS sts2,
                TRIM(COALESCE(p."IS1PMT", '')) AS isd2,
                TRIM(COALESCE(p."SM1PMT", '')) AS sal2,
                COALESCE(p."IV2PMT", 0) AS ivs2,
                COALESCE(p."IT3PMT", 0) AS its2,
                COALESCE(p."BD4PMT", 0) AS bdt2,
                COALESCE(p."FD5PMT", 0) AS fdt2,
                COALESCE(p."RD7PMT", 0) AS dno2,
                COALESCE(p."RD8PMT", 0) AS dte2,
                COALESCE(p."PC2PMT", 0) AS pct2,
                COALESCE(p."ST2PMT", 0) AS stp2,
                TRIM(COALESCE(p."DESPMT", '')) AS remark,
                TRIM(COALESCE(sty."SNOSTY", '')) AS engine_no,
                TRIM(COALESCE(c1."TNMCM1", '')) AS ins1_name,
                TRIM(COALESCE(c2."TNMCM1", '')) AS ins2_name,
                TRIM(COALESCE(cust."TNMCM1", '')) AS cust_cm1_name
            FROM iszdta."BIKPMT" p
            LEFT JOIN iszdta."BIKSTY" sty ON TRIM(sty."SERSTY") = TRIM(p."SERPMT")
            LEFT JOIN iszdta."BIKCM1" c1 ON TRIM(c1."CNOCM1") = TRIM(p."ISDPMT")
            LEFT JOIN iszdta."BIKCM1" c2 ON TRIM(c2."CNOCM1") = TRIM(p."IS1PMT")
            LEFT JOIN iszdta."BIKCM1" cust ON TRIM(cust."CNOCM1") = TRIM(p."CNOPMT")
            WHERE {" AND ".join(conds)}
            ORDER BY p."YPMPMT" DESC, p."YARPMT" DESC, p."PRDPMT" DESC, p."SEQPMT" ASC
            LIMIT 300
        '''),
        params,
    ).mappings().fetchall()

    items = []
    for r in rows:
        cno = r["cno"]
        cust_name = r["cust_cm1_name"] or r["fnm"]
        phone = ""
        if cno.startswith("1") and len(cno) >= 2 and cno[1:].isdigit():
            m = db.execute(
                text('SELECT TRIM(COALESCE("FNMMAS", \'\')) AS f, TRIM(COALESCE("LNMMAS", \'\')) AS l, TRIM(COALESCE("PHNMAS", \'\')) AS ph FROM iszdta."BIKMAS" WHERE "EPNMAS" = :epn LIMIT 1'),
                {"epn": int(cno[1:])},
            ).mappings().first()
            if m:
                cust_name = f"{m['f']} {m['l']}".strip() or cust_name
                phone = m["ph"]
        int1, stp1, pct1 = float(r["int1"]), float(r["stp1"]), float(r["pct1"])
        its2, stp2, pct2 = float(r["its2"]), float(r["stp2"]), float(r["pct2"])
        sts1 = r["sts1"] or ""
        sts2 = r["sts2"] or ""
        items.append({
            "sale_year": int(r["YARPMT"] or 0),
            "sale_month": int(r["PRDPMT"] or 0),
            "track_year": int(r["YPMPMT"] or 0),
            "company_code": r["cmp"],
            "branch_code": r["brn"],
            "doc_code": r["dcd"],
            "app_no": int(r["apn"] or 0),
            "seq_no": int(r["seq"] or 0),
            "app_date": _fmt_yymmdd_to_ddmmyy(r["apd"]),
            "order_no": int(r["ord_no"] or 0),
            "customer_code": cno,
            "customer_name": cust_name,
            "phone": phone,
            "chassis_no": r["ser"],
            "engine_no": r["engine_no"],
            "status_1": sts1,
            "status_1_name": STATUS_LABELS.get(sts1, "รอดำเนินการ"),
            "insurer_1": r["isd1"],
            "insurer_1_name": r["ins1_name"],
            "salesman_1": r["sal1"],
            "sum_insured_1": float(r["ivs1"]),
            "premium_1": int1,
            "discount_pct_1": pct1,
            "stamp_1": stp1,
            "total_1": calc_as400_insurance_total(int1, stp1, pct1, False),
            "start_date_1": _fmt_yymmdd_to_ddmmyy(r["bdt1"]),
            "end_date_1": _fmt_yymmdd_to_ddmmyy(r["fdt1"]),
            "voucher_no_1": int(r["dno1"] or 0),
            "voucher_date_1": _fmt_yymmdd_to_ddmmyy(r["dte1"]),
            "same_pay": r["same_pay"] or "Y",
            "status_2": sts2,
            "status_2_name": STATUS_LABELS.get(sts2, "รอดำเนินการ"),
            "insurer_2": r["isd2"],
            "insurer_2_name": r["ins2_name"],
            "salesman_2": r["sal2"],
            "sum_insured_2": float(r["ivs2"]),
            "premium_2": its2,
            "discount_pct_2": pct2,
            "stamp_2": stp2,
            "total_2": calc_as400_insurance_total(its2, stp2, pct2, True),
            "start_date_2": _fmt_yymmdd_to_ddmmyy(r["bdt2"]),
            "end_date_2": _fmt_yymmdd_to_ddmmyy(r["fdt2"]),
            "voucher_no_2": int(r["dno2"] or 0),
            "voucher_date_2": _fmt_yymmdd_to_ddmmyy(r["dte2"]),
            "remark": r["remark"],
        })

    if search and search.strip():
        q = search.strip().lower()
        items = [
            it for it in items
            if q in it["customer_code"].lower()
            or q in it["customer_name"].lower()
            or q in it["chassis_no"].lower()
            or q in str(it["order_no"])
            or q in str(it["app_no"])
        ]
    return {"items": items, "total": len(items), "synced": synced}


def save_pmm110_renewal(db: Session, payload: Dict[str, Any]) -> Dict[str, Any]:
    """AS/400 UPDPMT + ADDVO1/2/3 (BIKNB1 '88'/BRN/'123') + ADDA14/24/34 (BIKAM4)."""
    yar = int(payload.get("sale_year") or 0)
    prd = int(payload.get("sale_month") or 0)
    ypm = int(payload.get("track_year") or 0)
    cmp_c = str(payload.get("company_code") or "99").strip()
    brn = str(payload.get("branch_code") or "00").strip()
    seq = int(payload.get("seq_no") or 0)

    existing = db.execute(
        text('''
            SELECT "CNOPMT", "ORDPMT", "SERPMT", COALESCE("RDNPMT", 0) AS dno1, COALESCE("RDTPMT", 0) AS dte1,
                   COALESCE("RD7PMT", 0) AS dno2, COALESCE("RD8PMT", 0) AS dte2
            FROM iszdta."BIKPMT"
            WHERE "YARPMT" = :yar AND "PRDPMT" = :prd AND "YPMPMT" = :ypm
              AND TRIM("CMPPMT") = :cmp AND TRIM("BRNPMT") = :brn AND "SEQPMT" = :seq
        '''),
        {"yar": yar, "prd": prd, "ypm": ypm, "cmp": cmp_c, "brn": brn, "seq": seq},
    ).mappings().first()
    if not existing:
        raise HTTPException(status_code=404, detail="ไม่พบข้อมูลรายการต่อประกันที่ต้องการแก้ไข")

    same_pay = str(payload.get("same_pay") or "Y").strip().upper()[:1]
    sts1 = str(payload.get("status_1") or "2").strip()[:1]
    isd1 = str(payload.get("insurer_1") or "").strip()[:7]
    sal1 = str(payload.get("salesman_1") or "").strip()[:15]
    ivs1 = float(payload.get("sum_insured_1") or 0)
    int1 = float(payload.get("premium_1") or 0)
    pct1 = float(payload.get("discount_pct_1") or 0)
    stp1 = float(payload.get("stamp_1") or 0)
    bdt1 = _parse_ddmmyy_to_yymmdd(payload.get("start_date_1"))
    fdt1 = _parse_ddmmyy_to_yymmdd(payload.get("end_date_1"))

    sts2 = sts1 if same_pay == "Y" and not payload.get("status_2") else str(payload.get("status_2") or "").strip()[:1]
    isd2 = isd1 if same_pay == "Y" and not payload.get("insurer_2") else str(payload.get("insurer_2") or "").strip()[:7]
    sal2 = sal1 if same_pay == "Y" and not payload.get("salesman_2") else str(payload.get("salesman_2") or "").strip()[:15]
    ivs2 = ivs1 if same_pay == "Y" and not payload.get("sum_insured_2") else float(payload.get("sum_insured_2") or 0)
    its2 = float(payload.get("premium_2") or 0)
    pct2 = float(payload.get("discount_pct_2") or 0)
    stp2 = float(payload.get("stamp_2") or 0)
    bdt2 = bdt1 if same_pay == "Y" and not payload.get("start_date_2") else _parse_ddmmyy_to_yymmdd(payload.get("start_date_2"))
    fdt2 = fdt1 if same_pay == "Y" and not payload.get("end_date_2") else _parse_ddmmyy_to_yymmdd(payload.get("end_date_2"))
    remark = str(payload.get("remark") or "").strip()[:40]

    # AS/400 SCRN03 validations
    if sts1 == "3":
        if ivs1 <= 0 or int1 <= 0:
            raise HTTPException(status_code=400, detail="สถานะอนุมัติ (เบี้ยประกัน): กรุณาระบุทุนประกันและเบี้ยประกันมากกว่า 0")
        if bdt1 <= 0 or fdt1 <= 0:
            raise HTTPException(status_code=400, detail="สถานะอนุมัติ (เบี้ยประกัน): กรุณาระบุวันเริ่มคุ้มครองและวันครบอายุ")
    if sts2 == "3":
        if its2 <= 0:
            raise HTTPException(status_code=400, detail="สถานะอนุมัติ (พ.ร.บ.): กรุณาระบุเบี้ย พ.ร.บ. มากกว่า 0")
        if bdt2 <= 0 or fdt2 <= 0:
            raise HTTPException(status_code=400, detail="สถานะอนุมัติ (พ.ร.บ.): กรุณาระบุวันเริ่มและวันครบอายุ พ.ร.บ.")
    if isd1:
        ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :c'), {"c": isd1}).scalar()
        if not ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัทประกัน {isd1} ในระบบ")
    if isd2:
        ok = db.execute(text('SELECT COUNT(*) FROM iszdta."BIKCM1" WHERE TRIM("CNOCM1") = :c'), {"c": isd2}).scalar()
        if not ok:
            raise HTTPException(status_code=400, detail=f"ไม่พบรหัสบริษัท พ.ร.บ. {isd2} ในระบบ")

    yy, mm, ymd, hms = _cur_yymmdd_hhmmss()
    dno1, dte1 = int(existing["dno1"] or 0), int(existing["dte1"] or 0)
    dno2, dte2 = int(existing["dno2"] or 0), int(existing["dte2"] or 0)
    recat1 = calc_as400_insurance_total(int1, stp1, pct1, False)
    recat2 = calc_as400_insurance_total(its2, stp2, pct2, True)

    created_vouchers: List[int] = []
    try:
        # Case *IN71: both vouchers 0 -> allocate single BIKNB1 ('88', brn, '123') if either is '3'
        if dno1 == 0 and dno2 == 0 and (sts1 == "3" or sts2 == "3"):
            vno = _next_biknb1_number(db, yy, mm, "88", brn, "123", increment=True)
            total_am4 = 0.0
            if sts1 == "3":
                dno1, dte1 = vno, ymd
                total_am4 += recat1
            if sts2 == "3":
                dno2, dte2 = vno, ymd
                total_am4 += recat2
            _upsert_bikam4_123(db, yy, brn, vno, ymd, str(existing["CNOPMT"] or "").strip(), int(existing["ORDPMT"] or 0), str(existing["SERPMT"] or "").strip(), isd1 or isd2, total_am4)
            created_vouchers.append(vno)
        # Case *IN72: dno1 != 0, dno2 == 0, sts2 == '3'
        elif dno1 != 0 and dno2 == 0 and sts2 == "3":
            vno = _next_biknb1_number(db, yy, mm, "88", brn, "123", increment=True)
            dno2, dte2 = vno, ymd
            _upsert_bikam4_123(db, yy, brn, vno, ymd, str(existing["CNOPMT"] or "").strip(), int(existing["ORDPMT"] or 0), str(existing["SERPMT"] or "").strip(), isd2 or isd1, recat2)
            created_vouchers.append(vno)
        # Case *IN73: dno1 == 0, dno2 != 0, sts1 == '3'
        elif dno1 == 0 and dno2 != 0 and sts1 == "3":
            vno = _next_biknb1_number(db, yy, mm, "88", brn, "123", increment=True)
            dno1, dte1 = vno, ymd
            _upsert_bikam4_123(db, yy, brn, vno, ymd, str(existing["CNOPMT"] or "").strip(), int(existing["ORDPMT"] or 0), str(existing["SERPMT"] or "").strip(), isd1 or isd2, recat1)
            created_vouchers.append(vno)

        db.execute(
            text('''
                UPDATE iszdta."BIKPMT"
                SET "STSPMT" = :sts1, "ISDPMT" = :isd1, "SMNPMT" = :sal1,
                    "IVSPMT" = :ivs1, "INTPMT" = :int1, "PC1PMT" = :pct1, "ST1PMT" = :stp1,
                    "BDTPMT" = :bdt1, "FDTPMT" = :fdt1,
                    "RDCPMT" = CASE WHEN :dno1 > 0 THEN '123' ELSE "RDCPMT" END,
                    "RDNPMT" = :dno1, "RDTPMT" = :dte1, "RSQPMT" = CASE WHEN :dno1 > 0 THEN 1 ELSE 0 END,
                    "PRCPMT" = :same_pay,
                    "ST0PMT" = :sts2, "IS1PMT" = :isd2, "SM1PMT" = :sal2,
                    "IV2PMT" = :ivs2, "IT3PMT" = :its2, "PC2PMT" = :pct2, "ST2PMT" = :stp2,
                    "BD4PMT" = :bdt2, "FD5PMT" = :fdt2,
                    "RD6PMT" = CASE WHEN :dno2 > 0 THEN '123' ELSE "RD6PMT" END,
                    "RD7PMT" = :dno2, "RD8PMT" = :dte2, "RS9PMT" = CASE WHEN :dno2 > 0 THEN 1 ELSE 0 END,
                    "DESPMT" = :remark, "USRPMT" = 'ADMIN', "UDTPMT" = :ymd, "TIMPMT" = :hms
                WHERE "YARPMT" = :yar AND "PRDPMT" = :prd AND "YPMPMT" = :ypm
                  AND TRIM("CMPPMT") = :cmp AND TRIM("BRNPMT") = :brn AND "SEQPMT" = :seq
            '''),
            {
                "sts1": sts1, "isd1": isd1, "sal1": sal1, "ivs1": ivs1, "int1": int1, "pct1": pct1, "stp1": stp1,
                "bdt1": bdt1, "fdt1": fdt1, "dno1": dno1, "dte1": dte1, "same_pay": same_pay,
                "sts2": sts2, "isd2": isd2, "sal2": sal2, "ivs2": ivs2, "its2": its2, "pct2": pct2, "stp2": stp2,
                "bdt2": bdt2, "fdt2": fdt2, "dno2": dno2, "dte2": dte2, "remark": remark,
                "ymd": ymd, "hms": hms, "yar": yar, "prd": prd, "ypm": ypm, "cmp": cmp_c, "brn": brn, "seq": seq,
            },
        )
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"ไม่สามารถบันทึกสถานะต่อประกันได้: {str(exc)}")

    vmsg = f" (ออกเอกสารลูกหนี้ 123-{created_vouchers[0]})" if created_vouchers else ""
    return {"status": "success", "message": f"บันทึกสถานะต่อประกันเรียบร้อยแล้ว{vmsg}", "voucher_no_1": dno1, "voucher_no_2": dno2}


def _upsert_bikam4_123(
    db: Session, year2: int, brn: str, dno: int, ymd: int, cno: str, ord_no: int, ser: str, ins_code: str, amount: float
) -> None:
    exists = db.execute(
        text('''
            SELECT COUNT(*) FROM iszdta."BIKAM4"
            WHERE "YARAM4" = :yar AND TRIM("CMPAM4") = '88' AND TRIM("BRNAM4") = :brn
              AND TRIM("DCDAM4") = '123' AND "DNOAM4" = :dno AND "SEQAM4" = 1
        '''),
        {"yar": year2, "brn": brn, "dno": dno},
    ).scalar()
    params = {
        "yar": year2, "brn": brn, "dno": dno, "ymd": ymd, "cno": cno,
        "ord": ord_no, "ser": ser, "nte": ins_code[:8], "amt": round(amount, 2),
    }
    if exists and exists > 0:
        db.execute(
            text('''
                UPDATE iszdta."BIKAM4"
                SET "ACYAM4" = :amt, "BCYAM4" = :amt, "AMTAM4" = :amt, "BALAM4" = :amt, "NTEAM4" = :nte
                WHERE "YARAM4" = :yar AND TRIM("CMPAM4") = '88' AND TRIM("BRNAM4") = :brn
                  AND TRIM("DCDAM4") = '123' AND "DNOAM4" = :dno AND "SEQAM4" = 1
            '''),
            params,
        )
    else:
        db.execute(
            text('''
                INSERT INTO iszdta."BIKAM4" (
                    "STSAM4", "YARAM4", "CNOAM4", "CMPAM4", "IDTAM4", "DCDAM4", "DNOAM4", "SEQAM4",
                    "BRNAM4", "DEPAM4", "PRTAM4", "PRCAM4", "ATPAM4", "CYTAM4", "CYRAM4",
                    "ACYAM4", "BCYAM4", "AMTAM4", "BALAM4", "CTPAM4", "SDTAM4", "CPDAM4",
                    "FLGAM4", "ORDAM4", "DDTAM4", "ITPAM4", "ABBAM4", "NTEAM4", "SERAM4"
                ) VALUES (
                    'A', :yar, :cno, '88', :ymd, '123', :dno, 1,
                    :brn, '01', 'Y', 'U', 'D', 'BHT', 1.0000,
                    :amt, :amt, :amt, :amt, '61', :ymd, :ymd,
                    'Y', :ord, :ymd, 'X', 'INS', :nte, :ser
                )
            '''),
            params,
        )
