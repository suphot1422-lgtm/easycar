"""
AS/400 BIKNB1 Document Running Number Service
Implements Monthly Partitioned Running Number scheme according to AS/400 Standard (GENVOU/ADDVOU).
"""

from typing import Union, Tuple
from datetime import datetime, date
from sqlalchemy import text
from sqlalchemy.orm import Session


def parse_date_to_year_month(doc_date: Union[int, str, date, None]) -> Tuple[int, int]:
    """
    Parses various date inputs into (year: int, month: int) in 2-digit AS/400 format.
    E.g. "20/10/26" -> (26, 10)
         261020     -> (26, 10)
         "2026-10-20" -> (26, 10)
         None / ""   -> current date (26, 10)
    """
    now = datetime.now()
    default_year = now.year % 100
    default_month = now.month

    if not doc_date:
        return default_year, default_month

    if isinstance(doc_date, (datetime, date)):
        return doc_date.year % 100, doc_date.month

    if isinstance(doc_date, int):
        s = str(doc_date).zfill(6)
        try:
            y = int(s[:2])
            m = int(s[2:4])
            if 1 <= m <= 12:
                return (y if y > 0 else default_year), m
        except (ValueError, IndexError):
            pass
        return default_year, default_month

    if isinstance(doc_date, str):
        cleaned = doc_date.strip()
        if not cleaned:
            return default_year, default_month

        # DD/MM/YY or DD/MM/YYYY
        if "/" in cleaned:
            parts = cleaned.split("/")
            if len(parts) >= 3:
                try:
                    m = int(parts[1])
                    y_raw = int(parts[2])
                    y = y_raw % 100
                    if 1 <= m <= 12:
                        return (y if y > 0 else default_year), m
                except ValueError:
                    pass

        # YYYY-MM-DD
        if "-" in cleaned:
            parts = cleaned.split("-")
            if len(parts) >= 3:
                try:
                    y_raw = int(parts[0])
                    m = int(parts[1])
                    y = y_raw % 100
                    if 1 <= m <= 12:
                        return (y if y > 0 else default_year), m
                except ValueError:
                    pass

        # 6-digit YYMMDD or DDMMYY
        if cleaned.isdigit() and len(cleaned) == 6:
            try:
                # Try YYMMDD first
                y = int(cleaned[:2])
                m = int(cleaned[2:4])
                if 1 <= m <= 12:
                    return (y if y > 0 else default_year), m
            except ValueError:
                pass

    return default_year, default_month


