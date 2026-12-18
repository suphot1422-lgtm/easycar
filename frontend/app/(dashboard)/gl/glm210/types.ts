import { CompanyOption } from "../_shared/glUtils"

export interface Glm210BranchOption {
  code: string
  name?: string
  thai_name?: string
  eng_name?: string
}

export interface Glm210DocCodeOption {
  code: string
  name?: string
  thai_name?: string
  short_name?: string
}

export interface Glm210MetaResponse {
  companies?: CompanyOption[]
  branches?: Glm210BranchOption[]
  doc_codes?: Glm210DocCodeOption[]
  lock_date_dmy?: string
  lock_date_yymmdd?: number
  years?: string[]
}

export interface Glm210VoucherSummary {
  status: string
  status_text?: string
  company_code: string
  branch_code: string
  year: number
  period: number
  doc_code: string
  doc_name?: string
  doc_no: number
  doc_no_formatted?: string
  doc_date: number
  doc_date_formatted?: string
  batch_no: number
  batch_amount: number
  narration?: string
  ref_code?: string
  total_debit: number
  total_credit: number
  line_count: number
  in_daily_file?: boolean
  is_locked_by_date?: boolean
  is_editable?: boolean
  is_cancellable?: boolean
}

export type SubLedgerLinkType = "N" | "1" | "2" | "3" | "4" | "5" | "6" | "7"
export type PurchaseSalesDocType = "1" | "2" | "3" | "4"
export type VatDocType = "1" | "2"

export interface Glm210PurchaseSalesItem {
  sub_seq?: number
  status?: "A" | "I"
  doc_type: PurchaseSalesDocType
  branch_code: string
  dept_code: string
  tax_invoice_no: string
  tax_invoice_date: string
  vendor_type: string
  partner_code: string
  partner_name: string
  establishment_type: string
  branch_no: string
  tax_id: string
  account_code: string
  account_name?: string
  currency_code: string
  exchange_rate: number
  cur_amount: number
  base_amount: number
  has_vat: "Y" | "N"
  vat_doc_type: VatDocType
  vat_rate: number
  vat_amount: number
}

export interface Glm210SubLedgerMetaOption {
  code: string
  thai_name: string
  eng_name?: string
  short_name?: string
  name?: string
  rate?: number
}

export interface Glm210SubLedgerMeta {
  branches: Glm210SubLedgerMetaOption[]
  departments: Glm210SubLedgerMetaOption[]
  vendor_types: Glm210SubLedgerMetaOption[]
  establishment_types: Glm210SubLedgerMetaOption[]
  currencies: Glm210SubLedgerMetaOption[]
  depreciation_types?: Glm210SubLedgerMetaOption[]
  wht_expense_types?: Glm210SubLedgerMetaOption[]
  default_vat_rate: number
}

export interface Glm210PartnerInfo {
  found: boolean
  code: string
  partner_name?: string
  establishment_type?: string
  branch_no?: string
  tax_id?: string
  vendor_type?: string
  address1?: string
  address2?: string
  address3?: string
  is_walkin?: boolean
  linked_account_code?: string
  linked_account_name?: string
}

export interface Glm210AssetSubtypeOption {
  code: string
  thai_name: string
  next_serial: number
}

export interface Glm210UndisposedAssetOption {
  branch_code: string
  dept_code: string
  asset_group: string
  asset_type: string
  asset_serial: number
  barcode: string
  account_code: string
  account_name: string
  vendor_code: string
  tax_invoice_no: string
  tax_invoice_date_formatted: string
  start_date_formatted: string
  cost_amount: number
  depreciated_amt: number
  net_value: number
  desc1: string
  desc2: string
}

export interface Glm210AssetItem {
  sub_seq?: number
  status?: "A" | "I"
  doc_type: "1" | "2"
  branch_code: string
  dept_code: string
  tax_invoice_no: string
  tax_invoice_date: string
  partner_code: string
  partner_name: string
  account_code: string
  account_name?: string
  asset_group: string
  asset_type: string
  asset_type_name?: string
  asset_serial: number
  barcode?: string
  dep_type: string
  dep_type_name?: string
  start_date: string
  end_date: string
  useful_life: number
  base_amount: number
  salvage_value: number
  depreciated_amt: number
  asset_name: string
  asset_desc2: string
}

export interface Glm210PrepaidItem {
  sub_seq: number
  status: "A" | "I"
  prefix_code: string
  account_code: string
  account_name?: string
  partner_code?: string
  invoice_no?: string
  cheque_no?: string
  amount: number
  due_date: string
  narration: string
  is_posted?: boolean
}

