import pyodbc
import sys
import os

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

try:
    conn = pyodbc.connect(
        "DRIVER={IBM i Access ODBC Driver};"
        "SYSTEM=192.168.2.11;"
        "UID=QUSER;PWD=QUSER;"
        "NAMING=1;TRANSLATE=1;CCSID=1208;"
    )
    cur = conn.cursor()
    print("✅ Connected to AS/400")
except Exception as e:
    print(f"❌ Failed to connect: {e}")
    sys.exit(1)

# Check all tables/files in ISZLIB starting with SET
print("\n--- Files in ISZLIB starting with SET ---")
try:
    cur.execute("""
        SELECT TABLE_NAME, TABLE_TYPE 
        FROM QSYS2.SYSTABLES 
        WHERE TABLE_SCHEMA = 'ISZLIB' AND TABLE_NAME LIKE 'SET%'
    """)
    for r in cur.fetchall():
        print(f"  {r[0]} ({r[1]})")
except Exception as e:
    print(f"Error: {e}")

# Check members in ISZLIB/SETSRC
print("\n--- Members in ISZLIB/SETSRC ---")
try:
    # On AS/400 via ODBC, querying QSYS2.SYSMEMBERSTAT is the most reliable way to get members
    cur.execute("""
        SELECT SYSTEM_TABLE_MEMBER, SOURCE_TYPE, PARTITION_TEXT
        FROM QSYS2.SYSMEMBERSTAT
        WHERE TABLE_SCHEMA = 'ISZLIB' AND TABLE_NAME = 'SETSRC'
        ORDER BY SYSTEM_TABLE_MEMBER
    """)
    rows = cur.fetchall()
    print(f"Found {len(rows)} members in SETSRC:")
    for r in rows:
        print(f"  {r[0]:10s} | {r[1]:6s} | {r[2]}")
except Exception as e:
    print(f"Error: {e}")

# Let's also search for any member named 'SSM160S' or 'SSM160' in QSYS2.SYSMEMBERSTAT across all libraries or tables
print("\n--- Search for 'SSM160' or 'SSM160S' members ---")
try:
    cur.execute("""
        SELECT TABLE_SCHEMA, TABLE_NAME, SYSTEM_TABLE_MEMBER, SOURCE_TYPE
        FROM QSYS2.SYSMEMBERSTAT
        WHERE SYSTEM_TABLE_MEMBER LIKE 'SSM160%'
    """)
    rows = cur.fetchall()
    print(f"Found {len(rows)} matches:")
    for r in rows:
        print(f"  Schema: {r[0]} | Table: {r[1]} | Member: {r[2]} | Type: {r[3]}")
except Exception as e:
    print(f"Error: {e}")

conn.close()
