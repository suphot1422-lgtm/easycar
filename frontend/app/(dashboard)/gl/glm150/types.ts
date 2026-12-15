export interface GlBalanceForwardItem {
  status: string
  status_text: string
  year: number | string
  company_code: string
  account_code: string
  full_account_code: string
  account_name: string
  prefix_code: string
  prefix_name: string
  act_code: string
  stt_code: string
  bf_amount: number
  debit_bf: number
  credit_bf: number
}

export interface GlBalanceForwardListResponse {
  total: number
  year: number | string
  company_code: string
  total_debit: number
  total_credit: number
  items: GlBalanceForwardItem[]
}

export interface GlBalanceForwardSavePayload {
  company_code: string
  year: number
  prefix_code: string
  account_code: string
  bf_amount: number
  status: string
}

export interface GlPeriodDateRow {
  period: number
  start_date: string
  end_date: string
  start_yymmdd?: number
  end_yymmdd?: number
}

export interface GlPeriodDatesResponse {
  company_code: string
  year: number | string
  status: string
  status_text: string
  exists: boolean
  periods: GlPeriodDateRow[]
}

export function getBfRowKey(
  item: Pick<GlBalanceForwardItem, "company_code" | "year" | "account_code" | "prefix_code">
): string {
  return [
    (item.company_code || "").trim(),
    String(item.year ?? "").trim(),
    (item.account_code || "").trim(),
    (item.prefix_code || "").trim(),
  ].join("|")
}

export function getStatementLabel(sttCode?: string | null): string {
  const code = (sttCode || "").trim().toUpperCase()
  if (code === "B") return "งบดุล"
  if (code === "P") return "งบกำไรขาดทุน"
  return "-"
}

export function isValidDmyDate(dmy: string): boolean {
  const s = dmy.trim()
  if (!s) return true
  const m = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(s)
  if (!m) return false
  const day = parseInt(m[1], 10)
  const month = parseInt(m[2], 10)
  const year = 2000 + parseInt(m[3], 10)
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const dt = new Date(year, month - 1, day)
  return dt.getFullYear() === year && dt.getMonth() === month - 1 && dt.getDate() === day
}
