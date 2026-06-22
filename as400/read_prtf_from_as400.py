"""
Read PRTF/Source from AS/400 — READ ONLY (v2)
Uses QSYS naming convention compatible with older AS/400 ODBC drivers
"""
import pyodbc
import os
import sys

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

AS400_HOST     = "192.168.2.11"
AS400_USER     = "QUSER"
AS400_PASSWORD = "QUSER"

OUTPUT_DIR = r"C:\opSoft\as400\prtf"
os.makedirs(OUTPUT_DIR, exist_ok=True)

conn = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    f"SYSTEM={AS400_HOST};"
    f"UID={AS400_USER};"
    f"PWD={AS400_PASSWORD};"
    "NAMING=1;"
    "TRANSLATE=1;"
)
print(f"Connected to AS/400 at {AS400_HOST}")
cur = conn.cursor()

# ─── Strategy 1: Use QSYS.QADBXREF (object cross-reference catalog) ──────────
print("\n=== Strategy 1: QSYS catalog for source members ===")
try:
    cur.execute("""
        SELECT DBXFIL, DBXLIB, DBXMBR, DBXMBT
        FROM QSYS/QADBXREF
        WHERE DBXMBR LIKE '%110%'
        FETCH FIRST 50 ROWS ONLY
    """)
    rows = cur.fetchall()
    print(f"  Found {len(rows)} members with '110' in name:")
    for r in rows:
        print(f"    File={str(r[0]).strip():15s} Lib={str(r[1]).strip():15s} Mbr={str(r[2]).strip():20s} Type={str(r[3]).strip()}")
except Exception as e:
    print(f"  QADBXREF error: {e}")

# ─── Strategy 2: Direct SELECT from source files in likely libraries ──────────
print("\n=== Strategy 2: Direct source file reads ===")
LIBRARIES = ['ISZDTA', 'ISZDTA1', 'ISZSRC', 'QGPL', 'ISZPGM', 'ISZDTASRC', 'ISZLIB']
SOURCE_FILES = ['QDDSSRC', 'QRPGSRC', 'QRPGLESRC', 'QCLSRC', 'QSRVSRC', 'QDBLSRC']
MEMBERS = ['SSR110P', 'SSR110', 'SR110P', 'BIKCDPR', 'BIKCDP']  # BIKCDE print

found = []
for lib in LIBRARIES:
    for sf in SOURCE_FILES:
        try:
            cur.execute(f"""
                SELECT SRCMBR, SRCTYPE
                FROM {lib}/{sf}
                WHERE SRCMBR LIKE '%110%'
                FETCH FIRST 10 ROWS ONLY
            """)
            rows = cur.fetchall()
            if rows:
                print(f"  {lib}/{sf}: {[str(r[0]).strip() for r in rows]}")
                found.extend([(lib, sf, str(r[0]).strip(), str(r[1]).strip()) for r in rows])
        except:
            pass

# ─── Strategy 3: List all members in QDDSSRC of each library ─────────────────
print("\n=== Strategy 3: All members in QDDSSRC per library ===")
for lib in LIBRARIES:
    try:
        cur.execute(f"""
            SELECT SRCMBR, SRCTYPE
            FROM {lib}/QDDSSRC
            FETCH FIRST 30 ROWS ONLY
        """)
        rows = cur.fetchall()
        if rows:
            print(f"  {lib}/QDDSSRC ({len(rows)} members shown):")
            for r in rows:
                print(f"    {str(r[0]).strip():25s}  {str(r[1]).strip()}")
    except:
        pass

# ─── Strategy 4: Use QUSRMBRD API via SQL (if NAMING=1) ──────────────────────
print("\n=== Strategy 4: Try SYSTABLES via library qualifier ===")
try:
    cur.execute("""
        SELECT TABLE_NAME, TABLE_SCHEMA
        FROM QSYS2/SYSTABLES
        WHERE TABLE_NAME LIKE '%SRC%'
        AND TABLE_SCHEMA IN ('ISZDTA', 'ISZDTA1', 'QGPL', 'ISZPGM')
        FETCH FIRST 20 ROWS ONLY
    """)
    rows = cur.fetchall()
    for r in rows:
        print(f"  {str(r[1]).strip()}.{str(r[0]).strip()}")
except Exception as e:
    print(f"  Error: {e}")

# ─── If found, dump SSR110P full source ──────────────────────────────────────
print("\n=== Dumping full source of found members ===")
for lib, sf, mbr, mtype in found:
    try:
        cur.execute(f"""
            SELECT SRCSEQ, SRCDAT, SRCDTA
            FROM {lib}/{sf}
            WHERE SRCMBR = '{mbr}'
            ORDER BY SRCSEQ
        """)
        rows = cur.fetchall()
        out = os.path.join(OUTPUT_DIR, f"{mbr}_from_{lib}.txt")
        with open(out, 'w', encoding='utf-8', errors='replace') as f:
            for r in rows:
                f.write(f"{str(r[2])}\n")
        print(f"  Saved {mbr} ({len(rows)} lines) → {out}")
    except Exception as e:
        print(f"  Error dumping {mbr}: {e}")

conn.close()
print("\n✅ Done — AS/400 NOT modified (SELECT only)")
