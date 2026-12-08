"""
Helper utilities for Cheque Clearing & Reconciliation (APP210 / APR210).
Implements date formatting, monthly BIKNB1 ('990') running number allocation,
bank/pending account resolution (GENGT1), lookup queries, and unified cheque CTE.
"""
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import text
from sqlalchemy.orm import Session


def format_yymmdd_to_dmy(num_date: Optional[Any]) -> str:
    """Convert YYMMDD integer (e.g. 261115) to DD/MM/YY string."""
    if num_date is None:
        return ""
    try:
        val = int(num_date)
        if val <= 0:
            return ""
        s = str(val).zfill(6)
        if len(s) == 6:
            return f"{s[4:6]}/{s[2:4]}/{s[0:2]}"
        if len(s) == 8:
            return f"{s[6:8]}/{s[4:6]}/{s[2:4]}"
    except Exception:
        pass
    return ""


def parse_dmy_to_yymmdd(date_str: Optional[str]) -> Optional[int]:
    """Parse DD/MM/YY, DD/MM/YYYY, or DDMMYY string to YYMMDD integer."""
    if not date_str or not str(date_str).strip():
        return None
    cleaned = str(date_str).strip().replace("-", "/").replace(".", "/")
    parts = cleaned.split("/")
    if len(parts) == 3:
        try:
            dd = int(parts[0])
            mm = int(parts[1])
            yy_raw = int(parts[2])
            yy = yy_raw % 100
            if 1 <= dd <= 31 and 1 <= mm <= 12:
                return yy * 10000 + mm * 100 + dd
        except ValueError:
            return None
    elif len(cleaned) == 6 and cleaned.isdigit():
        dd = int(cleaned[0:2])
        mm = int(cleaned[2:4])
        yy = int(cleaned[4:6])
        if 1 <= dd <= 31 and 1 <= mm <= 12:
            return yy * 10000 + mm * 100 + dd
    return None


