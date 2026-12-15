export interface Glm120OrgItem {
  status: string
  status_text?: string
  company_code: string
  div_code: string
  dep_code: string
  sec_code: string
  prefix_code: string
  level: number
  level_label?: string
  thai_name: string
  eng_name: string
  display_name?: string
}

export interface Glm120OrgForm {
  company_code: string
  div_code: string
  dep_code: string
  sec_code: string
  thai_name: string
  eng_name: string
  status: "A" | "I"
}

export const ORG_LEVEL_LABEL_MAP: Record<number, string> = {
  1: "บริษัท",
  2: "สาขา",
  3: "ฝ่าย/แผนก",
  4: "หน่วยงานย่อย",
}
