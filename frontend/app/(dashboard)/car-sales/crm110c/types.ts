export interface LookupOption {
  code: string
  name: string
  name_en?: string
  val1?: number
  val2?: number
}

export interface MasterLookups {
  CM: LookupOption[]
  BN: LookupOption[]
  PE: LookupOption[]
  NA: LookupOption[]
  NT: LookupOption[]
  RL: LookupOption[]
  ST: LookupOption[]
  OC: LookupOption[]
  PS: LookupOption[]
  BU: LookupOption[]
  CR: LookupOption[]
  OB: LookupOption[]
  BD: LookupOption[]
  BK: LookupOption[]
  RT: LookupOption[]
}

export interface CarIdCardItem {
  seq: number
  card_code: string
  card_type_name?: string
  card_no: string
  issue_date: string
  expire_date: string
  issue_place: string
  status: string
}

export interface CarCustomer {
  customer_no: number
  customer_code: string
  entity_type: string
  customer_type: string
  prefix: string
  first_name: string
  last_name: string
  customer_name_thai: string
  company_code?: string
  branch_code?: string
  gender: string
  marital_status: string
  birth_date: string
  nationality: string
  race: string
  religion: string
  customer_status: string
  id_card: string
  tax_id: string
  phone: string
  telephone: string
  reg_address1: string
  reg_address2: string
  reg_zipcode: string
  address_line1: string
  occupation: string
  position: string
  salary: number
  status: string
}

export interface CustomerFormState {
  customer_no: number | null
  company_code: string
  branch_code: string
  entity_type: string
  prefix: string
  first_name: string
  last_name: string
  status: string
  gender: string
  marital_status: string
  birth_date: string
  nationality: string
  race: string
  religion: string
  customer_status: string
  reg_address1: string
  reg_address2: string
  reg_zipcode: string
  phone: string
  id_card: string
  spouse_first_name: string
  spouse_last_name: string
  spouse_birth_date: string
  spouse_working: string
  spouse_income: number
  children_studying: number
  children_not_studying: number
  employment_type: string
  occupation_code: string
  position: string
  business_type: string
  salary: number
  bonus: number
  other_income: number
  expenses: number
  workplace_name: string
  workplace_address1: string
  workplace_address2: string
  workplace_zipcode: string
  workplace_phone: string
  hire_date: string
  id_cards: CarIdCardItem[]
  cur_address1: string
  cur_address2: string
  cur_zipcode: string
  cur_phone: string
  residence_start_date: string
  residence_status: string
  monthly_rent: number
  doc_address1: string
  doc_address2: string
  doc_zipcode: string
  doc_phone: string
  vehicle_purpose: string
  vehicle_brand: string
  leasing_company: string
  monthly_installment: number
  credit_card_code: string
  reference_person: string
  reference_relation: string
  reference_address1: string
  reference_address2: string
  reference_phone: string
}

export const DEFAULT_LOOKUPS: MasterLookups = {
  CM: [{ code: '99', name: 'บ.ระยองอีซูซุเซลส์ จก.' }],
  BN: [{ code: '00', name: 'สำนักงานใหญ่' }],
  PE: [
    { code: '1', name: 'นาย' },
    { code: '2', name: 'นาง' },
    { code: '3', name: 'น.ส.' },
    { code: '4', name: 'บจก.' },
    { code: '5', name: 'หจก.' },
  ],
  NA: [
    { code: 'THA', name: 'ไทย' },
    { code: 'FGN', name: 'ต่างชาติ' },
  ],
  NT: [
    { code: 'THA', name: 'ไทย' },
    { code: 'FGN', name: 'ต่างชาติ' },
  ],
  RL: [
    { code: '001', name: 'พุทธ' },
    { code: '002', name: 'อิสลาม' },
    { code: '003', name: 'คริสต์' },
  ],
  ST: [
    { code: '01', name: 'ปกติ' },
    { code: '02', name: 'ติดตาม' },
  ],
  OC: [{ code: '01', name: 'พนักงานบริษัท' }],
  PS: [{ code: '001', name: 'พนักงาน' }],
  BU: [{ code: '01', name: 'ค้าขาย' }],
  CR: [
    { code: '001', name: 'บัตรประจำตัวประชาชน' },
    { code: '002', name: 'บัตรประจำตัวผู้เสียภาษี' },
    { code: '003', name: 'บัตรประกันสังคม' },
  ],
  OB: [{ code: '01', name: 'ใช้งานทั่วไป' }],
  BD: [{ code: '01', name: 'อีซูซุ' }],
  BK: [{ code: '001', name: 'ธนาคารกรุงเทพ' }],
  RT: [
    { code: '01', name: 'บิดา/มารดา' },
    { code: '02', name: 'พี่น้อง' },
    { code: '03', name: 'ญาติผู้ใหญ่' },
  ],
}

