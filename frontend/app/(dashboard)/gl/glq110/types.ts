export type GLQMode = "F1" | "F2" | "F3" | "F4" | "F5"

export interface GlqModeConfig {
  fKey: GLQMode
  shortTitle: string
  thaiTitle: string
  subtitle: string
}

export const GLQ_MODE_CONFIG: Record<GLQMode, GlqModeConfig> = {
  F1: {
    fKey: "F1",
    shortTitle: "ผังบัญชี",
    thaiTitle: "รายละเอียดผังบัญชี",
    subtitle: "แสดงรหัสบัญชี ชื่อบัญชีภาษาไทย ภาษาอังกฤษ ลักษณะบัญชี และประเภตรงบการเงิน",
  },
  F2: {
    fKey: "F2",
    shortTitle: "แยกประเภทตามเอกสาร",
    thaiTitle: "แยกประเภทตามเอกสาร",
    subtitle: "แสดงรายการบันทึกบัญชีเรียงตามเลขที่เอกสาร วันที่ หน่วยงาน รหัสบัญชี เดบิต และเครดิต",
  },
  F3: {
    fKey: "F3",
    shortTitle: "แยกประเภทตามรหัสบัญชี",
    thaiTitle: "แยกประเภทตามรหัสบัญชี",
    subtitle: "แสดงยอดยกมา รายการเคลื่อนไหวในงวด และยอดคงเหลือของรหัสบัญชีที่เลือก",
  },
  F4: {
    fKey: "F4",
    shortTitle: "งบทดลองตามแผนก",
    thaiTitle: "งบทดลองตามแผนก",
    subtitle: "แสดงยอดประจำงวดและยอดสะสมต้นปีจำแนกตามรหัสหน่วยงานหรือแผนก",
  },
  F5: {
    fKey: "F5",
    shortTitle: "งบทดลองตามบริษัท",
    thaiTitle: "งบทดลองตามบริษัท",
    subtitle: "แสดงงบทดลองรวมระดับบริษัท (รวมยอดทุกหน่วยงาน) เรียงตามรหัสบัญชี พร้อมยอดประจำงวดและยอดสะสมต้นปี",
  },
}

export const GLQ_MODES: GLQMode[] = ["F1", "F2", "F3", "F4", "F5"]

export interface GlqCompanyOption {
  code: string
  thai_name?: string
  eng_name?: string
  name?: string
}

export interface GlqBranchOption {
  code: string
  thai_name?: string
  name?: string
}

export interface GlqPrefixOption {
  raw_code: string
  formatted_code: string
  thai_name?: string
  eng_name?: string
}

export interface GlqDocCodeOption {
  doc_code: string
  thai_name?: string
  eng_name?: string
  tx_count?: number
  voucher_count?: number
}

export interface GlqMetadataResponse {
  company_code?: string
  companies?: GlqCompanyOption[]
  branches?: GlqBranchOption[]
  prefixes?: GlqPrefixOption[]
  doc_codes?: GlqDocCodeOption[]
  years?: (string | number)[]
  default_year?: string | number
  default_period?: number
}

export interface GlqSummaryMeta {
  docCodeName?: string
  distinctVouchers?: number
  totalDebit?: number
  totalCredit?: number
  accountThaiName?: string
  accountEngName?: string
  formattedAccountCode?: string
  balanceForward?: number
  balanceLeft?: number
  prefixName?: string
  totalCurrentDebit?: number
  totalCurrentCredit?: number
  totalYtdDebit?: number
  totalYtdCredit?: number
}

export interface GlqRow {
  status?: string
  status_text?: string
  // F1 fields
  full_account_code?: string
  compact_account_code?: string
  account_code?: string
  thai_name?: string
  eng_name?: string
  display_name?: string
  act_code?: string
  ac_code?: string
  act_label?: string
  stt_code?: string
  st_code?: string
  sc_code?: string
  stt_label?: string
  is_posting_account?: boolean
  level?: number
  // F2 / F3 fields
  row_type?: "BALANCE_FORWARD" | "TRANSACTION" | "BALANCE_LEFT" | string
  company_code?: string
  branch_code?: string
  year?: number | string
  period?: number
  doc_code?: string
  doc_no?: number | string
  seq_no?: number
  display_doc_no?: string
  doc_date_formatted?: string
  display_doc_date?: string
  display_date?: string
  prefix_code?: string
  prefix_code_raw?: string
  prefix_name?: string
  account_name?: string
  description?: string
  narration?: string
  debit?: number
  credit?: number
  running_balance?: number
  is_first_in_voucher?: boolean
  // F4 / F5 fields
  current_month_amount?: number
  ytd_amount?: number
  brought_forward?: number
  // Client-annotated grouping
  groupIndex?: number
  isFirstInGroup?: boolean
  suppressedDocNo?: string
  suppressedDocDate?: string
}

export interface GlqNavSnapshot {
  mode: GLQMode
  companyCode: string
  branchCode: string
  year: string
  period: number
  accountCode: string
  prefixCode: string
  docCode: string
  docNo: string
  searchInput: string
  page: number
  selectedRowKey: string | null
  label: string
}

export interface GlqVoucherModalState {
  open: boolean
  docCode: string
  docNo: number | string
  branchCode: string
}

export interface GlqAccountModalState {
  open: boolean
  accountCode: string
}
