import { CompanyOption } from "../_shared/glUtils"

export type Apr410TemplateType = "APR410P" | "APR411P" | "APR412P"

export interface Apr410BranchOption {
  code: string
  name?: string
  thai_name?: string
  eng_name?: string
}

export interface Apr410DocCodeOption {
  code: string
  name?: string
  thai_name?: string
  short_name?: string
}

export interface Apr410LatestVoucher {
  company_code?: string
  branch_code?: string
  doc_code?: string
  doc_no?: number
  doc_no_formatted?: string
  doc_date_formatted?: string
}

export interface Apr410MetaResponse {
  companies?: CompanyOption[]
  branches?: Apr410BranchOption[]
  doc_codes?: Apr410DocCodeOption[]
  years?: string[]
  latest_voucher?: Apr410LatestVoucher | null
}

export interface Apr410VoucherLine {
  seq_no: number
  prefix_code: string
  account_code: string
  full_account_code?: string
  account_name?: string
  narration?: string
  cheque_no?: string
  debit: number
  credit: number
  ref_code?: string
}

export interface Apr410Voucher {
  template_type: Apr410TemplateType
  voucher_prefix?: string
  company_code: string
  company_name?: string
  branch_code: string
  branch_name?: string
  doc_code: string
  doc_name?: string
  doc_no: number
  doc_no_formatted?: string
  doc_date_formatted?: string
  partner_code?: string
  partner_name?: string
  partner_tax_id?: string
  ref_doc_no?: string
  cheque_nos?: string[] | string
  chassis_model?: string
  total_debit: number
  total_credit: number
  lines: Apr410VoucherLine[]
}

export interface Apr410Criteria {
  year: string
  company_code: string
  branch_code: string
  from_doc_code: string
  to_doc_code: string
  from_doc_no: number
  to_doc_no: number
}

export function getApr410VoucherKey(v: Apr410Voucher): string {
  return `${v.company_code}|${v.branch_code}|${v.doc_code}|${v.doc_no}`
}

export function getTemplateThaiTitle(templateType?: string): string {
  if (templateType === "APR411P") return "ใบสำคัญรับ"
  if (templateType === "APR412P") return "ใบสำคัญทั่วไป"
  return "ใบสำคัญจ่าย"
}

export function normalizeChequeList(cheques?: string[] | string | null): string {
  if (!cheques) return ""
  if (Array.isArray(cheques)) {
    return cheques
      .map((c) => String(c || "").trim())
      .filter(Boolean)
      .join(", ")
  }
  return String(cheques).trim()
}
