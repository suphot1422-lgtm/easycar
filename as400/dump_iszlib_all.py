"""
Dump ALL source members from ISZLIB — READ ONLY (v5 - FINAL)
=============================================================
KEY INSIGHT:
- Member list: QSYS2.MEMBERS (dot notation, NAMING=0)
- Read member: SELECT FROM ISZLIB/FILE(MEMBER)  ← parentheses syntax!
- ไม่มีการ INSERT/UPDATE/DELETE ใดๆ
"""
import pyodbc, os, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

AS400_HOST = "192.168.2.11"
AS400_USER = "QUSER"
AS400_PASSWORD = "QUSER"

BASE_DIR = r"C:\opSoft\as400\iszlib_source"
os.makedirs(BASE_DIR, exist_ok=True)

# Source files ใน ISZLIB ที่ scan ได้
ALL_SRC_FILES = [
    'SETSRC', 'MNUSRC', 'MNUSRC1', 'ARSRC', 'APSRC',
    'INVSRC', 'INVSRC1', 'KBSRC', 'KBSRC1', 'SALSRC',
    'PURSRC', 'PURSRC1', 'GLSRC', 'GLSRCB', 'RECSRC',
    'REDSRC', 'REFSRC', 'REGSRC', 'CARSRC', 'CUSSRC',
    'DAYSRC', 'DOCSRC', 'MONSRC', 'PAYSRC', 'PAYSRC1',
    'PMTSRC', 'AUTSRC', 'SERVSRC', 'ROUTSRC', 'IDEASRC',
    'IDEASRCB', 'QTASRC', 'QCLSRC', 'RPGSRC',
]

# ── Connection 1: NAMING=0 (dot notation) for QSYS2 catalog ──────────────────
conn_cat = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    f"SYSTEM={AS400_HOST};UID={AS400_USER};PWD={AS400_PASSWORD};"
    "NAMING=0;"       # SQL naming = dot notation for QSYS2.MEMBERS
    "TRANSLATE=1;CCSID=1208;"
)
cur_cat = conn_cat.cursor()

# ── Connection 2: NAMING=1 (slash notation) for data reads ───────────────────
conn_dat = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    f"SYSTEM={AS400_HOST};UID={AS400_USER};PWD={AS400_PASSWORD};"
    "NAMING=1;"       # Library/File naming for data
    "TRANSLATE=1;CCSID=1208;"
)
cur_dat = conn_dat.cursor()

print(f"Connected to AS/400 {AS400_HOST} — READ ONLY\n")

total_saved = 0

for srcfile in ALL_SRC_FILES:
    subdir = os.path.join(BASE_DIR, srcfile)
    os.makedirs(subdir, exist_ok=True)

    # ─── Step 1: Get member list via QSYS2.MEMBERS ───────────────────────────
    members = []
    try:
        cur_cat.execute(f"""
            SELECT MEMBER_NAME, SOURCE_TYPE
            FROM QSYS2.MEMBERS
            WHERE TABLE_SCHEMA = 'ISZLIB'
            AND TABLE_NAME = '{srcfile}'
            ORDER BY MEMBER_NAME
        """)
        rows = cur_cat.fetchall()
        members = [(str(r[0]).strip(), str(r[1] or '').strip()) for r in rows]
    except Exception as e:
        # Fallback: try QSYS2/MEMBERS with slash
        try:
            cur_dat.execute(f"""
                SELECT SYSTEM_TABLE_MEMBER, SOURCE_TYPE
                FROM QSYS2/MEMBERS
                WHERE SYSTEM_TABLE_SCHEMA = 'ISZLIB'
                AND SYSTEM_TABLE_NAME = '{srcfile}'
                ORDER BY SYSTEM_TABLE_MEMBER
            """)
            rows = cur_dat.fetchall()
            members = [(str(r[0]).strip(), str(r[1] or '').strip()) for r in rows]
        except Exception as e2:
            pass

    if not members:
        # Last resort: try reading entire file (all members combined)
        try:
            cur_dat.execute(f"SELECT COUNT(*) FROM ISZLIB/{srcfile}")
            n = cur_dat.fetchone()[0]
            if n:
                cur_dat.execute(f"SELECT SRCSEQ, SRCDAT, SRCDTA FROM ISZLIB/{srcfile} ORDER BY SRCSEQ")
                rows = cur_dat.fetchall()
                out = os.path.join(subdir, f"{srcfile}_ALL.src")
                with open(out, 'w', encoding='utf-8', errors='replace') as f:
                    for r in rows:
                        f.write(f"{str(r[2]) if r[2] else ''}\n")
                print(f"  {srcfile}: ⚠️  {n} lines (combined, no member split) → {srcfile}_ALL.src")
                total_saved += 1
        except:
            print(f"  {srcfile}: ❌ Cannot access")
        continue

    print(f"\n  {srcfile}: {len(members)} members")

    # ─── Step 2: Read each member using FILE(MEMBER) syntax ──────────────────
    for mbr, mtype in members:
        try:
            # AS/400 SQL: SELECT FROM LIBRARY/FILE(MEMBER)
            cur_dat.execute(f"""
                SELECT SRCSEQ, SRCDAT, SRCDTA
                FROM ISZLIB/{srcfile}({mbr})
                ORDER BY SRCSEQ
            """)
            rows = cur_dat.fetchall()
            ext = f".{mtype.lower()}" if mtype else ".src"
            outfile = os.path.join(subdir, f"{mbr}{ext}")
            with open(outfile, 'w', encoding='utf-8', errors='replace') as f:
                f.write(f"* ISZLIB/{srcfile}({mbr})  TYPE:{mtype}  LINES:{len(rows)}\n")
                for r in rows:
                    f.write(f"{str(r[2]) if r[2] else ''}\n")
            print(f"    ✅ {mbr:25s} [{mtype:6s}] {len(rows):5d} lines")
            total_saved += 1
        except Exception as e:
            print(f"    ❌ {mbr}: {e}")

conn_cat.close()
conn_dat.close()

print(f"\n{'='*60}")
print(f"✅ Total saved: {total_saved} members")
print(f"📁 Location: {BASE_DIR}")
print("✅ AS/400 NOT modified — SELECT ONLY")

# Show saved files summary
import glob
total_files = len(glob.glob(os.path.join(BASE_DIR, '**', '*'), recursive=True))
print(f"\n📊 Files on disk: {total_files}")
