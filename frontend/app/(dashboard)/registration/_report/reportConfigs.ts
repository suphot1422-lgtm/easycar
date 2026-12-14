import { RegReportColumn, RegReportConfig } from "./types"

const RGR110_COLS: RegReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "70px", hideOnRepeat: true },
  { key: "code_no", header: "รหัส", align: "center", width: "70px", format: "mono" },
  { key: "product_code", header: "รหัสสินค้า", width: "130px", format: "mono" },
  { key: "thai_name", header: "ชื่อรุ่นรถ / รายละเอียด" },
  { key: "reg_amt", header: "ค่าจดทะเบียน", align: "right", width: "120px", format: "money" },
  { key: "other_amt", header: "ค่าใช้จ่ายอื่น", align: "right", width: "120px", format: "money" },
]

const RGR310_COLS: RegReportColumn[] = [
  { key: "doc_date", header: "วันที่เบิก", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "doc_no", header: "เลขที่ใบเบิก", align: "center", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "seq_no", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono" },
  { key: "tax_inv_no", header: "ใบกำกับภาษี", align: "center", width: "90px", format: "mono" },
  { key: "tax_inv_date", header: "วันที่ใบกำกับ", align: "center", width: "85px", format: "mono" },
  { key: "product_name", header: "รุ่นรถ", width: "140px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "150px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "170px" },
  { key: "reg_type_label", header: "ประเภท", align: "center", width: "90px", format: "badge" },
  { key: "reg_amt", header: "ค่าจดทะเบียน", align: "right", width: "105px", format: "money" },
  { key: "other_amt", header: "อื่นๆ", align: "right", width: "90px", format: "money" },
  { key: "advance_amt", header: "รวมเบิกทดรอง", align: "right", width: "110px", format: "money" },
  { key: "co_amt", header: "ยอดใบสั่งขาย", align: "right", width: "105px", format: "money" },
]

const RGR311_COLS: RegReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "70px", hideOnRepeat: true },
  { key: "doc_code", header: "ประเภทรายการ", align: "center", width: "100px", format: "badge" },
  { key: "doc_no", header: "เลขที่เอกสาร", align: "center", width: "120px", format: "mono" },
  { key: "doc_date", header: "วันที่เอกสาร", align: "center", width: "95px", format: "mono" },
  { key: "units", header: "จำนวนคัน", align: "right", width: "85px", format: "number" },
  { key: "debit_amt", header: "ยอดเบิก (เดบิต)", align: "right", width: "125px", format: "money" },
  { key: "credit_amt", header: "ยอดเคลียร์ (เครดิต)", align: "right", width: "125px", format: "money" },
  { key: "bal_units", header: "คงเหลือ (คัน)", align: "right", width: "95px", format: "number" },
  { key: "bal_amt", header: "คงเหลือ (บาท)", align: "right", width: "125px", format: "blank_zero_money" },
  { key: "reg_type_label", header: "ประเภทค่าทะเบียน", align: "center", width: "115px", format: "badge" },
]

const RGR320_COLS: RegReportColumn[] = [
  { key: "status_label", header: "สถานะ", align: "center", width: "125px", format: "badge" },
  { key: "branch_code", header: "สาขา", align: "center", width: "60px" },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono" },
  { key: "co_date", header: "วันที่ใบสั่งขาย", align: "center", width: "85px", format: "mono" },
  { key: "seq_no", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "tax_inv_no", header: "ใบกำกับภาษี", align: "center", width: "85px", format: "mono" },
  { key: "tax_inv_date", header: "วันที่ใบกำกับ", align: "center", width: "85px", format: "mono" },
  { key: "product_name", header: "รุ่นรถ", width: "145px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "150px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "170px" },
  { key: "reg_type_label", header: "ประเภท", align: "center", width: "90px", format: "badge" },
  { key: "reg_amt", header: "ค่าจดทะเบียน", align: "right", width: "100px", format: "money" },
  { key: "other_amt", header: "อื่นๆ", align: "right", width: "90px", format: "money" },
  { key: "total_amt", header: "รวมเบิก", align: "right", width: "100px", format: "money" },
  { key: "co_amt", header: "ยอดใบสั่งขาย", align: "right", width: "105px", format: "money" },
]

