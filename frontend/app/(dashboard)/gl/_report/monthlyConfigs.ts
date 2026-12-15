import { GlReportColumn, GlReportConfig } from "./types"

const TB_METRIC_COLS: GlReportColumn[] = [
  { key: "cur_debit", header: "เดบิต", groupHeader: "ประจำงวด", align: "right", format: "blank_zero_money", width: "98px" },
  { key: "cur_credit", header: "เครดิต", groupHeader: "ประจำงวด", align: "right", format: "blank_zero_money", width: "98px" },
  { key: "cur_budget", header: "งบประมาณ", groupHeader: "ประจำงวด", align: "right", format: "blank_zero_money", width: "92px" },
  { key: "cur_var_pct", header: "ผลต่าง %", groupHeader: "ประจำงวด", align: "right", format: "percent", width: "74px" },
  { key: "ytd_debit", header: "เดบิตสะสม", groupHeader: "สะสมตั้งแต่ต้นปี", align: "right", format: "blank_zero_money", width: "102px" },
  { key: "ytd_credit", header: "เครดิตสะสม", groupHeader: "สะสมตั้งแต่ต้นปี", align: "right", format: "blank_zero_money", width: "102px" },
  { key: "ytd_budget", header: "งบประมาณสะสม", groupHeader: "สะสมตั้งแต่ต้นปี", align: "right", format: "blank_zero_money", width: "96px" },
  { key: "ytd_var_pct", header: "ผลต่าง %", groupHeader: "สะสมตั้งแต่ต้นปี", align: "right", format: "percent", width: "74px" },
]

const TB_SUMMARY_FIELDS = [
  { key: "total_cur_debit", label: "เดบิตประจำงวด", format: "money" as const, tone: "emerald" as const },
  { key: "total_cur_credit", label: "เครดิตประจำงวด", format: "money" as const, tone: "rose" as const },
  { key: "total_ytd_debit", label: "เดบิตสะสม", format: "money" as const, tone: "emerald" as const },
  { key: "total_ytd_credit", label: "เครดิตสะสม", format: "money" as const, tone: "rose" as const },
]

