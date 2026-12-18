export interface FnReportColumn {
  header: string
  key: string
  width?: string
  align?: "left" | "center" | "right"
  format?: "text" | "currency" | "date" | "badge" | "status" | "number" | "percent" | "ref"
  className?: string
}

export interface FnHeaderGroup {
  label: string
  colSpan: number
  align?: "left" | "center" | "right"
}

export interface FnSortTab {
  id: string
  label: string
}

export interface FnReportTypeOption {
  value: string
  label: string
}

export interface FnCompanyOption {
  code: string
  name: string
  is_default?: boolean
}

export interface FnReportCatalogItem {
  report_code: string
  layout_code?: string
  name_th: string
  name_en?: string
}

export interface FnReportViewProps {
  programCode?: string
  programTitle: string
  programSubtitle?: string
  as400Source?: string
  endpoint: string
  columns?: FnReportColumn[]
  headerGroups?: FnHeaderGroup[]
  resolveColumns?: (
    reportType: string,
    colHeaders: string[]
  ) => { columns: FnReportColumn[]; headerGroups?: FnHeaderGroup[] }
  sortTabs?: FnSortTab[]
  defaultSortTab?: string
  showPeriodSelector?: boolean
  showReportSelector?: boolean
  showCompanySelector?: boolean
  showLangSelector?: boolean
  showPrefixSelector?: boolean
  reportTypeOptions?: FnReportTypeOption[]
  defaultReportType?: string
  amountKey?: string
  sortKey?: string
  disablePagination?: boolean
  widePrint?: boolean
}

export function formatAccountingNumber(num: number): string {
  const formatted = Math.abs(num).toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return num < 0 ? `(${formatted})` : formatted
}

export function formatAccountingPercent(num: number): string {
  const formatted = `${Math.abs(num).toFixed(2)}%`
  return num < 0 ? `(${formatted})` : formatted
}
