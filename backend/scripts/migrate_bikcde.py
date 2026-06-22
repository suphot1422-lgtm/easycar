"""
migrate_bikcde.py
=================
AS400 ISZDTA.BIKCDE  →  PostgreSQL setup_codes + main_code_categories
READ-ONLY from AS400 (SELECT only, READONLY=1 in connection string)

BIKCDE structure:
  STSCDE  CHAR(1)       Status A=Active, I=Inactive
  FMTCDE  CHAR(1)       '' = main-code header row, '1' = sub-code row
  CIDCDE  CHAR(2)       Main Code (e.g. 'AC', 'PT', 'QU')
  CNOCDE  CHAR(5)       Sub Code  (e.g. '01', '02', 'RYG')
  ENMCDE  CHAR(25)      English Name
  TNMCDE  CHAR(30)      Thai Name
  VA1CDE  DECIMAL(7,0)  Value 1 (integer, e.g. days)
  VA2CDE  DECIMAL(7,4)  Value 2 (decimal, e.g. tax %)
  ABBCDE  CHAR(3)       Abbreviation
"""

import sys
import pyodbc
import psycopg2
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")

# ── Config ─────────────────────────────────────────────────────────────────
AS400_CONN = (
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;"
    "UID=QUSER;"
    "PWD=QUSER;"
    "DBQ=ISZDTA;"
    "READONLY=1;"
)
PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"

# ── Helpers ─────────────────────────────────────────────────────────────────
def c(v):
    """Strip and return None if empty"""
    if v is None:
        return None
    s = str(v).strip()
    return s if s else None

def log(msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")

# ── Main Migration ───────────────────────────────────────────────────────────
def main():
    log("=" * 60)
    log("  BIKCDE → PostgreSQL Migration")
    log("  AS400 ISZDTA (READ-ONLY) → opsoft_db")
    log("=" * 60)

    # Connect AS400
    log("Connecting to AS400 ISZDTA (READ-ONLY)...")
    as4 = pyodbc.connect(AS400_CONN, timeout=30)
    log("  ✓ AS400 connected")

    # Connect PostgreSQL
    log("Connecting to PostgreSQL...")
    pg = psycopg2.connect(PG_DSN)
    log("  ✓ PostgreSQL connected")

    cur4 = as4.cursor()
    pgcur = pg.cursor()

    # ── Fetch ALL rows from BIKCDE ──────────────────────────────────────────
    log("\nFetching BIKCDE from AS400...")
    cur4.execute(
        "SELECT STSCDE, FMTCDE, CIDCDE, CNOCDE, ENMCDE, TNMCDE, "
        "       VA1CDE, VA2CDE, ABBCDE "
        "FROM ISZDTA.BIKCDE "
        "ORDER BY CIDCDE, FMTCDE, CNOCDE"
    )
    rows = cur4.fetchall()
    log(f"  → {len(rows)} rows fetched")

    # ── Separate header rows vs sub-code rows ──────────────────────────────
    main_headers = {}  # CIDCDE → {thai_name, eng_name}
    sub_rows     = []  # list of sub-code dicts

    for row in rows:
        status = c(row[0]) or "A"
        fmt    = c(row[1])      # '' or None = header, '1' = sub
        cid    = c(row[2])      # Main Code
        cno    = c(row[3])      # Sub Code
        en_nm  = c(row[4]) or ""
        th_nm  = c(row[5]) or en_nm
        va1    = row[6]
        va2    = row[7]
        abb    = c(row[8])

        if not cid:
            continue

        if not fmt or fmt == "":
            # Header row — defines the main_code category
            if cid not in main_headers:
                main_headers[cid] = {
                    "thai_name": th_nm,
                    "eng_name":  en_nm,
                    "status":    status,
                }
        else:
            # Sub-code row
            if not cno:
                continue
            sub_rows.append({
                "main_code": cid,
                "sub_code":  cno,
                "thai_name": th_nm,
                "eng_name":  en_nm,
                "abbreviation": abb,
                "value1":    str(int(va1)) if va1 is not None else None,
                "value2":    str(float(va2)) if va2 is not None else None,
                "status":    status,
            })

    log(f"  → {len(main_headers)} main codes (headers)")
    log(f"  → {len(sub_rows)} sub codes")

    # ── Upsert main_code_categories ────────────────────────────────────────
    log("\nUpserting main_code_categories...")
    main_ins = main_upd = 0

    for cid, info in main_headers.items():
        pgcur.execute(
            """
            INSERT INTO main_code_categories (main_code, thai_name, eng_name, sub_count)
            VALUES (%s, %s, %s, 0)
            ON CONFLICT (main_code) DO UPDATE SET
                thai_name = EXCLUDED.thai_name,
                eng_name  = EXCLUDED.eng_name
            """,
            (cid, info["thai_name"] or cid, info["eng_name"] or cid)
        )
        if pgcur.rowcount == 1:
            main_ins += 1
        else:
            main_upd += 1

    # Also ensure every main_code that appears in sub_rows has a category
    sub_mains = {r["main_code"] for r in sub_rows}
    for cid in sub_mains:
        if cid not in main_headers:
            pgcur.execute(
                """
                INSERT INTO main_code_categories (main_code, thai_name, eng_name, sub_count)
                VALUES (%s, %s, %s, 0)
                ON CONFLICT (main_code) DO NOTHING
                """,
                (cid, cid, cid)
            )

    pg.commit()
    log(f"  ✓ main_code_categories: {main_ins} inserted / {main_upd} updated")

    # ── Upsert setup_codes ─────────────────────────────────────────────────
    log("\nUpserting setup_codes...")
    sub_ins = sub_upd = sub_skip = 0

    for r in sub_rows:
        # Verify main_code exists (just in case)
        pgcur.execute(
            "SELECT 1 FROM main_code_categories WHERE main_code = %s",
            (r["main_code"],)
        )
        if not pgcur.fetchone():
            sub_skip += 1
            continue

        pgcur.execute(
            """
            INSERT INTO setup_codes
                (main_code, sub_code, thai_name, eng_name,
                 abbreviation, value1, value2, status, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'BIKCDE_MIGRATE')
            ON CONFLICT (main_code, sub_code) DO UPDATE SET
                thai_name    = EXCLUDED.thai_name,
                eng_name     = EXCLUDED.eng_name,
                abbreviation = EXCLUDED.abbreviation,
                value1       = EXCLUDED.value1,
                value2       = EXCLUDED.value2,
                status       = EXCLUDED.status,
                modified_by  = 'BIKCDE_MIGRATE',
                modified_date = NOW()
            """,
            (
                r["main_code"], r["sub_code"],
                r["thai_name"], r["eng_name"],
                r["abbreviation"],
                r["value1"], r["value2"],
                r["status"],
            )
        )
        if pgcur.rowcount == 1:
            sub_ins += 1
        else:
            sub_upd += 1

    pg.commit()
    log(f"  ✓ setup_codes: {sub_ins} inserted / {sub_upd} updated / {sub_skip} skipped")

    # ── Final count ────────────────────────────────────────────────────────
    pgcur.execute("SELECT COUNT(*) FROM main_code_categories")
    total_main = pgcur.fetchone()[0]
    pgcur.execute("SELECT COUNT(*) FROM setup_codes")
    total_sub = pgcur.fetchone()[0]

    log("\n" + "=" * 60)
    log("  ✅ Migration COMPLETE")
    log(f"  main_code_categories : {total_main} total")
    log(f"  setup_codes          : {total_sub} total")
    log("=" * 60)

    as4.close()
    pg.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        import traceback
        print(f"\n❌ ERROR: {e}")
        traceback.print_exc()