const RGR330_COLS: RegReportColumn[] = [
  { key: "customer_code", header: "รหัสลูกค้า", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px", hideOnRepeat: true },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "co_date", header: "วันที่สั่งขาย", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "product_name", header: "รุ่นรถ", width: "130px", hideOnRepeat: true },
  { key: "chassis_no", header: "เลขตัวถัง", width: "150px", format: "mono", hideOnRepeat: true },
  { key: "plate_no", header: "ทะเบียนรถ", align: "center", width: "95px", hideOnRepeat: true },
  { key: "reg_type_label", header: "ประเภท", align: "center", width: "85px", format: "badge", hideOnRepeat: true },
  { key: "move_code", header: "เคลื่อนไหว", align: "center", width: "80px", format: "badge" },
  { key: "move_doc_no", header: "เลขที่เอกสาร", align: "center", width: "105px", format: "mono" },
  { key: "move_date", header: "วันที่เอกสาร", align: "center", width: "85px", format: "mono" },
  { key: "dr_amt", header: "เดบิต", align: "right", width: "100px", format: "money" },
  { key: "cr_amt", header: "เครดิต", align: "right", width: "100px", format: "money" },
  { key: "balance_amt", header: "คงเหลือ", align: "right", width: "105px", format: "blank_zero_money" },
]

const RGR340_COLS: RegReportColumn[] = [
  { key: "province_code", header: "รหัส จว.", align: "center", width: "65px", hideOnRepeat: true },
  { key: "province_name", header: "จังหวัด", width: "105px", hideOnRepeat: true },
  { key: "plate_no", header: "ทะเบียนรถ", align: "center", width: "95px" },
  { key: "receipt_no", header: "เลขที่ใบเคลียร์", align: "center", width: "90px", format: "mono" },
  { key: "receipt_date", header: "วันที่เอกสาร", align: "center", width: "85px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "150px", format: "mono" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "product_name", header: "รุ่นรถ", width: "135px" },
  { key: "tax_inv_no", header: "ใบกำกับภาษี", align: "center", width: "85px", format: "mono" },
  { key: "customer_code", header: "รหัสลูกค้า", align: "center", width: "85px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "telephone", header: "เบอร์โทร", width: "100px", format: "mono" },
  { key: "receipt_amt", header: "ค่าจดทะเบียน", align: "right", width: "105px", format: "money" },
  { key: "other_amt", header: "อื่นๆ", align: "right", width: "90px", format: "money" },
  { key: "total_amt", header: "รวมเงิน", align: "right", width: "105px", format: "money" },
]

const RGR342_COLS: RegReportColumn[] = [
  ...RGR340_COLS.slice(0, 3),
  { key: "reg_date_actual", header: "วันที่ใบเสร็จ", align: "center", width: "85px", format: "mono" },
  ...RGR340_COLS.slice(3, 12),
  { key: "salesman_name", header: "พนักงานขาย", width: "135px" },
  { key: "address", header: "ที่อยู่ลูกค้า", width: "200px" },
  ...RGR340_COLS.slice(12),
]

const RGR341_COLS: RegReportColumn[] = [
  { key: "chassis_no", header: "เลขตัวถัง", width: "150px", format: "mono" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "province_code", header: "รหัส จว.", align: "center", width: "65px" },
  { key: "province_name", header: "จังหวัด", width: "105px" },
  { key: "plate_no", header: "ทะเบียนรถ", align: "center", width: "95px" },
  { key: "receipt_no", header: "เลขที่ใบเคลียร์", align: "center", width: "90px", format: "mono" },
  { key: "receipt_date", header: "วันที่เอกสาร", align: "center", width: "85px", format: "mono" },
  { key: "product_name", header: "รุ่นรถ", width: "135px" },
  { key: "tax_inv_no", header: "ใบกำกับภาษี", align: "center", width: "85px", format: "mono" },
  { key: "tax_inv_date", header: "วันที่ใบกำกับ", align: "center", width: "85px", format: "mono" },
  { key: "customer_code", header: "รหัสลูกค้า", align: "center", width: "85px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "receipt_amt", header: "ค่าจดทะเบียน", align: "right", width: "105px", format: "money" },
  { key: "other_amt", header: "อื่นๆ", align: "right", width: "90px", format: "money" },
  { key: "total_amt", header: "รวมเงิน", align: "right", width: "105px", format: "money" },
]

export const RGR110_CONFIG: RegReportConfig = {
  id: "rgr110",
  title: "รายงาน รหัสเริ่มต้นของระบบทะเบียน",
  endpoint: "/api/v1/registration/reports/rgr110",
  excelPrefix: "รายงานรหัสเริ่มต้นทะเบียน",
  useCompany: false,
  useBranch: true,
  useGroupShading: true,
  getColumns: () => RGR110_COLS,
  summaryDefs: [
    { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
    { key: "total_reg_amt", label: "ค่าจดทะเบียนรวม", format: "money" },
    { key: "total_other_amt", label: "ค่าใช้จ่ายอื่นรวม", format: "money" },
  ],
}

export const RGR310_CONFIG: RegReportConfig = {
  id: "rgr310",
  title: "รายงาน ค่าทะเบียนที่ยังไม่คืนเงินทดรองจ่าย",
  endpoint: "/api/v1/registration/reports/rgr310",
  excelPrefix: "ค่าทะเบียนยังไม่คืนเงินทดรอง",
  defaultCompanyCode: "ALL",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่เอกสาร",
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่ตัดยอด",
  useRegType: true,
  modeLabel: "รูปแบบรายงาน",
  modes: [
    { value: "1", label: "ยอดค้างคืนเงินทดรอง" },
    { value: "2", label: "ความเคลื่อนไหวเบิก-เคลียร์" },
  ],
  useGroupShading: true,
  getColumns: (mode) => (mode === "2" ? RGR311_COLS : RGR310_COLS),
  summaryDefs: [
    { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
    { key: "total_advance_amt", label: "ยอดเบิกทดรองรวม", format: "money" },
    { key: "total_debit", label: "ยอดเบิกสะสม", format: "money" },
    { key: "total_credit", label: "ยอดเคลียร์สะสม", format: "money" },
    { key: "total_balance", label: "คงเหลือค้างคืน", format: "money" },
  ],
}

export const RGR320_CONFIG: RegReportConfig = {
  id: "rgr320",
  title: "รายงาน สถานะค่าจดทะเบียน",
  endpoint: "/api/v1/registration/reports/rgr320",
  excelPrefix: "สถานะค่าจดทะเบียน",
  defaultCompanyCode: "ALL",
  useCompany: true,
  useBranch: true,
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่",
  defaultAsOfToday: true,
  useRegType: true,
  useGroupShading: true,
  getColumns: () => RGR320_COLS,
  summaryDefs: [
    { key: "total_records", label: "ทั้งหมด", format: "count", unit: "รายการ" },
    { key: "waiting_advance_count", label: "รอเบิกเงินทดรอง", format: "count", unit: "รายการ" },
    { key: "waiting_clear_count", label: "รอเคลียร์เงินทดรอง", format: "count", unit: "รายการ" },
    { key: "total_amt", label: "ยอดรวมเบิก", format: "money" },
    { key: "total_co_amt", label: "ยอดรวมใบสั่งขาย", format: "money" },
  ],
}

export const RGR330_CONFIG: RegReportConfig = {
  id: "rgr330",
  title: "รายงาน เคลื่อนไหวจดทะเบียน",
  endpoint: "/api/v1/registration/reports/rgr330",
  excelPrefix: "เคลื่อนไหวจดทะเบียน",
  defaultCompanyCode: "ALL",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่ใบสั่งขาย",
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่เคลื่อนไหว",
  useRegType: true,
  useGroupShading: true,
  getColumns: () => RGR330_COLS,
  summaryDefs: [
    { key: "total_orders", label: "จำนวนใบสั่งขาย", format: "count", unit: "ใบ" },
    { key: "total_dr", label: "ยอดเดบิตรวม", format: "money" },
    { key: "total_cr", label: "ยอดเครดิตรวม", format: "money" },
    { key: "total_balance", label: "ยอดคงเหลือสุทธิ", format: "money" },
  ],
}

export const RGR340_CONFIG: RegReportConfig = {
  id: "rgr340",
  title: "รายงาน การจดทะเบียน ประจำเดือน",
  endpoint: "/api/v1/registration/reports/rgr340",
  excelPrefix: "รายงานการจดทะเบียน",
  defaultCompanyCode: "ALL",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่",
  modeLabel: "รูปแบบการจัดเรียง",
  modes: [
    { value: "1", label: "แยกตามจังหวัด" },
    { value: "2", label: "แยกตามจังหวัด พร้อมที่อยู่และพนักงานขาย" },
    { value: "3", label: "เรียงตามเลขตัวถัง" },
  ],
  useGroupShading: true,
  getColumns: (mode) => (mode === "2" ? RGR342_COLS : mode === "3" ? RGR341_COLS : RGR340_COLS),
  summaryDefs: [
    { key: "total_records", label: "จำนวนคัน", format: "count", unit: "คัน" },
    { key: "total_receipt_amt", label: "ค่าจดทะเบียนรวม", format: "money" },
    { key: "total_other_amt", label: "ค่าใช้จ่ายอื่นรวม", format: "money" },
    { key: "total_amt", label: "รวมเงินทั้งสิ้น", format: "money" },
  ],
}
