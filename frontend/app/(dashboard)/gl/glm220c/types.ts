export interface BranchOption {
  code: string
  thai_name?: string
  eng_name?: string
  name: string
}

export interface DeptOption {
  code: string
  div_code?: string
  prefix_code?: string
  thai_name?: string
  eng_name?: string
  name: string
}

export interface Glm220Item {
  status: string
  status_text?: string
  company_code: string
  branch_code: string
  dept_code: string
  doc_code: string
  doc_name?: string
  seq_no: number
  prefix_code: string
  prefix_name?: string
  account_code: string
  full_account_code?: string
  account_name?: string
  narration?: string
}

export interface Glm220FormState {
  company_code: string
  branch_code: string
  dept_code: string
  doc_code: string
  doc_name: string
  seq_no: string
  prefix_code: string
  prefix_name: string
  account_code: string
  account_name: string
  narration: string
  status: "A" | "I"
}

export function getGlm220RowKey(row: Glm220Item): string {
  return [
    (row.company_code || "").trim(),
    (row.branch_code || "").trim(),
    (row.dept_code || "").trim(),
    (row.doc_code || "").trim(),
    String(Number(row.seq_no || 0)),
  ].join("::")
}
