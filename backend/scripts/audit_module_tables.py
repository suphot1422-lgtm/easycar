import os
import sys
import glob

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

# Define the 20 Modules and their primary AS/400 Tables from ISZLIB / iszdta
MODULE_TABLE_MAP = [
    {
        "module": "1. SETSRC (Setup System)",
        "programs": "SSM110–SSM260, SSR110–SSR250",
        "tables": ["BIKCDE", "BIKVMP", "BIKVM2", "BIKCM2", "BIKPM1", "BIKPM2", "BIKDTC", "BIKST1", "BIKST2", "BIKTAB", "BIKTME"],
        "description": "ระบบกำหนดค่าเริ่มต้น (รหัสหลัก/รหัสย่อย, ข้อมูลผู้จำหน่าย, ลูกค้า, สินค้า, เอกสาร)"
    },
    {
        "module": "2. APSRC (Accounts Payable)",
        "programs": "APQ110, APR110, APR120, APR130, APR310",
        "tables": ["BIKVM2", "BIKVMP", "BIKAPV", "BIKMP1", "BIKMP2", "BIKMP3", "BIKMP4"],
        "description": "ระบบเจ้าหนี้การค้า (สอบถามข้อมูลเจ้าหนี้, หนี้คงค้าง, สเตทเมนต์, เช็คจ่าย, อายุหนี้)"
    },
    {
        "module": "3. ARSRC (Accounts Receivable)",
        "programs": "ARQ110, ARR110, ARR120, ARR130, ARR310",
        "tables": ["BIKCM2", "BIKCM4", "BIKCSL", "BIKPW1", "BIKPW2", "BIKPW3", "BIKPW4"],
        "description": "ระบบลูกหนี้การค้า (สอบถามข้อมูลลูกหนี้, หนี้คงค้าง, สเตทเมนต์, เช็ครับ, อายุหนี้)"
    },
    {
        "module": "4. AUTSRC (User Authority)",
        "programs": "AUT010, AUT020, AUT060",
        "tables": ["BIKCDE", "BIKAS9"],
        "description": "ระบบกำหนดสิทธิ์และควบคุมระบบ (ผู้ใช้งาน, สิทธิ์โปรแกรม, ระดับความปลอดภัย)"
    },
    {
        "module": "5. CARSRC (Car Sales)",
        "programs": "CRM110, CRM120, CRM210, CRM310",
        "tables": ["BIKOM1", "BIKOM6", "BIKPM1", "BIKRM1", "BIKST1"],
        "description": "ระบบงานขายรถยนต์ (ใบขอซื้อรถ, เงินมัดจำ, อนุมัติปล่อยรถ, คำนวณค่างวด, สต็อกรถ)"
    },
    {
        "module": "6. CUSSRC (Billing & Sales)",
        "programs": "ARM110, ARM130, BLR210",
        "tables": ["BIKOM1", "BIKCSL", "BIKBL1"],
        "description": "ระบบงานบิลและลูกค้า (ใบสั่งขาย, ใบส่งของ/ใบกำกับภาษี, ใบวางบิล)"
    },
    {
        "module": "7. DAYSRC (Daily Operations & EOD)",
        "programs": "DAY010, BIL120, APR120, EOD100",
        "tables": ["BIKCSL", "BIKAPV", "BIKOM1", "BIKPM1"],
        "description": "ระบบงานประจำวันและปิดสิ้นวัน (ยอดขายประจำวัน, รับชำระ, สต็อกเคลื่อนไหว, EOD)"
    },
    {
        "module": "8. GLSRC (General Ledger)",
        "programs": "GLM110, GLM130, GLR110",
        "tables": ["GSKACM", "GSKGMM", "GSKGT1", "GSKGT2", "GSKORG"],
        "description": "ระบบบัญชีแยกประเภททั่วไป (ผังบัญชี, สมุดรายวันทั่วไป, งบทดลอง)"
    },
    {
        "module": "9. IDEASRC (Service Subcontractors)",
        "programs": "IDM110, IDP110",
        "tables": ["BIKVMP", "BIKVM2", "BIKSV1"],
        "description": "ระบบงานศูนย์บริการและผู้รับเหมาช่วง (ผูกผู้จำหน่าย-ผู้รับเหมา, กระจายงานบริการ)"
    },
    {
        "module": "10. INVSRC (Inventory Control)",
        "programs": "ICM110, ICM120, ICR110",
        "tables": ["BIKPM1", "BIKPM2", "BIKST1", "BIKST2", "BIKTR1"],
        "description": "ระบบสินค้าคงคลัง (แฟ้มสินค้า, สต็อกคงคลังแยกคลัง, โอนย้าย, มูลค่าสินค้า)"
    },
    {
        "module": "11. KBSRC (Kick Back Control)",
        "programs": "KBM110, KBM120, KBR110",
        "tables": ["BIKKBC", "BIKKB2", "BIKVMP"],
        "description": "ระบบเงินคืนและคอมมิชชั่น (รายการเงินคืน, ขออนุมัติเบิกเงินคืน, สรุปยอด)"
    },
    {
        "module": "12. MONSRC (Monthly Operations & Close)",
        "programs": "ICM200, ICP120, ICR310",
        "tables": ["BIKIM1", "BIKIM5", "BIKST1", "BIKTR1"],
        "description": "ระบบงานประจำเดือนและปิดงวด (ตรวจนับสต็อกงวด, ปิดงวด EOM, กระทบยอดคลัง)"
    },
    {
        "module": "13. PAYSRC (Payroll & Compensation)",
        "programs": "PRM110, PRC201, PAYTAB",
        "tables": ["PAYMAS", "PAYTAB", "PAYSAL", "PAYTRN"],
        "description": "ระบบเงินเดือนและค่าตอบแทน (ทะเบียนพนักงาน, คำนวณเงินเดือน/ภาษี, ตารางภาษี)"
    },
    {
        "module": "14. PMTSRC (Promotions & Payment)",
        "programs": "PMM110, PMM120, PMR110",
        "tables": ["BIKPMT", "BIKCSL", "BIKPW1"],
        "description": "ระบบแคมเปญโปรโมชั่นและรับชำระ (แคมเปญ, คำขอรับชำระเงิน, ประวัติใบเสร็จ)"
    },
    {
        "module": "15. PURSRC (Purchasing Order)",
        "programs": "PUR210, PUR220, PUR230",
        "tables": ["BIKOM3", "BIKMP3", "BIKVMP", "BIKPM1"],
        "description": "ระบบจัดซื้อและตรวจรับสินค้า (ใบสั่งซื้อ PO, ตรวจรับเข้าคลัง, วิเคราะห์ยอดจัดซื้อ)"
    },
    {
        "module": "16. RECSRC (Receipts Analysis)",
        "programs": "PAQ110, PAR120, PAR130",
        "tables": ["BIKMP3", "BIKVMP", "BIKPM1"],
        "description": "ระบบวิเคราะห์การรับสินค้า (ตรวจรับเข้าคลัง, ประสิทธิภาพผู้จำหน่าย, ผลต่างราคา)"
    },
    {
        "module": "17. REDSRC (Red Plates)",
        "programs": "RPM110, RPM210, RPM220",
        "tables": ["BIKRM1", "BIKOM1"],
        "description": "ระบบทะเบียนป้ายแดง (คลังป้ายแดง, เบิก/ยืมป้ายแดง, ประวัติการยืม-คืน)"
    },
    {
        "module": "18. REGSRC (Registration)",
        "programs": "RGM210, RGM220, RGR310",
        "tables": ["BIKAM7", "BIKAM8", "BIKOM1"],
        "description": "ระบบงานทะเบียนและภาษีรถยนต์ (ทะเบียนและภาษี, บันทึกงานทะเบียน, ค่าธรรมเนียม)"
    },
    {
        "module": "19. SALSRC (Sales Analysis)",
        "programs": "SAQ110, SAR110, SAR210",
        "tables": ["BIKOM1", "BIKOM6", "BIKPM1", "BIKCM2"],
        "description": "ระบบวิเคราะห์การขาย (ประวัติการขาย, ยอดขายตามสินค้า, ยอดขายตามลูกค้า, กำไร)"
    },
    {
        "module": "20. SERVSRC (Parts & Service)",
        "programs": "MRM110, MRM120, MRM130",
        "tables": ["BIKSV1", "BIKPM1", "BIKCM2"],
        "description": "ระบบศูนย์บริการและอะไหล่ (ใบสั่งซ่อม, เปิดใบสั่งซ่อม, เบิกจ่ายอะไหล่/ค่าแรง)"
    }
]

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
    as400_iszdta_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "as400", "iszdta"))
    csv_files = glob.glob(os.path.join(as400_iszdta_path, "*.csv"))
    csv_info = {os.path.splitext(os.path.basename(f))[0].upper(): os.path.getsize(f) for f in csv_files}
    
    with engine.connect() as conn:
        print("=" * 115)
        print("DETAILED DATABASE & TABLE AUDIT REPORT FOR ALL 20 AS/400 SYSTEMS")
        print("=" * 115)
        
        for m in MODULE_TABLE_MAP:
            print(f"\n[+] {m['module']} | Programs: {m['programs']}")
            print(f"  Info: {m['description']}")
            print(f"  {'TABLE':<12} | {'POSTGRESQL iszdta STATUS':<28} | {'AS400 CSV FILE':<25} | {'DATA STATUS':<15}")
            print(f"  {'-'*12}-+-{'-'*28}-+-{'-'*25}-+-{'-'*15}")
            
            for tbl in m['tables']:
                # Check PG row count
                pg_status = "NOT IN PG SCHEMA"
                row_count = 0
                has_pg = False
                try:
                    cnt = conn.execute(text(f'SELECT count(*) FROM iszdta."{tbl}"')).scalar()
                    pg_status = f"{cnt:,} rows"
                    row_count = cnt
                    has_pg = True
                except Exception as e:
                    pg_status = "TABLE DOES NOT EXIST"
                
                # Check CSV
                csv_size = csv_info.get(tbl, None)
                if csv_size is not None:
                    csv_status = f"{csv_size:,} bytes"
                else:
                    csv_status = "NO CSV FILE"
                
                if row_count > 0:
                    data_status = "✅ มีข้อมูล (HAS DATA)"
                elif has_pg and row_count == 0:
                    data_status = "⚠️ ตารางว่าง (0 ROWS)"
                else:
                    data_status = "❌ ไม่มีตาราง (NO TABLE)"
                
                print(f"  {tbl:<12} | {pg_status:<28} | {csv_status:<25} | {data_status:<15}")

if __name__ == "__main__":
    main()
