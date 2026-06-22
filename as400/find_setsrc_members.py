"""
List ALL members in ISZLIB/SETSRC — READ ONLY
ใช้หลายวิธีเพื่อหา member list ให้ครบ
"""
import pyodbc, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

conn = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;UID=QUSER;PWD=QUSER;"
    "NAMING=1;TRANSLATE=1;CCSID=1208;"
)
cur = conn.cursor()
print("Connected (READ ONLY)\n")

# Method A: pyodbc catalog — tables() กับ ISZLIB แล้วดู members
print("=== Method A: pyodbc.tables() for ISZLIB/SETSRC ===")
try:
    # AS/400 ODBC: TABLE_TYPE='TABLE' = files, 'ALIAS'=members in some drivers
    for ttype in ['TABLE', 'ALIAS', 'VIEW', 'SYSTEM TABLE', None]:
        rows = cur.tables(catalog=None, schema='ISZLIB', table='SETSRC', tableType=ttype).fetchall()
        if rows:
            print(f"  tableType={ttype!r}: {len(rows)} rows")
            for r in rows:
                print(f"    cat={r[0]} schema={r[1]} table={r[2]} type={r[3]} rem={r[4]}")
except Exception as e:
    print(f"  Error: {e}")

# Method B: pyodbc statistics — gives index info which may include members
print("\n=== Method B: pyodbc.statistics() for SETSRC ===")
try:
    rows = cur.statistics(catalog=None, schema='ISZLIB', table='SETSRC').fetchall()
    print(f"  {len(rows)} stats rows")
    for r in rows[:10]:
        print(f"    {r}")
except Exception as e:
    print(f"  Error: {e}")

# Method C: QSYS2/MEMBERS with NAMING=0 via second connection
print("\n=== Method C: QSYS2.MEMBERS (dot notation) ===")
conn2 = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;UID=QUSER;PWD=QUSER;"
    "NAMING=0;TRANSLATE=1;"
)
cur2 = conn2.cursor()
for catalog_table in [
    "QSYS2.SYSTABLESTAT",
    "QSYS2.MEMBERS", 
    "QSYS2.SYSMEMBERSTAT",
    "QSYS2.SYSTABLES",
]:
    try:
        cur2.execute(f"SELECT * FROM {catalog_table} WHERE TABLE_SCHEMA = 'ISZLIB' AND TABLE_NAME = 'SETSRC' FETCH FIRST 20 ROWS ONLY")
        rows = cur2.fetchall()
        cols = [d[0] for d in cur2.description]
        print(f"\n  {catalog_table}: {len(rows)} rows, columns: {cols}")
        for r in rows:
            print(f"    {dict(zip(cols, [str(v).strip() if v else '' for v in r]))}")
    except Exception as e:
        print(f"  {catalog_table}: ❌ {e}")

# Method D: Try reading SETSRC specifying each possible member name (SSR110P, SSR120, etc.)
print("\n=== Method D: Try known report member names directly ===")
candidates = [
    'SSR110P','SSR110','SSR111','SSR112','SSR113','SSR114','SSR115',
    'SSR120','SSR121','SSR122','SSR123','SSR124','SSR125',
    'SSR130','SSR131','SSR140','SSR150','SSR160','SSR170',
    'SR110P','SR120','BIKCDPR','SETPR',
]
found = []
for mbr in candidates:
    try:
        cur.execute(f"SELECT COUNT(*) FROM ISZLIB/SETSRC({mbr})")
        n = cur.fetchone()[0]
        print(f"  ✅ SETSRC({mbr}) — {n} lines")
        found.append(mbr)
    except:
        pass

if not found:
    print("  None of the candidate names found")
else:
    print(f"\n  Found members: {found}")

conn.close()
conn2.close()
print("\n✅ Done — READ ONLY")
