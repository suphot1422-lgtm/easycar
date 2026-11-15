export interface LookupOption {
  code: string
  name: string
  addr1?: string
  addr2?: string
  addr3?: string
  credit_days?: number
  income_type?: string
  wht_rate?: number
  rate?: number
  account_no?: string
  chassis?: string
}

export interface Apm210Lookups {
  companies: LookupOption[]
  branches: LookupOption[]
  departments: LookupOption[]
  banks: LookupOption[]
  vendors: LookupOption[]
  accounts: LookupOption[]
  currencies: LookupOption[]
  vat_types: LookupOption[]
  income_types?: LookupOption[]
  cutoff_date?: string
  cutoff_yymmdd?: number
}

export interface Apm210CashPaymentListItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  pv_type: string
  payment_no: number
  payment_date: string
  ref_invoice_no: string
  vendor_code: string
  payee_name: string
  bank_code: string
  cheque_no: string
  department: string
  payment_type: string
  total_amount: number
  net_amount: number
  narrative: string
}

export interface PendingInvoiceItem {
  company_code?: string
  branch_code: string
  dept_code: string
  fiscal_year: number
  doc_code?: string
  invoice_no: string
  po_no?: number
  tax_date: string
  tax_date_raw?: number
  due_date?: string
  credit_days?: number
  currency: string
  exchange_rate?: number
  amount: number
  balance: number
  vat_flag?: string
  vat_rate?: number
  bank_code?: string
}

export interface InvoiceAllocation extends PendingInvoiceItem {
  selected: boolean
  amount_paid: number
  discount: number
  income_type?: string
  wht_rate?: number
  wht1: number
  wht2: number
  seq_no: number
}

export interface VatLinkData {
  action_type: string
  record_type: string
  doc_type_code?: string
  branch_code: string
  department: string
  tax_invoice_no: string
  tax_invoice_date: string
  vendor_code: string
  account_code: string
  serial_no: string
  currency_code: string
  currency_rate: number
  currency_amount: number
  amount_bht: number
  vat_flag: string
  vat_amount: number
  vat_type: string
  vat_percent: number
}

export interface GlEntryLine {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  cheque_no: string
  debit_amount: number
  credit_amount: number
  status: string
  narrative: string
  link_flag: string
  vat_link?: VatLinkData | null
}

export interface Apm210DetailResponse {
  header: {
    status: string
    pv_type: string
    fiscal_year: number
    period: string
    company_code: string
    company_name: string
    company_addr1?: string
    company_addr2?: string
    company_tax_id?: string
    branch_code: string
    payment_no: number
    cash_receipt_no: string
    payment_date: string
    vendor_code: string
    payee_name: string
    vendor_addr1: string
    vendor_addr2: string
    vendor_enm: string
    credit_days: number
    payment_type: string
    amount: number
    bank_code: string
    payin_type: string
    cheque_no: string
    cheque_date: string
    department: string
    narrative: string
    gl_doc_code: string
  }
  invoices: Array<{
    doc_code: string
    line_doc_code: string
    rgs_seq?: number
    invoice_no: string
    po_no?: number
    seq_no: number
    department: string
    invoice_date: string
    due_date: string
    invoice_amount: number
    invoice_balance: number
    pay_amount: number
    currency_code: string
    currency_rate: number
  }>
  gl_entries: GlEntryLine[]
}

export function formatMoney(val: number | string | undefined | null): string {
  const n = Number(val || 0)
  if (!Number.isFinite(n)) return "0.00"
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatDocNo6(no: number | string | undefined | null): string {
  const s = String(no ?? "").trim()
  if (!s) return ""
  const digits = s.replace(/\D/g, "")
  if (!digits) return s
  return digits.padStart(6, "0")
}

export function thaiBahtText(amount: number): string {
  const num = Math.abs(Number(amount || 0))
  const fixed = num.toFixed(2)
  const [intPart, decPart] = fixed.split(".")
  const digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const readInt = (s: string): string => {
    const clean = s.replace(/^0+/, "")
    if (!clean) return ""
    let res = ""
    const n = clean.length
    for (let i = 0; i < n; i++) {
      const d = Number(clean[i])
      const pos = (n - i - 1) % 6
      const isMillion = n - i - 1 >= 6 && pos === 0
      if (d !== 0) {
        if (pos === 1 && d === 1) res += "สิบ"
        else if (pos === 1 && d === 2) res += "ยี่สิบ"
        else if (pos === 0 && d === 1 && n > 1 && clean[i - 1] !== "0") res += "เอ็ด"
        else res += digits[d] + positions[pos]
      }
      if (isMillion) res += "ล้าน"
    }
    return res
  }

  if (Number(intPart) === 0 && Number(decPart) === 0) return "ศูนย์บาทถ้วน"
  let out = Number(intPart) === 0 ? "" : readInt(intPart) + "บาท"
  if (Number(decPart) === 0) out += "ถ้วน"
  else out += readInt(decPart) + "สตางค์"
  return amount < 0 ? "ลบ" + out : out
}

export function paymentTypeLabel(pt: string): string {
  const map: Record<string, string> = {
    "1": "เงินสด",
    "2": "ดร๊าฟ",
    "3": "เช็ค",
    "4": "โอนเงิน / อื่นๆ",
  }
  return map[pt] || pt
}