export interface Glm210SubLedgerPayload {
  link_type: SubLedgerLinkType
  doc_type?: PurchaseSalesDocType
  branch_code?: string
  dept_code?: string
  vendor_type?: string
  establishment_type?: string
  branch_no?: string
  account_code?: string
  account_name?: string
  currency_code?: string
  exchange_rate?: number
  cur_amount?: number
  has_vat?: "Y" | "N"
  vat_doc_type?: VatDocType
  status?: "A" | "I"
  items?: Glm210PurchaseSalesItem[]
  partner_code?: string
  partner_name?: string
  tax_id?: string
  tax_invoice_no?: string
  tax_invoice_date?: string
  base_amount?: number
  vat_rate?: number
  vat_amount?: number
  wht_doc_code?: "W01" | "W03" | "W53"
  wht_income_type?: string
  wht_rate?: number
  wht_amount?: number
  asset_group?: string
  asset_type?: string
  asset_type_name?: string
  asset_serial?: number
  asset_name?: string
  asset_desc2?: string
  barcode?: string
  dep_type?: string
  dep_type_name?: string
  start_date?: string
  end_date?: string
  useful_life?: number
  salvage_value?: number
  depreciated_amt?: number
  asset_items?: Glm210AssetItem[]
  pay_date?: string
  cert_date?: string
  payee_name?: string
  address1?: string
  address2?: string
  address3?: string
  address4?: string
  wht_type?: "A" | "B" | "C" | "R"
  wht_doc_no?: number
  expense_type?: string
  prefix_code?: string
  num_months?: number
  narration?: string
  prepaid_items?: Glm210PrepaidItem[]
  remark?: string
}

export interface Glm210LineForm {
  id: string
  seq_no: number
  prefix_code: string
  prefix_name: string
  account_code: string
  full_account_code: string
  account_name: string
  narration: string
  cheque_no: string
  debit: number
  credit: number
  status: "A" | "I"
  link_type: SubLedgerLinkType
  ref_code: string
  ref_doc_code: string
  ref_doc_no: string
  ref_date_formatted: string
  sub_ledger?: Glm210SubLedgerPayload | null
}

export interface Glm210HeaderForm {
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  year: number
  period: number
  batch_no: number
  batch_amount: number
  doc_code: string
  doc_name: string
  doc_no: number
  doc_date: string
  ref_code: string
  ref_name: string
  narration: string
  status: "A" | "I"
  in_daily_file: boolean
  is_locked_by_date: boolean
  is_editable: boolean
  is_cancellable: boolean
  is_edit: boolean
}

const CUSTOMER_DOC_CODES = new Set([
  "401", "406", "407", "410", "411", "413", "414", "416",
  "417", "418", "421", "428", "433", "902",
])
const VENDOR_DOC_CODES = new Set([
  "402", "403", "404", "405", "408", "409", "412",
])

export function getCounterpartyMode(docCode: string): "customer" | "vendor" | "none" {
  const code = (docCode || "").trim().toUpperCase()
  if (!code) return "none"
  if (code.startsWith("R") || code.startsWith("C") || CUSTOMER_DOC_CODES.has(code)) {
    return "customer"
  }
  if (code.startsWith("P") || code.startsWith("A") || code.startsWith("T") || VENDOR_DOC_CODES.has(code)) {
    return "vendor"
  }
  return "none"
}

export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

export function getCurrentMonthRange(): { from: string; to: string } {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return { from: `01/${mm}/${yy}`, to: `${dd}/${mm}/${yy}` }
}

export function createBlankLine(seqNo: number): Glm210LineForm {
  return {
    id: `line-${Date.now()}-${seqNo}-${Math.random().toString(36).slice(2, 7)}`,
    seq_no: seqNo,
    prefix_code: "",
    prefix_name: "",
    account_code: "",
    full_account_code: "",
    account_name: "",
    narration: "",
    cheque_no: "",
    debit: 0,
    credit: 0,
    status: "A",
    link_type: "N",
    ref_code: "",
    ref_doc_code: "",
    ref_doc_no: "",
    ref_date_formatted: "",
    sub_ledger: null,
  }
}

export function getVoucherKey(v: Glm210VoucherSummary): string {
  return `${v.year}|${v.company_code}|${v.branch_code}|${v.doc_code}|${v.doc_no}`
}

export function getSubLedgerThaiLabel(linkType?: string): string {
  switch ((linkType || "N").trim().toUpperCase()) {
    case "1":
      return "ระบบซื้อ"
    case "2":
      return "ระบบขาย"
    case "3":
      return "เพิ่มทรัพย์สิน"
    case "4":
      return "จำหน่ายทรัพย์สิน"
    case "5":
      return "หัก ณ ที่จ่าย (จ่าย)"
    case "6":
      return "หัก ณ ที่จ่าย (รับ)"
    case "7":
      return "จ่ายล่วงหน้า"
    default:
      return ""
  }
}
