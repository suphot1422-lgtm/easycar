export interface Glm110CategoryItem {
  status: string
  status_text?: string
  code_id: string
  thai_name: string
  eng_name: string
  short_name?: string
  detail_count?: number
}

export interface Glm110CodeItem {
  status: string
  status_text?: string
  code_id: string
  code_no: string
  thai_name: string
  eng_name: string
  short_name?: string
  val1?: number | string | null
  val2?: number | string | null
}

export type Glm110ModalTab = "detail" | "category"

export interface Glm110DetailForm {
  code_id: string
  code_no: string
  thai_name: string
  eng_name: string
  short_name: string
  val1: string
  val2: string
  status: "A" | "I"
}

export interface Glm110CategoryForm {
  code_id: string
  thai_name: string
  eng_name: string
  short_name: string
  status: "A" | "I"
}
