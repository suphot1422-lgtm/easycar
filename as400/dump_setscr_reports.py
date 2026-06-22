"""
Dump SETSRC members: SSR110..SSR230 from ISZLIB — READ ONLY
"""
import pyodbc, os, sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

OUTPUT_DIR = r"C:\opSoft\as400\setscr_reports"
os.makedirs(OUTPUT_DIR, exist_ok=True)

conn = pyodbc.connect(
    "DRIVER={IBM i Access ODBC Driver};"
    "SYSTEM=192.168.2.11;UID=QUSER;PWD=QUSER;"
    "NAMING=1;TRANSLATE=1;CCSID=1208;"
)
cur = conn.cursor()
print("Connected (READ ONLY)\n")

# รายการ report ทั้ง 9 ตัว จากภาพ Menu: Lstset
REPORTS = [
    ('SSR110', 'รหัสเริ่มต้นของระบบ'),
    ('SSR120', 'รหัสและรายละเอียดลูกหนี้'),
    ('SSR130', 'รหัสและรายละเอียดสินค้า/วัตถุดิบ'),
    ('SSR140', 'รหัสและรายละเอียดเจ้าหนี้'),
    ('SSR160', 'เป้าหมายขายระบบวิเคราะห์การขาย'),
    ('SSR170', 'มูลค่าเริ่มต้นของสินค้าคงคลัง'),
    ('SSR180', 'รหัสและรายละเอียด Frame No.'),
    ('SSR210', 'การเคลื่อนไหวของระบบลูกหนี้'),
    ('SSR230', 'การเคลื่อนไหวของระบบเจ้าหนี้'),
]

# Libraries และ source files ที่น่าจะเก็บ report เหล่านี้
SEARCH_LIBS = ['ISZLIB', 'ISZDTA', 'ISZDTA1', 'QGPL']
SEARCH_FILES = ['SETSRC', 'QDDSSRC', 'QRPGSRC', 'QRPGLESRC', 'RPGSRC', 'ARSRC', 'APSRC']

found_any = False

for prog, desc in REPORTS:
    print(f"\n{'─'*60}")
    print(f"  {prog} — {desc}")
    found = False

    for lib in SEARCH_LIBS:
        for sf in SEARCH_FILES:
            try:
                # ใช้ FILE(MEMBER) syntax
                cur.execute(f"""
                    SELECT SRCSEQ, SRCDAT, SRCDTA
                    FROM {lib}/{sf}({prog})
                    ORDER BY SRCSEQ
                """)
                rows = cur.fetchall()
                if rows:
                    outfile = os.path.join(OUTPUT_DIR, f"{prog}.prtf")
                    with open(outfile, 'w', encoding='utf-8', errors='replace') as f:
                        f.write(f"* {lib}/{sf}({prog})  — {desc}\n")
                        f.write(f"* Lines: {len(rows)}\n")
                        for r in rows:
                            f.write(f"{str(r[2]) if r[2] else ''}\n")
                    print(f"  ✅ Found in {lib}/{sf} — {len(rows)} lines → {prog}.prtf")
                    found = True
                    found_any = True
                    break
            except:
                pass
        if found:
            break

    if not found:
        print(f"  ❌ Not found in any library/source file")
        # บันทึก placeholder
        with open(os.path.join(OUTPUT_DIR, f"{prog}.missing"), 'w') as f:
            f.write(f"Source not found for {prog} — {desc}\n")

conn.close()
print(f"\n{'='*60}")
print(f"Output: {OUTPUT_DIR}")
print("✅ AS/400 NOT modified — SELECT ONLY")
