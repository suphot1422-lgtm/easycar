import os
import sys
import glob

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from sqlalchemy import text
from app.database import engine

# Exact 20 Systems Architecture & Table Mapping
MODULES = [
    {
        "id": 1,
        "name": "SETSRC (Setup & Master Data / กำหนดค่าเริ่มต้นระบบ)",
        "programs": [
            ("SSM110", "บันทึกรหัสหลักและรหัสย่อย", ["BIKCDE"]),
            ("SSM111", "กำหนดเลขที่เอกสาร", ["BIKDTC"]),
            ("SSM120", "กำหนดข้อมูลผู้จำหน่ายและลูกหนี้", ["BIKVM1", "BIKVM3", "BIKCM1", "BIKCM3"]),
            ("SSM130", "กำหนดรายละเอียดสินค้า/วัตถุดิบ", ["BIKPM1", "BIKPM2"]),
            ("SSM140", "กำหนดข้อมูลบริษัทและภาษี", ["BIKTAB", "BIKTME"]),
            ("SSR110-SSR250", "รายงานการตั้งค่าระบบ (16 รายงาน)", ["BIKCDE", "BIKVM1", "BIKCM1", "BIKPM1"])
        ]
    },
    {
        "id": 2,
        "name": "APSRC (Accounts Payable / ระบบเจ้าหนี้การค้า)",
        "programs": [
            ("APQ110", "สอบถามข้อมูลเจ้าหนี้รายตัว", ["BIKVM1", "BIKVM3", "BIKVM4", "BIKVM5", "BIKMP3"]),
            ("APR110", "รายงานหนี้ค้างชำระเจ้าหนี้", ["BIKVM3", "BIKMP3"]),
            ("APR120", "ทะเบียนเช็คจ่ายตามวันครบกำหนด", ["BIKVM4"]),
            ("APR130", "รายงานวิเคราะห์อายุหนี้เจ้าหนี้", ["BIKVM3", "BIKMP3"])
        ]
    },
    {
        "id": 3,
        "name": "ARSRC (Accounts Receivable / ระบบลูกหนี้การค้า)",
        "programs": [
            ("ARQ110", "สอบถามข้อมูลลูกหนี้รายตัว", ["BIKCM1", "BIKCM3", "GSKCSL", "BIKCSL"]),
            ("ARR110", "รายงานหนี้ค้างชำระลูกหนี้", ["BIKCM3", "GSKCSL"]),
            ("ARR120", "ทะเบียนเช็ครับตามวันครบกำหนด", ["GSKCSL"]),
            ("ARR130", "รายงานวิเคราะห์อายุหนี้ลูกหนี้", ["BIKCM3", "GSKCSL"])
        ]
    },
    {
        "id": 4,
        "name": "AUTSRC (Authorizations & Security / ระบบสิทธิ์และผู้ใช้งาน)",
        "programs": [
            ("AUT010", "บันทึกข้อมูลรหัสผู้ใช้งาน", ["BIKCDE"]),
            ("AUT020", "กำหนดสิทธิ์ระดับโปรแกรม", ["BIKCDE"]),
            ("AUT060", "ระดับความปลอดภัยผู้ใช้ & วงเงินอนุมัติ", ["BIKCDE"])
        ]
    },
    {
        "id": 5,
        "name": "CARSRC (Car Sales & Orders / ระบบงานขายรถยนต์)",
        "programs": [
            ("CRM110", "บันทึก/แก้ไข ใบขอซื้อรถยนต์", ["BIKOM1", "BIKOM2", "BIKRM1"]),
            ("CRM120", "บันทึกการรับเงินมัดจำค่ารถยนต์", ["BIKOM1", "BIKRM1"]),
            ("CRM210", "ตรวจเช็คสต็อกรถยนต์และอุปกรณ์", ["BIKPM1", "BIKPM3", "BIKST3"]),
            ("CRM310", "คำนวณค่างวดและไฟแนนซ์", ["BIKOM1"])
        ]
    },
    {
        "id": 6,
        "name": "CUSSRC (Billing & Invoices / ระบบงานบิลและลูกค้า)",
        "programs": [
            ("ARM110", "บันทึกคำสั่งซื้อลูกค้า (Sales Orders)", ["BIKOM1", "BIKOM2"]),
            ("ARM130", "ออกใบส่งของ/ใบกำกับภาษี (Tax Invoices)", ["GSKCSL", "BIKOM1"]),
            ("BLR210", "ใบวางบิล & สเตทเมนต์รายตัว", ["GSKCSL", "BIKCM1"])
        ]
    },
    {
        "id": 7,
        "name": "DAYSRC (Daily Operations & EOD / งานประจำวันและปิดสิ้นวัน)",
        "programs": [
            ("DAY010", "สรุปภาพรวมประจำวัน (Daily Summary)", ["GSKCSL", "BIKVM3", "BIKOM1", "BIKPM1"]),
            ("BIL120", "ยอดขายและการรับชำระเงินประจำวัน", ["GSKCSL", "BIKOM1"]),
            ("EOD100", "ประมวลผลปิดสิ้นวัน (End of Day Processing)", ["GSKCSL", "BIKVM3", "BIKPM1"])
        ]
    },
    {
        "id": 8,
        "name": "GLSRC (General Ledger / บัญชีแยกประเภททั่วไป)",
        "programs": [
            ("GLM110", "ผังบัญชีแยกประเภท (Chart of Accounts)", ["GSKAC1", "GSKAC2"]),
            ("GLM130", "สมุดรายวันทั่วไป (General Journals)", ["GSKGMM", "GSKGT1", "GSKGT2"]),
            ("GLR110", "งบทดลองตามงวดบัญชี (Trial Balance)", ["GSKORG", "GSKTYY", "GSKGMM"])
        ]
    },
    {
        "id": 9,
        "name": "IDEASRC (Service & Subcontractors / ศูนย์บริการและผู้รับเหมาช่วง)",
        "programs": [
            ("IDM110", "ผูกข้อมูลผู้จำหน่ายหลักกับผู้รับเหมาช่วง", ["BIKVM1", "BIKVM3"]),
            ("IDP110", "กระจายงานบริการและติดตามสถานะงาน", ["BIKSV1", "BIKVM1"])
        ]
    },
    {
        "id": 10,
        "name": "INVSRC (Inventory Control / ระบบสินค้าคงคลัง)",
        "programs": [
            ("ICM110", "แฟ้มข้อมูลสินค้าและอะไหล่ (Items Master)", ["BIKPM1", "BIKPM3", "BIKPM4", "BIKPM5"]),
            ("ICM120", "สต็อกคงคลังและ Serial Number", ["BIKPM1", "BIKST3", "BIKSTY"]),
            ("ICR110", "รายงานสรุปมูลค่าสินค้าคงคลัง (Valuation)", ["BIKPM1", "BIKST3"])
        ]
    },
    {
        "id": 11,
        "name": "KBSRC (Kickback & Rebate Control / เงินคืนและคอมมิชชั่น)",
        "programs": [
            ("KBM110", "ทะเบียนประวัติเงินคืนและเงินสนับสนุน", ["BIKVM1", "BIKVM3"]),
            ("KBM120", "บันทึกขออนุมัติเบิกเงินคืน (Rebate Request)", ["BIKVM1", "BIKVM3"]),
            ("KBR110", "รายงานสรุปยอดเงินคืนรออนุมัติและจ่าย", ["BIKVM1", "BIKVM3"])
        ]
    },
    {
        "id": 12,
        "name": "MONSRC (Monthly Operations & Close / งานประจำเดือนและปิดงวด)",
        "programs": [
            ("ICM200", "ตรวจนับสต็อกสิ้นงวดบัญชี (Stock Audit)", ["BIKPM1", "BIKST3"]),
            ("ICP120", "ประมวลผลปิดงวดบัญชีประจำเดือน (EOM)", ["BIKPM1", "GSKTYY"]),
            ("ICR310", "กระทบยอดสินค้าคงคลังกับสมุดบัญชี", ["BIKPM1", "GSKAC1", "GSKTYY"])
        ]
    },
    {
        "id": 13,
        "name": "PAYSRC (Payroll & Compensation / เงินเดือนและค่าตอบแทน)",
        "programs": [
            ("PRM110", "ทะเบียนประวัติพนักงานและเงินเดือน", ["PAYMAS"]),
            ("PRC201", "ประมวลผลคำนวณเงินเดือนและภาษี", ["PAYMAS", "PAYTAB"]),
            ("PAYTAB", "ตารางลดหย่อนภาษีและอัตรากองทุน", ["PAYTAB"])
        ]
    },
    {
        "id": 14,
        "name": "PMTSRC (Promotions & Payment / โปรโมชั่นและรับชำระ)",
        "programs": [
            ("PMM110", "ทะเบียนแคมเปญโปรโมชั่นและการตลาด", ["BIKCDE", "BIKPM1"]),
            ("PMM120", "บันทึกคำขอรับชำระเงินตามแคมเปญ", ["GSKCSL", "BIKCM1"]),
            ("PMR110", "รายงานประวัติการตัดรับชำระและใบเสร็จ", ["GSKCSL", "BIKCM1"])
        ]
    },
    {
        "id": 15,
        "name": "PURSRC (Purchasing & PO / ระบบจัดซื้อและสั่งซื้อ)",
        "programs": [
            ("PUR210", "ทะเบียนใบสั่งซื้อสินค้า (Purchase Orders)", ["BIKMP3", "BIKVM1", "BIKPM1"]),
            ("PUR220", "บันทึกเปิดใบสั่งซื้อใหม่ (Create PO)", ["BIKVM1", "BIKPM1"]),
            ("PUR230", "รายงานสรุปยอดจัดซื้อแยกตามผู้จำหน่าย", ["BIKMP3", "BIKVM1"])
        ]
    },
    {
        "id": 16,
        "name": "RECSRC (Receipts Analysis / วิเคราะห์การตรวจรับสินค้า)",
        "programs": [
            ("PAQ110", "สอบถามประวัติการตรวจรับสินค้าเข้าคลัง", ["BIKMP3", "BIKVM1", "BIKPM1"]),
            ("PAR120", "วิเคราะห์ประสิทธิภาพการส่งมอบของผู้จำหน่าย", ["BIKMP3", "BIKVM1"]),
            ("PAR130", "รายงานผลต่างราคาซื้อกับราคารับจริง (Variance)", ["BIKMP3", "BIKPM1"])
        ]
    },
    {
        "id": 17,
        "name": "REDSRC (Red Plates Management / ระบบทะเบียนป้ายแดง)",
        "programs": [
            ("RPM110", "ทะเบียนคลังป้ายแดง (Red Plates Inventory)", ["BIKRM1", "BIKCDE"]),
            ("RPM210", "บันทึกการเบิก/ยืมป้ายแดง (Issue Plate)", ["BIKRM1", "BIKCDE"]),
            ("RPM220", "ประวัติการคืนและติดตามป้ายแดงค้างส่ง", ["BIKRM1", "BIKCDE"])
        ]
    },
    {
        "id": 18,
        "name": "REGSRC (Vehicle Registration / งานทะเบียนและภาษีรถยนต์)",
        "programs": [
            ("RGM210", "ทะเบียนและภาษีรถยนต์ (Vehicle Registration)", ["BIKAM7", "BIKCDE"]),
            ("RGM220", "บันทึกยื่นจดทะเบียนและ พ.ร.บ. ใหม่", ["BIKAM7", "BIKCDE"]),
            ("RGR310", "รายงานสรุปค่าธรรมเนียมและภาษีรถยนต์", ["BIKAM7"])
        ]
    },
    {
        "id": 19,
        "name": "SALSRC (Sales Analysis / ระบบวิเคราะห์การขาย)",
        "programs": [
            ("SAQ110", "ประวัติการขายและคำสั่งซื้อ (Sales Orders)", ["BIKOM1", "GSKCSL", "BIKPM1"]),
            ("SAR110", "วิเคราะห์ยอดขายแยกตามกลุ่มสินค้า", ["GSKCSL", "BIKPM1"]),
            ("SAR210", "วิเคราะห์ยอดขายและกำไรขั้นต้นตามลูกค้า", ["GSKCSL", "BIKCM1"])
        ]
    },
    {
        "id": 20,
        "name": "SERVSRC (Parts & Service / ศูนย์บริการและงานซ่อม)",
        "programs": [
            ("MRM110", "รายการใบสั่งซ่อมศูนย์บริการ (Work Orders)", ["BIKSV1", "BIKCM1"]),
            ("MRM120", "บันทึกเปิดใบสั่งซ่อมและประเมินราคา", ["BIKSV1", "BIKCM1", "BIKPM1"]),
            ("MRM130", "เบิกจ่ายอะไหล่และค่าแรงงานซ่อม", ["BIKSV1", "BIKPM1"])
        ]
    }
]

