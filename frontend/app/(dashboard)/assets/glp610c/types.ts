export interface Glp610Line {
  doc_no: number
  seq: number
  doc_date: string
  narration: string
  prefix_display: string
  account_code: string
  account_name_th: string
  account_name_en: string
  dcr: "D" | "C"
  debit: number
  credit: number
}

export interface Glp610Document {
  doc_no: number
  asset_group: string
  asset_group_name: string
  doc_date: string
  total_debit: number
  total_credit: number
  lines: Glp610Line[]
}

export interface Glp610Status {
  companies: { code: string; name: string }[]
  company_code: string
  period: string
  already_posted: boolean
  posted_doc_count: number
  posted_line_count: number
  posted_total_debit: number
  posted_total_credit: number
  posted_doc_nos: number[]
}

export interface Glp610Result {
  status: string
  is_preview: boolean
  message?: string
  company_code: string
  company_name_th: string
  company_name_en: string
  period: string
  doc_date_display: string
  doc_code: string
  report_lang?: string
  asset_count: number
  documents_count: number
  lines_written?: number
  total_lines: number
  total_debit: number
  total_credit: number
  documents: Glp610Document[]
}

export function getDefaultGlp610Period(): { period: string; month: number; year: number } {
  const now = new Date()
  const month = now.getMonth() + 1
  const year = Number(String(now.getFullYear()).slice(-2))
  return {
    period: `${String(month).padStart(2, "0")}/${String(year).padStart(2, "0")}`,
    month,
    year,
  }
}