def get_next_biknb1_doc_no(
    db: Session,
    doc_code: str,
    company_code: str = "99",
    branch_code: str = "00",
    doc_date: Union[int, str, date, None] = None,
    commit_increment: bool = False,
) -> int:
    """
    Retrieve and optionally increment the monthly running number from iszdta."BIKNB1".
    
    Monthly Partition Scheme:
      - Month 01: Base 10000  -> starts at 10001
      - Month 02: Base 20000  -> starts at 20001
      - ...
      - Month 09: Base 90000  -> starts at 90001
      - Month 10: Base 100000 -> starts at 100001
      - Month 11: Base 110000 -> starts at 110001
      - Month 12: Base 120000 -> starts at 120001

    Args:
        db: SQLAlchemy database session
        doc_code: BIKNB1 Document Control Code (DCDNB1 e.g. "400", "990", "611", "614", "221")
        company_code: Company code (CMPNB1 e.g. "99")
        branch_code: Branch code (BRNNB1 e.g. "00")
        doc_date: Document date to determine Month and Year
        commit_increment: If True, increments the number in BIKNB1 (FOR UPDATE lock)

    Returns:
        next_no: Next running number (e.g. 100001 for October 2026)
    """
    year, month = parse_date_to_year_month(doc_date)
    if month < 1 or month > 12:
        month = 10
    if year <= 0:
        year = 26

    cmp_clean = (company_code or "99").strip()[:2]
    brn_clean = (branch_code or "00").strip()[:2]
    dcd_clean = (doc_code or "400").strip()[:3]
    col_name = f"N{month:02d}NB1"
    base_no = month * 10000

    lock_clause = "FOR UPDATE" if commit_increment else ""
    sql_check = text(f"""
        SELECT "{col_name}" AS cur_val
        FROM iszdta."BIKNB1"
        WHERE TRIM("CMPNB1") = :cmp
          AND TRIM("BRNNB1") = :brn
          AND TRIM("DCDNB1") = :dcd
          AND "YARNB1" = :year
        {lock_clause}
    """)
    row = db.execute(sql_check, {
        "cmp": cmp_clean,
        "brn": brn_clean,
        "dcd": dcd_clean,
        "year": year
    }).mappings().fetchone()

    # Self-healing cross-check: Ensure cur_val never lags behind existing committed transaction records
    next_base_no = (month + 1) * 10000
    max_existing = None
    if dcd_clean in ("400", "401", "402", "403", "170", "171", "176", "251", "253", "254"):
        try:
            max_rt1 = db.execute(text("""
                SELECT MAX("DNORT1") FROM iszdta."BIKRT1"
                WHERE TRIM("CMPRT1") = :cmp AND TRIM("BRNRT1") = :brn
                  AND "DNORT1" >= :base_no AND "DNORT1" < :next_base_no
            """), {
                "cmp": cmp_clean, "brn": brn_clean,
                "base_no": base_no, "next_base_no": next_base_no
            }).scalar()
            if max_rt1:
                max_existing = int(max_rt1)
        except Exception:
            pass

        if dcd_clean in ("400", "170", "176"):
            try:
                max_rt3 = db.execute(text("""
                    SELECT MAX("DNORT3") FROM iszdta."BIKRT3"
                    WHERE TRIM("CMPRT3") = :cmp AND TRIM("BRNRT3") = :brn
                      AND "DNORT3" >= :base_no AND "DNORT3" < :next_base_no
                """), {
                    "cmp": cmp_clean, "brn": brn_clean,
                    "base_no": base_no, "next_base_no": next_base_no
                }).scalar()
                if max_rt3 and (max_existing is None or int(max_rt3) > max_existing):
                    max_existing = int(max_rt3)
            except Exception:
                pass

    if row and row["cur_val"] is not None:
        cur_val = int(row["cur_val"])
        if cur_val < base_no:
            cur_val = base_no
        if max_existing and max_existing > cur_val:
            cur_val = max_existing

        next_no = cur_val + 1

        if commit_increment:
            sql_update = text(f"""
                UPDATE iszdta."BIKNB1"
                SET "{col_name}" = :next_no
                WHERE TRIM("CMPNB1") = :cmp
                  AND TRIM("BRNNB1") = :brn
                  AND TRIM("DCDNB1") = :dcd
                  AND "YARNB1" = :year
            """)
            db.execute(sql_update, {
                "next_no": next_no,
                "cmp": cmp_clean,
                "brn": brn_clean,
                "dcd": dcd_clean,
                "year": year
            })
        elif cur_val > int(row["cur_val"]):
            # Synchronize BIKNB1 with reality even during preview lookups
            try:
                db.execute(text(f"""
                    UPDATE iszdta."BIKNB1"
                    SET "{col_name}" = :cur_val
                    WHERE TRIM("CMPNB1") = :cmp
                      AND TRIM("BRNNB1") = :brn
                      AND TRIM("DCDNB1") = :dcd
                      AND "YARNB1" = :year
                """), {
                    "cur_val": cur_val,
                    "cmp": cmp_clean,
                    "brn": brn_clean,
                    "dcd": dcd_clean,
                    "year": year
                })
                db.commit()
            except Exception:
                pass
    else:
        # Control row does not exist yet for this company/branch/doc_code/year
        cur_val = max_existing if max_existing else base_no
        next_no = cur_val + 1
        if commit_increment:
            # Initialize all 12 months with base values
            month_cols = [f'"N{m:02d}NB1"' for m in range(1, 13)]
            month_vals = [f":n{m:02d}" for m in range(1, 13)]
            params = {
                "cmp": cmp_clean,
                "brn": brn_clean,
                "dcd": dcd_clean,
                "year": year,
            }
            for m in range(1, 13):
                params[f"n{m:02d}"] = next_no if m == month else (m * 10000)

            sql_insert = text(f"""
                INSERT INTO iszdta."BIKNB1" (
                    "CMPNB1", "BRNNB1", "DCDNB1", "YARNB1", "STSNB1",
                    {', '.join(month_cols)}
                ) VALUES (
                    :cmp, :brn, :dcd, :year, 'A',
                    {', '.join(month_vals)}
                )
            """)
            db.execute(sql_insert, params)

    return next_no


def format_biknb1_doc_no(val: Union[int, str, None]) -> str:
    """Format document number as a 6-digit zero-padded string (MM+NNNN)."""
    if val is None or val == "":
        return ""
    try:
        iv = int(val)
        return f"{iv:06d}"
    except (ValueError, TypeError):
        return str(val).strip()
