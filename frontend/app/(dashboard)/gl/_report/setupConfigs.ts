import { GlReportColumn, GlReportConfig } from "./types"

const MONTH_SHORT_COLS: GlReportColumn[] = Array.from({ length: 12 }, (_, idx) => {
  const mm = String(idx + 1).padStart(2, "0")
  return {
    key: `p${mm}`,
    header: `งวด ${mm}`,
    align: "right",
    format: "blank_zero_money",
    width: "82px",
  }
})

export const SETUP_REPORT_CONFIGS: Record<string, GlReportConfig> = {
  glr110: {
    key: "glr110",
    title: "รายงานข้อมูลรหัสหลักของระบบ",
    subtitle: "รายการรหัสอ้างอิงพื้นฐานของระบบบัญชีแยกประเภท เรียงตามหมวดรหัส",
    endpoint: "/reports/glr110",
    excelName: "รายงานข้อมูลรหัสหลักของระบบ",
    printOrientation: "portrait",
    drillDown: "none",
    useCodeId: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "code_id", header: "หมวดรหัส", align: "center", format: "badge", width: "84px", hideOnRepeat: true },
      { key: "code_no", header: "รหัสย่อย", align: "left", format: "mono", width: "96px" },
      { key: "thai_name", header: "คำอธิบายภาษาไทย", align: "left", width: "220px" },
      { key: "eng_name", header: "คำอธิบายภาษาอังกฤษ", align: "left", width: "200px" },
      { key: "abbr", header: "ชื่อย่อ", align: "center", format: "mono", width: "86px" },
      { key: "val1", header: "ค่าที่ 1", align: "right", format: "blank_zero_money", width: "96px" },
      { key: "val2", header: "ค่าที่ 2", align: "right", format: "blank_zero_money", width: "96px" },
    ],
    summaryFields: [
      { key: "total_groups", label: "จำนวนหมวดรหัส", format: "count", unit: "หมวด" },
      { key: "total_active", label: "สถานะปกติ", format: "count", unit: "รายการ", tone: "emerald" },
      { key: "total_inactive", label: "สถานะยกเลิก", format: "count", unit: "รายการ", tone: "rose" },
    ],
  },

  glr120: {
    key: "glr120",
    title: "รายงานแผนผังขององค์กร",
    subtitle: "โครงสร้างองค์กรแบบลำดับชั้น บริษัท สาขา ฝ่าย และแผนก",
    endpoint: "/reports/glr120",
    excelName: "รายงานแผนผังขององค์กร",
    printOrientation: "portrait",
    drillDown: "none",
    useCompany: true,
    allowAllCompany: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_label", header: "ระดับโครงสร้าง", align: "center", format: "badge", width: "100px" },
      { key: "org_code", altKeys: ["prefix_code"], header: "รหัสหน่วยงาน", align: "left", format: "mono", width: "130px", indentByLevel: true },
      { key: "thai_name", header: "ชื่อหน่วยงานภาษาไทย", align: "left", width: "240px", indentByLevel: true },
      { key: "eng_name", header: "ชื่อหน่วยงานภาษาอังกฤษ", align: "left", width: "220px" },
    ],
    summaryFields: [
      { key: "total_companies", label: "บริษัท", format: "count", unit: "แห่ง" },
      { key: "total_branches", label: "สาขา", format: "count", unit: "แห่ง" },
      { key: "total_departments", label: "ฝ่าย", format: "count", unit: "ฝ่าย" },
      { key: "total_sections", label: "แผนก", format: "count", unit: "แผนก" },
    ],
  },

  glr130: {
    key: "glr130",
    title: "รายงานแผนผังของรหัสบัญชี",
    subtitle: "โครงสร้างผังบัญชีแยกประเภทแบบลำดับชั้น พร้อมสถานะการใช้งานและประเภทงบการเงิน",
    endpoint: "/reports/glr130",
    excelName: "รายงานแผนผังของรหัสบัญชี",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const cols: GlReportColumn[] = [
        { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
        { key: "level_label", header: "ระดับ", align: "center", format: "badge", width: "90px" },
        { key: "account_code", header: "รหัสบัญชี", align: "left", format: "account", width: "120px", indentByLevel: true },
      ]
      if (filter.lang === "1") {
        cols.push({ key: "thai_name", altKeys: ["account_name"], header: "ชื่อบัญชี (ภาษาไทย)", align: "left", width: "280px", indentByLevel: true })
      } else if (filter.lang === "2") {
        cols.push({ key: "eng_name", altKeys: ["account_name"], header: "ชื่อบัญชี (ภาษาอังกฤษ)", align: "left", width: "280px", indentByLevel: true })
      } else {
        cols.push(
          { key: "thai_name", header: "ชื่อบัญชี (ภาษาไทย)", align: "left", width: "230px", indentByLevel: true },
          { key: "eng_name", header: "ชื่อบัญชี (ภาษาอังกฤษ)", align: "left", width: "210px" }
        )
      }
      cols.push(
        { key: "act_label", header: "ลักษณะบัญชี", align: "center", format: "badge", width: "110px" },
        { key: "stt_label", header: "งบการเงิน", align: "center", format: "badge", width: "110px" }
      )
      return cols
    },
    summaryFields: [
      { key: "total_bs", label: "งบดุล", format: "count", unit: "บัญชี" },
      { key: "total_pl", label: "งบกำไรขาดทุน", format: "count", unit: "บัญชี" },
      { key: "total_level4", label: "บัญชีย่อย", format: "count", unit: "บัญชี", tone: "emerald" },
    ],
  },

  glr140: {
    key: "glr140",
    title: "รายงานค่างบประมาณประจำปี",
    subtitle: "ตารางงบประมาณรายงวด 12 งวดบัญชี แยกตามรหัสบัญชีและหน่วยงาน",
    endpoint: "/reports/glr140",
    excelName: "รายงานค่างบประมาณประจำปี",
    printOrientation: "landscape",
    drillDown: "account",
    useCompany: true,
    useYear: true,
    useSearch: true,
    getColumns: () => [
      { key: "account_code", header: "รหัสบัญชี", align: "left", format: "account", width: "100px" },
      { key: "account_name", altKeys: ["thai_name"], header: "ชื่อบัญชี", align: "left", width: "175px" },
      { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "86px" },
      ...MONTH_SHORT_COLS,
      { key: "total_budget", header: "รวมทั้งปี", align: "right", format: "money", width: "100px" },
    ],
    summaryFields: [
      { key: "grand_total", label: "ยอดรวมงบประมาณทั้งปี", format: "money", unit: "บาท", tone: "emerald" },
    ],
  },

  glr150: {
    key: "glr150",
    title: "รายงานยอดยกมาต้นงวด",
    subtitle: "สรุปยอดยกมาต้นปีแยกด้านเดบิตและเครดิตตามรหัสบัญชี",
    endpoint: "/reports/glr150",
    excelName: "รายงานยอดยกมาต้นงวด",
    printOrientation: "portrait",
    drillDown: "account",
    useCompany: true,
    useYear: true,
    optionLabel: "รูปแบบรายงาน",
    options: [
      { value: "1", label: "แบบรายละเอียด (แยกหน่วยงาน)" },
      { value: "2", label: "แบบสรุป (รวมตามรหัสบัญชี)" },
    ],
    defaultOption: "1",
    useLang: true,
    useSearch: true,
    getColumns: (filter) => {
      const cols: GlReportColumn[] = [
        { key: "account_code", header: "รหัสบัญชี", align: "left", format: "account", width: "115px" },
        { key: "account_name", altKeys: ["thai_name"], header: "ชื่อบัญชี", align: "left", width: "260px" },
      ]
      if (filter.option !== "2") {
        cols.push(
          { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "96px" },
          { key: "prefix_name", header: "ชื่อหน่วยงาน", align: "left", width: "160px" }
        )
      }
      cols.push(
        { key: "debit_bf", header: "ยอดยกมาเดบิต", align: "right", format: "blank_zero_money", width: "125px" },
        { key: "credit_bf", header: "ยอดยกมาเครดิต", align: "right", format: "blank_zero_money", width: "125px" }
      )
      return cols
    },
    summaryFields: [
      { key: "total_debit", label: "รวมเดบิต", format: "money", unit: "บาท", tone: "emerald" },
      { key: "total_credit", label: "รวมเครดิต", format: "money", unit: "บาท", tone: "rose" },
      { key: "diff", label: "ผลต่าง", format: "money", unit: "บาท" },
    ],
  },
}

