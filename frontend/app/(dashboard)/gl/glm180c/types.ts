export interface PurchaseLinkItem {
  status: string
  status_text?: string
  company_code: string
  level: number
  from_partner: string
  to_partner: string
  from_item: string
  to_item: string
  acc1_code: string
  acc1_name?: string
}

export interface PurchaseLinkFormState {
  company_code: string
  level: string
  from_partner: string
  to_partner: string
  from_item: string
  to_item: string
  acc1_code: string
  acc1_name: string
  status: "A" | "I"
}

export function getPurchaseLinkRowKey(row: PurchaseLinkItem): string {
  return `${String(row.company_code || "").trim()}::${Number(row.level || 0)}`
}
