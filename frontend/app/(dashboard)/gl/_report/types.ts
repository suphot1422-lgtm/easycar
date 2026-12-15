import React from "react"

export interface GlReportMetaOption {
  code: string
  name: string
  thai_name?: string
  eng_name?: string
  company_code?: string
  branch_code?: string
  div_code?: string
  dep_code?: string
  sec_code?: string
  short_name?: string
}

export interface GlFiscalDateItem {
  period: number
  start_date?: string
  end_date?: string
  start_date_formatted?: string
  end_date_formatted?: string
}

export interface GlReportMeta {
  companies: GlReportMetaOption[]
  branches: GlReportMetaOption[]
  prefixes: GlReportMetaOption[]
  departments: GlReportMetaOption[]
  doc_codes: GlReportMetaOption[]
  years: string[]
  fiscal_dates?: GlFiscalDateItem[]
}

export interface GlSelectOption {
  value: string
  label: string
}

export type GlReportRow = Record<string, unknown>

export interface GlReportFilterState {
  company_code: string
  branch_code: string
  prefix_code: string
  dept_code: string
  depts: string
  from_dept: string
  to_dept: string
  code_id: string
  year: string
  period: string
  from_period: string
  to_period: string
  date_from: string
  date_to: string
  doc_code: string
  from_doc_code: string
  to_doc_code: string
  account_code: string
  from_account: string
  to_account: string
  partner_code: string
  option: string
  stat_mode: string
  sort_mode: string
  select_mode: string
  group_by: string
  source: string
  lang: string
  search: string
}

export interface GlReportColumn {
  key: string
  altKeys?: string[]
  header: string
  groupHeader?: string
  align?: "left" | "center" | "right"
  format?:
    | "text"
    | "mono"
    | "money"
    | "blank_zero_money"
    | "number"
    | "percent"
    | "status"
    | "badge"
    | "date"
    | "doc_no"
    | "account"
    | "prefix"
    | "balance_status"
  width?: string
  indentByLevel?: boolean
  hideOnRepeat?: boolean
  render?: (row: GlReportRow, filter: GlReportFilterState) => React.ReactNode
}

export interface GlSummaryField {
  key: string
  altKeys?: string[]
  label: string
  format: "count" | "money" | "number"
  unit?: string
  tone?: "default" | "emerald" | "rose"
}

export interface GlReportConfig {
  key: string
  title: string
  subtitle: string
  endpoint: string
  excelName: string
  printOrientation: "portrait" | "landscape"
  drillDown?: "voucher" | "account" | "none"
  useCompany?: boolean
  allowAllCompany?: boolean
  useBranch?: boolean
  usePrefix?: boolean
  useDept?: boolean
  useMultiDept?: boolean
  useDeptRange?: boolean
  useCodeId?: boolean
  useYear?: boolean
  usePeriod?: boolean
  defaultPeriod?: string
  usePeriodRange?: boolean
  useDateRange?: boolean
  useDocCode?: boolean
  useDocCodeRange?: boolean
  useAccount?: boolean
  useAccountRange?: boolean
  usePartner?: boolean
  optionLabel?: string
  options?: GlSelectOption[]
  defaultOption?: string
  statModeLabel?: string
  statModes?: GlSelectOption[]
  defaultStatMode?: string
  sortModeLabel?: string
  sortModes?: GlSelectOption[]
  defaultSortMode?: string
  selectModeLabel?: string
  selectModes?: GlSelectOption[]
  defaultSelectMode?: string
  groupByLabel?: string
  groupByOptions?: GlSelectOption[]
  defaultGroupBy?: string
  sourceLabel?: string
  sourceOptions?: GlSelectOption[]
  defaultSource?: string
  useLang?: boolean
  useSearch?: boolean
  getColumns: (filter: GlReportFilterState) => GlReportColumn[]
  summaryFields?: GlSummaryField[]
}

export function getRowVal(row: GlReportRow, key: string, altKeys?: string[]): unknown {
  if (row[key] !== undefined && row[key] !== null) return row[key]
  if (altKeys) {
    for (const k of altKeys) {
      if (row[k] !== undefined && row[k] !== null) return row[k]
    }
  }
  return undefined
}

export function getRowType(row: GlReportRow): "normal" | "group_header" | "subtotal" | "grand_total" | "bf" | "cf" {
  const raw = String(row.row_type ?? row.rowType ?? "").trim().toLowerCase()
  if (raw.startsWith("group") || raw.startsWith("header")) return "group_header"
  if (raw.startsWith("sub") || raw.startsWith("total_")) return "subtotal"
  if (raw.startsWith("grand") || raw === "total") return "grand_total"
  if (raw === "bf" || raw.startsWith("balance_forward")) return "bf"
  if (raw === "cf" || raw.startsWith("carry_forward") || raw.startsWith("balance_left")) return "cf"
  return "normal"
}

export function fmtReportMoney(val: unknown, blankZero = false): string {
  const n = Number(val)
  if (!Number.isFinite(n)) return blankZero ? "" : "0.00"
  if (blankZero && Math.abs(n) < 0.005) return ""
  return n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function fmtReportPercent(val: unknown): string {
  const n = Number(val)
  if (!Number.isFinite(n) || Math.abs(n) < 0.005) return "-"
  return `${n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

export const PERIOD_OPTIONS: GlSelectOption[] = Array.from({ length: 12 }, (_, idx) => {
  const m = idx + 1
  const thaiMonths = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
  ]
  return { value: String(m), label: `งวดที่ ${String(m).padStart(2, "0")} (${thaiMonths[idx]})` }
})

export const LANG_OPTIONS: GlSelectOption[] = [
  { value: "1", label: "ภาษาไทย" },
  { value: "2", label: "ภาษาอังกฤษ" },
  { value: "3", label: "ทั้งสองภาษา" },
]