export const SETUP_LINK_CONFIGS: Record<string, GlReportConfig> = {
  glr160: {
    key: "glr160",
    title: "รายงานเชื่อมรหัสลูกหนี้",
    subtitle: "ผังการเชื่อมโยงรหัสลูกหนี้กับรหัสบัญชีแยกประเภท",
    endpoint: "/reports/glr160",
    excelName: "รายงานเชื่อมรหัสลูกหนี้",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_no", header: "ลำดับ", align: "center", format: "number", width: "64px" },
      { key: "from_cust", header: "จากรหัสลูกหนี้", align: "center", format: "mono", width: "110px" },
      { key: "to_cust", header: "ถึงรหัสลูกหนี้", align: "center", format: "mono", width: "110px" },
      { key: "account_from", header: "จากรหัสบัญชี", align: "center", format: "account", width: "105px" },
      { key: "account_from_name", header: "ชื่อบัญชี (ต้นทาง)", align: "left", width: "180px" },
      { key: "account_to", header: "ถึงรหัสบัญชี", align: "center", format: "account", width: "105px" },
      { key: "account_to_name", header: "ชื่อบัญชี (ปลายทาง)", align: "left", width: "180px" },
    ],
  },

  glr161: {
    key: "glr161",
    title: "รายงานเชื่อมรหัสลูกหนี้/เงินจ่ายคืน",
    subtitle: "ผังการเชื่อมโยงช่วงรหัสลูกหนี้และรหัสสินค้า/เงินจ่ายคืนกับรหัสบัญชี",
    endpoint: "/reports/glr161",
    excelName: "รายงานเชื่อมรหัสลูกหนี้เงินจ่ายคืน",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_no", header: "ลำดับ", align: "center", format: "number", width: "60px" },
      { key: "from_customer", header: "จากลูกหนี้", align: "center", format: "mono", width: "92px" },
      { key: "to_customer", header: "ถึงลูกหนี้", align: "center", format: "mono", width: "92px" },
      { key: "from_product", header: "จากรหัสสินค้า", align: "left", format: "mono", width: "120px" },
      { key: "to_product", header: "ถึงรหัสสินค้า", align: "left", format: "mono", width: "120px" },
      { key: "account_from", header: "จากรหัสบัญชี", align: "center", format: "account", width: "100px" },
      { key: "account_from_name", header: "ชื่อบัญชี (ต้นทาง)", align: "left", width: "160px" },
      { key: "account_to", header: "ถึงรหัสบัญชี", align: "center", format: "account", width: "100px" },
      { key: "account_to_name", header: "ชื่อบัญชี (ปลายทาง)", align: "left", width: "160px" },
    ],
  },

  glr170: {
    key: "glr170",
    title: "รายงานเชื่อมรหัสเจ้าหนี้",
    subtitle: "ผังการเชื่อมโยงรหัสเจ้าหนี้กับรหัสบัญชีแยกประเภท",
    endpoint: "/reports/glr170",
    excelName: "รายงานเชื่อมรหัสเจ้าหนี้",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_no", header: "ลำดับ", align: "center", format: "number", width: "64px" },
      { key: "from_vendor", header: "จากรหัสเจ้าหนี้", align: "center", format: "mono", width: "110px" },
      { key: "to_vendor", header: "ถึงรหัสเจ้าหนี้", align: "center", format: "mono", width: "110px" },
      { key: "account_from", header: "จากรหัสบัญชี", align: "center", format: "account", width: "105px" },
      { key: "account_from_name", header: "ชื่อบัญชี (ต้นทาง)", align: "left", width: "180px" },
      { key: "account_to", header: "ถึงรหัสบัญชี", align: "center", format: "account", width: "105px" },
      { key: "account_to_name", header: "ชื่อบัญชี (ปลายทาง)", align: "left", width: "180px" },
    ],
  },

  glr180: {
    key: "glr180",
    title: "รายงานเชื่อมรหัสสินค้า (ซื้อ)",
    subtitle: "ผังการเชื่อมโยงช่วงรหัสเจ้าหนี้และรหัสสินค้าด้านจัดซื้อกับรหัสบัญชี",
    endpoint: "/reports/glr180",
    excelName: "รายงานเชื่อมรหัสสินค้าซื้อ",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_no", header: "ลำดับ", align: "center", format: "number", width: "60px" },
      { key: "from_vendor", header: "จากเจ้าหนี้", align: "center", format: "mono", width: "92px" },
      { key: "to_vendor", header: "ถึงเจ้าหนี้", align: "center", format: "mono", width: "92px" },
      { key: "from_product", header: "จากรหัสสินค้า", align: "left", format: "mono", width: "120px" },
      { key: "to_product", header: "ถึงรหัสสินค้า", align: "left", format: "mono", width: "120px" },
      { key: "account_from", header: "จากรหัสบัญชี", align: "center", format: "account", width: "100px" },
      { key: "account_from_name", header: "ชื่อบัญชี (ต้นทาง)", align: "left", width: "160px" },
      { key: "account_to", header: "ถึงรหัสบัญชี", align: "center", format: "account", width: "100px" },
      { key: "account_to_name", header: "ชื่อบัญชี (ปลายทาง)", align: "left", width: "160px" },
    ],
  },

  glr181: {
    key: "glr181",
    title: "รายงานเชื่อมรหัสสินค้า (ขาย)",
    subtitle: "ผังการเชื่อมโยงช่วงรหัสลูกหนี้และรหัสสินค้าด้านขายกับรหัสบัญชี",
    endpoint: "/reports/glr181",
    excelName: "รายงานเชื่อมรหัสสินค้าขาย",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_no", header: "ลำดับ", align: "center", format: "number", width: "60px" },
      { key: "from_customer", header: "จากลูกหนี้", align: "center", format: "mono", width: "92px" },
      { key: "to_customer", header: "ถึงลูกหนี้", align: "center", format: "mono", width: "92px" },
      { key: "from_product", header: "จากรหัสสินค้า", align: "left", format: "mono", width: "120px" },
      { key: "to_product", header: "ถึงรหัสสินค้า", align: "left", format: "mono", width: "120px" },
      { key: "account_from", header: "จากรหัสบัญชี", align: "center", format: "account", width: "100px" },
      { key: "account_from_name", header: "ชื่อบัญชี (ต้นทาง)", align: "left", width: "160px" },
      { key: "account_to", header: "ถึงรหัสบัญชี", align: "center", format: "account", width: "100px" },
      { key: "account_to_name", header: "ชื่อบัญชี (ปลายทาง)", align: "left", width: "160px" },
    ],
  },

  glr200: {
    key: "glr200",
    title: "รายงานผังบัญชีสินค้าคงคลัง",
    subtitle: "ผังการเชื่อมโยงประเภทและช่วงรหัสสินค้าคงเหลือกับบัญชีสินค้าคงเหลือและบัญชีต้นทุน",
    endpoint: "/reports/glr200",
    excelName: "รายงานผังบัญชีสินค้าคงคลัง",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useLang: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "level_no", header: "ลำดับ", align: "center", format: "number", width: "60px" },
      { key: "item_type", header: "ประเภทสินค้า", align: "center", format: "badge", width: "96px" },
      { key: "from_product", header: "จากรหัสสินค้า", align: "left", format: "mono", width: "125px" },
      { key: "to_product", header: "ถึงรหัสสินค้า", align: "left", format: "mono", width: "125px" },
      { key: "stock_account", header: "บัญชีสินค้าคงเหลือ", align: "center", format: "account", width: "110px" },
      { key: "stock_account_name", header: "ชื่อบัญชีสินค้าคงเหลือ", align: "left", width: "175px" },
      { key: "cost_account", header: "บัญชีต้นทุน/ปลายงวด", align: "center", format: "account", width: "110px" },
      { key: "cost_account_name", header: "ชื่อบัญชีต้นทุน/ปลายงวด", align: "left", width: "175px" },
    ],
  },

  glr220m: {
    key: "glr220m",
    title: "รายงานเชื่อมระหว่างชนิดความเคลื่อนไหวสินค้ากับแบบฟอร์มที่ลงบัญชี",
    subtitle: "ผังต้นแบบการลงบัญชีอัตโนมัติแยกตามสาขา แผนก และรหัสเอกสาร",
    endpoint: "/reports/glr220m",
    excelName: "รายงานเชื่อมความเคลื่อนไหวสินค้ากับแบบฟอร์มบัญชี",
    printOrientation: "landscape",
    drillDown: "none",
    useCompany: true,
    useBranch: true,
    useDept: true,
    useDocCode: true,
    useSearch: true,
    getColumns: () => [
      { key: "status", header: "สถานะ", align: "center", format: "status", width: "76px" },
      { key: "branch_code", header: "สาขา", align: "center", format: "mono", width: "70px" },
      { key: "dept_code", header: "แผนก", align: "center", format: "mono", width: "70px" },
      { key: "doc_code", header: "รหัสเอกสาร", align: "center", format: "badge", width: "90px" },
      { key: "doc_code_name", header: "ชื่อเอกสาร", align: "left", width: "150px" },
      { key: "seq_no", header: "ลำดับ", align: "center", format: "number", width: "60px" },
      { key: "prefix_code", header: "หน่วยงาน", align: "center", format: "prefix", width: "90px" },
      { key: "account_code", header: "รหัสบัญชี", align: "center", format: "account", width: "105px" },
      { key: "account_name", header: "ชื่อบัญชี", align: "left", width: "180px" },
      { key: "narration", header: "คำอธิบายรายการ", align: "left", width: "180px" },
    ],
  },
}
