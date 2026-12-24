import { RedFilterState, RedReportColumn, RedReportConfig } from "./types"

const RPR310_EN_HEADERS: Record<string, string> = {
  status_label: "Status",
  branch_code: "Branch",
  seq_in_group: "Sq",
  plate_no_full: "Red Plate",
  province_name: "Province",
  last_use_no: "Last Use No.",
  last_use_date: "Last Use Date",
  engine_no: "Engine No.",
  customer_name: "Customer Name",
  department: "Dept",
  salesman_name: "Salesman",
  clear_adv_no: "Clear Adv. No.",
  reg_white_no: "Reg-No.",
  id_card: "ID Card / Tax ID",
  chassis_no: "Chassis",
  color_code: "Col.",
  co_no: "Cust. Ord. No.",
  co_date: "Cust. Ord. Date",
  address: "Address",
  telephone: "Telephone",
}

export function localizeRpr310Cols(cols: RedReportColumn[], lang: string): RedReportColumn[] {
  if (lang !== "2") return cols
  return cols.map((c) => ({
    ...c,
    header: RPR310_EN_HEADERS[c.key] || c.header,
  }))
}

// M-12 (Rule #39): Status placed at Column #2 right after '#'
const RPR310_COLS: RedReportColumn[] = [
  { key: "status_label", header: "สถานะ", align: "center", width: "120px", format: "badge" },
  { key: "branch_code", header: "สาขา", align: "center", width: "65px", hideOnRepeat: true },
  { key: "seq_in_group", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "plate_no_full", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "110px" },
  { key: "last_use_no", header: "เลขที่ใช้ล่าสุด", align: "center", width: "95px", format: "mono" },
  { key: "last_use_date", header: "วันที่ใช้ล่าสุด", align: "center", width: "90px", format: "mono" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "department", header: "แผนก", align: "center", width: "60px", format: "mono" },
  { key: "salesman_name", header: "ที่ปรึกษาการขาย", width: "140px" },
  { key: "clear_adv_no", header: "เลขที่คืนทดรอง", align: "center", width: "95px", format: "mono" },
  { key: "reg_white_no", header: "ทะเบียนป้ายขาว", align: "center", width: "95px", format: "mono" },
]

const RPR311_COLS: RedReportColumn[] = [
  { key: "status_label", header: "สถานะ", align: "center", width: "120px", format: "badge" },
  { key: "branch_code", header: "สาขา", align: "center", width: "65px", hideOnRepeat: true },
  { key: "seq_in_group", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "plate_no_full", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "110px" },
  { key: "last_use_no", header: "เลขที่ใช้ล่าสุด", align: "center", width: "95px", format: "mono" },
  { key: "last_use_date", header: "วันที่ใช้ล่าสุด", align: "center", width: "90px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "id_card", header: "เลขบัตร / ผู้เสียภาษี", width: "125px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "color_code", header: "สี", align: "center", width: "55px", format: "mono" },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "95px", format: "mono" },
  { key: "co_date", header: "วันที่สั่งขาย", align: "center", width: "90px", format: "mono" },
  { key: "address", header: "ที่อยู่ลูกค้า", width: "220px" },
  { key: "telephone", header: "เบอร์โทร", width: "105px", format: "mono" },
]

