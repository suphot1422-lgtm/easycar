export interface VendorLinkItem {
  status: string
  status_text?: string
  company_code: string
  level: number
  from_code: string
  to_code: string
  acc1_code: string
  acc1_name?: string
  acc2_code: string
  acc2_name?: string
}

export interface VendorLinkFormState {
  company_code: string
  level: string
  from_code: string
  to_code: string
  acc1_code: string
  acc1_name: string
  acc2_code: string
  acc2_name: string
  status: "A" | "I"
}

export function getVendorLinkRowKey(row: VendorLinkItem): string {
  return `${String(row.company_code || "").trim()}::${Number(row.level || 0)}`
}
