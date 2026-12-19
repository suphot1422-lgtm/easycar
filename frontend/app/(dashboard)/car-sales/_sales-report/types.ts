export interface LookupOption {
  code: string
  name: string
  abbr?: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface CarReportOptions {
  companies: LookupOption[]
  branches: BranchOption[]
  departments: LookupOption[]
  receive_types: LookupOption[]
}

export interface ReportColumnDef {
  key: string
  header: string
  align?: "left" | "center" | "right"
  format?: "text" | "mono" | "money" | "number" | "status" | "bool"
  width?: string
  subKey?: string
}

export interface SummaryCardDef {
  key: string
  label: string
  format: "count" | "money" | "number"
  unit?: string
}

export interface SelectOptionDef {
  value: string
  label: string
}

export interface GroupByConfig {
  key: string
  label?: string
  hideRepeatKeys?: string[]
  subtotalKey?: string
  subtotalLabel?: string
  subtotalMode?: "replace" | "row"
  whenOption?: string
  whenSelect?: string
}

export interface SelectOverrideDef {
  columns?: ReportColumnDef[]
  summaryCards?: SummaryCardDef[]
  detailType?: "freebies" | "payments" | "gl_lines" | null
}

export interface CarReportConfig {
  id: string
  title: string
  endpoint: string
  excelPrefix: string
  // Filter flags per AS/400 DSPF
  useDateRange?: boolean
  dateRangeLabel?: string
  useAsOfDate?: boolean
  asOfDateLabel?: string
  useDepartment?: boolean
  useReceiveType?: boolean
  useCustomerRange?: boolean
  useProductRange?: boolean
  useFreebieRange?: boolean
  freebieRangeWhenSelect?: string
  useChassisRange?: boolean
  useSalesmanRange?: boolean
  useEngineNo?: boolean
  useYearOrderRange?: boolean
  useShowRemark?: boolean
  optionLabel?: string
  options?: SelectOptionDef[]
  selectLabel?: string
  selects?: SelectOptionDef[]
  // Display definitions
  columns: ReportColumnDef[]
  summaryCards: SummaryCardDef[]
  detailType?: "freebies" | "payments" | "gl_lines"
  groupBy?: GroupByConfig
  selectOverrides?: Record<string, SelectOverrideDef>
}

export function getMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String((now.getFullYear() + 543) % 100).padStart(2, "0")
  return `01/${mm}/${yy}`
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String((now.getFullYear() + 543) % 100).padStart(2, "0")
  return `${dd}/${mm}/${yy}`
}

export function fmtMoney(v: unknown): string {
  const n = Number(v) || 0
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
