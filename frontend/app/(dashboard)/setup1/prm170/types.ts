export interface Prm170CodeItem {
  code: string
  name: string
  en_name?: string
  va1?: number
  va2?: number
}

export interface Prm170Age {
  years: number
  months: number
  days: number
}

export interface Prm170IdCardRow {
  card_code: string
  card_name: string
  card_no: string
  issue_date: string
  expire_date: string
  issue_place: string
  status: string
}

export interface Prm170Lookups {
  companies: Prm170CodeItem[]
  divisions: Prm170CodeItem[]
  departments: Prm170CodeItem[]
  prefixes: Prm170CodeItem[]
  nationalities: Prm170CodeItem[]
  races: Prm170CodeItem[]
  religions: Prm170CodeItem[]
  educations: Prm170CodeItem[]
  positions: Prm170CodeItem[]
  banks: Prm170CodeItem[]
  card_types: Prm170CodeItem[]
  shifts: Prm170CodeItem[]
  shift_groups: Prm170CodeItem[]
  currencies: Prm170CodeItem[]
  formulas: Prm170CodeItem[]
  fees: Prm170CodeItem[]
}

export interface Prm170EmployeeRow {
  emp_no: number
  emp_code: string
  status: string
  company_code: string
  div_code: string
  dept_code: string
  sec_code: string
  prefix_code: string
  prefix_name: string
  first_name: string
  last_name: string
  full_name: string
  sex: string
  marital_status: string
  birth_date: string
  age: Prm170Age
  nationality: string
  race: string
  religion: string
  address1: string
  address2: string
  zip_code: string
  phone: string
  time_card_no: number
  hire_type: string
  position_code: string
  position_name: string
  probation_months: number
  hire_date: string
  work_age: Prm170Age
  emp_type: string
  pay_type: number
  office_or_factory: string
  emp_calc_class: string
  pay_period_times: number
  pay_method: string
  bank_code: string
  bank_name: string
  bank_account: string
  who_pays_tax: string
  work_status: string
  resign_date: string
  marriage_reg: string
  spouse_first_name: string
  spouse_last_name: string
  marriage_reg_no: string
  marriage_reg_place: string
  spouse_working: string
  separate_tax: string
  children_studying: number
  children_not_studying: number
  education_code: string
  education_major: string
  current_shift: string
  new_shift: string
  current_group: string
  new_group: string
  currency_note: string
  exchange_rate: number
  formula_code: string
  tax_start_date: string
  fee_code: string
  id_cards?: Prm170IdCardRow[]
}

export interface Prm170FormState {
  emp_no: string
  status: string
  company_code: string
  div_code: string
  dept_code: string
  sec_code: string
  prefix_code: string
  first_name: string
  last_name: string
  sex: string
  marital_status: string
  birth_date: string
  nationality: string
  race: string
  religion: string
  address1: string
  address2: string
  zip_code: string
  phone: string
  time_card_no: string
  hire_type: string
  position_code: string
  probation_months: string
  hire_date: string
  emp_type: string
  pay_type: string
  office_or_factory: string
  emp_calc_class: string
  pay_period_times: string
  pay_method: string
  bank_code: string
  bank_account: string
  who_pays_tax: string
  work_status: string
  resign_date: string
  marriage_reg: string
  spouse_first_name: string
  spouse_last_name: string
  marriage_reg_no: string
  marriage_reg_place: string
  spouse_working: string
  separate_tax: string
  children_studying: string
  children_not_studying: string
  education_code: string
  education_major: string
  current_shift: string
  new_shift: string
  current_group: string
  new_group: string
  currency_note: string
  exchange_rate: string
  formula_code: string
  tax_start_date: string
  fee_code: string
}

export const INITIAL_LOOKUPS: Prm170Lookups = {
  companies: [], divisions: [], departments: [], prefixes: [],
  nationalities: [], races: [], religions: [], educations: [],
  positions: [], banks: [], card_types: [], shifts: [],
  shift_groups: [], currencies: [], formulas: [], fees: [],
}

export function makeEmptyForm(nextEmpNo = ""): Prm170FormState {
  return {
    emp_no: nextEmpNo, status: "A", company_code: "99", div_code: "0", dept_code: "", sec_code: "",
    prefix_code: "1", first_name: "", last_name: "", sex: "M", marital_status: "S",
    birth_date: "", nationality: "THA", race: "THA", religion: "001",
    address1: "", address2: "", zip_code: "", phone: "", time_card_no: "",
    hire_type: "P", position_code: "", probation_months: "4", hire_date: "",
    emp_type: "M", pay_type: "3", office_or_factory: "O", emp_calc_class: "",
    pay_period_times: "1", pay_method: "B", bank_code: "", bank_account: "",
    who_pays_tax: "E", work_status: "Y", resign_date: "",
    marriage_reg: "N", spouse_first_name: "", spouse_last_name: "",
    marriage_reg_no: "", marriage_reg_place: "", spouse_working: "N", separate_tax: "Y",
    children_studying: "0", children_not_studying: "0",
    education_code: "", education_major: "",
    current_shift: "", new_shift: "", current_group: "", new_group: "",
    currency_note: "BHT", exchange_rate: "1.0000", formula_code: "", tax_start_date: "", fee_code: "",
  }
}

export function calcAgeFromBeDmy(dmy: string): Prm170Age {
  const parts = (dmy || "").trim().split("/")
  if (parts.length !== 3) return { years: 0, months: 0, days: 0 }
  const d = parseInt(parts[0], 10)
  const m = parseInt(parts[1], 10)
  let y = parseInt(parts[2], 10)
  if (!d || !m || !y) return { years: 0, months: 0, days: 0 }
  if (y > 2400) y -= 543
  const start = new Date(y, m - 1, d)
  const today = new Date()
  if (isNaN(start.getTime()) || start > today) return { years: 0, months: 0, days: 0 }
  let years = today.getFullYear() - start.getFullYear()
  let months = today.getMonth() - start.getMonth()
  let days = today.getDate() - start.getDate()
  if (days < 0) {
    months -= 1
    days += new Date(today.getFullYear(), today.getMonth(), 0).getDate()
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days) }
}
