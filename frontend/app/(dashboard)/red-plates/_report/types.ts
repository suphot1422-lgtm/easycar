export interface LookupOption {
  code: string
  name: string
  eng_name?: string
  abb?: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface RedReportOptions {
  companies: LookupOption[]
  branches: BranchOption[]
  provinces: LookupOption[]
  banks: LookupOption[]
}

export interface RedReportColumn {
  key: string
  header: string
  align?: "left" | "center" | "right"
  format?: "text" | "mono" | "money" | "number" | "badge" | "blank_zero_money"
  width?: string
  hideOnRepeat?: boolean
  repeatScope?: "group" | "branch"
}

export interface RedSummaryDef {
  key: string
  label: string
  format: "count" | "money" | "number"
  unit?: string
  hideZero?: boolean
}

export interface SelectOptionDef {
  value: string
  label: string
}

export interface RedReportSection {
  mode: string
  title: string
  items: Record<string, unknown>[]
  total: number
  summary: Record<string, unknown>
}

export interface RedFilterState {
  companyCode: string
  branchCode: string
  dateFrom: string
  dateTo: string
  asOfDate: string
  plateFrom: string
  plateTo: string
  option: string
  showAddress: string
  lang: string
  selectMode: string
  statusFilter: string
  bankCode: string
  search: string
}

export interface RedReportConfig {
  id: string
  title: string
  englishTitle?: string
  endpoint: string
  excelPrefix: string
  defaultCompanyCode?: string
  useCompany?: boolean
  useBranch?: boolean
  useDateRange?: boolean
  dateRangeLabel?: string
  defaultDateRangeCurrentMonth?: boolean
  useAsOfDate?: boolean
  asOfDateLabel?: string
  defaultAsOfToday?: boolean
  usePlateRange?: boolean
  useSortOption?: boolean
  sortOptionLabel?: string
  sortOptions?: SelectOptionDef[]
  useShowAddress?: boolean
  showAddressLabel?: string
  useLang?: boolean
  modeLabel?: string
  modes?: SelectOptionDef[]
  useStatusFilter?: boolean
  statusFilterLabel?: string
  statusFilterOptions?: SelectOptionDef[]
  useBankFilter?: boolean
  useGroupShading?: boolean
  hideInBranchPrint?: string[]
  getColumns: (filter: RedFilterState) => RedReportColumn[]
  getPrintColumns?: (filter: RedFilterState) => RedReportColumn[]
  getSecondaryLineCols?: (filter: RedFilterState) => RedReportColumn[]
  getModeColumns?: (mode: string, filter: RedFilterState) => RedReportColumn[]
  getModeSummaryDefs?: (mode: string) => RedSummaryDef[]
  summaryDefs: RedSummaryDef[]
  getSummaryDefs?: (filter: RedFilterState) => RedSummaryDef[]
}

export const BADGE_THAI_MAP: Record<string, string> = {
  "ON HAND": "พร้อมใช้งาน",
  "ON USED": "กำลังใช้งาน",
  USED: "กำลังใช้งาน",
  "คงเหลือ (ว่าง)": "พร้อมใช้งาน",
  "ใช้งาน (ยืม)": "กำลังใช้งาน",
  "คืนแล้ว (ว่าง)": "คืนป้ายแล้ว",
  ADV: "เบิกทดรอง",
  Adv: "เบิกทดรอง",
  PAY: "คืนทดรอง",
  Pay: "คืนทดรอง",
  RV: "รับเงินมัดจำ",
  Rec: "รับเงิน",
  ERROR: "ข้อมูลไม่สมบูรณ์",
}

export function translateBadgeLabel(rawVal: string, preserveEnglish = false): string {
  if (preserveEnglish) return rawVal
  return BADGE_THAI_MAP[rawVal] || rawVal
}

export function fmtMoney(val: unknown): string {
  const n = Number(val)
  if (!Number.isFinite(n)) return "0.00"
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}
