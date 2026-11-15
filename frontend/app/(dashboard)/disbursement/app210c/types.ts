export interface LookupOption {
  code: string
  name: string
  pending_flag?: boolean
  pending_account_code?: string
  bank_account_code?: string
}

export interface App210Lookups {
  companies: LookupOption[]
  branches: LookupOption[]
  banks: LookupOption[]
  vendors: LookupOption[]
  accounts: LookupOption[]
  next_gl_voucher_no: number
  period: string
}

export interface App210ChequeItem {
  row_key: string
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  department: string
  cheque_no: string
  cheque_date: string
  cheque_date_num: number
  vendor_code: string
  vendor_name: string
  amount: number
  clear_status: string
  status_label: string
  cheque_status: string
  cheque_status_label: string
  bank_code: string
  bank_name: string
  payin_type: string
  payin_type_label: string
  note_type: string
  note_type_label: string
  payment_voucher_no: number | null
  payment_date: string
  payment_date_num: number
  clear_date: string
  clear_date_num: number
  gl_voucher_no: number | null
  invoice_count: number
  narrative: string
}

export interface App210SettledInvoice {
  seq_no: number
  doc_code: string
  invoice_no: string
  invoice_date: string
  department: string
  amount: number
  narrative: string
}

export interface App210GlLine {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  cheque_no: string
  debit_amount: number
  credit_amount: number
  narrative: string
}

export interface App210FormState {
  company_code: string
  branch_code: string
  department: string
  fiscal_year: number
  period: string
  cheque_no: string
  cheque_date: string
  cheque_date_num: number
  payin_type: string
  bank_code: string
  bank_name: string
  note_type: string
  cheque_status: string
  clear_status: string
  clear_date: string
  amount: number
  vendor_code: string
  vendor_name: string
  payment_voucher_no: number | null
  payment_date: string
  gl_voucher_no: number | null
  next_gl_voucher_no: number
  narrative: string
}

export interface App210ChangeFormState {
  cheque_status: string
  new_cheque_date: string
  new_payin_type: string
  new_bank_code: string
  new_cheque_no: string
}

export const LOCKED_INPUT_CLS =
  "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/80 font-bold opacity-100 [&:disabled]:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"

export const ERR_INPUT_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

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

export function getTodayDmy(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear() % 100).padStart(2, "0")
  return `${dd}/${mm}/${yy}`
}

export function getFirstOfMonthDmy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear() % 100).padStart(2, "0")
  return `01/${mm}/${yy}`
}

export function thaiBahtText(amount: number): string {
  const num = Math.abs(Number(amount || 0))
  if (num === 0) return "ศูนย์บาทถ้วน"
  const fixed = num.toFixed(2)
  const [intPart, decPart] = fixed.split(".")
  const digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]
  const readSection = (str: string): string => {
    let out = ""
    const len = str.length
    for (let i = 0; i < len; i++) {
      const d = Number(str[i])
      const pos = len - i - 1
      if (d === 0) continue
      if (pos === 0 && d === 1 && len > 1) out += "เอ็ด"
      else if (pos === 1 && d === 2) out += "ยี่สิบ"
      else if (pos === 1 && d === 1) out += "สิบ"
      else out += digits[d] + positions[pos]
    }
    return out
  }
  let baht = ""
  let rem = intPart
  while (rem.length > 0) {
    const take = rem.length > 6 ? rem.length - 6 : rem.length
    const chunk = rem.slice(0, take)
    rem = rem.slice(take)
    const text = readSection(chunk)
    if (text) baht += text + (rem.length > 0 ? "ล้าน" : "")
  }
  const satangNum = Number(decPart)
  const satang = satangNum > 0 ? `${readSection(String(satangNum))}สตางค์` : "ถ้วน"
  return `${baht || "ศูนย์"}บาท${satang}`
}