def extract_year_month(yymmdd: int) -> Tuple[int, int]:
    """Return (yy, mm) from YYMMDD integer."""
    now = datetime.now()
    if not yymmdd or yymmdd <= 0:
        return now.year % 100, now.month
    yy = (yymmdd // 10000) % 100
    mm = (yymmdd // 100) % 100
    if mm < 1 or mm > 12:
        mm = now.month
    if yy <= 0:
        yy = now.year % 100
    return yy, mm


def allocate_biknb1_990(
    db: Session,
    company_code: str,
    branch_code: str,
    clear_dt_yymmdd: int,
    commit_increment: bool = False,
) -> int:
    """
    Strictly allocate or preview monthly G/L voucher number ('990') from iszdta."BIKNB1"
    matching GENVOU in APP210.src (N01NB1..N12NB1). Never uses table aggregates.
    """
    yy, mm = extract_year_month(clear_dt_yymmdd)
    cmp_c = (company_code or "99").strip()[:2]
    brn_c = (branch_code or "00").strip()[:2]
    col_name = f"N{mm:02d}NB1"
    base_no = mm * 10000
    lock_sql = "FOR UPDATE" if commit_increment else ""

    row = db.execute(
        text(f"""
            SELECT "{col_name}" AS cur_val
            FROM iszdta."BIKNB1"
            WHERE TRIM("CMPNB1") = :cmp
              AND TRIM("BRNNB1") = :brn
              AND TRIM("DCDNB1") = '990'
              AND "YARNB1" = :yar
            {lock_sql}
        """),
        {"cmp": cmp_c, "brn": brn_c, "yar": yy},
    ).mappings().fetchone()

    if not row:
        next_no = base_no + 1
        if commit_increment:
            cols = ", ".join(f'"N{m:02d}NB1"' for m in range(1, 13))
            vals = ", ".join(str(next_no if m == mm else m * 10000) for m in range(1, 13))
            db.execute(
                text(f"""
                    INSERT INTO iszdta."BIKNB1" ("STSNB1", "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1", {cols})
                    VALUES ('A', :cmp, :brn, '990', :yar, {vals})
                """),
                {"cmp": cmp_c, "brn": brn_c, "yar": yy},
            )
        return next_no

    cur_val = int(row["cur_val"] or 0)
    if cur_val < base_no:
        cur_val = base_no
    next_no = cur_val + 1

    if commit_increment:
        db.execute(
            text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = :next_val
                WHERE TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = '990'
                  AND "YARNB1" = :yar
            """),
            {"next_val": next_no, "cmp": cmp_c, "brn": brn_c, "yar": yy},
        )
    return next_no


def split_account_code(acc_code: str) -> Tuple[str, str, str, str]:
    """Split '0-2-80-00' or '028000' into (AGP, ASG, ATP, ARN)."""
    raw = (acc_code or "").strip()
    if "-" in raw:
        parts = [p.strip() for p in raw.split("-")]
        agp = (parts[0] if len(parts) > 0 and parts[0] else "0")[:1]
        asg = (parts[1] if len(parts) > 1 and parts[1] else "0")[:1]
        atp = (parts[2] if len(parts) > 2 and parts[2] else "00").zfill(2)[:2]
        arn = (parts[3] if len(parts) > 3 and parts[3] else "00").zfill(2)[:3]
        return agp, asg, atp, arn
    digits = "".join(ch for ch in raw if ch.isdigit()).zfill(6)
    return digits[0:1], digits[1:2], digits[2:4], digits[4:6]


NON_CLEARING_BANK_CODES = ("000", "002", "5", "8", "PTC", "INC", "TRN")


def split_cheque_no_9(chq_no: str) -> Tuple[str, str]:
    """Split up to 9-char AS/400 cheque number into (NTEYMx[8], SUBYMx[1])."""
    s = (chq_no or "").strip()[:9]
    return s[:8], (s[8:9] if len(s) >= 9 else "")


def va_numeric_to_account_code(va_val: Any, is_va2: bool = False) -> str:
    """
    Convert BIKCDE VA1CDE (e.g. 28000 -> '0-2-80-00') or VA2CDE (e.g. 2.1110 -> '0-2-11-10').
    """
    if va_val is None:
        return ""
    try:
        fval = float(va_val)
        if fval <= 0:
            return ""
        int_val = int(round(fval * 10000)) if is_va2 else int(round(fval))
        s = str(int_val).zfill(6)
        if len(s) >= 6:
            s = s[-6:]
            return f"{s[0]}-{s[1]}-{s[2:4]}-{s[4:6]}"
    except Exception:
        pass
    return ""


def lookup_account_name(db: Session, company_code: str, account_code: str) -> str:
    """Resolve account Thai description from GSKAC1."""
    agp, asg, atp, arn = split_account_code(account_code)
    row = db.execute(
        text("""
            SELECT TRIM("TNMAC1") AS tnm
            FROM iszdta."GSKAC1"
            WHERE TRIM(COALESCE("AGPAC1", '')) = :agp
              AND TRIM(COALESCE("ASGAC1", '')) = :asg
              AND LPAD(TRIM(COALESCE("ATPAC1", '')), 2, '0') = :atp
              AND LPAD(TRIM(COALESCE("ARNAC1", '')), 2, '0') = :arn
            ORDER BY CASE
                WHEN TRIM("CMPAC1") = :cmp THEN 0
                WHEN TRIM("CMPAC1") = '99' THEN 1
                ELSE 2
            END
            LIMIT 1
        """),
        {"cmp": (company_code or "99").strip()[:2], "agp": agp, "asg": asg, "atp": atp, "arn": arn},
    ).mappings().fetchone()
    if row and row["tnm"]:
        return str(row["tnm"])
    if account_code.startswith("0-2-8"):
        return "เช็คระหว่างทาง"
    if account_code == "0-2-50-00":
        return "เงินฝากธนาคาร-เช็คในมือ"
    return "บัญชีเงินฝากธนาคาร"


def _account_exists_in_company(db: Session, company_code: str, account_code: str) -> bool:
    """Return True if account_code exists in GSKAC1 for the exact company_code."""
    agp, asg, atp, arn = split_account_code(account_code)
    row = db.execute(
        text("""
            SELECT 1
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND COALESCE(TRIM("STSAC1"), 'A') != 'I'
              AND TRIM(COALESCE("AGPAC1", '')) = :agp
              AND TRIM(COALESCE("ASGAC1", '')) = :asg
              AND LPAD(TRIM(COALESCE("ATPAC1", '')), 2, '0') = :atp
              AND LPAD(TRIM(COALESCE("ARNAC1", '')), 2, '0') = :arn
            LIMIT 1
        """),
        {"cmp": company_code.strip()[:2], "agp": agp, "asg": asg, "atp": atp, "arn": arn},
    ).fetchone()
    return row is not None


def resolve_gengt1_accounts(
    db: Session,
    company_code: str,
    branch_code: str,
    bank_code: str,
    payment_voucher_no: Optional[int],
    cheque_no: str,
    fiscal_year: Optional[int] = None,
    department: str = "00",
) -> Dict[str, str]:
    """
    Exact GENGT1 account resolution (APP210.src lines 942-1045):
      - Debit (Seq 1): Pending Cheque Account (0-2-8x-xx from 402/403 Credit GL or VA1CDE, else 0-2-80-00)
      - Credit (Seq 2): Bank Current Account (ACCGT2 from BIKCDE CIDCDE='BK' VA2CDE / VA1CDE)
    """
    cmp_c = (company_code or "99").strip()[:2]
    brn_c = (branch_code or "00").strip()[:2]
    dep_c = (department or "00").strip()[:2].zfill(2)
    bk_c = (bank_code or "").strip()[:3]
    chq_c = (cheque_no or "").strip()[:12]
    yar_val = int(fiscal_year or 0)

    bk_row = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name,
                   TRIM(COALESCE("ABBCDE", '')) AS abb,
                   "VA1CDE" AS va1, "VA2CDE" AS va2
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BK' AND TRIM("CNOCDE") = :bk
            LIMIT 1
        """),
        {"bk": bk_c},
    ).mappings().fetchone()

    va1_acc = va_numeric_to_account_code(bk_row["va1"], is_va2=False) if bk_row else ""
    va2_acc = va_numeric_to_account_code(bk_row["va2"], is_va2=True) if bk_row else ""
    credit_acc = va2_acc or va1_acc or "0-2-11-10"

    orig_credit_acc = ""
    orig_pfx = f"{brn_c}{dep_c}"
    if payment_voucher_no and payment_voucher_no > 0:
        gt_row = None
        for tbl, sfx in (("GSKGT1", "GT1"), ("GSKGMM", "GMM")):
            gt_row = db.execute(
                text(f"""
                    SELECT TRIM("AGP{sfx}") AS agp, TRIM("ASG{sfx}") AS asg,
                           TRIM(COALESCE("ATP{sfx}", '')) AS atp, TRIM(COALESCE("ARN{sfx}", '')) AS arn,
                           TRIM(COALESCE("PFX{sfx}", '')) AS pfx
                    FROM iszdta."{tbl}"
                    WHERE TRIM("CMP{sfx}") = :cmp AND TRIM("BRN{sfx}") = :brn
                      AND (:yar = 0 OR CAST(COALESCE("YAR{sfx}", 0) AS INTEGER) = :yar)
                      AND "DNO{sfx}" = :pno AND TRIM("DCD{sfx}") IN ('402', '403')
                      AND TRIM("DCR{sfx}") = 'C' AND COALESCE(TRIM("STS{sfx}"), 'A') != 'I'
                      AND TRIM(COALESCE("AGP{sfx}", '')) = '0' AND TRIM(COALESCE("ASG{sfx}", '')) = '2'
                    ORDER BY CASE WHEN TRIM(COALESCE("CHQ{sfx}", '')) = :chq THEN 0
                                  WHEN TRIM(COALESCE("ATP{sfx}", '')) LIKE '8%' THEN 1 ELSE 2 END, "SEQ{sfx}" ASC
                    LIMIT 1
                """),
                {"cmp": cmp_c, "brn": brn_c, "yar": yar_val, "pno": int(payment_voucher_no), "chq": chq_c},
            ).mappings().fetchone()
            if gt_row and gt_row["agp"]:
                break
        if gt_row and gt_row["agp"]:
            orig_credit_acc = f"{gt_row['agp']}-{gt_row['asg']}-{gt_row['atp'].zfill(2)}-{gt_row['arn'].zfill(2)}"
            if gt_row["pfx"]:
                orig_pfx = gt_row["pfx"]

    debit_acc = "0-2-80-00"
    if orig_credit_acc.startswith("0-2-8") and orig_credit_acc != credit_acc and _account_exists_in_company(db, cmp_c, orig_credit_acc):
        debit_acc = orig_credit_acc
    elif va1_acc != credit_acc and va1_acc.startswith("0-2-8") and _account_exists_in_company(db, cmp_c, va1_acc):
        debit_acc = va1_acc

    return {
        "prefix_code": orig_pfx[:6] or f"{brn_c}{dep_c}",
        "debit_account_code": debit_acc,
        "debit_account_name": lookup_account_name(db, cmp_c, debit_acc),
        "credit_account_code": credit_acc,
        "credit_account_name": lookup_account_name(db, cmp_c, credit_acc),
        "bank_name": str(bk_row["name"]) if bk_row and bk_row["name"] else bk_c,
    }


UNIFIED_CHEQUES_CTE = """
WITH rt1_hdr AS (
    SELECT DISTINCT ON (CAST(COALESCE("YARRT1", 26) AS INTEGER), TRIM("CMPRT1"), TRIM("BRNRT1"), CAST("DNORT1" AS INTEGER))
        CAST(COALESCE("YARRT1", 26) AS INTEGER) AS yar,
        TRIM("CMPRT1") AS cmp,
        TRIM("BRNRT1") AS brn,
        CAST("DNORT1" AS INTEGER) AS dno,
        TRIM(COALESCE("DEPRT1", '00')) AS dep,
        CAST(COALESCE("IDTRT1", 0) AS INTEGER) AS idt,
        CAST(COALESCE("DDTRT1", 0) AS INTEGER) AS ddt,
        TRIM(COALESCE("PINRT1", '')) AS pin,
        TRIM(COALESCE("BAKRT1", '')) AS bak,
        TRIM(COALESCE("NOTRT1", '')) AS not_no,
        TRIM(COALESCE("NTYRT1", '')) AS nty,
        TRIM(COALESCE("NARRT1", '')) AS nar
    FROM iszdta."BIKRT1"
    WHERE TRIM("DCDRT1") IN ('176', '177', '171', '170', '402')
      AND COALESCE(TRIM("STSRT1"), 'A') != 'I'
    ORDER BY CAST(COALESCE("YARRT1", 26) AS INTEGER), TRIM("CMPRT1"), TRIM("BRNRT1"), CAST("DNORT1" AS INTEGER),
             CASE WHEN TRIM("DCDRT1") IN ('176', '177') THEN 0 ELSE 1 END,
             "SEQRT1" ASC
),
rt1_clr AS (
    SELECT DISTINCT ON (CAST(COALESCE("YARRT1", 26) AS INTEGER), TRIM("CMPRT1"), TRIM("BRNRT1"), CAST("DNORT1" AS INTEGER), TRIM(COALESCE("NOTRT1", '')))
        CAST(COALESCE("YARRT1", 26) AS INTEGER) AS yar,
        TRIM("CMPRT1") AS cmp,
        TRIM("BRNRT1") AS brn,
        CAST("DNORT1" AS INTEGER) AS dno,
        TRIM(COALESCE("NOTRT1", '')) AS not_no,
        CAST(COALESCE("IDTRT1", 0) AS INTEGER) AS clr_dt,
        CAST(COALESCE("DDTRT1", 0) AS INTEGER) AS chq_dt,
        CAST(COALESCE("RGDRT1", 0) AS INTEGER) AS gl_vno
    FROM iszdta."BIKRT1"
    WHERE TRIM("DCDRT1") = '175'
      AND COALESCE(TRIM("STSRT1"), 'A') != 'I'
    ORDER BY CAST(COALESCE("YARRT1", 26) AS INTEGER), TRIM("CMPRT1"), TRIM("BRNRT1"), CAST("DNORT1" AS INTEGER), TRIM(COALESCE("NOTRT1", '')), "IDTRT1" DESC
),
gt1_clr AS (
    SELECT DISTINCT ON (cmp, brn, rno, chq) cmp, brn, rno, chq, gl_vno, clr_dt
    FROM (
        SELECT TRIM("CMPGT1") AS cmp, TRIM("BRNGT1") AS brn, TRIM(COALESCE("RNOGT1", '')) AS rno,
               TRIM(COALESCE("CHQGT1", '')) AS chq, CAST("DNOGT1" AS INTEGER) AS gl_vno,
               CAST(COALESCE("DDTGT1", 0) AS INTEGER) AS clr_dt
        FROM iszdta."GSKGT1"
        WHERE TRIM("DCDGT1") = '990' AND COALESCE(TRIM("STSGT1"), 'A') != 'I'
        UNION ALL
        SELECT TRIM("CMPGMM") AS cmp, TRIM("BRNGMM") AS brn, TRIM(COALESCE("RNOGMM", '')) AS rno,
               TRIM(COALESCE("CHQGMM", '')) AS chq, CAST("DNOGMM" AS INTEGER) AS gl_vno,
               CAST(COALESCE("DDTGMM", 0) AS INTEGER) AS clr_dt
        FROM iszdta."GSKGMM"
        WHERE TRIM("DCDGMM") = '990' AND COALESCE(TRIM("STSGMM"), 'A') != 'I'
    ) all_gl
    ORDER BY cmp, brn, rno, chq, gl_vno DESC
),
ym1_cheques AS (
    SELECT
        'YM1' AS src,
        COALESCE(NULLIF(TRIM(y1."STSYM1"), ''), 'A') AS status,
        CAST(COALESCE(y1."YARYM1", 26) AS INTEGER) AS fiscal_year,
        COALESCE(NULLIF(TRIM(y1."CMPYM1"), ''), '99') AS company_code,
        COALESCE(NULLIF(TRIM(y1."BRNYM1"), ''), '00') AS branch_code,
        COALESCE(NULLIF(TRIM(y1."DEPYM1"), ''), '00') AS department,
        CAST(COALESCE(NULLIF(REGEXP_REPLACE(TRIM(COALESCE(y1."DNOYM1", '')), '[^0-9]', '', 'g'), ''), '0') AS INTEGER) AS payment_voucher_no,
        CAST(COALESCE(y1."IDTYM1", 0) AS INTEGER) AS payment_date_num,
        CASE
            WHEN LENGTH(RTRIM(COALESCE(y1."NTEYM1", ''), ' ')) = 8 AND NULLIF(TRIM(COALESCE(y1."SUBYM1", '')), '') IS NOT NULL
            THEN RTRIM(y1."NTEYM1", ' ') || TRIM(y1."SUBYM1")
            ELSE TRIM(COALESCE(y1."NTEYM1", ''))
        END AS cheque_no,
        CAST(COALESCE(NULLIF(y1."CQDYM1", 0), y1."IDTYM1", 0) AS INTEGER) AS cheque_date_num,
        CASE
            WHEN TRIM(COALESCE(y1."CQSYM1", '')) = 'P'
              OR TRIM(COALESCE(y1."PRCYM1", '')) = 'P'
              OR COALESCE(y1."CDTYM1", 0) > 0
            THEN 'Y' ELSE 'N'
        END AS clear_status,
        COALESCE(NULLIF(TRIM(y1."CQSYM1"), ''), CASE WHEN COALESCE(y1."CDTYM1", 0) > 0 THEN 'P' ELSE 'E' END) AS cheque_status,
        CAST(COALESCE(y1."CDTYM1", 0) AS INTEGER) AS raw_clear_dt,
        COALESCE(NULLIF(TRIM(y1."PINYM1"), ''), 'L') AS payin_type,
        TRIM(COALESCE(y1."BNKYM1", '')) AS bank_code,
        COALESCE(NULLIF(TRIM(y1."NTPYM1"), ''), '3') AS note_type,
        TRIM(COALESCE(y1."VNOYM1", '')) AS vendor_code,
        CAST(COALESCE(y1."AMTYM1", 0) AS NUMERIC(15, 2)) AS amount,
        1 AS invoice_count
    FROM iszdta."BIKYM1" y1
    WHERE TRIM(y1."DCDYM1") = '175'
      AND COALESCE(TRIM(y1."STSYM1"), 'A') != 'I'
      AND NULLIF(TRIM(y1."NTEYM1"), '') IS NOT NULL
),
ym2_base AS (
    SELECT
        COALESCE(NULLIF(TRIM(y."STSYM2"), ''), 'A') AS status,
        CAST(COALESCE(y."YARYM2", 26) AS INTEGER) AS fiscal_year,
        COALESCE(NULLIF(TRIM(y."CMPYM2"), ''), '99') AS company_code,
        COALESCE(NULLIF(TRIM(y."BRNYM2"), ''), '00') AS branch_code,
        COALESCE(NULLIF(TRIM(y."DEPYM2"), ''), COALESCE(rh.dep, '00')) AS department,
        CAST(COALESCE(y."DNOYM2", 0) AS INTEGER) AS payment_voucher_no,
        CAST(COALESCE(NULLIF(y."IDTYM2", 0), COALESCE(rh.idt, 0)) AS INTEGER) AS payment_date_num,
        COALESCE(NULLIF(CASE
            WHEN LENGTH(RTRIM(COALESCE(y."NTEYM2", ''), ' ')) = 8 AND NULLIF(TRIM(COALESCE(y."SUBYM2", '')), '') IS NOT NULL
            THEN RTRIM(y."NTEYM2", ' ') || TRIM(y."SUBYM2")
            ELSE TRIM(COALESCE(y."NTEYM2", ''))
        END, ''), NULLIF(rh.not_no, '')) AS cheque_no,
        CAST(COALESCE(y."RDTYM2", 0) AS INTEGER) AS rdt_num,
        CAST(COALESCE(y."CQDYM2", 0) AS INTEGER) AS cqd_num,
        COALESCE(rh.ddt, 0) AS rh_ddt,
        TRIM(COALESCE(y."PRTYM2", 'N')) AS prt_flag,
        COALESCE(NULLIF(TRIM(y."PINYM2"), ''), NULLIF(rh.pin, ''), 'L') AS payin_type,
        COALESCE(NULLIF(TRIM(y."BNKYM2"), ''), COALESCE(rh.bak, '')) AS bank_code,
        COALESCE(NULLIF(TRIM(y."NTPYM2"), ''), NULLIF(rh.nty, ''), '3') AS note_type,
        TRIM(COALESCE(y."VNOYM2", '')) AS vendor_code,
        CASE WHEN TRIM(COALESCE(y."ATPYM2", 'C')) = 'D' THEN -COALESCE(y."AMTYM2", 0) ELSE COALESCE(y."AMTYM2", 0) END AS signed_amt,
        CAST(COALESCE(y."SEQYM2", 1) AS INTEGER) AS seq_no
    FROM iszdta."BIKYM2" y
    LEFT JOIN rt1_hdr rh
      ON rh.yar = CAST(COALESCE(y."YARYM2", 26) AS INTEGER)
     AND rh.cmp = COALESCE(NULLIF(TRIM(y."CMPYM2"), ''), '99')
     AND rh.brn = COALESCE(NULLIF(TRIM(y."BRNYM2"), ''), '00')
     AND rh.dno = CAST(COALESCE(y."DNOYM2", 0) AS INTEGER)
    WHERE COALESCE(TRIM(y."STSYM2"), 'A') != 'I'
      AND TRIM(COALESCE(y."DCDYM2", '171')) IN ('171', '170', '402', '175')
      AND COALESCE(NULLIF(TRIM(y."BNKYM2"), ''), NULLIF(rh.bak, ''), '') NOT IN ('', '000', 'PTC')
      AND COALESCE(NULLIF(TRIM(y."NTPYM2"), ''), NULLIF(rh.nty, ''), '3') NOT IN ('1', '4')
      AND COALESCE(NULLIF(TRIM(y."NTEYM2"), ''), NULLIF(rh.not_no, '')) IS NOT NULL
),
ym2_first AS (
    SELECT DISTINCT ON (fiscal_year, company_code, branch_code, payment_voucher_no, cheque_no)
        company_code, branch_code, payment_voucher_no, cheque_no,
        status, fiscal_year, department, payment_date_num, rdt_num, cqd_num, rh_ddt,
        payin_type, bank_code, note_type, vendor_code
    FROM ym2_base
    ORDER BY fiscal_year, company_code, branch_code, payment_voucher_no, cheque_no, seq_no ASC
),
ym2_agg AS (
    SELECT
        fiscal_year, company_code, branch_code, payment_voucher_no, cheque_no,
        CAST(SUM(signed_amt) AS NUMERIC(15, 2)) AS total_amt,
        BOOL_OR(prt_flag = 'Y') AS is_prt_cleared,
        COUNT(*) AS inv_cnt
    FROM ym2_base
    GROUP BY fiscal_year, company_code, branch_code, payment_voucher_no, cheque_no
),
ym2_cheques AS (
    SELECT
        'YM2' AS src,
        f.status,
        f.fiscal_year,
        f.company_code,
        f.branch_code,
        f.department,
        f.payment_voucher_no,
        f.payment_date_num,
        f.cheque_no,
        CASE
            WHEN f.rh_ddt > 0 THEN f.rh_ddt
            WHEN NOT a.is_prt_cleared AND f.cqd_num > 0 THEN f.cqd_num
            WHEN f.rdt_num > 0 THEN f.rdt_num
            ELSE f.payment_date_num
        END AS cheque_date_num,
        CASE WHEN a.is_prt_cleared THEN 'Y' ELSE 'N' END AS clear_status,
        CASE WHEN a.is_prt_cleared THEN 'P' ELSE 'E' END AS cheque_status,
        CASE WHEN a.is_prt_cleared THEN f.cqd_num ELSE 0 END AS raw_clear_dt,
        f.payin_type,
        f.bank_code,
        CASE WHEN f.note_type IN ('2', '3', '4') THEN f.note_type ELSE '3' END AS note_type,
        f.vendor_code,
        a.total_amt AS amount,
        CAST(a.inv_cnt AS INTEGER) AS invoice_count
    FROM ym2_first f
    JOIN ym2_agg a
      ON a.fiscal_year = f.fiscal_year
     AND a.company_code = f.company_code
     AND a.branch_code = f.branch_code
     AND a.payment_voucher_no = f.payment_voucher_no
     AND a.cheque_no = f.cheque_no
    WHERE NOT EXISTS (
        SELECT 1 FROM ym1_cheques y1
        WHERE y1.fiscal_year = f.fiscal_year
          AND y1.company_code = f.company_code
          AND y1.branch_code = f.branch_code
          AND y1.payment_voucher_no = f.payment_voucher_no
          AND LEFT(y1.cheque_no, 8) = LEFT(f.cheque_no, 8)
    )
),
all_cheques_raw AS (
    SELECT * FROM ym1_cheques
    UNION ALL
    SELECT * FROM ym2_cheques
),
unified_cheques AS (
    SELECT
        c.src,
        c.status,
        c.fiscal_year,
        c.company_code,
        c.branch_code,
        c.department,
        c.payment_voucher_no,
        c.payment_date_num,
        c.cheque_no,
        CASE WHEN COALESCE(rc.chq_dt, 0) > 0 THEN rc.chq_dt ELSE c.cheque_date_num END AS cheque_date_num,
        CASE WHEN c.clear_status = 'Y' OR rc.clr_dt IS NOT NULL OR gc.gl_vno IS NOT NULL THEN 'Y' ELSE 'N' END AS clear_status,
        CASE WHEN c.clear_status = 'Y' OR rc.clr_dt IS NOT NULL OR gc.gl_vno IS NOT NULL THEN 'P' ELSE c.cheque_status END AS cheque_status,
        CASE
            WHEN c.clear_status = 'Y' OR rc.clr_dt IS NOT NULL OR gc.gl_vno IS NOT NULL
            THEN COALESCE(NULLIF(rc.clr_dt, 0), NULLIF(gc.clr_dt, 0), NULLIF(c.raw_clear_dt, 0), 0)
            ELSE 0
        END AS clear_date_num,
        c.payin_type,
        c.bank_code,
        COALESCE(NULLIF(TRIM(bk."TNMCDE"), ''), c.bank_code) AS bank_name,
        c.note_type,
        c.vendor_code,
        COALESCE(NULLIF(TRIM(v."TNMVM1"), ''), c.vendor_code) AS vendor_name,
        c.amount,
        c.invoice_count,
        COALESCE(NULLIF(rc.gl_vno, 0), COALESCE(gc.gl_vno, 0)) AS gl_voucher_no,
        COALESCE(rh.nar, '') AS narrative
    FROM all_cheques_raw c
    LEFT JOIN iszdta."BIKVM1" v ON TRIM(v."VNOVM1") = c.vendor_code
    LEFT JOIN iszdta."BIKCDE" bk ON TRIM(bk."CIDCDE") = 'BK' AND TRIM(bk."CNOCDE") = c.bank_code
    LEFT JOIN rt1_hdr rh ON rh.yar = c.fiscal_year AND rh.cmp = c.company_code AND rh.brn = c.branch_code AND rh.dno = c.payment_voucher_no
    LEFT JOIN rt1_clr rc ON rc.yar = c.fiscal_year AND rc.cmp = c.company_code AND rc.brn = c.branch_code AND rc.dno = c.payment_voucher_no AND (rc.not_no = LEFT(c.cheque_no, 8) OR rc.not_no = '')
    LEFT JOIN gt1_clr gc ON gc.cmp = c.company_code AND gc.brn = c.branch_code AND gc.rno = CAST(c.payment_voucher_no AS TEXT) AND (gc.chq = c.cheque_no OR gc.chq = LEFT(c.cheque_no, 8))
)
"""


def get_app210_lookups(
    db: Session,
    company: str = "99",
    branch: str = "00",
    clear_date: Optional[str] = None,
) -> Dict[str, Any]:
    """Fetch master lookups (companies, branches, banks, vendors, GL accounts, next 990 doc no)."""
    cmp_c = (company or "99").strip()[:2]
    brn_c = (branch or "00").strip()[:2]
    now = datetime.now()
    default_dt = (now.year % 100) * 10000 + now.month * 100 + now.day
    clr_dt_num = parse_dmy_to_yymmdd(clear_date) or default_dt

    comp_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'CM' AND NULLIF(TRIM("CNOCDE"), '') IS NOT NULL
            ORDER BY TRIM("CNOCDE")
        """)
    ).mappings().fetchall()
    companies = [{"code": str(r["code"]), "name": str(r["name"] or r["code"])} for r in comp_rows]
    if not companies:
        companies = [{"code": "99", "name": "บ.ระยองอีซูซุเซลส์ จก."}]

    brn_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS raw_code, TRIM("TNMCDE") AS name
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BN'
              AND TRIM("CNOCDE") LIKE :prefix
            ORDER BY TRIM("CNOCDE")
        """),
        {"prefix": f"{cmp_c}%"},
    ).mappings().fetchall()
    branches = []
    for r in brn_rows:
        rc = str(r["raw_code"] or "")
        bcode = rc[len(cmp_c):] if rc.startswith(cmp_c) and len(rc) > len(cmp_c) else rc
        if bcode:
            branches.append({"code": bcode[:2].zfill(2), "name": str(r["name"] or bcode)})
    if not branches:
        branches = [{"code": "00", "name": "สำนักงานใหญ่"}]

    bank_rows = db.execute(
        text("""
            SELECT TRIM("CNOCDE") AS code, TRIM("TNMCDE") AS name,
                   TRIM(COALESCE("ABBCDE", '')) AS abb,
                   "VA1CDE" AS va1, "VA2CDE" AS va2
            FROM iszdta."BIKCDE"
            WHERE TRIM("CIDCDE") = 'BK'
              AND NULLIF(TRIM("CNOCDE"), '') IS NOT NULL
              AND TRIM("CNOCDE") NOT IN ('000', '002', '5', '8', 'PTC', 'INC', 'TRN')
              AND COALESCE(TRIM("STSCDE"), 'A') != 'I'
            ORDER BY TRIM("CNOCDE")
        """)
    ).mappings().fetchall()
    banks = []
    for r in bank_rows:
        va1_acc = va_numeric_to_account_code(r["va1"], is_va2=False)
        va2_acc = va_numeric_to_account_code(r["va2"], is_va2=True)
        bk_acc = va2_acc or va1_acc
        if not bk_acc.startswith("0-2-") or bk_acc in ("0-2-50-00", "0-2-80-00"):
            continue
        banks.append({
            "code": str(r["code"]),
            "name": str(r["name"] or r["code"]),
            "pending_flag": str(r["abb"] or "") == "PND",
            "pending_account_code": va1_acc or "0-2-80-00",
            "bank_account_code": bk_acc,
        })

    vnd_rows = db.execute(
        text("""
            SELECT TRIM(v."VNOVM1") AS code, TRIM(v."TNMVM1") AS name
            FROM iszdta."BIKVM1" v
            WHERE NULLIF(TRIM(v."VNOVM1"), '') IS NOT NULL
              AND COALESCE(TRIM(v."STSVM1"), 'A') != 'I'
            ORDER BY
                CASE WHEN EXISTS (
                    SELECT 1 FROM iszdta."BIKYM2" y WHERE TRIM(y."VNOYM2") = TRIM(v."VNOVM1")
                ) OR EXISTS (
                    SELECT 1 FROM iszdta."BIKYM1" y1 WHERE TRIM(y1."VNOYM1") = TRIM(v."VNOVM1")
                ) THEN 0 ELSE 1 END,
                TRIM(v."VNOVM1")
            LIMIT 400
        """)
    ).mappings().fetchall()
    vendors = [{"code": str(r["code"]), "name": str(r["name"] or r["code"])} for r in vnd_rows]

    acc_rows = db.execute(
        text("""
            SELECT DISTINCT
                TRIM("AGPAC1") || '-' || TRIM("ASGAC1") || '-' || LPAD(TRIM("ATPAC1"), 2, '0') || '-' || LPAD(TRIM("ARNAC1"), 2, '0') AS code,
                TRIM("TNMAC1") AS name
            FROM iszdta."GSKAC1"
            WHERE TRIM("CMPAC1") = :cmp
              AND COALESCE(TRIM("STSAC1"), 'A') != 'I'
              AND NULLIF(TRIM("AGPAC1"), '') IS NOT NULL
              AND NULLIF(TRIM("ATPAC1"), '') IS NOT NULL
              AND NULLIF(TRIM(COALESCE("ARNAC1", '')), '') IS NOT NULL
            ORDER BY 1
            LIMIT 2500
        """),
        {"cmp": cmp_c},
    ).mappings().fetchall()
    accounts = [{"code": str(r["code"]), "name": str(r["name"] or r["code"])} for r in acc_rows]

    next_vno = allocate_biknb1_990(db, cmp_c, brn_c, clr_dt_num, commit_increment=False)
    yy, mm = extract_year_month(clr_dt_num)

    return {
        "companies": companies,
        "branches": branches,
        "banks": banks,
        "vendors": vendors,
        "accounts": accounts,
        "next_gl_voucher_no": next_vno,
        "period": f"{mm:02d}/{yy:02d}",
    }
