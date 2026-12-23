export interface LookupOption {
  code: string
  name: string
}

export interface BranchOption extends LookupOption {
  company_code: string
}

export interface RegReportOptions {
  companies: LookupOption[]
  branches: BranchOption[]
  provinces: LookupOption[]
}

export interface RegReportColumn {
  key: string
  header: string
  align?: "left" | "center" | "right"
  format?: "text" | "mono" | "money" | "number" | "badge" | "blank_zero_money"
  width?: string
  hideOnRepeat?: boolean
}

export interface RegSummaryDef {
  key: string
  label: string
  format: "count" | "money" | "number"
  unit?: string
}

export interface SelectOptionDef {
  value: string
  label: string
}

export interface RegFilterState {
  companyCode: string
  branchCode: string
  dateFrom: string
  dateTo: string
  asOfDate: string
  regType: string
  selectMode: string
  search: string
}

export interface RegReportConfig {
  id: string
  title: string
  endpoint: string
  excelPrefix: string
  defaultCompanyCode?: string
  useCompany?: boolean
  useBranch?: boolean
  useDateRange?: boolean
  dateRangeLabel?: string
  useAsOfDate?: boolean
  asOfDateLabel?: string
  defaultAsOfToday?: boolean
  useRegType?: boolean
  modeLabel?: string
  modes?: SelectOptionDef[]
  useGroupShading?: boolean
  getColumns: (mode: string) => RegReportColumn[]
  summaryDefs: RegSummaryDef[]
}

export function fmtMoney(val: unknown): string {
  const n = Number(val)
  if (!Number.isFinite(n)) return "0.00"
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function getFirstOfMonthDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}