const RPR312_COLS: RedReportColumn[] = [
  { key: "status_label", header: "สถานะ", align: "center", width: "120px", format: "badge" },
  { key: "branch_code", header: "สาขา", align: "center", width: "65px", hideOnRepeat: true },
  { key: "seq_in_group", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "salesman_name", header: "ที่ปรึกษาการขาย", width: "140px" },
  { key: "last_use_date", header: "วันที่ใช้ล่าสุด", align: "center", width: "90px", format: "mono" },
  { key: "last_use_no", header: "เลขที่ใช้ล่าสุด", align: "center", width: "95px", format: "mono" },
  { key: "plate_no_full", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "110px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "clear_adv_no", header: "เลขที่คืนทดรอง", align: "center", width: "95px", format: "mono" },
  { key: "reg_white_no", header: "ทะเบียนป้ายขาว", align: "center", width: "95px", format: "mono" },
]

const RPR313_COLS: RedReportColumn[] = [
  { key: "status_label", header: "สถานะ", align: "center", width: "120px", format: "badge" },
  { key: "branch_code", header: "สาขา", align: "center", width: "65px", hideOnRepeat: true },
  { key: "seq_in_group", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "last_use_date", header: "วันที่ใช้ล่าสุด", align: "center", width: "90px", format: "mono" },
  { key: "last_use_no", header: "เลขที่ใช้ล่าสุด", align: "center", width: "95px", format: "mono" },
  { key: "plate_no_full", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "110px" },
  { key: "department", header: "แผนก", align: "center", width: "60px", format: "mono" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "salesman_name", header: "ที่ปรึกษาการขาย", width: "140px" },
  { key: "clear_adv_no", header: "เลขที่คืนทดรอง", align: "center", width: "95px", format: "mono" },
  { key: "reg_white_no", header: "ทะเบียนป้ายขาว", align: "center", width: "95px", format: "mono" },
]

// M-12 (Rule #39): Status placed at Column #2 right after '#'
const RPR320_COLS: RedReportColumn[] = [
  { key: "plate_status_label", header: "สถานะ", align: "center", width: "110px", format: "badge" },
  { key: "branch_code", header: "สาขา", align: "center", width: "60px", hideOnRepeat: true },
  { key: "plate_no_full", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono", hideOnRepeat: true },
  { key: "province_code", header: "รหัส จว.", align: "center", width: "60px", format: "mono", hideOnRepeat: true },
  { key: "province_name", header: "จังหวัด", width: "100px", hideOnRepeat: true },
  { key: "doc_date", header: "วันที่รับเงิน", align: "center", width: "85px", format: "mono" },
  { key: "doc_no", header: "เลขที่ใบรับเงิน", align: "center", width: "90px", format: "mono" },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono" },
  { key: "co_date", header: "วันที่สั่งขาย", align: "center", width: "85px", format: "mono" },
  { key: "customer_code", header: "รหัสลูกค้า", align: "center", width: "85px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "salesman_name", header: "ที่ปรึกษาการขาย", width: "135px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono" },
  { key: "refund_date", header: "วันที่คืนป้าย", align: "center", width: "85px", format: "mono" },
  { key: "refund_no", header: "เลขที่ใบคืน", align: "center", width: "90px", format: "mono" },
  { key: "days_used", header: "จำนวนวัน", align: "right", width: "70px", format: "number" },
]

const RPR321_COLS: RedReportColumn[] = [
  ...RPR320_COLS.slice(0, 11),
  { key: "address", header: "ที่อยู่ลูกค้า", width: "210px" },
  ...RPR320_COLS.slice(11),
]

const RPR330_COLS: RedReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "60px", hideOnRepeat: true },
  { key: "doc_date", header: "วันที่เบิก", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "doc_no", header: "เลขที่ใบเบิก", align: "center", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "seq_no", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono" },
  { key: "tax_inv_no", header: "ใบกำกับภาษี", align: "center", width: "90px", format: "mono" },
  { key: "tax_inv_date", header: "วันที่ใบกำกับ", align: "center", width: "85px", format: "mono" },
  { key: "product_name", header: "รุ่นรถ", width: "140px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "plate_no", header: "เลขที่ป้ายแดง", align: "center", width: "90px", format: "mono" },
  { key: "province_code", header: "รหัส จว.", align: "center", width: "60px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "100px" },
  { key: "advance_amt", header: "ยอดเบิกทดรอง", align: "right", width: "110px", format: "money" },
  { key: "group_net_total", header: "รวมตามใบเบิก", align: "right", width: "110px", format: "blank_zero_money" },
]

const RPR331_COLS: RedReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "60px", hideOnRepeat: true },
  { key: "doc_code", header: "ประเภทรายการ", align: "center", width: "95px", format: "badge" },
  { key: "doc_no", header: "เลขที่เอกสาร", align: "center", width: "110px", format: "mono" },
  { key: "doc_date", header: "วันที่เอกสาร", align: "center", width: "85px", format: "mono" },
  { key: "units", header: "จำนวนคัน", align: "right", width: "75px", format: "number" },
  { key: "debit_amt", header: "ยอดเบิก (เดบิต)", align: "right", width: "115px", format: "blank_zero_money" },
  { key: "credit_amt", header: "ยอดคืน (เครดิต)", align: "right", width: "115px", format: "blank_zero_money" },
  { key: "bal_units", header: "คงเหลือ (คัน)", align: "right", width: "85px", format: "number" },
  { key: "bal_amt", header: "คงเหลือ (บาท)", align: "right", width: "115px", format: "blank_zero_money" },
  { key: "plate_no", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "100px" },
  { key: "receipt_no", header: "เลขที่ใบรับเงิน", align: "center", width: "95px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
]

const RPR332_COLS: RedReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "60px", hideOnRepeat: true },
  { key: "doc_no", header: "เลขที่เอกสาร", align: "center", width: "110px", format: "mono" },
  { key: "doc_date", header: "วันที่เอกสาร", align: "center", width: "85px", format: "mono" },
  { key: "debit_amt", header: "ยอดเบิก (เดบิต)", align: "right", width: "115px", format: "blank_zero_money" },
  { key: "credit_amt", header: "ยอดคืน (เครดิต)", align: "right", width: "115px", format: "blank_zero_money" },
  { key: "plate_no", header: "เลขที่ป้ายแดง", align: "center", width: "95px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "100px" },
  { key: "receipt_no", header: "เลขที่ใบรับเงิน", align: "center", width: "95px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
]

const RPR340_COLS: RedReportColumn[] = [
  { key: "status_label", header: "สถานะ", align: "center", width: "130px", format: "badge", hideOnRepeat: true },
  { key: "branch_code", header: "สาขา", align: "center", width: "60px" },
  { key: "receipt_no", header: "เลขที่ใบรับเงิน", align: "center", width: "95px", format: "mono" },
  { key: "receipt_date", header: "วันที่รับเงิน", align: "center", width: "85px", format: "mono" },
  { key: "seq_no", header: "ลำดับ", align: "center", width: "55px", format: "number" },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono" },
  { key: "co_date", header: "วันที่สั่งขาย", align: "center", width: "85px", format: "mono" },
  { key: "product_name", header: "รุ่นรถ", width: "140px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "plate_no", header: "เลขที่ป้ายแดง", align: "center", width: "90px", format: "mono" },
  { key: "province_code", header: "รหัส จว.", align: "center", width: "60px", format: "mono" },
  { key: "province_name", header: "จังหวัด", width: "100px" },
  { key: "amount", header: "ยอดเงินมัดจำ", align: "right", width: "110px", format: "money" },
  { key: "group_net_total", header: "รวมตามสถานะ", align: "right", width: "110px", format: "blank_zero_money" },
]

// C-3 & M-10: Include province_code, adv_amt (visible advance amount), and variance_amt
const RPR350_COLS: RedReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "60px", hideOnRepeat: true },
  { key: "receipt_no", header: "เลขที่ใบรับเงิน", align: "center", width: "95px", format: "mono", hideOnRepeat: true },
  { key: "receipt_date", header: "วันที่รับเงิน", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "customer_code", header: "รหัสลูกค้า", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "160px", hideOnRepeat: true },
  { key: "co_no", header: "เลขที่ใบสั่งขาย", align: "center", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "co_date", header: "วันที่สั่งขาย", align: "center", width: "85px", format: "mono", hideOnRepeat: true },
  { key: "product_name", header: "รุ่นรถ", width: "130px", hideOnRepeat: true },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono", hideOnRepeat: true },
  { key: "plate_no", header: "เลขที่ป้ายแดง", align: "center", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "province_code", header: "รหัส จว.", align: "center", width: "60px", format: "mono", hideOnRepeat: true },
  { key: "province_name", header: "จังหวัด", width: "95px", hideOnRepeat: true },
  { key: "move_code", header: "เคลื่อนไหว", align: "center", width: "90px", format: "badge" },
  { key: "move_doc_no", header: "เลขที่เอกสาร", align: "center", width: "105px", format: "mono" },
  { key: "move_date", header: "วันที่เอกสาร", align: "center", width: "85px", format: "mono" },
  { key: "adv_amt", header: "ยอดเบิกทดรอง", align: "right", width: "105px", format: "blank_zero_money" },
  { key: "dr_amt", header: "เดบิต", align: "right", width: "105px", format: "money" },
  { key: "cr_amt", header: "เครดิต", align: "right", width: "105px", format: "money" },
  { key: "balance_amt", header: "คงเหลือ", align: "right", width: "105px", format: "blank_zero_money" },
  { key: "variance_amt", header: "ส่วนต่าง", align: "right", width: "95px", format: "blank_zero_money" },
]

// C-2 & m-3: clear_date hideOnRepeat now scoped per (branch, clear_date) group; add branch_net_total
const RPR370_COLS: RedReportColumn[] = [
  { key: "branch_code", header: "สาขา", align: "center", width: "60px", hideOnRepeat: true, repeatScope: "branch" },
  { key: "clear_date", header: "วันที่ตัดบัญชี", align: "center", width: "90px", format: "mono", hideOnRepeat: true },
  { key: "clear_no", header: "เลขที่ใบเคลียร์เช็ค", align: "center", width: "105px", format: "mono" },
  { key: "adv_no", header: "เลขที่ใบเบิกทดรอง", align: "center", width: "105px", format: "mono" },
  { key: "adv_date", header: "วันที่เบิกทดรอง", align: "center", width: "90px", format: "mono" },
  { key: "customer_code", header: "รหัสลูกค้า", align: "center", width: "85px", format: "mono" },
  { key: "customer_name", header: "ชื่อลูกค้า", width: "165px" },
  { key: "salesman_name", header: "ที่ปรึกษาการขาย", width: "135px" },
  { key: "engine_no", header: "เลขเครื่อง", width: "90px", format: "mono" },
  { key: "chassis_no", header: "เลขตัวถัง", width: "145px", format: "mono" },
  { key: "bank_code", header: "รหัสธนาคาร", align: "center", width: "80px", format: "mono" },
  { key: "cheque_no", header: "เลขที่เช็ค", align: "center", width: "105px", format: "mono" },
  { key: "amount", header: "จำนวนเงิน", align: "right", width: "110px", format: "money" },
  { key: "receipt_no", header: "เลขที่ใบรับเงิน", align: "center", width: "95px", format: "mono" },
  { key: "receipt_date", header: "วันที่รับเงิน", align: "center", width: "85px", format: "mono" },
  { key: "branch_net_total", header: "รวมตามสาขา", align: "right", width: "115px", format: "blank_zero_money" },
]

const RPR371_COLS: RedReportColumn[] = RPR370_COLS.filter((c) => c.key !== "clear_no")

export const RPR310_CONFIG: RedReportConfig = {
  id: "rpr310",
  title: "รายงาน ทะเบียนป้ายแดงคงเหลือ",
  englishTitle: "Listing Red Plate Status",
  endpoint: "/api/v1/red-plates/reports/rpr310",
  excelPrefix: "ทะเบียนป้ายแดงคงเหลือ",
  defaultCompanyCode: "ALL",
  useCompany: true,
  useBranch: true,
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่",
  defaultAsOfToday: true,
  useSortOption: true,
  sortOptionLabel: "เรียงตาม",
  sortOptions: [
    { value: "1", label: "1 — เลขที่ป้ายแดง" },
    { value: "2", label: "2 — ชื่อที่ปรึกษาการขาย" },
    { value: "3", label: "3 — วันที่รับเงินป้ายแดง" },
  ],
  useShowAddress: true,
  showAddressLabel: "แสดงที่อยู่",
  useLang: true,
  useGroupShading: true,
  hideInBranchPrint: ["branch_code"],
  getColumns: (f: RedFilterState) => {
    const base =
      f.showAddress === "Y"
        ? RPR311_COLS
        : f.option === "2"
        ? RPR312_COLS
        : f.option === "3"
        ? RPR313_COLS
        : RPR310_COLS
    return localizeRpr310Cols(base, f.lang)
  },
  getPrintColumns: (f: RedFilterState) => {
    const base = f.showAddress === "Y"
      ? RPR311_COLS.filter((c) => c.key !== "address" && c.key !== "telephone")
      : f.option === "2"
      ? RPR312_COLS
      : f.option === "3"
      ? RPR313_COLS
      : RPR310_COLS
    return localizeRpr310Cols(base, f.lang)
  },
  getSecondaryLineCols: (f: RedFilterState) =>
    f.showAddress === "Y"
      ? localizeRpr310Cols(
          [
            { key: "address", header: "ที่อยู่" },
            { key: "telephone", header: "เบอร์โทร", format: "mono" },
          ],
          f.lang
        )
      : [],
  summaryDefs: [
    { key: "total_records", label: "ทั้งหมด", format: "count", unit: "ป้าย" },
    { key: "on_hand_count", label: "พร้อมใช้งาน", format: "count", unit: "ป้าย" },
    { key: "used_count", label: "กำลังใช้งาน", format: "count", unit: "ป้าย" },
  ],
}

export const RPR320_CONFIG: RedReportConfig = {
  id: "rpr320",
  title: "รายงาน ประวัติการใช้งาน ทะเบียนป้ายแดง",
  endpoint: "/api/v1/red-plates/reports/rpr320",
  excelPrefix: "ประวัติการใช้งานป้ายแดง",
  defaultCompanyCode: "99",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่รับมัดจำ",
  defaultDateRangeCurrentMonth: true,
  usePlateRange: true,
  useShowAddress: true,
  showAddressLabel: "แสดงที่อยู่ลูกค้า",
  useGroupShading: true,
  hideInBranchPrint: ["branch_code"],
  getColumns: (f: RedFilterState) => (f.showAddress === "Y" ? RPR321_COLS : RPR320_COLS),
  getPrintColumns: () => RPR320_COLS,
  getSecondaryLineCols: (f: RedFilterState) =>
    f.showAddress === "Y" ? [{ key: "address", header: "ที่อยู่ลูกค้า" }] : [],
  summaryDefs: [
    { key: "total_plates", label: "รวมทั้งสิ้น", format: "count", unit: "ป้าย" },
    { key: "on_hand_count", label: "คืนป้ายแล้ว", format: "count", unit: "ป้าย" },
    { key: "used_count", label: "กำลังใช้งาน", format: "count", unit: "ป้าย" },
    { key: "error_count", label: "ข้อมูลไม่สมบูรณ์", format: "count", unit: "ป้าย", hideZero: true },
  ],
}

export const RPR330_CONFIG: RedReportConfig = {
  id: "rpr330",
  title: "รายงาน เงินมัดจำป้ายแดงที่ยังไม่คืนเงินทดรองจ่าย",
  endpoint: "/api/v1/red-plates/reports/rpr330",
  excelPrefix: "เงินมัดจำยังไม่คืนเงินทดรอง",
  defaultCompanyCode: "99",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่เอกสาร",
  defaultDateRangeCurrentMonth: true,
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่",
  defaultAsOfToday: true,
  modeLabel: "รูปแบบรายงาน",
  modes: [
    { value: "1", label: "1 — รายการคงค้าง" },
    { value: "2", label: "2 — รายการเคลื่อนไหว (แบบเต็ม)" },
    { value: "3", label: "3 — รายการเคลื่อนไหว (แบบย่อ)" },
    { value: "ALL", label: "ทั้งหมด (1+2+3)" },
  ],
  useGroupShading: true,
  hideInBranchPrint: ["branch_code", "group_net_total"],
  getColumns: (f: RedFilterState) =>
    f.selectMode === "2" ? RPR331_COLS : f.selectMode === "3" ? RPR332_COLS : RPR330_COLS,
  getModeColumns: (mode: string) =>
    mode === "2" ? RPR331_COLS : mode === "3" ? RPR332_COLS : RPR330_COLS,
  getModeSummaryDefs: (mode: string) =>
    mode === "1"
      ? [
          { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
          { key: "total_advance_amt", label: "ยอดเบิกทดรองค้างคืนรวม", format: "money" },
        ]
      : mode === "3"
      ? [
          { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
          { key: "total_adv_units", label: "รวมเบิกทดรอง", format: "count", unit: "คัน" },
          { key: "total_adv_amt", label: "ยอดเบิกทดรองรวม", format: "money" },
        ]
      : [
          { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
          { key: "total_debit", label: "ยอดเบิกสะสม", format: "money" },
          { key: "total_credit", label: "ยอดคืนสะสม", format: "money" },
          { key: "balance_amt", label: "คงเหลือค้างคืน", format: "money" },
          { key: "balance_units", label: "คงเหลือ", format: "count", unit: "คัน" },
        ],
  summaryDefs: [
    { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
    { key: "total_advance_amt", label: "ยอดเบิกทดรองค้างคืนรวม", format: "money" },
  ],
  getSummaryDefs: (f: RedFilterState) =>
    f.selectMode === "2"
      ? [
          { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
          { key: "total_debit", label: "ยอดเบิกสะสม", format: "money" },
          { key: "total_credit", label: "ยอดคืนสะสม", format: "money" },
          { key: "balance_amt", label: "คงเหลือค้างคืน", format: "money" },
          { key: "balance_units", label: "คงเหลือ", format: "count", unit: "คัน" },
        ]
      : f.selectMode === "3"
      ? [
          { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
          { key: "total_adv_units", label: "รวมเบิกทดรอง", format: "count", unit: "คัน" },
          { key: "total_adv_amt", label: "ยอดเบิกทดรองรวม", format: "money" },
        ]
      : [
          { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
          { key: "total_advance_amt", label: "ยอดเบิกทดรองค้างคืนรวม", format: "money" },
        ],
}

export const RPR340_CONFIG: RedReportConfig = {
  id: "rpr340",
  title: "รายงาน สถานะใบรับเงินมัดจำป้ายแดง",
  endpoint: "/api/v1/red-plates/reports/rpr340",
  excelPrefix: "สถานะใบรับเงินมัดจำป้ายแดง",
  defaultCompanyCode: "99",
  useCompany: true,
  useBranch: true,
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่",
  defaultAsOfToday: true,
  useGroupShading: true,
  hideInBranchPrint: ["branch_code", "group_net_total"],
  getColumns: () => RPR340_COLS,
  summaryDefs: [
    { key: "total_records", label: "ทั้งหมด", format: "count", unit: "รายการ" },
    { key: "waiting_advance_count", label: "รอเบิกเงินทดรอง", format: "count", unit: "รายการ" },
    { key: "waiting_advance_amt", label: "ยอดรอเบิก", format: "money" },
    { key: "waiting_clear_count", label: "รอเคลียร์เงินทดรอง", format: "count", unit: "รายการ" },
    { key: "waiting_clear_amt", label: "ยอดรอเคลียร์", format: "money" },
    { key: "total_amt", label: "ยอดเงินมัดจำรวม", format: "money" },
  ],
}

export const RPR350_CONFIG: RedReportConfig = {
  id: "rpr350",
  title: "รายงาน เคลื่อนไหวเงินมัดจำป้ายแดง",
  endpoint: "/api/v1/red-plates/reports/rpr350",
  excelPrefix: "เคลื่อนไหวเงินมัดจำป้ายแดง",
  defaultCompanyCode: "99",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่ใบรับเงิน",
  defaultDateRangeCurrentMonth: true,
  useAsOfDate: true,
  asOfDateLabel: "ณ วันที่",
  defaultAsOfToday: true,
  useGroupShading: true,
  hideInBranchPrint: ["branch_code"],
  getColumns: () => RPR350_COLS,
  summaryDefs: [
    { key: "total_receipts", label: "จำนวนใบรับเงิน", format: "count", unit: "ใบ" },
    { key: "total_dr", label: "ยอดเดบิตรวม", format: "money" },
    { key: "total_adv", label: "ยอดเบิกทดรองรวม", format: "money" },
    { key: "total_cr", label: "ยอดเครดิตรวม", format: "money" },
    { key: "total_balance", label: "ยอดคงเหลือสุทธิ", format: "money" },
    { key: "total_variance", label: "ส่วนต่าง", format: "money" },
  ],
}

export const RPR370_CONFIG: RedReportConfig = {
  id: "rpr370",
  title: "รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร",
  endpoint: "/api/v1/red-plates/reports/rpr370",
  excelPrefix: "เคลื่อนไหวเช็คหักบัญชีธนาคาร",
  defaultCompanyCode: "99",
  useCompany: true,
  useBranch: true,
  useDateRange: true,
  dateRangeLabel: "ช่วงวันที่ตัดบัญชี",
  defaultDateRangeCurrentMonth: true,
  modeLabel: "รูปแบบรายงาน",
  modes: [
    { value: "1", label: "1 — เอกสารการเคลียร์ 991" },
    { value: "2", label: "2 — เอกสารเบิกเงินทดรองจ่าย" },
    { value: "ALL", label: "ทั้งหมด (1+2)" },
  ],
  useGroupShading: true,
  hideInBranchPrint: ["branch_code", "branch_net_total"],
  getColumns: (f: RedFilterState) => (f.selectMode === "2" ? RPR371_COLS : RPR370_COLS),
  getModeColumns: (mode: string) => (mode === "2" ? RPR371_COLS : RPR370_COLS),
  getModeSummaryDefs: () => [
    { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
    { key: "total_amount", label: "ยอดเงินรวมทั้งสิ้น", format: "money" },
  ],
  summaryDefs: [
    { key: "total_records", label: "จำนวนรายการ", format: "count", unit: "รายการ" },
    { key: "total_amount", label: "ยอดเงินรวมทั้งสิ้น", format: "money" },
  ],
}
