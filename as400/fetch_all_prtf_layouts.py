"""
Fetch All PRTF Layouts from AS/400 — READ ONLY
Dumps members like SSR110P, SSR120P, etc. from ISZLIB/SETSRC to local PC folder.
"""
import pyodbc
import os
import sys

# Configure stdout for Thai/English characters
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

AS400_HOST = "192.168.2.11"
AS400_USER = "QUSER"
AS400_PASSWORD = "QUSER"

OUTPUT_DIR = r"C:\opSoft\as400\prtf"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# List of the 9 setup reports and their corresponding PRTF members
REPORTS = [
    ('SSR110', 'SSR110P', 'รายงาน รหัสเริ่มต้นของระบบ'),
    ('SSR120', 'SSR120P', 'รายงาน รหัสและรายละเอียดลูกหนี้'),
    ('SSR130', 'SSR130P', 'รายงาน รหัสและรายละเอียดสินค้า/วัตถุดิบ'),
    ('SSR140', 'SSR140P', 'รายงาน รหัสและรายละเอียดเจ้าหนี้'),
    ('SSR160', 'SSR160P', 'รายงาน เป้ายอดขายระบบวิเคราะห์การขาย'),
    ('SSR170', 'SSR170P', 'รายงาน มูลค่าเริ่มต้นของสินค้าคงคลัง'),
    ('SSR180', 'SSR180P', 'รายงาน รหัสและรายละเอียด Frame No.'),
    ('SSR210', 'SSR210P', 'รายงาน การเคลื่อนไหวของระบบลูกหนี้'),
    ('SSR230', 'SSR230P', 'รายงาน การเคลื่อนไหวของระบบเจ้าหนี้'),
]

def main():
    print("AS/400 Report Layout Extractor (READ-ONLY)")
    print(f"Targeting host: {AS400_HOST}\n")
    
    try:
        conn = pyodbc.connect(
            "DRIVER={IBM i Access ODBC Driver};"
            f"SYSTEM={AS400_HOST};"
            f"UID={AS400_USER};"
            f"PWD={AS400_PASSWORD};"
            "NAMING=1;"
            "TRANSLATE=1;"
            "CCSID=1208;"
        )
        cur = conn.cursor()
        print("✅ Successfully connected to AS/400!")
    except Exception as e:
        print("❌ Connection failed. Please ensure the VPN is active.")
        print(f"Error details: {e}")
        return

    for pgm, prtf, desc in REPORTS:
        print(f"Fetching {prtf} ({desc})...")
        try:
            # Query source lines of the specific member using FILE(MEMBER) syntax
            cur.execute(f"""
                SELECT SRCSEQ, SRCDAT, SRCDTA
                FROM ISZLIB/SETSRC({prtf})
                ORDER BY SRCSEQ
            """)
            rows = cur.fetchall()
            if rows:
                out_path = os.path.join(OUTPUT_DIR, f"{prtf}.prtf")
                with open(out_path, 'w', encoding='utf-8', errors='replace') as f:
                    f.write(f"* ISZLIB/SETSRC({prtf}) — {desc}\n")
                    f.write(f"* Lines: {len(rows)}\n")
                    for r in rows:
                        f.write(f"{str(r[2]) if r[2] else ''}\n")
                print(f"  ✅ Saved {len(rows)} lines to {out_path}")
            else:
                print(f"  ⚠️ Member {prtf} exists but is empty.")
        except Exception as e:
            print(f"  ❌ Member {prtf} could not be read or does not exist. (Error: {e})")

    conn.close()
    print("\nExtraction finished (AS/400 remained READ-ONLY).")

if __name__ == '__main__':
    main()