def main():
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        
    with engine.connect() as conn:
        # Check all tables in iszdta
        res = conn.execute(text("""
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'iszdta'
            ORDER BY table_name;
        """))
        pg_tables = {r[0].upper(): r[0] for r in res.fetchall()}
        
        counts = {}
        for upper_name, exact_name in pg_tables.items():
            try:
                cnt = conn.execute(text(f'SELECT count(*) FROM iszdta."{exact_name}"')).scalar()
                counts[upper_name] = cnt
            except Exception as e:
                counts[upper_name] = -1
                
        print("=" * 115)
        print("รายงานสถานะฐานข้อมูลและตารางข้อมูล (PostgreSQL iszdta) ครบทั้ง 20 ระบบ")
        print("=" * 115)
        
        for m in MODULES:
            print(f"\n===================================================================================================")
            print(f"ระบบที่ {m['id']}: {m['name']}")
            print(f"===================================================================================================")
            
            for prog_code, prog_name, tables in m['programs']:
                table_details = []
                has_any_data = False
                all_empty = True
                
                for t in tables:
                    cnt = counts.get(t.upper(), None)
                    if cnt is not None and cnt > 0:
                        table_details.append(f"{t} ({cnt:,} รายการ)")
                        has_any_data = True
                        all_empty = False
                    elif cnt is not None and cnt == 0:
                        table_details.append(f"{t} (0 แถว - ตารางว่าง)")
                    else:
                        table_details.append(f"{t} (ไม่มีตารางใน DB)")
                        
                status_icon = "🟢 มีข้อมูลพร้อมใช้งาน" if has_any_data else "🟡 ตารางว่างใน AS/400 (0 รายการ)"
                print(f"  • [{prog_code}] {prog_name}")
                print(f"    - สถานะ: {status_icon}")
                print(f"    - ตารางที่ใช้: {', '.join(table_details)}")

if __name__ == "__main__":
    main()
