export interface GlAccountItem {
  status: string
  status_text: string
  company_code: string
  acc_grp: string
  acc_subgrp: string
  acc_type_code: string
  acc_running: string
  account_code: string
  full_account_code: string
  level: number
  level_label: string
  thai_name: string
  eng_name: string
  display_name: string
  act_code: string
  act_label: string
  stt_code: string
  stt_label: string
  category_code?: string
  category_label?: string
}

export interface GlAccountListResponse {
  total: number
  items: GlAccountItem[]
}

export interface GlAccountSavePayload {
  company_code: string
  acc_grp: string
  acc_subgrp: string
  acc_type_code: string
  acc_running: string
  thai_name: string
  eng_name: string
  act_code: string
  stt_code: string
  status: string
}

export const ACCOUNT_GROUP_OPTIONS = [
  { value: "", label: "ทั้งหมด" },
  { value: "A", label: "สินทรัพย์ (หมวด 0–4)" },
  { value: "L", label: "หนี้สิน (หมวด 5–6)" },
  { value: "Q", label: "ส่วนของผู้ถือหุ้น (หมวด 7)" },
  { value: "R", label: "รายได้ (หมวด 8)" },
  { value: "E", label: "ค่าใช้จ่าย (หมวด 9)" },
] as const

export const STATEMENT_TYPE_OPTIONS = [
  { value: "", label: "ทั้งหมด" },
  { value: "B", label: "งบดุล" },
  { value: "P", label: "งบกำไรขาดทุน" },
] as const

export const ACCOUNT_LEVEL_OPTIONS = [
  { value: "", label: "ทั้งหมด" },
  { value: "1", label: "ระดับ 1 หมวด" },
  { value: "2", label: "ระดับ 2 หมวดย่อย" },
  { value: "3", label: "ระดับ 3 ประเภท" },
  { value: "4", label: "ระดับ 4 บัญชีย่อย" },
] as const

export const ACCOUNT_NATURE_OPTIONS = [
  { value: "R", label: "บัญชีจริง" },
  { value: "S", label: "บัญชีจำลอง" },
  { value: "C", label: "บัญชีคงที่" },
  { value: "U", label: "บัญชีพัก" },
] as const

export function getAccountLevelLabel(level: number): string {
  switch (level) {
    case 1:
      return "ระดับ 1 หมวด"
    case 2:
      return "ระดับ 2 หมวดย่อย"
    case 3:
      return "ระดับ 3 ประเภท"
    case 4:
      return "ระดับ 4 บัญชีย่อย"
    default:
      return `ระดับ ${level}`
  }
}

export function getAccountNatureLabel(actCode?: string | null): string {
  const code = (actCode || "").trim().toUpperCase()
  switch (code) {
    case "R":
      return "บัญชีจริง"
    case "S":
      return "บัญชีจำลอง"
    case "C":
      return "บัญชีคงที่"
    case "U":
      return "บัญชีพัก"
    default:
      return "-"
  }
}

export function getStatementTypeLabel(sttCode?: string | null): string {
  const code = (sttCode || "").trim().toUpperCase()
  switch (code) {
    case "B":
      return "งบดุล"
    case "P":
      return "งบกำไรขาดทุน"
    default:
      return "-"
  }
}

export function getAccountRowKey(item: Pick<GlAccountItem, "company_code" | "acc_grp" | "acc_subgrp" | "acc_type_code" | "acc_running">): string {
  return [
    (item.company_code || "").trim(),
    (item.acc_grp || "").trim(),
    (item.acc_subgrp || "").trim(),
    (item.acc_type_code || "").trim(),
    (item.acc_running || "").trim(),
  ].join("|")
}
