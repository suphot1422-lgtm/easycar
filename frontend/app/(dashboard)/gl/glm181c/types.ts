export interface Glm181Item {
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
  acc2_code?: string
  acc2_name?: string
}

export interface Glm181FormState {
  company_code: string
  level: string
  from_partner: string
  to_partner: string
  from_item: string
  to_item: string
  acc1_code: string
  acc1_name: string
  acc2_code: string
  acc2_name: string
  status: "A" | "I"
}

export function getGlm181RowKey(row: Glm181Item): string {
  return `${(row.company_code || "").trim()}::${Number(row.level || 0)}`
}
