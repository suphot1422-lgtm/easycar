"""Diagnostic: check what objects exist in ISZDTA library"""
import sys
import pyodbc
sys.stdout.reconfigure(encoding='utf-8')

conn = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;"
    "UID=QUSER;PWD=QUSER;"
    "DBQ=ISZDTA1;"
    "LANGUAGEID=THA;CCSID=838;READONLY=1;",
    timeout=30
)
cur = conn.cursor()

# Check all object types in ISZDTA
print("=== All TABLE_TYPE in ISZDTA ===")
cur.execute("""
    SELECT TABLE_TYPE, COUNT(*) AS CNT
    FROM QSYS2.SYSTABLES
    WHERE TABLE_SCHEMA = 'ISZDTA'
    GROUP BY TABLE_TYPE
    ORDER BY CNT DESC
""")
for row in cur.fetchall():
    print(f"  TYPE={row[0]}  COUNT={row[1]}")

# Check first 20 tables of each type
print("\n=== First 20 objects in ISZDTA (all types) ===")
cur.execute("""
    SELECT TABLE_NAME, TABLE_TYPE
    FROM QSYS2.SYSTABLES
    WHERE TABLE_SCHEMA = 'ISZDTA'
    ORDER BY TABLE_NAME
    FETCH FIRST 20 ROWS ONLY
""")
for row in cur.fetchall():
    print(f"  {row[0]}  ({row[1]})")

# Check ISZDTA1 too
print("\n=== All TABLE_TYPE in ISZDTA1 ===")
cur.execute("""
    SELECT TABLE_TYPE, COUNT(*) AS CNT
    FROM QSYS2.SYSTABLES
    WHERE TABLE_SCHEMA = 'ISZDTA1'
    GROUP BY TABLE_TYPE
    ORDER BY CNT DESC
""")
for row in cur.fetchall():
    print(f"  TYPE={row[0]}  COUNT={row[1]}")

conn.close()
print("\nDone.")
