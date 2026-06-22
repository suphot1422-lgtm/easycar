"""
GMKKREF Special Migration
=========================
AS/400 GMKKREF คือ Field Reference File (Data Dictionary) ของทั้งระบบ
มี 4,451 columns ซึ่งเกิน PostgreSQL limit (1,600)
วิธีแก้: เก็บเป็น rows แทน — แต่ละ row = 1 field definition

Schema ใน PostgreSQL:
  field_name   : ชื่อ column เดิมใน AS/400 (เช่น STSAM1)
  as400_type   : ประเภทข้อมูลใน AS/400 (CHAR, DECIMAL, NUMERIC, ...)
  length       : ความยาว field
  scale        : จำนวนทศนิยม
  nullable     : Y/N
  pg_type      : PostgreSQL type ที่แมปแล้ว
  ordinal_pos  : ลำดับ column เดิมใน AS/400
"""
import sys
import datetime
import pyodbc
import psycopg2

sys.stdout.reconfigure(encoding='utf-8')

# ─── CONFIG ───────────────────────────────────────────────────────────────────
AS400_HOST     = "192.168.2.11"
AS400_USER     = "QUSER"
AS400_PASSWORD = "QUSER"
AS400_LIBRARY  = "ISZDTA1"

PG_DSN    = "postgresql://opsoft:opsoft123@localhost:5432/opsoft_db"
PG_SCHEMA = "iszdta"
TABLE     = "GMKKREF"
# ─────────────────────────────────────────────────────────────────────────────


def log(msg):
    ts = datetime.datetime.now().strftime("[%Y-%m-%d %H:%M:%S]")
    print(f"{ts} {msg}")


def main():
    log(f"Special migration: {TABLE} (Field Reference File → rows)")

    # ── Connect AS/400 ───────────────────────────────────────────────────────
    log("Connecting to AS/400 (READ-ONLY)...")
    as400_conn = pyodbc.connect(
        f"DRIVER={{IBM i Access ODBC Driver}};"
        f"SYSTEM={AS400_HOST};"
        f"UID={AS400_USER};PWD={AS400_PASSWORD};"
        f"DBQ={AS400_LIBRARY};"
        f"LANGUAGEID=THA;CCSID=838;READONLY=1;",
        timeout=30
    )
    log("AS/400 connected OK")

    # ── Fetch column metadata from QSYS2.SYSCOLUMNS (READ-ONLY) ─────────────
    log(f"Reading {TABLE} field layout from QSYS2.SYSCOLUMNS...")
    cur = as400_conn.cursor()
    cur.execute(f"""
        SELECT COLUMN_NAME, DATA_TYPE, LENGTH, NUMERIC_SCALE, IS_NULLABLE, ORDINAL_POSITION
        FROM QSYS2.SYSCOLUMNS
        WHERE TABLE_SCHEMA = '{AS400_LIBRARY}'
          AND TABLE_NAME   = '{TABLE}'
        ORDER BY ORDINAL_POSITION
    """)
    rows = cur.fetchall()
    log(f"Found {len(rows)} field definitions")

    # ── Connect PostgreSQL ────────────────────────────────────────────────────
    log("Connecting to PostgreSQL...")
    pg_conn = psycopg2.connect(PG_DSN)
    pg_cur = pg_conn.cursor()
    log("PostgreSQL connected")

    # ── Create table as rows in PostgreSQL ───────────────────────────────────
    log(f"Creating {PG_SCHEMA}.{TABLE} as row-based field registry...")
    pg_cur.execute(f'DROP TABLE IF EXISTS "{PG_SCHEMA}"."{TABLE}" CASCADE')
    pg_cur.execute(f"""
        CREATE TABLE "{PG_SCHEMA}"."{TABLE}" (
            field_name   VARCHAR(30)  NOT NULL,
            as400_type   VARCHAR(20),
            length       INTEGER,
            scale        INTEGER,
            nullable     CHAR(1),
            pg_type      VARCHAR(50),
            ordinal_pos  INTEGER,
            PRIMARY KEY (field_name)
        )
    """)

    # ── Map AS/400 types → PostgreSQL types ─────────────────────────────────
    def map_pg_type(data_type, length, scale):
        data_type = (data_type or "").strip()
        if data_type in ("CHAR", "CHARACTER"):
            return f"CHAR({length})"
        elif data_type in ("VARCHAR",):
            return f"VARCHAR({length})"
        elif data_type in ("DECIMAL", "NUMERIC", "ZONED"):
            if scale and int(scale) > 0:
                return f"NUMERIC({length},{scale})"
            return f"NUMERIC({length})"
        elif data_type in ("INTEGER", "INT"):
            return "INTEGER"
        elif data_type in ("BIGINT",):
            return "BIGINT"
        elif data_type in ("SMALLINT",):
            return "SMALLINT"
        elif data_type in ("FLOAT", "REAL", "DOUBLE"):
            return "DOUBLE PRECISION"
        elif data_type in ("DATE",):
            return "DATE"
        elif data_type in ("TIME",):
            return "TIME"
        elif data_type in ("TIMESTAMP",):
            return "TIMESTAMP"
        return "TEXT"

    # ── Insert each field as a row ────────────────────────────────────────────
    insert_rows = []
    for col_name, data_type, length, scale, nullable, ordinal in rows:
        pg_type = map_pg_type(data_type, length, scale)
        insert_rows.append((
            col_name,
            (data_type or "").strip(),
            length,
            scale,
            nullable,
            pg_type,
            ordinal
        ))

    pg_cur.executemany(
        f'INSERT INTO "{PG_SCHEMA}"."{TABLE}" '
        f'(field_name, as400_type, length, scale, nullable, pg_type, ordinal_pos) '
        f'VALUES (%s, %s, %s, %s, %s, %s, %s)',
        insert_rows
    )
    pg_conn.commit()

    log(f"Inserted {len(insert_rows)} field definitions into {PG_SCHEMA}.{TABLE}")

    # ── Verify ────────────────────────────────────────────────────────────────
    pg_cur.execute(f'SELECT COUNT(*) FROM "{PG_SCHEMA}"."{TABLE}"')
    count = pg_cur.fetchone()[0]
    log(f"Verification: {count} rows in PostgreSQL {PG_SCHEMA}.{TABLE}")

    # Sample
    pg_cur.execute(f'SELECT field_name, as400_type, length, pg_type FROM "{PG_SCHEMA}"."{TABLE}" LIMIT 5')
    log("Sample rows:")
    for r in pg_cur.fetchall():
        log(f"  {r[0]:<30} {r[1]:<12} {r[2]:<6} → {r[3]}")

    as400_conn.close()
    pg_conn.close()
    log("Done.")


if __name__ == "__main__":
    main()
