"""
Dump ALL source members from ISZLIB/SETSCR — AS/400 READ ONLY
=============================================================
- SELECT only, ไม่มีการ INSERT/UPDATE/DELETE ใดๆ ที่ AS/400
- บันทึกทุก member เป็นไฟล์แยกใน as400/setscr/
"""
import pyodbc
import os
import sys

sys.stdout.reconfigure(encoding='utf-8', errors='replace')

AS400_HOST     = "192.168.2.11"
AS400_USER     = "QUSER"
AS400_PASSWORD = "QUSER"

# ชื่อ Library และ Source File ที่ต้องการ
LIBRARY    = "ISZLIB"
SOURCEFILE = "SETSCR"   # ลอง SETSCR ก่อน

OUTPUT_DIR = r"C:\opSoft\as400\setscr"
os.makedirs(OUTPUT_DIR, exist_ok=True)

conn = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    f"SYSTEM={AS400_HOST};"
    f"UID={AS400_USER};"
    f"PWD={AS400_PASSWORD};"
    "NAMING=1;"
    "TRANSLATE=1;"
)
print(f"Connected to AS/400 {AS400_HOST} (READ ONLY)")
cur = conn.cursor()

# ─── Step 1: List all members in ISZLIB/SETSCR ───────────────────────────────
print(f"\n=== Listing all members in {LIBRARY}/{SOURCEFILE} ===")
members = []
try:
    cur.execute(f"""
        SELECT SRCMBR, SRCTYPE
        FROM {LIBRARY}/{SOURCEFILE}
        GROUP BY SRCMBR, SRCTYPE
        ORDER BY SRCMBR
    """)
    rows = cur.fetchall()
    members = [(str(r[0]).strip(), str(r[1]).strip()) for r in rows]
    print(f"  Total members found: {len(members)}")
    for mbr, mtype in members:
        print(f"    {mbr:25s}  [{mtype}]")
except Exception as e:
    print(f"  Error listing {LIBRARY}/{SOURCEFILE}: {e}")
    # ลองหา source file ชื่ออื่น
    print("\n  Trying to find correct source file name...")
    for sf in ['SETSCR', 'QDDSSRC', 'QDSPF', 'QSRCSRC', 'SRCSRC']:
        try:
            cur.execute(f"""
                SELECT COUNT(*) FROM {LIBRARY}/{sf}
            """)
            n = cur.fetchone()[0]
            print(f"  {LIBRARY}/{sf} — exists, {n} lines total")
            SOURCEFILE = sf
        except:
            pass

# ─── Step 2: Dump each member as individual file ─────────────────────────────
if not members:
    print(f"\n  No members found in {LIBRARY}/{SOURCEFILE}")
    print("  Trying to list with DISTINCT on SRCMBR directly...")
    try:
        cur.execute(f"""
            SELECT DISTINCT SRCMBR, SRCTYPE
            FROM {LIBRARY}/{SOURCEFILE}
            ORDER BY SRCMBR
        """)
        rows = cur.fetchall()
        members = [(str(r[0]).strip(), str(r[1]).strip()) for r in rows]
        print(f"  Found {len(members)} members")
    except Exception as e2:
        print(f"  Also failed: {e2}")

print(f"\n=== Dumping {len(members)} members ===")
saved = []
failed = []

for mbr, mtype in members:
    try:
        cur.execute(f"""
            SELECT SRCSEQ, SRCDAT, SRCDTA
            FROM {LIBRARY}/{SOURCEFILE}
            WHERE SRCMBR = '{mbr}'
            ORDER BY SRCSEQ
        """)
        rows = cur.fetchall()
        # Extension ตาม type
        ext_map = {
            'DSPF': '.dspf', 'PRTF': '.prtf', 'RPG': '.rpg',
            'RPGLE': '.rpgle', 'CLP': '.clp', 'CLLE': '.clle',
            'PF': '.pf', 'LF': '.lf', 'CMD': '.cmd',
        }
        ext = ext_map.get(mtype.upper(), f'.{mtype.lower()}' if mtype else '.src')
        outfile = os.path.join(OUTPUT_DIR, f"{mbr}{ext}")
        with open(outfile, 'w', encoding='utf-8', errors='replace') as f:
            f.write(f"*     Member: {mbr}  Type: {mtype}  Lines: {len(rows)}\n")
            for r in rows:
                seq  = str(r[0]) if r[0] is not None else ''
                dat  = str(r[1]) if r[1] is not None else ''
                data = str(r[2]) if r[2] is not None else ''
                f.write(f"{data}\n")
        print(f"  ✅ {mbr:25s} [{mtype:6s}] {len(rows):5d} lines → {os.path.basename(outfile)}")
        saved.append(mbr)
    except Exception as e:
        print(f"  ❌ {mbr}: {e}")
        failed.append(mbr)

conn.close()

print(f"\n{'='*60}")
print(f"✅ Saved : {len(saved)} members → {OUTPUT_DIR}")
print(f"❌ Failed: {len(failed)} members")
if failed:
    print(f"   Failed: {failed}")
print("\n✅ AS/400 was NOT modified — SELECT ONLY")