export const MONTHLY_REPORT_CONFIGS: Record<string, GlReportConfig> = {
  glr310: {
    key: "glr310",
    title: "รายงานบัญชีแยกประเภทประจำเดือน",
    subtitle: "รายการเคลื่อนไหวบัญชีแยกประเภทประจำเดือนพร้อมยอดยกมาและยอดคงเหลือสะสม",
    endpoint: "/reports/glr310",
    excelName: "รายงานบัญชีแยกประเภทประจำเดือน",
    printOrientation: "landscape",
    drillDown: "voucher",
    useCompany: true,
    useBranch: true,
    usePrefix: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "1",
    useDateRange: true,
    useAccount: true,
    optionLabel: "รูปแบบการจัดเรียง",
    options: [
      { value: "1", label: "เรียงตามรหัสบัญชีและหน่วยงาน" },
      { value: "2", label: "เรียงตามรหัสบัญชี" },
    ],
    defaultOption: "1",
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "98px", hideOnRepeat: true },
      { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "160px", hideOnRepeat: true },
      { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "84px" },
      { key: "doc_date_formatted", header: "วันที่", align: "center", format: "date", width: "82px" },
      { key: "doc_code", header: "รหัส", align: "center", format: "badge", width: "60px" },
      { key: "doc_no_formatted", altKeys: ["doc_no"], header: "เลขที่เอกสาร", align: "center", format: "mono", width: "88px" },
      { key: "narration", header: "คำอธิบายรายการ", align: "left", width: "210px" },
      { key: "cheque_no", header: "เลขที่เช็ค", align: "center", format: "mono", width: "84px" },
      { key: "debit", header: "เดบิต", align: "right", format: "blank_zero_money", width: "102px" },
      { key: "credit", header: "เครดิต", align: "right", format: "blank_zero_money", width: "102px" },
      { key: "running_balance", header: "ยอดคงเหลือ", align: "right", format: "money", width: "110px" },
    ],
    summaryFields: [
      { key: "account_count", label: "จำนวนบัญชี", format: "count", unit: "บัญชี" },
      { key: "total_debit", label: "รวมเดบิต", format: "money", unit: "บาท", tone: "emerald" },
      { key: "total_credit", label: "รวมเครดิต", format: "money", unit: "บาท", tone: "rose" },
      { key: "total_ending", label: "ยอดคงเหลือรวม", format: "money", unit: "บาท" },
    ],
  },

  glr312: {
    key: "glr312",
    title: "รายงานบัญชีแยกประเภทประจำเดือน แยกตามรหัสเจ้าหนี้และลูกหนี้",
    subtitle: "รายการเคลื่อนไหวบัญชีแยกประเภทจำแนกตามคู่ค้าลูกหนี้และเจ้าหนี้",
    endpoint: "/reports/glr312",
    excelName: "รายงานบัญชีแยกประเภท_แยกเจ้าหนี้และลูกหนี้",
    printOrientation: "landscape",
    drillDown: "voucher",
    useCompany: true,
    useBranch: true,
    usePrefix: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "1",
    useDateRange: true,
    useAccount: true,
    usePartner: true,
    optionLabel: "รูปแบบการจัดเรียง",
    options: [
      { value: "1", label: "รหัสบัญชี และ รหัสเจ้าหนี้/ลูกหนี้" },
      { value: "2", label: "รหัสเจ้าหนี้/ลูกหนี้ และ รหัสบัญชี" },
    ],
    defaultOption: "1",
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const accCols: GlReportColumn[] = [
        { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "96px" },
        { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "155px" },
      ]
      const partnerCols: GlReportColumn[] = [
        { key: "partner_code", header: "รหัสคู่ค้า", align: "center", format: "mono", width: "90px" },
        { key: "partner_name", header: "ชื่อเจ้าหนี้/ลูกหนี้", align: "left", width: "165px" },
      ]
      const lead = filter.option === "2" ? [...partnerCols, ...accCols] : [...accCols, ...partnerCols]
      return [
        ...lead,
        { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "80px" },
        { key: "doc_date_formatted", header: "วันที่", align: "center", format: "date", width: "82px" },
        { key: "doc_code", header: "รหัส", align: "center", format: "badge", width: "58px" },
        { key: "doc_no_formatted", header: "เลขที่เอกสาร", align: "center", format: "mono", width: "86px" },
        { key: "narration", header: "คำอธิบายรายการ", align: "left", width: "180px" },
        { key: "debit", header: "เดบิต", align: "right", format: "blank_zero_money", width: "98px" },
        { key: "credit", header: "เครดิต", align: "right", format: "blank_zero_money", width: "98px" },
      ]
    },
    summaryFields: [
      { key: "partner_count", label: "จำนวนคู่ค้า", format: "count", unit: "ราย" },
      { key: "total_debit", label: "รวมเดบิต", format: "money", unit: "บาท", tone: "emerald" },
      { key: "total_credit", label: "รวมเครดิต", format: "money", unit: "บาท", tone: "rose" },
    ],
  },

  glr320: {
    key: "glr320",
    title: "รายงานบัญชีแยกประเภทประจำเดือน แยกตามสมุดรายวัน",
    subtitle: "สรุปรายการลงบัญชีประจำเดือนจำแนกตามรหัสสมุดรายวันและเลขที่ใบสำคัญ",
    endpoint: "/reports/glr320",
    excelName: "รายงานบัญชีแยกประเภท_แยกสมุดรายวัน",
    printOrientation: "landscape",
    drillDown: "voucher",
    useCompany: true,
    useBranch: true,
    usePrefix: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "1",
    useDateRange: true,
    useDocCode: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "doc_code", header: "รหัสสมุด", align: "center", format: "badge", width: "74px", hideOnRepeat: true },
      { key: "display_doc_date", altKeys: ["doc_date_formatted"], header: "วันที่เอกสาร", align: "center", format: "date", width: "84px" },
      { key: "display_doc_no", altKeys: ["doc_no_formatted"], header: "เลขที่เอกสาร", align: "center", format: "mono", width: "90px" },
      { key: "seq_no", header: "ลำดับ", align: "center", format: "number", width: "52px" },
      { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "84px" },
      { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "96px" },
      { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "170px" },
      { key: "narration", header: "คำอธิบายรายการ", align: "left", width: "210px" },
      { key: "cheque_no", header: "เลขที่เช็ค", align: "center", format: "mono", width: "84px" },
      { key: "debit", header: "เดบิต", align: "right", format: "blank_zero_money", width: "102px" },
      { key: "credit", header: "เครดิต", align: "right", format: "blank_zero_money", width: "102px" },
    ],
    summaryFields: [
      { key: "doc_code_count", label: "สมุดรายวัน", format: "count", unit: "เล่ม" },
      { key: "voucher_count", label: "ใบสำคัญ", format: "count", unit: "ฉบับ" },
      { key: "total_debit", label: "รวมเดบิต", format: "money", unit: "บาท", tone: "emerald" },
      { key: "total_credit", label: "รวมเครดิต", format: "money", unit: "บาท", tone: "rose" },
    ],
  },

  glr330: {
    key: "glr330",
    title: "รายงานงบทดลองแยกตามแผนกและรหัสบัญชี",
    subtitle: "งบทดลองประจำงวดและยอดสะสมตั้งแต่ต้นปีเปรียบเทียบงบประมาณ จำแนกตามหน่วยงาน",
    endpoint: "/reports/glr330",
    excelName: "รายงานงบทดลองแยกตามแผนกและรหัสบัญชี",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useBranch: true,
    usePrefix: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "1",
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "84px", hideOnRepeat: true },
      { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "96px" },
      { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "190px" },
      ...TB_METRIC_COLS,
    ],
    summaryFields: TB_SUMMARY_FIELDS,
  },
}

