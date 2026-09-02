import json
import sys
import re

sys.stdout.reconfigure(encoding='utf-8')

with open(r'c:\opSoft\scratch\system_blueprint_audit.json', 'r', encoding='utf-8') as f:
    audit = json.load(f)

ts_lines = [
    '// ===================================================================',
    '// AS/400 Program Specifications Database for all 18 Systems (271 Items)',
    '// Generated from iszlib_source DSPF/PRTF/RPGLE/CLP Blueprints',
    '// ===================================================================',
    '',
    'export interface ProgramColumn {',
    '  key: string',
    '  label: string',
    '  as400Field?: string',
    '  align?: "left" | "center" | "right"',
    '  width?: string',
    '  format?: "text" | "amount" | "number" | "date" | "badge" | "status"',
    '}',
    '',
    'export interface ProgramFilter {',
    '  key: string',
    '  label: string',
    '  type: "text" | "date" | "select" | "daterange"',
    '  options?: { value: string; label: string }[]',
    '}',
    '',
    'export interface ProgramSpec {',
    '  code: string',
    '  systemNumber: number',
    '  systemName: string',
    '  systemKey: string',
    '  category: string',
    '  title: string',
    '  fullTitle: string',
    '  type: "DSPF" | "PRTF" | "CLP" | "INQUIRY"',
    '  as400Table: string',
    '  sourceMember?: string | null',
    '  description: string',
    '  columns: ProgramColumn[]',
    '  filters?: ProgramFilter[]',
    '  sortOptions?: { value: string; label: string }[]',
    '  functionKeys: { key: string; label: string; action: string; variant?: "default" | "outline" | "destructive" }[]',
    '}',
    '',
    'export const AS400_PROGRAM_SPECS: Record<string, ProgramSpec> = {'
]

seen_keys = set()
lookup_aliases = {}

