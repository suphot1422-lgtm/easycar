"""Check GMKKREF column count from AS/400 ISZDTA1"""
import pyodbc, sys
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
cur.execute("""
    SELECT COUNT(*) as col_count
    FROM QSYS2.SYSCOLUMNS
    WHERE TABLE_SCHEMA = 'ISZDTA1'
      AND TABLE_NAME   = 'GMKKREF'
""")
row = cur.fetchone()
print(f"GMKKREF column count: {row[0]}")

# Also show first few column names
cur.execute("""
    SELECT COLUMN_NAME, DATA_TYPE, LENGTH
    FROM QSYS2.SYSCOLUMNS
    WHERE TABLE_SCHEMA = 'ISZDTA1'
      AND TABLE_NAME   = 'GMKKREF'
    ORDER BY ORDINAL_POSITION
    FETCH FIRST 10 ROWS ONLY
""")
print("First 10 columns:")
for r in cur.fetchall():
    print(f"  {r[0]}  {r[1]}({r[2]})")
conn.close()