export const EMPTY_FORM: CustomerFormState = {
  customer_no: null,
  company_code: '99',
  branch_code: '00',
  entity_type: '1',
  prefix: '1',
  first_name: '',
  last_name: '',
  status: 'A',
  gender: 'M',
  marital_status: 'S',
  birth_date: '',
  nationality: 'THA',
  race: 'THA',
  religion: '001',
  customer_status: '01',
  reg_address1: '',
  reg_address2: '',
  reg_zipcode: '',
  phone: '',
  id_card: '',
  spouse_first_name: '',
  spouse_last_name: '',
  spouse_birth_date: '',
  spouse_working: 'Y',
  spouse_income: 0,
  children_studying: 0,
  children_not_studying: 0,
  employment_type: 'P',
  occupation_code: '',
  position: '',
  business_type: '',
  salary: 0,
  bonus: 0,
  other_income: 0,
  expenses: 0,
  workplace_name: '',
  workplace_address1: '',
  workplace_address2: '',
  workplace_zipcode: '',
  workplace_phone: '',
  hire_date: '',
  id_cards: [
    {
      seq: 1,
      card_code: '001',
      card_type_name: 'บัตรประจำตัวประชาชน',
      card_no: '',
      issue_date: '',
      expire_date: '',
      issue_place: '',
      status: 'A',
    },
  ],
  cur_address1: '',
  cur_address2: '',
  cur_zipcode: '',
  cur_phone: '',
  residence_start_date: '',
  residence_status: '1',
  monthly_rent: 0,
  doc_address1: '',
  doc_address2: '',
  doc_zipcode: '',
  doc_phone: '',
  vehicle_purpose: '',
  vehicle_brand: '',
  leasing_company: '',
  monthly_installment: 0,
  credit_card_code: '',
  reference_person: '',
  reference_relation: '',
  reference_address1: '',
  reference_address2: '',
  reference_phone: '',
}

export interface AgeYMD {
  years: number
  months: number
  days: number
}

export function calculateAgeYMD(dateStr: string, parseFn: (s: string) => { year: number; month: number; day: number } | null): AgeYMD {
  const parsed = parseFn(dateStr)
  if (!parsed) return { years: 0, months: 0, days: 0 }
  let birthYear = parsed.year
  if (birthYear > 2400) birthYear -= 543
  const now = new Date()
  let years = now.getFullYear() - birthYear
  let months = now.getMonth() + 1 - parsed.month
  let days = now.getDate() - parsed.day
  if (days < 0) {
    months -= 1
    days += new Date(now.getFullYear(), now.getMonth(), 0).getDate()
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0 || years > 130) return { years: 0, months: 0, days: 0 }
  return { years, months, days }
}

export const FIELD_CLS = 'flex items-center gap-2 min-w-0'
export const LABEL_CLS =
  'text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap'
export const INPUT_CLS =
  'h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500'
export const SELECT_CLS =
  'h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500'
export const LOCKED_CLS =
  'text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]'
export const TABLE_INPUT_CLS =
  'h-7 w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-red-500'