for sys_num_str, sys_data in audit.items():
    sys_num = int(sys_num_str)
    sys_name = sys_data["name"]
    sys_key = sys_data["key"]
    
    item_counter = 0
    for cat_name, items in sys_data["categories"].items():
        for it in items:
            item_counter += 1
            code = it["code"]
            raw_name = it["raw_name"]
            label = it["label"]
            analysis = it["analysis"]
            
            clean_code = analysis.get("clean_code", re.sub(r'[^a-zA-Z0-9]', '', code).upper())
            if not clean_code:
                clean_code = f"PROG{sys_num}_{item_counter}"
                
            base_code = analysis.get("base_code", clean_code)
            
            prog_type = "DSPF"
            if clean_code.startswith("PUR") or clean_code.startswith("APR") or clean_code.startswith("ARR") or clean_code.startswith("CRR") or clean_code.startswith("RGR") or clean_code.startswith("RPR") or clean_code.startswith("GLR") or clean_code.startswith("FNR") or clean_code.startswith("SAR") or clean_code.startswith("ICR") or clean_code.startswith("SSR") or clean_code.startswith("PAR") or clean_code.startswith("BLR") or clean_code.startswith("BIL"):
                prog_type = "PRTF"
            elif "สอบถาม" in raw_name or clean_code.startswith("APQ") or clean_code.startswith("ARQ") or clean_code.startswith("GLQ") or clean_code.startswith("ICQ") or clean_code.startswith("PAQ") or clean_code.startswith("VTQ"):
                prog_type = "INQUIRY"
            elif clean_code.startswith("APP") or clean_code.startswith("ICP") or clean_code.startswith("GLP") or clean_code.startswith("FNP") or clean_code.startswith("ARP") or "ประมวลผล" in cat_name:
                prog_type = "CLP"

            tbl_list = analysis.get("tables", [])
            primary_tbl = tbl_list[0] if tbl_list else "iszdta.BIKDATA"
            if not primary_tbl.startswith("iszdta."):
                primary_tbl = f"iszdta.{primary_tbl}"
                
            # Column mapping per system
            if sys_num == 2: # Purchasing
                if "130" in clean_code and prog_type == "PRTF":
                    cols = [
                        {"key": "warehouse", "label": "คลังสินค้า", "as400Field": "WHCODE", "format": "text"},
                        {"key": "tax_no", "label": "เลขที่ใบกำกับภาษี", "as400Field": "TAXNO", "format": "text"},
                        {"key": "tax_date", "label": "วันที่ใบกำกับ", "as400Field": "TAXDTE", "format": "date"},
                        {"key": "vendor_code", "label": "รหัสเจ้าหนี้", "as400Field": "VNDNO", "format": "text"},
                        {"key": "vendor_name", "label": "ชื่อเจ้าหนี้", "format": "text"},
                        {"key": "tax_base", "label": "มูลค่าสินค้า", "as400Field": "TAXBAS", "format": "amount", "align": "right"},
                        {"key": "vat", "label": "ภาษี 7%", "as400Field": "VATAMT", "format": "amount", "align": "right"},
                        {"key": "total_amount", "label": "ยอดเงินรวมทั้งสิ้น", "as400Field": "TOTAMT", "format": "amount", "align": "right"},
                    ]
                elif "130" in clean_code:
                    cols = [
                        {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                        {"key": "order_no", "label": "เลขที่ PO", "as400Field": "ORDOM3", "format": "text"},
                        {"key": "rcv_no", "label": "เลขที่ใบรับของ", "as400Field": "RCVNO", "format": "text"},
                        {"key": "vendor_code", "label": "รหัสผู้ขาย", "as400Field": "VNOOM3", "format": "text"},
                        {"key": "vendor_name", "label": "ชื่อผู้จำหน่าย/เจ้าหนี้", "format": "text"},
                        {"key": "item_code", "label": "รหัสสินค้า", "as400Field": "PRDOM3", "format": "text"},
                        {"key": "warehouse", "label": "คลังรับสินค้า", "as400Field": "WHOM3", "format": "text"},
                        {"key": "order_qty", "label": "จำนวนสั่ง", "as400Field": "QTYOM3", "format": "number", "align": "right"},
                        {"key": "rcv_qty", "label": "รับแล้ว", "as400Field": "RCVOM3", "format": "number", "align": "right"},
                        {"key": "bal_qty", "label": "คงค้าง", "as400Field": "BALOM3", "format": "number", "align": "right"},
                    ]
                elif "150" in clean_code:
                    cols = [
                        {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                        {"key": "doc_no", "label": "เลขที่เดบิตโน้ต", "as400Field": "DOCNO", "format": "text"},
                        {"key": "doc_date", "label": "วันที่เอกสาร", "as400Field": "DOCDTE", "format": "date"},
                        {"key": "vendor_code", "label": "รหัสเจ้าหนี้", "as400Field": "VNDNO", "format": "text"},
                        {"key": "vendor_name", "label": "ชื่อเจ้าหนี้", "format": "text"},
                        {"key": "inv_ref", "label": "อ้างถึงใบกำกับ", "as400Field": "INVREF", "format": "text"},
                        {"key": "type", "label": "ประเภท", "as400Field": "DNTYPE", "format": "badge"},
                        {"key": "vat", "label": "ภาษี 7% (VAT)", "as400Field": "VATAMT", "format": "amount", "align": "right"},
                        {"key": "total_amount", "label": "ยอดเงินรวม", "as400Field": "TOTAMT", "format": "amount", "align": "right"},
                    ]
                else:
                    cols = [
                        {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                        {"key": "order_no", "label": "เลขที่ใบสั่งซื้อ", "as400Field": "ORDOM3", "format": "text"},
                        {"key": "order_date", "label": "วันที่สั่งซื้อ", "as400Field": "DTEOM3", "format": "date"},
                        {"key": "vendor_code", "label": "รหัสผู้ขาย", "as400Field": "VNOOM3", "format": "text"},
                        {"key": "vendor_name", "label": "ชื่อผู้จำหน่าย/เจ้าหนี้", "format": "text"},
                        {"key": "item_code", "label": "รหัสสินค้า", "as400Field": "PRDOM3", "format": "text"},
                        {"key": "item_name", "label": "ชื่อสินค้า/วัตถุดิบ", "format": "text"},
                        {"key": "order_qty", "label": "จำนวนสั่ง", "as400Field": "QTYOM3", "format": "number", "align": "right"},
                        {"key": "unit_price", "label": "ราคา/หน่วย", "as400Field": "PRIOM3", "format": "amount", "align": "right"},
                        {"key": "total_amount", "label": "ยอดเงินรวม", "as400Field": "AMTOM3", "format": "amount", "align": "right"},
                    ]
            elif sys_num == 3: # Disbursement
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "doc_no", "label": "เลขที่ใบอนุมัติจ่าย", "as400Field": "DOCAP1", "format": "text"},
                    {"key": "doc_date", "label": "วันที่ขออนุมัติ", "as400Field": "DTEAP1", "format": "date"},
                    {"key": "vendor_code", "label": "รหัสเจ้าหนี้", "as400Field": "VNDAP1", "format": "text"},
                    {"key": "vendor_name", "label": "ชื่อเจ้าหนี้/ผู้รับเงิน", "format": "text"},
                    {"key": "pay_type", "label": "ประเภทจ่าย", "as400Field": "TYPAP1", "format": "badge"},
                    {"key": "bank_code", "label": "ธนาคาร", "as400Field": "BNKAP1", "format": "text"},
                    {"key": "cheque_no", "label": "เลขที่เช็ค", "as400Field": "CHQAP1", "format": "text"},
                    {"key": "total_amount", "label": "ยอดเงินอนุมัติจ่าย", "as400Field": "AMTAP1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 4: # AP
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "vendor_code", "label": "รหัสเจ้าหนี้", "as400Field": "VNDOM1", "format": "text"},
                    {"key": "vendor_name", "label": "ชื่อเจ้าหนี้การค้า", "as400Field": "TNOM1", "format": "text"},
                    {"key": "inv_no", "label": "เลขที่ใบกำกับภาษี", "as400Field": "INVOM1", "format": "text"},
                    {"key": "inv_date", "label": "วันที่ใบกำกับ", "as400Field": "INVDTE", "format": "date"},
                    {"key": "due_date", "label": "วันครบกำหนด", "as400Field": "DUEDTE", "format": "date"},
                    {"key": "inv_amount", "label": "ยอดหนี้ตามใบกำกับ", "as400Field": "INVAMT", "format": "amount", "align": "right"},
                    {"key": "paid_amount", "label": "ชำระแล้ว", "as400Field": "PAYAMT", "format": "amount", "align": "right"},
                    {"key": "balance_amount", "label": "ยอดหนี้คงค้าง", "as400Field": "BALOM1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 6: # Inventory
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "doc_no", "label": "เลขที่เอกสาร", "as400Field": "DOCIC1", "format": "text"},
                    {"key": "doc_date", "label": "วันที่ทำรายการ", "as400Field": "DTEIC1", "format": "date"},
                    {"key": "warehouse", "label": "คลังสินค้า", "as400Field": "WHIC1", "format": "text"},
                    {"key": "item_code", "label": "รหัสสินค้า/อะไหล่", "as400Field": "ITMIC1", "format": "text"},
                    {"key": "item_name", "label": "ชื่อสินค้า", "format": "text"},
                    {"key": "unit", "label": "หน่วยนับ", "as400Field": "UNTIC1", "format": "text"},
                    {"key": "qty", "label": "จำนวน", "as400Field": "QTYIC1", "format": "number", "align": "right"},
                    {"key": "unit_cost", "label": "ต้นทุน/หน่วย", "as400Field": "CSTIC1", "format": "amount", "align": "right"},
                    {"key": "total_cost", "label": "มูลค่ารวม", "as400Field": "TOTIC1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 7: # Car Sales
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "order_no", "label": "เลขที่ใบขอซื้อรถ", "as400Field": "ORDCR1", "format": "text"},
                    {"key": "order_date", "label": "วันที่จอง/ขอซื้อ", "as400Field": "DTECR1", "format": "date"},
                    {"key": "cust_code", "label": "รหัสลูกค้า", "as400Field": "CUSCR1", "format": "text"},
                    {"key": "cust_name", "label": "ชื่อลูกค้า", "format": "text"},
                    {"key": "frame_no", "label": "เลขคัสซี/Frame No.", "as400Field": "SERCR1", "format": "text"},
                    {"key": "model_code", "label": "รุ่นรถยนต์", "as400Field": "MODCR1", "format": "text"},
                    {"key": "color", "label": "สีรถยนต์", "as400Field": "CLRCR1", "format": "text"},
                    {"key": "deposit_amount", "label": "เงินมัดจำ", "as400Field": "DEPCR1", "format": "amount", "align": "right"},
                    {"key": "car_price", "label": "ราคารถยนต์", "as400Field": "PRICR1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 8: # General Sales
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "order_no", "label": "เลขที่ใบคำสั่งซื้อ", "as400Field": "ORDAR1", "format": "text"},
                    {"key": "order_date", "label": "วันที่สั่งซื้อ", "as400Field": "DTEAR1", "format": "date"},
                    {"key": "cust_code", "label": "รหัสลูกค้า", "as400Field": "CUSAR1", "format": "text"},
                    {"key": "cust_name", "label": "ชื่อลูกค้า", "format": "text"},
                    {"key": "item_code", "label": "รหัสสินค้า", "as400Field": "ITMAR1", "format": "text"},
                    {"key": "item_name", "label": "ชื่อสินค้า", "format": "text"},
                    {"key": "qty", "label": "จำนวนสั่ง", "as400Field": "QTYAR1", "format": "number", "align": "right"},
                    {"key": "unit_price", "label": "ราคาขาย", "as400Field": "PRIAR1", "format": "amount", "align": "right"},
                    {"key": "total_amount", "label": "ยอดเงินรวม", "as400Field": "AMTAR1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 9: # Receipts
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "receipt_no", "label": "เลขที่ใบเสร็จ/ใบวางบิล", "as400Field": "DOCRC1", "format": "text"},
                    {"key": "receipt_date", "label": "วันที่ออกเอกสาร", "as400Field": "DTERC1", "format": "date"},
                    {"key": "cust_code", "label": "รหัสลูกค้า", "as400Field": "CUSRC1", "format": "text"},
                    {"key": "cust_name", "label": "ชื่อลูกค้า", "format": "text"},
                    {"key": "inv_ref", "label": "อ้างถึงใบกำกับภาษี", "as400Field": "INVRC1", "format": "text"},
                    {"key": "pay_type", "label": "ประเภทรับเงิน", "as400Field": "TYPRC1", "format": "badge"},
                    {"key": "cheque_no", "label": "เลขที่เช็ค", "as400Field": "CHQRC1", "format": "text"},
                    {"key": "received_amount", "label": "ยอดเงินรับชำระ", "as400Field": "AMTRC1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 10: # Registration
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "doc_no", "label": "เลขที่บันทึกทะเบียน", "as400Field": "DOCRG1", "format": "text"},
                    {"key": "doc_date", "label": "วันที่บันทึก", "as400Field": "DTERG1", "format": "date"},
                    {"key": "cust_name", "label": "ชื่อผู้ถือกรรมสิทธิ์", "format": "text"},
                    {"key": "frame_no", "label": "เลขคัสซี/Frame No.", "as400Field": "SERRG1", "format": "text"},
                    {"key": "plate_no", "label": "เลขทะเบียนรถ", "as400Field": "PLTRG1", "format": "text"},
                    {"key": "province", "label": "จังหวัด", "as400Field": "PRVRG1", "format": "text"},
                    {"key": "fee_advance", "label": "เงินรับแทนล่วงหน้า", "as400Field": "ADVAMT", "format": "amount", "align": "right"},
                    {"key": "fee_actual", "label": "ค่าธรรมเนียมจริง", "as400Field": "ACTAMT", "format": "amount", "align": "right"},
                    {"key": "balance", "label": "ส่วนต่างเงินคืน/เก็บเพิ่ม", "as400Field": "BALAMT", "format": "amount", "align": "right"},
                ]
            elif sys_num == 11: # Red Plates
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "plate_no", "label": "หมายเลขป้ายแดง", "as400Field": "PLTRP1", "format": "text"},
                    {"key": "borrow_date", "label": "วันที่เบิก/ยืม", "as400Field": "DTERP1", "format": "date"},
                    {"key": "salesman", "label": "พนักงานผู้เบิก", "as400Field": "SLSRP1", "format": "text"},
                    {"key": "cust_name", "label": "ชื่อลูกค้าผู้ใช้รถ", "format": "text"},
                    {"key": "frame_no", "label": "เลขคัสซีรถยนต์", "as400Field": "SERRP1", "format": "text"},
                    {"key": "model", "label": "รุ่นรถยนต์", "as400Field": "MODRP1", "format": "text"},
                    {"key": "deposit", "label": "เงินมัดจำป้ายแดง", "as400Field": "DEPRP1", "format": "amount", "align": "right"},
                    {"key": "return_due", "label": "กำหนดส่งคืน", "as400Field": "DUERP1", "format": "date"},
                ]
            elif sys_num == 12: # AR
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "cust_code", "label": "รหัสลูกหนี้", "as400Field": "CUSAR1", "format": "text"},
                    {"key": "cust_name", "label": "ชื่อลูกหนี้การค้า", "as400Field": "TNMAR1", "format": "text"},
                    {"key": "inv_no", "label": "เลขที่ใบกำกับภาษี", "as400Field": "INVAR1", "format": "text"},
                    {"key": "inv_date", "label": "วันที่ใบกำกับ", "as400Field": "DTEAR1", "format": "date"},
                    {"key": "due_date", "label": "วันครบกำหนด", "as400Field": "DUEAR1", "format": "date"},
                    {"key": "inv_amount", "label": "ยอดหนี้ตามใบกำกับ", "as400Field": "AMTAR1", "format": "amount", "align": "right"},
                    {"key": "paid_amount", "label": "ชำระแล้ว", "as400Field": "PAYAR1", "format": "amount", "align": "right"},
                    {"key": "balance_amount", "label": "ยอดหนี้คงค้าง", "as400Field": "BALAR1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 14: # GL
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "jv_no", "label": "เลขที่ใบสำคัญ (JV/PV/RV)", "as400Field": "DOCGL1", "format": "text"},
                    {"key": "jv_date", "label": "วันที่บันทึกบัญชี", "as400Field": "DTEGL1", "format": "date"},
                    {"key": "acc_code", "label": "รหัสบัญชี", "as400Field": "ACCGL1", "format": "text"},
                    {"key": "acc_name", "label": "ชื่อบัญชีแยกประเภท", "format": "text"},
                    {"key": "dept_code", "label": "แผนก", "as400Field": "DPTGL1", "format": "text"},
                    {"key": "description", "label": "คำอธิบายรายการ", "as400Field": "DESGL1", "format": "text"},
                    {"key": "debit_amount", "label": "เดบิต (Debit)", "as400Field": "DR_GL1", "format": "amount", "align": "right"},
                    {"key": "credit_amount", "label": "เครดิต (Credit)", "as400Field": "CR_GL1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 15: # Finance
                cols = [
                    {"key": "line_no", "label": "ลำดับบรรทัด", "as400Field": "LINFN1", "format": "text", "width": "w-20"},
                    {"key": "title", "label": "รายการในงบการเงิน", "as400Field": "TITFN1", "format": "text"},
                    {"key": "acc_range", "label": "ช่วงรหัสบัญชีที่ผูก", "as400Field": "RNGFN1", "format": "text"},
                    {"key": "formula", "label": "สูตรการคำนวณ", "as400Field": "FORFN1", "format": "badge"},
                    {"key": "curr_month", "label": "เดือนปัจจุบัน", "as400Field": "AMT01", "format": "amount", "align": "right"},
                    {"key": "last_month", "label": "เดือนก่อนหน้า", "as400Field": "AMT02", "format": "amount", "align": "right"},
                    {"key": "variance", "label": "ผลต่าง (Variance)", "as400Field": "DIFF", "format": "amount", "align": "right"},
                    {"key": "variance_pct", "label": "% ผลต่าง", "as400Field": "PCT", "format": "badge", "align": "right"},
                ]
            elif sys_num == 16: # Assets
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "asset_code", "label": "รหัสทรัพย์สิน", "as400Field": "ASTAS1", "format": "text"},
                    {"key": "asset_name", "label": "ชื่อทรัพย์สิน/อุปกรณ์", "as400Field": "DESAS1", "format": "text"},
                    {"key": "acq_date", "label": "วันที่ได้มา", "as400Field": "DTEAS1", "format": "date"},
                    {"key": "branch", "label": "สาขา/ที่ตั้ง", "as400Field": "BRNAS1", "format": "text"},
                    {"key": "cost", "label": "ราคาทุนทรัพย์สิน", "as400Field": "CSTAS1", "format": "amount", "align": "right"},
                    {"key": "accum_deprec", "label": "ค่าเสื่อมราคาสะสม", "as400Field": "ACMAS1", "format": "amount", "align": "right"},
                    {"key": "net_book_value", "label": "มูลค่าสุทธิทางบัญชี", "as400Field": "NBVAS1", "format": "amount", "align": "right"},
                ]
            elif sys_num == 17: # Tax
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "tax_no", "label": "เลขที่ใบกำกับภาษี", "as400Field": "TAXNO", "format": "text"},
                    {"key": "tax_date", "label": "วันที่ใบกำกับ", "as400Field": "TAXDTE", "format": "date"},
                    {"key": "partner_code", "label": "รหัสผู้ค้า/ลูกค้า", "as400Field": "PTNNO", "format": "text"},
                    {"key": "partner_name", "label": "ชื่อสถานประกอบการ", "format": "text"},
                    {"key": "tax_id", "label": "เลขประจำตัวผู้เสียภาษี", "as400Field": "TAXID", "format": "text"},
                    {"key": "tax_base", "label": "มูลค่าฐานภาษี", "as400Field": "TAXBAS", "format": "amount", "align": "right"},
                    {"key": "vat_amount", "label": "ภาษีมูลค่าเพิ่ม 7%", "as400Field": "VATAMT", "format": "amount", "align": "right"},
                    {"key": "total_amount", "label": "ยอดเงินรวมทั้งสิ้น", "as400Field": "TOTAMT", "format": "amount", "align": "right"},
                ]
            elif sys_num == 18: # Security
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "user_id", "label": "รหัสผู้ใช้งาน", "as400Field": "USRAUT", "format": "text"},
                    {"key": "user_name", "label": "ชื่อ-นามสกุล ผู้ใช้งาน", "as400Field": "NAMAUT", "format": "text"},
                    {"key": "dept", "label": "แผนก/ฝ่าย", "as400Field": "DPTAUT", "format": "text"},
                    {"key": "role", "label": "กลุ่มสิทธิ์ (Role/Level)", "as400Field": "LVLAUT", "format": "badge"},
                    {"key": "approval_limit", "label": "วงเงินอนุมัติสูงสุด", "as400Field": "LIMAUT", "format": "amount", "align": "right"},
                    {"key": "last_login", "label": "เข้าสู่ระบบล่าสุด", "as400Field": "LOGAUT", "format": "date"},
                ]
            else: # Default
                cols = [
                    {"key": "status", "label": "สถานะ", "format": "status", "align": "center", "width": "w-16"},
                    {"key": "code", "label": "รหัสเอกสาร/รายการ", "as400Field": "DOCID", "format": "text"},
                    {"key": "date", "label": "วันที่ทำรายการ", "as400Field": "DOCDTE", "format": "date"},
                    {"key": "name", "label": "รายละเอียด", "format": "text"},
                    {"key": "qty", "label": "จำนวน", "as400Field": "QTY", "format": "number", "align": "right"},
                    {"key": "amount", "label": "ยอดเงิน", "as400Field": "AMT", "format": "amount", "align": "right"},
                ]

            spec_obj = {
                "code": clean_code,
                "systemNumber": sys_num,
                "systemName": sys_name,
                "systemKey": sys_key,
                "category": cat_name,
                "title": label,
                "fullTitle": raw_name,
                "type": prog_type,
                "as400Table": primary_tbl,
                "sourceMember": analysis.get("files", {}).get("DSPF") or analysis.get("files", {}).get("RPG") or analysis.get("files", {}).get("PRTF") or None,
                "description": f"โปรแกรม {label} ตาม Blueprint AS/400 ({clean_code})",
                "columns": cols,
                "functionKeys": [
                    {"key": "F1", "label": "เพิ่มรายการ (F1)" if prog_type != "PRTF" else "พิมพ์รายงาน (F1)", "action": "ADD" if prog_type != "PRTF" else "PRINT"},
                    {"key": "F5", "label": "แก้ไข/รีเฟรช (F5)", "action": "EDIT"},
                    {"key": "F3", "label": "ออก (F3)", "action": "EXIT", "variant": "outline"},
                    {"key": "F12", "label": "ยกเลิก (F12)", "action": "CANCEL", "variant": "outline"},
                ]
            }

            key_slug = clean_code.lower()
            if key_slug in seen_keys:
                key_slug = f"sys{sys_num}_{key_slug}"
                if key_slug in seen_keys:
                    key_slug = f"{key_slug}_{item_counter}"
            seen_keys.add(key_slug)

            ts_lines.append(f'  "{key_slug}": {json.dumps(spec_obj, ensure_ascii=False, indent=4)},')

ts_lines.append('};')
ts_lines.append('')
ts_lines.append('export function getProgramSpec(slugOrCode: string): ProgramSpec | null {')
ts_lines.append('  const clean = slugOrCode.toLowerCase().replace(/[^a-z0-9]/g, "");')
ts_lines.append('  if (AS400_PROGRAM_SPECS[clean]) return AS400_PROGRAM_SPECS[clean];')
ts_lines.append('  for (const [k, spec] of Object.entries(AS400_PROGRAM_SPECS)) {')
ts_lines.append('    if (k.endsWith(clean) || spec.code.toLowerCase() === clean) return spec;')
ts_lines.append('  }')
ts_lines.append('  return null;')
ts_lines.append('}')
ts_lines.append('')

with open(r'c:\opSoft\frontend\lib\as400-programs.ts', 'w', encoding='utf-8') as f:
    f.write('\n'.join(ts_lines))

print("Created c:\\opSoft\\frontend\\lib\\as400-programs.ts with unique keys successfully!")
