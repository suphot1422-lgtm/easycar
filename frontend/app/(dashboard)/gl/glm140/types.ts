export interface GlBudgetItem {
  status: string
  status_text: string
  year: number | string
  company_code: string
  account_code: string
  full_account_code: string
  acc_grp: string
  acc_subgrp: string
  acc_type_code: string
  acc_running: string
  account_name: string
  prefix_code: string
  prefix_name: string
  act_code: string
  stt_code: string
  periods: number[]
  total_budget: number
}

export interface GlBudgetListResponse {
  total: number
  year: number | string
  company_code: string
  grand_total: number
  items: GlBudgetItem[]
}

export interface GlBudgetSavePayload {
  company_code: string
  year: number
  prefix_code: string
  account_code: string
  status: string
  periods: number[]
}

export function getBudgetRowKey(
  item: Pick<GlBudgetItem, "company_code" | "year" | "account_code" | "prefix_code">
): string {
  return [
    (item.company_code || "").trim(),
    String(item.year ?? "").trim(),
    (item.account_code || "").trim(),
    (item.prefix_code || "").trim(),
  ].join("|")
}

export function sumQuarter(periods: number[] | undefined, qIndex: 0 | 1 | 2 | 3): number {
  if (!Array.isArray(periods)) return 0
  const start = qIndex * 3
  return (
    (Number(periods[start]) || 0) +
    (Number(periods[start + 1]) || 0) +
    (Number(periods[start + 2]) || 0)
  )
}
