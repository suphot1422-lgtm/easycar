"""
migrate_biknb1.py
=================
AS400 ISZDTA.BIKNB1  →  PostgreSQL setup_document_numbers
READ-ONLY from AS400 (READONLY=1 in connection string)

BIKNB1 structure:
  STSNB1  CHAR(1)       Status A=Active I=Inactive
  CMPNB1  CHAR(2)       Company Code
  BRNNB1  CHAR(2)       Branch Code
  DCDNB1  CHAR(3)       Document Code
  YARNB1  DECIMAL(2,0)  Year (2-digit BE, e.g. 68 = 2568)
  N01-N12 DECIMAL(6,0)  Running number per month
"""

import sys
import pyodbc
import psycopg2
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")

AS400_CONN = (
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;"
    "UID=QUSER;"
    "PWD=QUSER;"
    "DBQ=ISZDTA;"
    "READONLY=1;"
)
PG_DSN = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"


def c(v):
    if v is None:
        return None
    s = str(v).strip()
    return s if s else None


def n(v):
    try:
        return int(v) if v is not None else 0
    except Exception:
        return 0


def log(msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")


def main():
    log("=" * 65)
    log("  BIKNB1 -> PostgreSQL Migration (Document Running Numbers)")
    log("  AS400 ISZDTA (READ-ONLY) -> opsoft_db")
    log("=" * 65)

    log("Connecting to AS400...")
    as4 = pyodbc.connect(AS400_CONN, timeout=30)
    log("  AS400 connected (READ-ONLY)")

    log("Connecting to PostgreSQL...")
    pg = psycopg2.connect(PG_DSN)
    log("  PostgreSQL connected")

    cur4 = as4.cursor()
    pgcur = pg.cursor()

    log("\nFetching BIKNB1 from AS400...")
    cur4.execute(
        "SELECT STSNB1,CMPNB1,BRNNB1,DCDNB1,YARNB1,"
        "N01NB1,N02NB1,N03NB1,N04NB1,N05NB1,N06NB1,"
        "N07NB1,N08NB1,N09NB1,N10NB1,N11NB1,N12NB1 "
        "FROM ISZDTA.BIKNB1 "
        "WHERE STSNB1 <> 'I' "
        "ORDER BY CMPNB1, BRNNB1, DCDNB1, YARNB1"
    )
    rows = cur4.fetchall()
    log(f"  Fetched {len(rows)} rows (Active only)")

    ins = upd = skip = 0
    for row in rows:
        status  = c(row[0]) or "A"
        company = c(row[1]) or "99"
        branch  = c(row[2]) or "00"
        doc_code = c(row[3])
        year_2d  = n(row[4])

        if not doc_code:
            skip += 1
            continue

        # Convert 2-digit year to 4-digit BE year
        # 0 = general/template (not year-specific)
        if year_2d == 0:
            year_4d = 0
        elif year_2d < 50:
            year_4d = 2500 + year_2d   # e.g. 68 -> 2568
        else:
            year_4d = 2400 + year_2d   # e.g. 95 -> 2495 (old records)

        pgcur.execute(
            """
            INSERT INTO setup_document_numbers
                (company, branch, doc_code, year, status,
                 n01,n02,n03,n04,n05,n06,
                 n07,n08,n09,n10,n11,n12,
                 created_by)
            VALUES (%s,%s,%s,%s,%s,
                    %s,%s,%s,%s,%s,%s,
                    %s,%s,%s,%s,%s,%s,
                    'BIKNB1_MIGRATE')
            ON CONFLICT (company, branch, doc_code, year) DO UPDATE SET
                status = EXCLUDED.status,
                n01=EXCLUDED.n01, n02=EXCLUDED.n02, n03=EXCLUDED.n03,
                n04=EXCLUDED.n04, n05=EXCLUDED.n05, n06=EXCLUDED.n06,
                n07=EXCLUDED.n07, n08=EXCLUDED.n08, n09=EXCLUDED.n09,
                n10=EXCLUDED.n10, n11=EXCLUDED.n11, n12=EXCLUDED.n12,
                modified_by='BIKNB1_MIGRATE',
                modified_date=NOW()
            """,
            (
                company, branch, doc_code, year_4d, status,
                n(row[5]),  n(row[6]),  n(row[7]),  n(row[8]),
                n(row[9]),  n(row[10]), n(row[11]), n(row[12]),
                n(row[13]), n(row[14]), n(row[15]), n(row[16]),
            )
        )
        if pgcur.rowcount == 1:
            ins += 1
        else:
            upd += 1

    pg.commit()

    pgcur.execute("SELECT COUNT(*) FROM setup_document_numbers")
    total = pgcur.fetchone()[0]

    log(f"\n  Inserted : {ins:,}")
    log(f"  Updated  : {upd:,}")
    log(f"  Skipped  : {skip:,}")
    log(f"\n  Total in DB: {total:,} rows")
    log("=" * 65)
    log("  Migration COMPLETE")
    log("=" * 65)

    as4.close()
    pg.close()


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        import traceback
        print(f"\nERROR: {e}")
        traceback.print_exc()
