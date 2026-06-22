"""
List ALL files in ISZLIB and find source physical files — READ ONLY
"""
import pyodbc, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

conn = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;"
    "UID=QUSER;PWD=QUSER;"
    "NAMING=1;TRANSLATE=1;"
)
cur = conn.cursor()
print("Connected (READ ONLY)\n")

# ─── List all tables/files in ISZLIB ─────────────────────────────────────────
print("=== All files in ISZLIB ===")
try:
    cur.execute("""
        SELECT TABLE_NAME, TABLE_TYPE
        FROM QSYS2/SYSTABLES
        WHERE TABLE_SCHEMA = 'ISZLIB'
        ORDER BY TABLE_NAME
    """)
    rows = cur.fetchall()
    print(f"  {len(rows)} objects found in ISZLIB:")
    for r in rows:
        print(f"  {str(r[0]).strip():30s}  {str(r[1]).strip()}")
except Exception as e:
    print(f"  QSYS2/SYSTABLES error: {e}")
    # Try QSYS2 with dot notation
    try:
        cur.execute("""
            SELECT TABLE_NAME, TABLE_TYPE
            FROM QSYS2.SYSTABLES
            WHERE TABLE_SCHEMA = 'ISZLIB'
            ORDER BY TABLE_NAME
        """)
        rows = cur.fetchall()
        print(f"  {len(rows)} objects (dot notation):")
        for r in rows:
            print(f"  {str(r[0]).strip():30s}  {str(r[1]).strip()}")
    except Exception as e2:
        print(f"  Also failed: {e2}")

# ─── Try to list source files by guessing common names ───────────────────────
print("\n=== Scanning common source file names in ISZLIB ===")
candidates = [
    'SETSCR', 'QDDSSRC', 'QDSPF', 'QPRTF', 'QRPGSRC', 'QRPGLESRC',
    'QCLSRC', 'QCMDSRC', 'SRCSRC', 'ISZSRC', 'PGMSRC', 'DSPSRC',
    'PRTSRC', 'PRTFSRC', 'DSPFSRC', 'SOURCE', 'SRC',
]
found_files = []
for sf in candidates:
    try:
        cur.execute(f"SELECT COUNT(*) FROM ISZLIB/{sf}")
        n = cur.fetchone()[0]
        print(f"  ✅ ISZLIB/{sf:20s} — {n:,} lines")
        found_files.append(sf)
    except:
        pass

# ─── If found, list members ───────────────────────────────────────────────────
for sf in found_files:
    print(f"\n=== Members in ISZLIB/{sf} ===")
    try:
        cur.execute(f"""
            SELECT DISTINCT SRCMBR, SRCTYPE
            FROM ISZLIB/{sf}
            ORDER BY SRCMBR
        """)
        rows = cur.fetchall()
        print(f"  {len(rows)} members:")
        for r in rows:
            print(f"    {str(r[0]).strip():25s}  [{str(r[1]).strip()}]")
    except Exception as e:
        print(f"  Error: {e}")

conn.close()
print("\n✅ Done — READ ONLY, AS/400 not modified")