const TWELVE_MONTH_COLS = (prefix = "p"): GlReportColumn[] =>
  Array.from({ length: 12 }, (_, idx) => {
    const mm = String(idx + 1).padStart(2, "0")
    return {
      key: `${prefix}${mm}`,
      header: `งวด ${mm}`,
      align: "right",
      format: "blank_zero_money",
      width: "80px",
    }
  })

export const MONTHLY_MORE_CONFIGS: Record<string, GlReportConfig> = {
  glr340: {
    key: "glr340",
    title: "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี",
    subtitle: "งบทดลองระดับบริษัทรายละเอียดหรือสรุปรวมตามรหัสบัญชี พร้อมตัวกรองหลายแผนก",
    endpoint: "/reports/glr340",
    excelName: "รายงานงบทดลองแยกตามบริษัทและรหัสบัญชี",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useBranch: true,
    useMultiDept: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "1",
    optionLabel: "รูปแบบรายงาน",
    options: [
      { value: "1", label: "แบบรายละเอียด (แยกหน่วยงาน)" },
      { value: "2", label: "แบบสรุป (รวมตามรหัสบัญชี)" },
    ],
    defaultOption: "1",
    selectModeLabel: "ชุดงบทดลอง",
    selectModes: [
      { value: "1", label: "ยอดปกติประจำปี" },
      { value: "2", label: "ไม่รวมรายการปิดงบเข้ากำไรสะสม" },
    ],
    defaultSelectMode: "1",
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const lead: GlReportColumn[] = [
        { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "96px" },
        { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "185px" },
      ]
      if (filter.option !== "2") {
        lead.push({ key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "84px" })
      }
      return [...lead, ...TB_METRIC_COLS]
    },
    summaryFields: TB_SUMMARY_FIELDS,
  },

  glr350: {
    key: "glr350",
    title: "รายงานงบทดลองแยกตามบริษัท (การจัดกลุ่มแผนก)",
    subtitle: "งบทดลองจำแนกตามกลุ่มหน่วยงานพร้อมยอดรวมแยกกลุ่มและยอดรวมทั้งบริษัท",
    endpoint: "/reports/glr350",
    excelName: "รายงานงบทดลอง_จัดกลุ่มแผนก",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "1",
    optionLabel: "รูปแบบรายงาน",
    options: [
      { value: "1", label: "แบบรายละเอียด (แยกหน่วยงาน)" },
      { value: "2", label: "แบบสรุป (รวมตามรหัสบัญชีในกลุ่ม)" },
    ],
    defaultOption: "1",
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const lead: GlReportColumn[] = [
        { key: "group_code", header: "กลุ่มแผนก", align: "center", format: "badge", width: "80px", hideOnRepeat: true },
        { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "96px" },
        { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "185px" },
      ]
      if (filter.option !== "2") {
        lead.push({ key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "84px" })
      }
      return [...lead, ...TB_METRIC_COLS]
    },
    summaryFields: TB_SUMMARY_FIELDS,
  },

  glr370: {
    key: "glr370",
    title: "รายงานงบทดลอง แยกตามแผนก ทั้งปี",
    subtitle: "ตารางเคลื่อนไหวงบทดลองแนวนอนครบทั้ง 12 งวดบัญชีพร้อมยอดยกมาต้นปี",
    endpoint: "/reports/glr370",
    excelName: "รายงานงบทดลองแยกตามแผนกทั้งปี_12งวด",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useBranch: true,
    useMultiDept: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "12",
    useAccountRange: true,
    optionLabel: "รูปแบบรายงาน",
    options: [
      { value: "1", label: "แบบรายละเอียด (แยกหน่วยงาน)" },
      { value: "2", label: "แบบสรุป (รวมตามรหัสบัญชี)" },
    ],
    defaultOption: "1",
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const lead: GlReportColumn[] = [
        { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "94px" },
        { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "165px" },
      ]
      if (filter.option !== "2") {
        lead.push({ key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "78px" })
      }
      return [
        ...lead,
        { key: "bf_amount", header: "ยอดยกมา", align: "right", format: "blank_zero_money", width: "90px" },
        ...TWELVE_MONTH_COLS("p"),
        { key: "total_amount", header: "รวมทั้งปี", align: "right", format: "money", width: "98px" },
      ]
    },
    summaryFields: [
      { key: "account_count", label: "จำนวนบัญชี", format: "count", unit: "บัญชี" },
      { key: "total_bf", label: "รวมยอดยกมา", format: "money", unit: "บาท" },
      { key: "total_amount", label: "รวมยอดสุทธิทั้งปี", format: "money", unit: "บาท", tone: "emerald" },
    ],
  },

  glr372: {
    key: "glr372",
    title: "รายงานงบทดลอง ทั้งปี เปรียบเทียบงบประมาณ",
    subtitle: "เปรียบเทียบยอดเคลื่อนไหวจริงรายเดือนกับงบประมาณทั้ง 12 งวดบัญชีพร้อมผลต่าง",
    endpoint: "/reports/glr372",
    excelName: "รายงานงบทดลองทั้งปีเปรียบเทียบงบประมาณ",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useBranch: true,
    useDeptRange: true,
    useYear: true,
    usePeriod: true,
    defaultPeriod: "12",
    useAccountRange: true,
    optionLabel: "มุมมองรายงวด",
    options: [
      { value: "1", label: "ยอดจริงรายงวด (12 งวด)" },
      { value: "2", label: "งบประมาณรายงวด (12 งวด)" },
      { value: "3", label: "ผลต่างรายงวด (12 งวด)" },
    ],
    defaultOption: "1",
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const mPrefix =
        filter.option === "2" ? "budget_p" : filter.option === "3" ? "var_p" : "actual_p"
      return [
        { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "92px" },
        { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "155px" },
        { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "76px" },
        ...TWELVE_MONTH_COLS(mPrefix),
        { key: "actual_total", header: "รวมยอดจริง", align: "right", format: "money", width: "96px" },
        { key: "budget_total", header: "รวมงบประมาณ", align: "right", format: "money", width: "96px" },
        { key: "var_total", header: "ผลต่าง", align: "right", format: "money", width: "92px" },
        { key: "var_pct", header: "ผลต่าง %", align: "right", format: "percent", width: "70px" },
      ]
    },
    summaryFields: [
      { key: "actual_total", label: "รวมยอดจริงทั้งปี", format: "money", unit: "บาท", tone: "emerald" },
      { key: "budget_total", label: "รวมงบประมาณทั้งปี", format: "money", unit: "บาท" },
      { key: "var_total", label: "ผลต่างรวม", format: "money", unit: "บาท", tone: "rose" },
    ],
  },

  glr410: {
    key: "glr410",
    title: "รายงานบัญชีแยกประเภททั้งปี",
    subtitle: "รายการเคลื่อนไหวบัญชีแยกประเภทสะสมช่วงงวดบัญชีตั้งแต่ต้นปีจนถึงงวดที่กำหนด",
    endpoint: "/reports/glr410",
    excelName: "รายงานบัญชีแยกประเภททั้งปี",
    printOrientation: "landscape",
    drillDown: "voucher",
    useCompany: true,
    useBranch: true,
    usePrefix: true,
    useYear: true,
    usePeriodRange: true,
    useAccount: true,
    optionLabel: "รูปแบบการจัดเรียง",
    options: [
      { value: "1", label: "เรียงตามรหัสบัญชีและหน่วยงาน" },
      { value: "2", label: "เรียงตามรหัสบัญชี" },
    ],
    defaultOption: "1",
    sourceLabel: "ชุดข้อมูลบัญชี",
    sourceOptions: [
      { value: "GSKGMM", label: "รายการบัญชีประจำปี" },
      { value: "GSKGT2", label: "รายการบัญชีประวัติย้อนหลัง" },
    ],
    defaultSource: "GSKGMM",
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "98px", hideOnRepeat: true },
      { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "160px", hideOnRepeat: true },
      { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "84px" },
      { key: "period", header: "งวด", align: "center", format: "number", width: "48px" },
      { key: "doc_date_formatted", header: "วันที่", align: "center", format: "date", width: "82px" },
      { key: "doc_code", header: "รหัส", align: "center", format: "badge", width: "60px" },
      { key: "doc_no_formatted", altKeys: ["doc_no"], header: "เลขที่เอกสาร", align: "center", format: "mono", width: "88px" },
      { key: "narration", header: "คำอธิบายรายการ", align: "left", width: "210px" },
      { key: "debit", header: "เดบิต", align: "right", format: "blank_zero_money", width: "102px" },
      { key: "credit", header: "เครดิต", align: "right", format: "blank_zero_money", width: "102px" },
      { key: "running_balance", header: "ยอดคงเหลือ", align: "right", format: "money", width: "110px" },
    ],
    summaryFields: [
      { key: "account_count", label: "จำนวนบัญชี", format: "count", unit: "บัญชี" },
      { key: "total_debit", label: "รวมเดบิต", format: "money", unit: "บาท", tone: "emerald" },
      { key: "total_credit", label: "รวมเครดิต", format: "money", unit: "บาท", tone: "rose" },
      { key: "total_ending", label: "ยอดคงเหลือรวม", format: "money", unit: "บาท" },
    ],
  },
}
