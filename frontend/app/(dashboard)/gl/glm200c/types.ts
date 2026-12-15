export interface Glm200Item {
  status: string
  status_text?: string
  company_code: string
  level: number
  move_type: string
  from_item: string
  to_item: string
  acc1_code: string
  acc1_name?: string
  acc2_code: string
  acc2_name?: string
}

export interface Glm200FormState {
  company_code: string
  level: string
  move_type: string
  from_item: string
  to_item: string
  acc1_code: string
  acc1_name: string
  acc2_code: string
  acc2_name: string
  status: "A" | "I"
}

export function getGlm200RowKey(row: Glm200Item): string {
  return `${(row.company_code || "").trim()}::${Number(row.level || 0)}`
}
