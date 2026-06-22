"""Check which SSM-related tables exist in ISZDTA vs ISZDTA1"""
import pyodbc, sys
sys.stdout.reconfigure(encoding='utf-8')

conn = pyodbc.connect(
    'DRIVER={IBM i Access ODBC Driver};SYSTEM=192.168.2.11;'
    'UID=QUSER;PWD=QUSER;DBQ=ISZDTA1;LANGUAGEID=THA;CCSID=838;READONLY=1;',
    timeout=30
)
cur = conn.cursor()

# Tables used by SSM programs
ssm_tables = [
    'BIKNB1',   # SSM111 - เลขที่เอกสาร
    'BIKCDE',   # SSM110 - รหัสเริ่มต้น
    'BIKACC',   # รหัสบัญชี
    'BIKADT',   # ข้อมูลบริษัท
    'BIKBG1',   # งบประมาณ
    'BIKBG2',   # งบประมาณ
    'BIKIM1',   # inventory master
    'BIKIM2',   # inventory
    'BIKMAS',   # สินค้าหลัก
    'BIKKB3',   # opening inventory (SSM170)
    'BIKKREF',  # Frame No (SSM180)
    'ARMASTER', # AR Outstanding (SSM200)
    'BIKAM1',   # AR payments (SSM210)
    'BIKOM1',   # AP Outstanding (SSM220)
    'BIKOM3',   # AP payments (SSM230)
]

print(f"{'Table':<15} {'ISZDTA':<15} {'ISZDTA1':<15}")
print("-" * 45)

for t in ssm_tables:
    for lib in ['ISZDTA', 'ISZDTA1']:
        cur.execute(
            "SELECT COUNT(*) FROM QSYS2.SYSTABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND TABLE_TYPE = 'P'",
            (lib, t)
        )
        r = cur.fetchone()
        exists = r and r[0] > 0
        if lib == 'ISZDTA':
            row_in_iszdta = 'YES' if exists else '-'
        else:
            row_in_iszdta1 = 'YES' if exists else '-'
    print(f"  {t:<13} {row_in_iszdta:<15} {row_in_iszdta1:<15}")

conn.close()
print("\nDone.")
