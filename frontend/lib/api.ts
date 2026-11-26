const getApiBase = () => {
  if (typeof window !== "undefined") {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return "/api/v1"
    }
  }
  const envUrl = process.env.NEXT_PUBLIC_API_URL
  if (!envUrl || envUrl.includes("localhost:8000")) {
    if (typeof window !== "undefined" && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return "/api/v1"
    }
  }
  if (!envUrl) return "http://localhost:8000/api/v1"
  return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`
}
const API_BASE = getApiBase()

async function fetchAPI<T>(path: string, options?: RequestInit): Promise<T> {
  const base = getApiBase()
  const res = await fetch(`${base}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  })
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Unknown error" }))
    throw new Error(error.detail || `HTTP ${res.status}`)
  }
  return res.json()
}

// ─── Main Code Categories ───────────────────────────────────

export interface MainCodeCategory {
  main_code: string
  thai_name: string | null
  eng_name: string | null
  sub_count: number
  status?: "A" | "I"
}

export interface MainCodeListResponse {
  total: number
  items: MainCodeCategory[]
}

export async function getMainCodes(search?: string): Promise<MainCodeListResponse> {
  const params = search ? `?search=${encodeURIComponent(search)}` : ""
  return fetchAPI(`/codes${params}`)
}

// ─── Sub Codes ──────────────────────────────────────────────

export interface SubCode {
  main_code: string
  sub_code: string
  thai_name: string | null
  eng_name: string | null
  abbreviation: string | null
  description: string | null
  value1: string | null
  value2: string | null
  account1: string | null
  account2: string | null
  date1: string | null
  date2: string | null
  seq_no: string | null
  status: "A" | "I"
  created_by: string | null
  created_date: string | null
  modified_by: string | null
  modified_date: string | null
}

export interface SubCodeListResponse {
  total: number
  page: number
  page_size: number
  items: SubCode[]
}

export interface MainCodeWithSubs extends MainCodeCategory {
  sub_codes: SubCode[]
}

export async function getMainCodeWithSubs(
  mainCode: string,
  params?: { search?: string; status?: string; page?: number; page_size?: number }
): Promise<MainCodeWithSubs> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.status) q.set("status", params.status)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/codes/${mainCode}${qs}`)
}

export async function createSubCode(mainCode: string, data: Partial<SubCode>): Promise<SubCode> {
  return fetchAPI(`/codes/${mainCode}/sub`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateSubCode(
  mainCode: string,
  subCode: string,
  data: Partial<SubCode>
): Promise<SubCode> {
  return fetchAPI(`/codes/${mainCode}/sub/${subCode}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteSubCode(mainCode: string, subCode: string): Promise<void> {
  await fetchAPI(`/codes/${mainCode}/sub/${subCode}`, { method: "DELETE" })
}

export async function createMainCode(data: Partial<MainCodeCategory>): Promise<MainCodeCategory> {
  return fetchAPI(`/codes`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateMainCode(
  mainCode: string,
  data: Partial<MainCodeCategory>
): Promise<MainCodeCategory> {
  return fetchAPI(`/codes/${mainCode}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteMainCode(mainCode: string): Promise<void> {
  await fetchAPI(`/codes/${mainCode}`, { method: "DELETE" })
}

// ─── Setup Document Numbers ───────────────────────────────

export interface SetupDocumentNumber {
  company: string
  branch: string
  doc_code: string
  year: number
  prefix1: string | null
  prefix2: string | null
  status: "A" | "I"
  n01: number
  n02: number
  n03: number
  n04: number
  n05: number
  n06: number
  n07: number
  n08: number
  n09: number
  n10: number
  n11: number
  n12: number
  created_by?: string | null
  created_date?: string | null
  modified_by?: string | null
  modified_date?: string | null
}

export interface SetupDocumentNumberListResponse {
  total: number
  page: number
  page_size: number
  items: SetupDocumentNumber[]
}

export async function getDocNumbers(params?: {
  search?: string
  company?: string
  branch?: string
  page?: number
  page_size?: number
}): Promise<SetupDocumentNumberListResponse> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.company) q.set("company", params.company)
  if (params?.branch) q.set("branch", params.branch)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/doc-numbers${qs}`)
}

export async function getDocNumber(
  company: string,
  branch: string,
  doc_code: string,
  year: number
): Promise<SetupDocumentNumber> {
  return fetchAPI(`/doc-numbers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(doc_code)}/${year}`)
}

export async function createDocNumber(data: Partial<SetupDocumentNumber>): Promise<SetupDocumentNumber> {
  return fetchAPI(`/doc-numbers`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateDocNumber(
  company: string,
  branch: string,
  doc_code: string,
  year: number,
  data: Partial<SetupDocumentNumber>
): Promise<SetupDocumentNumber> {
  return fetchAPI(`/doc-numbers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(doc_code)}/${year}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteDocNumber(
  company: string,
  branch: string,
  doc_code: string,
  year: number
): Promise<void> {
  await fetchAPI(`/doc-numbers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(doc_code)}/${year}`, {
    method: "DELETE",
  })
}

// ─── Setup Products ──────────────────────────────────────────

export interface SetupProduct {
  company: string
  item_no: string
  thai_name_line1: string | null
  thai_name_line2: string | null
  eng_name_line1: string | null
  eng_name_line2: string | null
  
  unit_name_th1: string | null
  unit_name_th2: string | null
  unit_name_th3: string | null
  unit_name_en1: string | null
  unit_name_en2: string | null
  unit_name_en3: string | null
  
  conv_qty1: number
  conv_qty2: number
  
  std_cost1: number
  std_cost2: number
  std_cost3: number
  
  avg_cost1: number
  avg_cost2: number
  avg_cost3: number
  
  price1: number
  price2: number
  price3: number
  
  crit_stock1: number
  crit_stock2: number
  crit_stock3: number
  def_whs: string | null
  
  pct_commission: number
  discount_code: string | null
  bom_level: number
  cal_depreciation: "Y" | "N"
  depreciation_years: number
  
  item_class: string | null
  sub_item_class: string | null
  item_series: string | null
  acc_code: string | null
  
  lot_process: "Y" | "N"
  lot_calculation_method: "1" | "2" | "3"
  update_stock: "Y" | "N"
  status: "A" | "I"
  
  created_by?: string | null
  created_date?: string | null
  modified_by?: string | null
  modified_date?: string | null
}

export interface SetupProductListResponse {
  total: number
  page: number
  page_size: number
  items: SetupProduct[]
}

export async function getProducts(params?: {
  search?: string
  company?: string
  item_class?: string
  page?: number
  page_size?: number
}): Promise<SetupProductListResponse> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.company) q.set("company", params.company)
  if (params?.item_class) q.set("item_class", params.item_class)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/products${qs}`)
}

export async function getProduct(
  company: string,
  item_no: string
): Promise<SetupProduct> {
  return fetchAPI(`/products/${encodeURIComponent(company)}/${encodeURIComponent(item_no)}`)
}

export async function createProduct(data: Partial<SetupProduct>): Promise<SetupProduct> {
  return fetchAPI(`/products`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateProduct(
  company: string,
  item_no: string,
  data: Partial<SetupProduct>
): Promise<SetupProduct> {
  return fetchAPI(`/products/${encodeURIComponent(company)}/${encodeURIComponent(item_no)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteProduct(
  company: string,
  item_no: string
): Promise<void> {
  await fetchAPI(`/products/${encodeURIComponent(company)}/${encodeURIComponent(item_no)}`, {
    method: "DELETE",
  })
}

// ─── Setup Vendors ──────────────────────────────────────────

export interface SetupVendor {
  company?: string
  branch?: string
  vend_no: string
  status: string | null
  vend_name_en: string | null
  vend_name_th: string | null
  pre_name: string | null
  addr1: string | null
  addr2: string | null
  addr3: string | null
  region_code: string | null
  area_code: string | null
  sub_area_code: string | null
  amphur_code: string | null
  zip_code: string | null
  vend_type: string | null
  contact1: string | null
  contact2: string | null
  order_type: string | null
  start_date_raw: number | null
  tax_id: string | null
  tax_type: string | null
  type_income: string | null
  type_income2: string | null
  pct_tax: number | null
  bank_code: string | null
  bank_acc_no: string | null
  beneficiary_chg: string | null
  migrated_at?: string | null
}

export interface SetupVendorListResponse {
  total: number
  page: number
  page_size: number
  items: SetupVendor[]
}

export async function getVendors(params?: {
  search?: string
  company?: string
  branch?: string
  page?: number
  page_size?: number
}): Promise<SetupVendorListResponse> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/iszdta/vendors${qs}`)
}

export async function getVendor(
  company: string,
  branch: string,
  vend_no: string
): Promise<SetupVendor> {
  return fetchAPI(`/iszdta/vendors/${encodeURIComponent(vend_no)}`)
}

export async function createVendor(data: Partial<SetupVendor>): Promise<SetupVendor> {
  return fetchAPI(`/iszdta/vendors`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateVendor(
  company: string,
  branch: string,
  vend_no: string,
  data: Partial<SetupVendor>
): Promise<SetupVendor> {
  return fetchAPI(`/iszdta/vendors/${encodeURIComponent(vend_no)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteVendor(
  company: string,
  branch: string,
  vend_no: string
): Promise<void> {
  await fetchAPI(`/iszdta/vendors/${encodeURIComponent(vend_no)}`, {
    method: "DELETE",
  })
}

// ─── Setup Customers ────────────────────────────────────────

export interface SetupCustomer {
  company: string
  branch: string
  cust_no: string
  cust_name_en: string | null
  cust_name_th: string | null

  addr1_th_line1: string | null
  addr1_th_line2: string | null
  addr1_en_line1: string | null
  addr1_en_line2: string | null
  zip_code1: string | null
  tel_no1: string | null

  addr2_th_line1: string | null
  addr2_th_line2: string | null
  addr2_en_line1: string | null
  addr2_en_line2: string | null
  zip_code2: string | null
  tel_no2: string | null

  addr3_th_line1: string | null
  addr3_th_line2: string | null
  addr3_en_line1: string | null
  addr3_en_line2: string | null
  zip_code3: string | null
  tel_no3: string | null

  product_ship_to: string | null
  document_ship_to: string | null

  region_code: string | null
  area_code: string | null
  sub_area_code: string | null
  divided_sub_area_code: string | null
  
  cust_type: string | null
  salesman_code: string | null
  contact_person: string | null
  currency_type: string | null
  ship_to_cust: string | null
  ship_by: string | null
  
  tax_id: string | null
  head_office: "Y" | "N"
  branch_no: string | null
  acc_code: string | null
  start_date: string | null
  status: "A" | "I"

  created_by?: string | null
  created_date?: string | null
  modified_by?: string | null
  modified_date?: string | null
}

export interface SetupCustomerListResponse {
  total: number
  page: number
  page_size: number
  items: SetupCustomer[]
}

export async function getCustomers(params?: {
  search?: string
  company?: string
  branch?: string
  page?: number
  page_size?: number
}): Promise<SetupCustomerListResponse> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.company) q.set("company", params.company)
  if (params?.branch) q.set("branch", params.branch)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/customers${qs}`)
}

export async function getCustomer(
  company: string,
  branch: string,
  cust_no: string
): Promise<SetupCustomer> {
  return fetchAPI(`/customers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(cust_no)}`)
}

export async function createCustomer(data: Partial<SetupCustomer>): Promise<SetupCustomer> {
  return fetchAPI(`/customers`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateCustomer(
  company: string,
  branch: string,
  cust_no: string,
  data: Partial<SetupCustomer>
): Promise<SetupCustomer> {
  return fetchAPI(`/customers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(cust_no)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteCustomer(
  company: string,
  branch: string,
  cust_no: string
): Promise<void> {
  await fetchAPI(`/customers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(cust_no)}`, {
    method: "DELETE",
  })
}

// ─── Red License Plates ───────────────────────────────────────

export interface SetupRedPlate {
  company: string
  branch: string
  plate_no: string
  province: string
  region: string | null
  book_no: string | null
  plate_status: string | null
  available: "Y" | "N"
  memo: string | null
  status: "A" | "I"

  created_by?: string | null
  created_date?: string | null
  modified_by?: string | null
  modified_date?: string | null
}

export interface SetupRedPlateListResponse {
  total: number
  page: number
  page_size: number
  items: SetupRedPlate[]
}

export async function getRedPlates(params?: {
  search?: string
  company?: string
  branch?: string
  available?: string
  page?: number
  page_size?: number
}): Promise<SetupRedPlateListResponse> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.company) q.set("company", params.company)
  if (params?.branch) q.set("branch", params.branch)
  if (params?.available) q.set("available", params.available)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/red-plates${qs}`)
}

export async function getRedPlate(
  company: string,
  branch: string,
  plate_no: string,
  province: string
): Promise<SetupRedPlate> {
  return fetchAPI(
    `/red-plates/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(plate_no)}/${encodeURIComponent(province)}`
  )
}

export async function createRedPlate(data: Partial<SetupRedPlate>): Promise<SetupRedPlate> {
  return fetchAPI(`/red-plates`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateRedPlate(
  company: string,
  branch: string,
  plate_no: string,
  province: string,
  data: Partial<SetupRedPlate>
): Promise<SetupRedPlate> {
  return fetchAPI(
    `/red-plates/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(plate_no)}/${encodeURIComponent(province)}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    }
  )
}

export async function deleteRedPlate(
  company: string,
  branch: string,
  plate_no: string,
  province: string
): Promise<void> {
  await fetchAPI(
    `/red-plates/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(plate_no)}/${encodeURIComponent(province)}`,
    {
      method: "DELETE",
    }
  )
}

// ─── Company Tax Registry ────────────────────────────────────

export interface SetupCompanyTax {
  company: string
  branch: string
  company_name_th: string | null
  company_name_en: string | null
  tax_addr1: string | null
  tax_addr2: string | null
  tax_id: string | null
  status: "A" | "I"

  created_by?: string | null
  created_date?: string | null
  modified_by?: string | null
  modified_date?: string | null
}

export interface SetupCompanyTaxListResponse {
  total: number
  page: number
  page_size: number
  items: SetupCompanyTax[]
}

export async function getCompanyTaxes(params?: {
  search?: string
  company?: string
  branch?: string
  page?: number
  page_size?: number
}): Promise<SetupCompanyTaxListResponse> {
  const q = new URLSearchParams()
  if (params?.search) q.set("search", params.search)
  if (params?.company) q.set("company", params.company)
  if (params?.branch) q.set("branch", params.branch)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/company-tax${qs}`)
}

export async function getCompanyTax(
  company: string,
  branch: string
): Promise<SetupCompanyTax> {
  return fetchAPI(
    `/company-tax/${encodeURIComponent(company)}/${encodeURIComponent(branch)}`
  )
}

export async function createCompanyTax(data: Partial<SetupCompanyTax>): Promise<SetupCompanyTax> {
  return fetchAPI(`/company-tax`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function updateCompanyTax(
  company: string,
  branch: string,
  data: Partial<SetupCompanyTax>
): Promise<SetupCompanyTax> {
  return fetchAPI(
    `/company-tax/${encodeURIComponent(company)}/${encodeURIComponent(branch)}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    }
  )
}

export async function deleteCompanyTax(
  company: string,
  branch: string
): Promise<void> {
  await fetchAPI(
    `/company-tax/${encodeURIComponent(company)}/${encodeURIComponent(branch)}`,
    {
      method: "DELETE",
    }
  )
}

// ─── Accounts Payable (APSRC / APQ110) ───────────────────────

export interface ApVendorItem {
  status: string
  vendor_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  address3: string
  full_address: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  zip_code: string
  vendor_type: string
  contact_person: string
  order_type: string
  start_date: number | null
  start_date_formatted: string
}

export interface ApVendorListResponse {
  total: number
  items: ApVendorItem[]
  limit: number
  offset: number
}

export interface ApVendorFixInfo {
  status: string
  vendor_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  address3: string
  region_code: string
  region_name: string
  area_code: string
  area_name: string
  sub_area_code: string
  amphur_code: string
  zip_code: string
  vendor_type: string
  vendor_type_name: string
  contact_person: string
  order_type: string
  order_type_desc: string
  start_date: number | null
  start_date_formatted: string
}

export interface ApOutstandingItem {
  status: string
  vendor_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  po_no: number | null
  payment_type: string
  bank_code: string
  cheque_no: string
  cheque_due_date: number | null
  cheque_due_date_formatted: string
  doc_due_date: number | null
  doc_due_date_formatted: string
  doc_amount: number
  balance_amount: number
}

export interface ApOutstandingResponse {
  vendor_code: string
  count: number
  total_doc_amount: number
  total_balance_amount: number
  items: ApOutstandingItem[]
}

export interface ApStatementItem {
  status: string
  vendor_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  po_no: number | null
  payment_type: string
  bank_code: string
  cheque_no: string
  cheque_due_date: number | null
  cheque_due_date_formatted: string
  doc_due_date: number | null
  doc_due_date_formatted: string
  dr_cr_amount: number
  balance_amount: number
  running_balance: number
}

export interface ApStatementResponse {
  vendor_code: string
  count: number
  total_dr_cr: number
  ending_balance: number
  items: ApStatementItem[]
}

export interface ApPoOutstandingItem {
  account_type: string
  po_no: number
  po_date: number
  po_date_formatted: string
  vendor_code: string
  serial_no: string
  product_code: string
  po_qty1: number
  po_qty2: number
  balance_qty1: number
  balance_qty2: number
  unit_cost1: number
}

export interface ApPoOutstandingResponse {
  vendor_code: string
  count: number
  items: ApPoOutstandingItem[]
}

export interface ApPoStatementItem {
  account_type: string
  doc_code: string
  doc_po_no: number
  doc_date: number
  doc_date_formatted: string
  serial_no: string
  product_code: string
  qty1: number
  qty2: number
  received_qty1: number
  received_qty2: number
  balance_qty1: number
  balance_qty2: number
}

export interface ApPoStatementResponse {
  vendor_code: string
  count: number
  items: ApPoStatementItem[]
}

export interface ApSummaryResponse {
  vendor_code: string
  vendor_name: string
  balance_forward: number
  mtd_receipt_voucher: number
  mtd_payment: number
  mtd_debit_note: number
  mtd_credit_note: number
  mtd_adjustment: number
  post_date_cheque_bal: number
  unclear_cheque_bal: number
  cheque_return_bal: number
  advance_debit_note: number
  advance_credit_note: number
  advance_payment_bal: number
  ytd_po: number
  ytd_payment: number
  total_balance: number
}

export interface ApAgingResponse {
  vendor_code: string
  vendor_name: string
  receipt_voucher: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  cheque: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  grand_total: number
}

export interface ApChequeDueItem {
  due_date: number | null
  due_date_formatted: string
  process_code: string
  status_code: string
  payment_type: string
  bank_code: string
  cheque_no: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  account_type: string
  vendor_code: string
  cheque_amount: number
}

export interface ApChequeDueResponse {
  total: number
  total_amount: number
  items: ApChequeDueItem[]
  limit: number
  offset: number
}

export async function getApVendors(search?: string, vendorType?: string, limit: number = 100, offset: number = 0): Promise<ApVendorListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (vendorType) params.set("vendor_type", vendorType)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/ap/vendors?${params.toString()}`)
}

export async function getApVendorFixInfo(vendorCode: string): Promise<ApVendorFixInfo> {
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/fix-info`)
}

export async function getApOutstanding(vendorCode: string, accountType?: string): Promise<ApOutstandingResponse> {
  const params = accountType ? `?account_type=${encodeURIComponent(accountType)}` : ""
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/outstanding${params}`)
}

export async function getApStatement(vendorCode: string, fromDate?: number, toDate?: number): Promise<ApStatementResponse> {
  const params = new URLSearchParams()
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  const q = params.toString() ? `?${params.toString()}` : ""
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/statement${q}`)
}

export async function getApPoOutstanding(vendorCode: string): Promise<ApPoOutstandingResponse> {
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/po-outstanding`)
}

export async function getApPoStatement(vendorCode: string): Promise<ApPoStatementResponse> {
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/po-statement`)
}

export async function getApSummary(vendorCode: string): Promise<ApSummaryResponse> {
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/summary`)
}

export async function getApAging(vendorCode: string): Promise<ApAgingResponse> {
  return fetchAPI(`/ap/vendors/${encodeURIComponent(vendorCode)}/aging`)
}

export async function getApChequesByDue(fromDate?: number, toDate?: number, bankCode?: string, limit: number = 100, offset: number = 0): Promise<ApChequeDueResponse> {
  const params = new URLSearchParams()
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  if (bankCode) params.set("bank_code", bankCode)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/ap/cheques-by-due?${params.toString()}`)
}

// ─── Accounts Receivable (ARSRC / ARQ110) ───────────────────

export interface ArCustomerItem {
  status: string
  customer_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  full_address: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  customer_type: string
  detailer_code: string
  contact_person: string
  currency_code: string
  order_type: string
  start_date: number | null
  start_date_formatted: string
}

export interface ArCustomerListResponse {
  total: number
  items: ArCustomerItem[]
  limit: number
  offset: number
}

export interface ArCustomerFixInfo {
  status: string
  customer_code: string
  eng_name: string
  thai_name: string
  address1: string
  address2: string
  region_code: string
  region_name: string
  area_code: string
  area_name: string
  sub_area_code: string
  amphur_code: string
  customer_type: string
  customer_type_name: string
  detailer_code: string
  contact_person: string
  currency_code: string
  order_type: string
  order_type_desc: string
  start_date: number | null
  start_date_formatted: string
}

export interface ArOutstandingItem {
  status: string
  customer_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  order_no: number | null
  payment_type: string
  bank_code: string
  cheque_no: string
  cheque_due_date: number | null
  cheque_due_date_formatted: string
  doc_due_date: number | null
  doc_due_date_formatted: string
  doc_amount: number
  balance_amount: number
}

export interface ArOutstandingResponse {
  customer_code: string
  count: number
  total_doc_amount: number
  total_balance_amount: number
  items: ArOutstandingItem[]
}

export interface ArStatementItem {
  status: string
  customer_code: string
  account_type: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  order_no: number | null
  payment_type: string
  bank_code: string
  cheque_no: string
  cheque_due_date: number | null
  cheque_due_date_formatted: string
  doc_due_date: number | null
  doc_due_date_formatted: string
  dr_cr_amount: number
  balance_amount: number
  running_balance: number
}

export interface ArStatementResponse {
  customer_code: string
  count: number
  total_dr_cr: number
  ending_balance: number
  items: ArStatementItem[]
}

export interface ArCoOutstandingItem {
  account_type: string
  order_no: number
  order_date: number
  order_date_formatted: string
  customer_code: string
  serial_no: string
  product_code: string
  order_qty1: number
  order_qty2: number
  balance_qty1: number
  balance_qty2: number
  unit_price1: number
}

export interface ArCoOutstandingResponse {
  customer_code: string
  count: number
  items: ArCoOutstandingItem[]
}

export interface ArCoStatementItem {
  account_type: string
  doc_code: string
  doc_order_no: number
  doc_date: number
  doc_date_formatted: string
  serial_no: string
  product_code: string
  qty1: number
  qty2: number
  shipped_qty1: number
  shipped_qty2: number
  balance_qty1: number
  balance_qty2: number
}

export interface ArCoStatementResponse {
  customer_code: string
  count: number
  items: ArCoStatementItem[]
}

export interface ArSummaryResponse {
  customer_code: string
  customer_name: string
  balance_forward: number
  mtd_sales_invoice: number
  mtd_receipt: number
  mtd_debit_note: number
  mtd_credit_note: number
  mtd_adjustment: number
  post_date_cheque_bal: number
  unclear_cheque_bal: number
  cheque_return_bal: number
  advance_debit_note: number
  advance_credit_note: number
  advance_payment_bal: number
  ytd_sales_order: number
  ytd_receipt: number
  total_balance: number
}

export interface ArAgingResponse {
  customer_code: string
  customer_name: string
  sales_invoice: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  cheque: {
    not_yet_due: number[]
    over_due: number[]
    total_not_yet_due: number
    total_over_due: number
  }
  grand_total: number
}

export interface ArChequeDueItem {
  due_date: number | null
  due_date_formatted: string
  process_code: string
  status_code: string
  payment_type: string
  bank_code: string
  cheque_no: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  account_type: string
  customer_code: string
  cheque_amount: number
}

export interface ArChequeDueResponse {
  total: number
  total_amount: number
  items: ArChequeDueItem[]
  limit: number
  offset: number
}

export async function getArCustomers(search?: string, customerType?: string, limit: number = 100, offset: number = 0): Promise<ArCustomerListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (customerType) params.set("customer_type", customerType)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/ar/customers?${params.toString()}`)
}

export async function getArCustomerFixInfo(customerCode: string): Promise<ArCustomerFixInfo> {
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/fix-info`)
}

export async function getArOutstanding(customerCode: string, accountType?: string): Promise<ArOutstandingResponse> {
  const params = accountType ? `?account_type=${encodeURIComponent(accountType)}` : ""
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/outstanding${params}`)
}

export async function getArStatement(customerCode: string, fromDate?: number, toDate?: number): Promise<ArStatementResponse> {
  const params = new URLSearchParams()
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  const q = params.toString() ? `?${params.toString()}` : ""
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/statement${q}`)
}

export async function getArCoOutstanding(customerCode: string): Promise<ArCoOutstandingResponse> {
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/co-outstanding`)
}

export async function getArCoStatement(customerCode: string): Promise<ArCoStatementResponse> {
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/co-statement`)
}

export async function getArSummary(customerCode: string): Promise<ArSummaryResponse> {
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/summary`)
}

export async function getArAging(customerCode: string): Promise<ArAgingResponse> {
  return fetchAPI(`/ar/customers/${encodeURIComponent(customerCode)}/aging`)
}

export async function getArChequesByDue(fromDate?: number, toDate?: number, bankCode?: string, limit: number = 100, offset: number = 0): Promise<ArChequeDueResponse> {
  const params = new URLSearchParams()
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  if (bankCode) params.set("bank_code", bankCode)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/ar/cheques-by-due?${params.toString()}`)
}

// ─── Authorizations & Security (AUTSRC / AUT010-060) ────────

export interface AutUserSummary {
  user_id: string
  programs_count: number
  systems_count: number
  auth_level: string
  max_approval_amount: number
}

export interface AutUserListResponse {
  total: number
  items: AutUserSummary[]
  limit: number
  offset: number
}

export interface AutProgramItem {
  program_code: string
  program_name: string
  is_granted: boolean
}

export interface AutSystemItem {
  system_code: string
  system_name: string
  programs: AutProgramItem[]
}

export interface AutUserPermissionsResponse {
  user_id: string
  granted_count: number
  branches: string[]
  systems: AutSystemItem[]
}

export interface AutUserLevelItem {
  status: string
  user_id: string
  level: string
  company_code: string
  branch_code: string
  department_code: string
  expense_type: string
  approval_amount: number
  start_date: number | null
}

export interface AutUserLevelsResponse {
  user_id: string
  count: number
  items: AutUserLevelItem[]
}

export interface AutSystemCatalogItem {
  system_code: string
  system_name: string
  program_count: number
}

export interface AutSystemCatalogResponse {
  systems: AutSystemCatalogItem[]
}

export async function getAutUsers(search?: string, limit: number = 100, offset: number = 0): Promise<AutUserListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/aut/users?${params.toString()}`)
}

export async function getAutUserPermissions(userId: string): Promise<AutUserPermissionsResponse> {
  return fetchAPI(`/aut/users/${encodeURIComponent(userId)}/permissions`)
}

export async function saveAutUserPermissions(userId: string, programs: string[], branches?: string[]): Promise<{ message: string; programs_count: number }> {
  return fetchAPI(`/aut/users/${encodeURIComponent(userId)}/permissions`, {
    method: "POST",
    body: JSON.stringify({ programs, branches }),
  })
}

export async function getAutUserLevels(userId: string): Promise<AutUserLevelsResponse> {
  return fetchAPI(`/aut/users/${encodeURIComponent(userId)}/levels`)
}

export async function saveAutUserLevel(userId: string, data: {
  level: string
  company_code: string
  branch_code: string
  department_code: string
  expense_type?: string
  approval_amount: number
  start_date?: number
}): Promise<{ message: string }> {
  return fetchAPI(`/aut/users/${encodeURIComponent(userId)}/levels`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function copyAutUser(fromUser: string, toUser: string): Promise<{ message: string }> {
  return fetchAPI(`/aut/copy-user`, {
    method: "POST",
    body: JSON.stringify({ from_user: fromUser, to_user: toUser }),
  })
}

export async function getAutSystems(): Promise<AutSystemCatalogResponse> {
  return fetchAPI(`/aut/systems`)
}

// ─── Car Sales & Vehicle Management (CARSRC / CRM110-280) ────

export interface CarOrderItem {
  status: string
  order_no: number
  order_date: number | null
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  model_code: string
  color_code: string
  chassis_no: string
  unit_price: number
  net_amount: number
  tax_amount: number
  down_payment: number
  finance_code: string
  terms_months: number
  interest_rate: number
  monthly_payment: number
  is_approved: boolean
  approved_date: number | null
  approved_date_formatted: string
  salesman_code: number | null
}

export interface CarOrderListResponse {
  total: number
  items: CarOrderItem[]
  limit: number
  offset: number
}

export interface CarDepositItem {
  status: string
  status_name?: string
  receipt_no: number
  order_no: number
  deposit_doc_no: number
  deposit_date: number | null
  deposit_date_formatted: string
  receipt_date: number | null
  receipt_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  customer_phone?: string
  customer_tax_id?: string
  payment_type: string
  payment_type_name?: string
  bank_code: string
  bank_name: string
  cheque_no: string
  due_date: number | null
  due_date_formatted: string
  deposit_amount: number
  receipt_type: string
  receipt_type_name: string
  narration: string
  user_code: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  engine_no: string
  chassis_no: string
  salesman_name: string
}

export interface CarDepositFilterParams {
  search?: string
  payment_type?: string
  receipt_type?: string
  status?: string
  company_code?: string
  branch_code?: string
  customer_from?: string
  customer_to?: string
  from_date?: string
  to_date?: string
  limit?: number
  offset?: number
  page?: number
}

export interface CarDepositListResponse {
  total: number
  total_amount: number
  items: CarDepositItem[]
  limit: number
  offset: number
  page?: number
}

export interface CarSalesSummaryAccessory {
  line_seq: number
  accessory_code: string
  accessory_name: string
  quantity: number
  unit_price: number
  discount_amount: number
  net_amount: number
  is_free: string
  is_free_bool: boolean
}

export interface CarSalesSummaryItem {
  order_no: number
  invoice_no: number
  invoice_date: number | null
  invoice_date_formatted: string
  order_date: number | null
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  customer_address1: string
  customer_address2: string
  customer_phone: string
  customer_tax_id: string
  model_code: string
  model_name: string
  color_code: string
  color_name: string
  engine_no: string
  chassis_no: string
  salesman_code: number
  salesman_name: string
  finance_code: string
  finance_name: string
  unit_price: number
  down_payment: number
  net_amount: number
  tax_amount: number
  terms_months: number
  interest_rate: number
  monthly_payment: number
  discount_amount: number
  red_plate_deposit: number
  insurance_fee: number
  registration_fee: number
  compulsory_insurance_fee: number
  tax_fee: number
  finance_amount: number
  is_approved: string
  status: string
  status_name: string
  user_code: string
  accessories?: CarSalesSummaryAccessory[]
}

export interface CarSalesSummaryFilterParams {
  search?: string
  company_code?: string
  branch_code?: string
  department_code?: string
  date_from?: string
  date_to?: string
  model_from?: string
  model_to?: string
  chassis_from?: string
  chassis_to?: string
  order_no_from?: number
  order_no_to?: number
  sort_by?: string
  status?: string
  is_approved?: string
  limit?: number
  offset?: number
  page?: number
}

export interface CarSalesSummaryResponse {
  total: number
  total_units: number
  total_sales_amount: number
  total_down_payment: number
  total_net_amount: number
  total_tax_amount: number
  items: CarSalesSummaryItem[]
  limit: number
  offset: number
  page?: number
}

export interface VehicleInventoryItem {
  status: string
  model_code: string
  color_code: string
  chassis_no: string
  company_code: string
  warehouse_code: string
  on_hand_qty: number
  unit_cost: number
}

export interface VehicleInventoryResponse {
  total: number
  items: VehicleInventoryItem[]
  limit: number
  offset: number
}

export interface FinanceCalcResponse {
  car_price: number
  down_payment: number
  financed_amount: number
  interest_rate_percent: number
  terms_months: number
  total_interest: number
  total_payable: number
  monthly_payment: number
}

export interface CRR210AccessoryItem {
  seq_no: number
  item_name: string
  quantity: number
  unit_price: number
  total_amount: number
  is_free: boolean
  warehouse: string
}

export interface CRR210OrderItem extends CarOrderItem {
  engine_no?: string
  model_name?: string
  color_name?: string
  discount_pct?: number
  discount_amount?: number
  sale_type?: string
  finance_name?: string
  other_expenses?: number
  red_plate_deposit?: number
  reg_fee?: number
  booking_deposit?: number
  insurance_fee?: number
  salesman_name?: string
  delivery_date_formatted?: string
  approved_by?: string
  approval_no?: number
  note1?: string
  note2?: string
  accessories_count?: number
  accessories?: CRR210AccessoryItem[]
}

export interface CRR210OrderListResponse {
  total: number
  approved_count: number
  pending_count: number
  total_net_amount: number
  items: CRR210OrderItem[]
  page: number
  limit: number
}

export async function getCarOrders(search?: string, status?: string, limit: number = 100, offset: number = 0): Promise<CarOrderListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (status) params.set("status", status)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/car/orders?${params.toString()}`)
}

export async function getCRR210ReportOrders(params: {
  company_code?: string
  branch_code?: string
  date_from?: string
  date_to?: string
  model_from?: string
  model_to?: string
  chassis_from?: string
  chassis_to?: string
  approval_status?: string
  include_accessories?: boolean
  search?: string
  limit?: number
  page?: number
}): Promise<CRR210OrderListResponse> {
  const q = new URLSearchParams()
  if (params.company_code && params.company_code !== "ALL") q.set("company_code", params.company_code)
  if (params.branch_code && params.branch_code !== "ALL") q.set("branch_code", params.branch_code)
  if (params.date_from) q.set("date_from", params.date_from)
  if (params.date_to) q.set("date_to", params.date_to)
  if (params.model_from) q.set("model_from", params.model_from)
  if (params.model_to) q.set("model_to", params.model_to)
  if (params.chassis_from) q.set("chassis_from", params.chassis_from)
  if (params.chassis_to) q.set("chassis_to", params.chassis_to)
  if (params.approval_status && params.approval_status !== "ALL") q.set("approval_status", params.approval_status)
  if (params.include_accessories) q.set("include_accessories", "true")
  if (params.search) q.set("search", params.search)
  if (params.limit) q.set("limit", params.limit.toString())
  if (params.page) q.set("page", params.page.toString())
  return fetchAPI(`/car/orders?${q.toString()}`)
}

export async function getCarOrderDetails(orderNo: number): Promise<any> {
  return fetchAPI(`/car/orders/${orderNo}`)
}

export async function approveCarOrder(orderNo: number, approvedBy: string, isOverride: boolean = false, notes?: string): Promise<{ message: string }> {
  return fetchAPI(`/car/orders/${orderNo}/approve`, {
    method: "POST",
    body: JSON.stringify({ approved_by: approvedBy, is_override: isOverride, notes }),
  })
}

export async function getCarDeposits(
  paramsOrSearch?: string | CarDepositFilterParams,
  limit: number = 100,
  offset: number = 0
): Promise<CarDepositListResponse> {
  const q = new URLSearchParams()
  if (typeof paramsOrSearch === "string") {
    if (paramsOrSearch) q.set("search", paramsOrSearch)
    q.set("limit", limit.toString())
    q.set("offset", offset.toString())
  } else if (paramsOrSearch && typeof paramsOrSearch === "object") {
    const p = paramsOrSearch
    if (p.search) q.set("search", p.search)
    if (p.payment_type) q.set("payment_type", p.payment_type)
    if (p.receipt_type) q.set("receipt_type", p.receipt_type)
    if (p.status) q.set("status", p.status)
    if (p.company_code) q.set("company_code", p.company_code)
    if (p.branch_code) q.set("branch_code", p.branch_code)
    if (p.customer_from) q.set("customer_from", p.customer_from)
    if (p.customer_to) q.set("customer_to", p.customer_to)
    if (p.from_date) q.set("from_date", p.from_date)
    if (p.to_date) q.set("to_date", p.to_date)
    if (p.limit !== undefined) q.set("limit", p.limit.toString())
    if (p.offset !== undefined) q.set("offset", p.offset.toString())
    if (p.page !== undefined) q.set("page", p.page.toString())
  } else {
    q.set("limit", limit.toString())
    q.set("offset", offset.toString())
  }
  return fetchAPI(`/car/deposits?${q.toString()}`)
}

export async function getCarSalesSummary(
  params: CarSalesSummaryFilterParams = {}
): Promise<CarSalesSummaryResponse> {
  const q = new URLSearchParams()
  if (params.search) q.set("search", params.search)
  if (params.company_code) q.set("company_code", params.company_code)
  if (params.branch_code) q.set("branch_code", params.branch_code)
  if (params.department_code) q.set("department_code", params.department_code)
  if (params.date_from) q.set("date_from", params.date_from)
  if (params.date_to) q.set("date_to", params.date_to)
  if (params.model_from) q.set("model_from", params.model_from)
  if (params.model_to) q.set("model_to", params.model_to)
  if (params.chassis_from) q.set("chassis_from", params.chassis_from)
  if (params.chassis_to) q.set("chassis_to", params.chassis_to)
  if (params.order_no_from !== undefined) q.set("order_no_from", params.order_no_from.toString())
  if (params.order_no_to !== undefined) q.set("order_no_to", params.order_no_to.toString())
  if (params.sort_by) q.set("sort_by", params.sort_by)
  if (params.status) q.set("status", params.status)
  if (params.is_approved) q.set("is_approved", params.is_approved)
  if (params.limit !== undefined) q.set("limit", params.limit.toString())
  if (params.offset !== undefined) q.set("offset", params.offset.toString())
  if (params.page !== undefined) q.set("page", params.page.toString())
  return fetchAPI(`/car/sales-summary?${q.toString()}`)
}

export async function getCarSalesSummaryDetail(orderNo: number): Promise<CarSalesSummaryItem> {
  return fetchAPI(`/car/sales-summary/${orderNo}`)
}

// ─── CRR250C: รายงานใบสั่งซื้อ/ขอซื้อรถยนต์และลูกหนี้คงค้าง (Outstanding Car Booking Orders & AR by Customer - BIKAM4 + BIKOM5) ────

export interface CarArReceiptItem {
  receipt_doc_code: string
  receipt_doc_name: string
  receipt_no: number
  receipt_date: string
  receipt_amount: number
  receipt_type: string
}

export interface CarArOutstandingItem {
  company_code: string
  branch_code: string
  branch_name: string
  customer_code: string
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  customer_phone?: string
  customer_tax_id?: string
  department_code: string
  department_name: string
  doc_code: string
  doc_name: string
  doc_no: number
  seq_no: number
  doc_date: string
  due_date: string
  amount: number
  balance: number
  paid_amount: number
  payment_status: "PAID" | "PARTIAL" | "UNPAID"
  payment_status_text: string
  status: string
  chassis_no?: string
  engine_no?: string
  model_code?: string
  model_name?: string
  color_code?: string
  color_name?: string
  order_no?: number
  vehicle_price?: number
  vehicle_down_payment?: number
  vehicle_net_amount?: number
  receipts?: CarArReceiptItem[]
}

export interface CarArOutstandingFilterParams {
  search?: string
  company_code?: string
  branch_code?: string
  department_code?: string
  date_from?: string
  date_to?: string
  customer_from?: string
  customer_to?: string
  doc_no_from?: number
  doc_no_to?: number
  doc_code?: string
  outstanding_only?: boolean
  select_by?: string
  report_type?: string
  page?: number
  page_size?: number
  limit?: number
  offset?: number
}

export interface CarArOutstandingResponse {
  items: CarArOutstandingItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  summary: {
    total_records: number
    total_amount: number
    total_balance: number
    total_paid: number
  }
}

export async function getCarArOutstanding(
  params: CarArOutstandingFilterParams = {}
): Promise<CarArOutstandingResponse> {
  const q = new URLSearchParams()
  if (params.search) q.set("search", params.search)
  if (params.company_code) q.set("company_code", params.company_code)
  if (params.branch_code) q.set("branch_code", params.branch_code)
  if (params.department_code) q.set("department_code", params.department_code)
  if (params.date_from) q.set("date_from", params.date_from)
  if (params.date_to) q.set("date_to", params.date_to)
  if (params.customer_from) q.set("customer_from", params.customer_from)
  if (params.customer_to) q.set("customer_to", params.customer_to)
  if (params.doc_no_from !== undefined) q.set("doc_no_from", params.doc_no_from.toString())
  if (params.doc_no_to !== undefined) q.set("doc_no_to", params.doc_no_to.toString())
  if (params.doc_code) q.set("doc_code", params.doc_code)
  if (params.outstanding_only !== undefined) q.set("outstanding_only", params.outstanding_only ? "true" : "false")
  if (params.select_by) q.set("select_by", params.select_by)
  if (params.report_type) q.set("report_type", params.report_type)
  if (params.page !== undefined) q.set("page", params.page.toString())
  if (params.page_size !== undefined) q.set("page_size", params.page_size.toString())
  if (params.limit !== undefined) q.set("limit", params.limit.toString())
  if (params.offset !== undefined) q.set("offset", params.offset.toString())
  return fetchAPI(`/car/ar-outstanding?${q.toString()}`)
}

export async function getCarArOutstandingDetail(
  docNo: number,
  docCode?: string,
  companyCode: string = "99",
  branchCode?: string
): Promise<CarArOutstandingItem> {
  const q = new URLSearchParams()
  if (docCode) q.set("doc_code", docCode)
  if (companyCode) q.set("company_code", companyCode)
  if (branchCode) q.set("branch_code", branchCode)
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/car/ar-outstanding/${docNo}${qs}`)
}

// ─── CRR260C: รายงานใบแจ้งยอด/สเตทเม้นท์สิ้นเดือนใบสั่งซื้อ/ขอซื้อรถยนต์จำแนกตามลูกค้า (Month End C/O Statement By Customer) ────

export interface CarStatementLedgerEntry {
  entry_type: "DEBIT" | "CREDIT"
  doc_date: string
  due_date: string
  doc_code: string
  doc_name: string
  doc_no: number
  order_no?: number | null
  chassis_no?: string
  debit_amount: number
  credit_amount: number
  running_balance: number
  down_payment: number
  receipt_type_name?: string
  bank_code?: string
  cheque_no?: string
}

export interface CarCustomerStatementItem {
  customer_code: string
  customer_name: string
  customer_address1?: string
  customer_address2?: string
  customer_phone?: string
  customer_tax_id?: string
  company_code: string
  branch_code: string
  branch_name: string
  department_code: string
  department_name: string
  doc_count: number
  total_debit: number
  total_credit: number
  net_balance: number
  down_payment_total?: number
  status_badge: "UNPAID" | "PARTIAL" | "PAID"
  status_text: string
  entries?: CarStatementLedgerEntry[]
}

export interface CarCustomerStatementFilterParams {
  search?: string
  company_code?: string
  branch_code?: string
  department_code?: string
  date_from?: string
  date_to?: string
  customer_from?: string
  customer_to?: string
  balance_only?: boolean
  report_type?: string
  page?: number
  page_size?: number
  limit?: number
  offset?: number
}

export interface CarCustomerStatementResponse {
  items: CarCustomerStatementItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  summary: {
    total_customers: number
    total_debit: number
    total_credit: number
    net_balance: number
  }
}

export async function getCarCustomerStatements(
  params: CarCustomerStatementFilterParams = {}
): Promise<CarCustomerStatementResponse> {
  const q = new URLSearchParams()
  if (params.search) q.set("search", params.search)
  if (params.company_code) q.set("company_code", params.company_code)
  if (params.branch_code) q.set("branch_code", params.branch_code)
  if (params.department_code) q.set("department_code", params.department_code)
  if (params.date_from) q.set("date_from", params.date_from)
  if (params.date_to) q.set("date_to", params.date_to)
  if (params.customer_from) q.set("customer_from", params.customer_from)
  if (params.customer_to) q.set("customer_to", params.customer_to)
  if (params.balance_only !== undefined) q.set("balance_only", params.balance_only ? "true" : "false")
  if (params.report_type) q.set("report_type", params.report_type)
  if (params.page !== undefined) q.set("page", params.page.toString())
  if (params.page_size !== undefined) q.set("page_size", params.page_size.toString())
  if (params.limit !== undefined) q.set("limit", params.limit.toString())
  if (params.offset !== undefined) q.set("offset", params.offset.toString())
  return fetchAPI(`/car/statements?${q.toString()}`)
}

export async function getCarCustomerStatementDetail(
  customerCode: string,
  companyCode: string = "99",
  branchCode?: string
): Promise<CarCustomerStatementItem> {
  const q = new URLSearchParams()
  if (companyCode) q.set("company_code", companyCode)
  if (branchCode) q.set("branch_code", branchCode)
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/car/statements/${encodeURIComponent(customerCode)}${qs}`)
}

// ─── Car Sales Daily Commissions (AS/400 CRR270 / CRR270C) ────────

export interface CarDailyCommissionItem {
  order_no: number
  order_date: string
  approval_no: number
  approval_date: string
  salesman_code: number
  salesman_name: string
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  engine_no: string
  chassis_no: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  department_code: string
  department_name: string
  net_amount: number
  down_payment: number
  out_amount: number
  sale_amount: number
  line_amount: number
  campaign_amount: number
  dump_amount: number
  finance_amount: number
  tis_amount: number
  special_amount: number
  ssi_amount: number
  team_amount: number
  total_commission: number
}

export interface CarDailyCommissionFilterParams {
  search?: string
  company_code?: string
  branch_code?: string
  department_code?: string
  date_from?: string
  date_to?: string
  salesman_from?: number
  salesman_to?: number
  sort_by?: "salesman" | "approval_no"
  page?: number
  limit?: number
}

export interface CarDailyCommissionResponse {
  items: CarDailyCommissionItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  summary: {
    total_cars: number
    total_sales_amount: number
    total_down_payment: number
    grand_total_commission: number
    total_out_amount: number
    total_sale_amount: number
    total_line_amount: number
    total_campaign_amount: number
    total_dump_amount: number
    total_finance_amount: number
    total_tis_amount: number
    total_special_amount: number
    total_ssi_amount: number
    total_team_amount: number
  }
}

export interface CarCommissionItemized {
  seq_no: number
  code: string
  amount: number
  description: string
  note1?: string
  note2?: string
}

export interface CarDailyCommissionDetailResponse {
  order: CarDailyCommissionItem
  commission_items: CarCommissionItemized[]
  category_totals: {
    out_amount: number
    sale_amount: number
    line_amount: number
    campaign_amount: number
    dump_amount: number
    finance_amount: number
    tis_amount: number
    special_amount: number
    ssi_amount: number
    team_amount: number
  }
  total_commission: number
}

export async function getCarDailyCommissions(
  params: CarDailyCommissionFilterParams = {}
): Promise<CarDailyCommissionResponse> {
  const q = new URLSearchParams()
  if (params.search) q.set("search", params.search)
  if (params.company_code) q.set("company_code", params.company_code)
  if (params.branch_code) q.set("branch_code", params.branch_code)
  if (params.department_code) q.set("department_code", params.department_code)
  if (params.date_from) q.set("date_from", params.date_from)
  if (params.date_to) q.set("date_to", params.date_to)
  if (params.salesman_from !== undefined && params.salesman_from !== null) q.set("salesman_from", params.salesman_from.toString())
  if (params.salesman_to !== undefined && params.salesman_to !== null) q.set("salesman_to", params.salesman_to.toString())
  if (params.sort_by) q.set("sort_by", params.sort_by)
  if (params.page !== undefined) q.set("page", params.page.toString())
  if (params.limit !== undefined) q.set("limit", params.limit.toString())
  return fetchAPI(`/car/daily-commissions?${q.toString()}`)
}

export async function getCarDailyCommissionDetail(
  orderNo: number,
  companyCode: string = "99",
  branchCode?: string
): Promise<CarDailyCommissionDetailResponse> {
  const q = new URLSearchParams()
  if (companyCode) q.set("company_code", companyCode)
  if (branchCode) q.set("branch_code", branchCode)
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/car/daily-commissions/${orderNo}${qs}`)
}

// ─── Car Advance Receipts Before Approval (AS/400 CRR280 / CRR280C) ─────────

export interface CarAdvanceReceiptItem {
  receipt_no: number
  receipt_date: string
  receipt_date_raw?: number
  order_no: number
  order_date: string
  order_date_raw?: number
  approval_no?: number | null
  approval_date?: string | null
  approval_date_raw?: number
  is_approved: boolean
  customer_code: string
  customer_name: string
  id_card_no?: string
  telephone?: string
  salesman_code?: number | null
  salesman_name: string
  receipt_type_code: string
  receipt_type_name: string
  amount: number
  remarks?: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  product_code?: string
  product_name?: string
  chassis_no?: string
  engine_no?: string
  bank_code?: string
  cheque_no?: string
}

export interface CarAdvanceReceiptDetailResponse extends CarAdvanceReceiptItem {
  customer_address1?: string
  customer_address2?: string
  bank_name?: string
}

export interface CarAdvanceReceiptSummary {
  total_records: number
  total_orders: number
  total_amount: number
  booking_amount: number
  down_payment_amount: number
  accessories_amount: number
  insurance_amount: number
  red_plate_amount: number
  other_amount: number
}

export interface CarAdvanceReceiptFilterParams {
  search?: string
  company_code?: string
  branch_code?: string
  date_from?: string
  date_to?: string
  approval_cutoff_date?: string
  receipt_type?: string
  approval_status?: "unapproved" | "approved" | "all"
  sort_by?: "receipt_no" | "date" | "customer" | "amount"
  page?: number
  limit?: number
}

export interface CarAdvanceReceiptResponse {
  items: CarAdvanceReceiptItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  summary: CarAdvanceReceiptSummary
}

export async function getCarAdvanceReceipts(
  params: CarAdvanceReceiptFilterParams = {}
): Promise<CarAdvanceReceiptResponse> {
  const q = new URLSearchParams()
  if (params.search) q.set("search", params.search)
  if (params.company_code) q.set("company_code", params.company_code)
  if (params.branch_code) q.set("branch_code", params.branch_code)
  if (params.date_from) q.set("date_from", params.date_from)
  if (params.date_to) q.set("date_to", params.date_to)
  if (params.approval_cutoff_date) q.set("approval_cutoff_date", params.approval_cutoff_date)
  if (params.receipt_type) q.set("receipt_type", params.receipt_type)
  if (params.approval_status) q.set("approval_status", params.approval_status)
  if (params.sort_by) q.set("sort_by", params.sort_by)
  if (params.page !== undefined) q.set("page", params.page.toString())
  if (params.limit !== undefined) q.set("limit", params.limit.toString())
  return fetchAPI(`/car/advance-receipts?${q.toString()}`)
}

export async function getCarAdvanceReceiptDetail(
  receiptNo: number,
  companyCode: string = "99"
): Promise<CarAdvanceReceiptDetailResponse> {
  const q = new URLSearchParams()
  if (companyCode) q.set("company_code", companyCode)
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/car/advance-receipts/${receiptNo}${qs}`)
}

// ─── Car Advance Receipts After Approval (AS/400 CRR281 / CRR281C) ──────────

export interface CarApprovedAdvanceReceiptItem {
  invoice_no: number
  invoice_date: string
  invoice_date_raw?: number
  order_no: number
  order_date: string
  order_date_raw?: number
  receipt_no: number
  receipt_date: string
  receipt_date_raw?: number
  customer_code: string
  customer_name: string
  id_card_no?: string
  telephone?: string
  salesman_code?: number | null
  salesman_name: string
  receipt_type_code: string
  receipt_type_name: string
  amount: number
  remarks?: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  product_code?: string
  product_name?: string
  chassis_no?: string
  engine_no?: string
  bank_code?: string
  cheque_no?: string
}

export interface CarApprovedAdvanceReceiptSummary {
  total_records: number
  total_orders: number
  total_invoices: number
  total_amount: number
  booking_amount: number
  down_payment_amount: number
  accessories_amount: number
  insurance_amount: number
  red_plate_amount: number
  other_amount: number
}

export interface CarApprovedAdvanceReceiptFilterParams {
  search?: string
  company_code?: string
  branch_code?: string
  approved_date_from?: string
  approved_date_to?: string
  receipt_type?: string
  sort_by?: "invoice_no" | "approved_date" | "receipt_date" | "customer" | "amount"
  page?: number
  limit?: number
}

export interface CarApprovedAdvanceReceiptResponse {
  items: CarApprovedAdvanceReceiptItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  summary: CarApprovedAdvanceReceiptSummary
}

export async function getCarApprovedAdvanceReceipts(
  params: CarApprovedAdvanceReceiptFilterParams = {}
): Promise<CarApprovedAdvanceReceiptResponse> {
  const q = new URLSearchParams()
  if (params.search) q.set("search", params.search)
  if (params.company_code) q.set("company_code", params.company_code)
  if (params.branch_code) q.set("branch_code", params.branch_code)
  if (params.approved_date_from) q.set("approved_date_from", params.approved_date_from)
  if (params.approved_date_to) q.set("approved_date_to", params.approved_date_to)
  if (params.receipt_type) q.set("receipt_type", params.receipt_type)
  if (params.sort_by) q.set("sort_by", params.sort_by)
  if (params.page !== undefined) q.set("page", params.page.toString())
  if (params.limit !== undefined) q.set("limit", params.limit.toString())
  return fetchAPI(`/car/advance-receipts-approved?${q.toString()}`)
}



export async function getVehicleInventory(search?: string, limit: number = 100, offset: number = 0): Promise<VehicleInventoryResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/car/inventory?${params.toString()}`)
}

export async function calculateFinance(carPrice: number, downPayment: number, interestRate: number, termsMonths: number): Promise<FinanceCalcResponse> {
  return fetchAPI(`/car/finance-calculate`, {
    method: "POST",
    body: JSON.stringify({
      car_price: carPrice,
      down_payment: downPayment,
      interest_rate: interestRate,
      terms_months: termsMonths,
    }),
  })
}

// ─── Customer Billing & Sales Orders (CUSSRC / ARM110-250) ──

export interface CustomerSalesOrderItem {
  status: string
  order_no: number
  line_seq: number
  order_date: number | null
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  order_qty1: number
  order_qty2: number
  shipped_qty1: number
  shipped_qty2: number
  unit_price: number
  total_amount: number
  balance_qty1: number
  is_approved: boolean
}

export interface CustomerSalesOrderListResponse {
  total: number
  total_sales_amount: number
  items: CustomerSalesOrderItem[]
  limit: number
  offset: number
}

export interface CustomerDeliveryInvoiceItem {
  status: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number | null
  doc_date_formatted: string
  ref_order_no: number | null
  product_code: string
  shipped_qty: number
  unit_price: number
  total_amount: number
}

export interface CustomerDeliveryInvoiceResponse {
  total: number
  total_amount: number
  items: CustomerDeliveryInvoiceItem[]
  limit: number
  offset: number
}

export interface BillingStatementItem {
  status: string
  customer_code: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  due_date: number | null
  due_date_formatted: string
  invoice_amount: number
  balance_due: number
}

export interface BillingStatementResponse {
  count: number
  total_balance_due: number
  items: BillingStatementItem[]
}

export async function getCustomerSalesOrders(search?: string, limit: number = 100, offset: number = 0): Promise<CustomerSalesOrderListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/billing/orders?${params.toString()}`)
}

export async function getCustomerSalesOrderDetails(orderNo: number): Promise<any> {
  return fetchAPI(`/billing/orders/${orderNo}`)
}

export async function approveCustomerSalesOrder(orderNo: number, approvedBy: string, notes?: string): Promise<{ message: string }> {
  return fetchAPI(`/billing/orders/${orderNo}/approve`, {
    method: "POST",
    body: JSON.stringify({ approved_by: approvedBy, notes }),
  })
}

export async function getCustomerDeliveryInvoices(search?: string, limit: number = 100, offset: number = 0): Promise<CustomerDeliveryInvoiceResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/billing/invoices?${params.toString()}`)
}

export async function getCustomerBillingStatements(customerCode?: string, fromDate?: number, toDate?: number): Promise<BillingStatementResponse> {
  const params = new URLSearchParams()
  if (customerCode) params.set("customer_code", customerCode)
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  const q = params.toString() ? `?${params.toString()}` : ""
  return fetchAPI(`/billing/statements${q}`)
}

// ─── Daily Operations & EOD Processing (DAYSRC / BIL120, APR120) ─

export interface DailySummaryResponse {
  sales_summary: {
    total_sales: number
    total_receipts: number
    total_ar_transactions: number
  }
  ap_summary: {
    total_ap_amount: number
    total_ap_vouchers: number
  }
  car_summary: {
    total_car_deposits: number
    total_deposit_receipts: number
  }
  inventory_summary: {
    total_stock_qty: number
    total_stock_models: number
  }
}

export interface DailySalesItem {
  status: string
  customer_code: string
  doc_code: string
  doc_no: string
  doc_date: number | null
  doc_date_formatted: string
  due_date: number | null
  due_date_formatted: string
  amount: number
  balance: number
}

export interface DailySalesResponse {
  total: number
  total_amount: number
  items: DailySalesItem[]
  limit: number
  offset: number
}

export interface DailyPaymentItem {
  status: string
  vendor_code: string
  vendor_name: string
  doc_code: string
  doc_no: number
  doc_date: number | null
  doc_date_formatted: string
  due_date: number | null
  due_date_formatted: string
  voucher_amount: number
}

export interface DailyPaymentResponse {
  total: number
  total_amount: number
  items: DailyPaymentItem[]
  limit: number
  offset: number
}

export interface DailyStockItem {
  status: string
  item_code: string
  color_code: string
  serial_no: string
  warehouse_code: string
  on_hand_qty: number
  unit_cost: number
}

export interface DailyStockResponse {
  total: number
  items: DailyStockItem[]
  limit: number
  offset: number
}

export async function getDailySummary(date?: number): Promise<DailySummaryResponse> {
  const params = date ? `?date=${date}` : ""
  return fetchAPI(`/daily/summary${params}`)
}

export async function getDailySales(fromDate?: number, toDate?: number, limit: number = 100, offset: number = 0): Promise<DailySalesResponse> {
  const params = new URLSearchParams()
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/daily/sales?${params.toString()}`)
}

export async function getDailyPayments(fromDate?: number, toDate?: number, limit: number = 100, offset: number = 0): Promise<DailyPaymentResponse> {
  const params = new URLSearchParams()
  if (fromDate) params.set("from_date", fromDate.toString())
  if (toDate) params.set("to_date", toDate.toString())
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/daily/payments?${params.toString()}`)
}

export async function getDailyInventoryMovement(search?: string, limit: number = 100, offset: number = 0): Promise<DailyStockResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/daily/inventory-movement?${params.toString()}`)
}

export async function closeDay(userId: string, closeDate?: number): Promise<{ message: string; close_date: number; status: string }> {
  return fetchAPI(`/daily/close-day`, {
    method: "POST",
    body: JSON.stringify({ user_id: userId, close_date: closeDate }),
  })
}

// ─── General Ledger (GLSRC / GLM110, GLM130, GLQ110) ─────────

export interface GLAccountItem {
  status: string
  company_code: string
  acc_grp: string
  acc_subgrp: string
  acc_type_code: string
  acc_running: string
  full_account_code: string
  thai_name: string
  eng_name: string
  display_name: string
  account_type: string
  status_type: string
}

export interface GLAccountListResponse {
  total: number
  items: GLAccountItem[]
  limit: number
  offset: number
}

export interface GLJournalItem {
  status: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number | null
  doc_date_formatted: string
  account_code: string
  account_name: string
  narration: string
  debit_credit: string
  amount: number
}

export interface GLJournalListResponse {
  total: number
  total_debit: number
  total_credit: number
  items: GLJournalItem[]
  limit: number
  offset: number
}

export interface GLTrialBalanceItem {
  status: string
  year: number
  account_code: string
  account_name: string
  account_type: string
  brought_forward: number
  period_movement: number
  balance_amount: number
}

export interface GLTrialBalanceResponse {
  period: number
  total: number
  total_debit_balance: number
  total_credit_balance: number
  items: GLTrialBalanceItem[]
  limit: number
  offset: number
}

export async function getGLAccounts(search?: string, accountType?: string, limit: number = 100, offset: number = 0): Promise<GLAccountListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (accountType) params.set("account_type", accountType)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/gl/accounts?${params.toString()}`)
}

export async function getGLJournals(search?: string, docCode?: string, limit: number = 100, offset: number = 0): Promise<GLJournalListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (docCode) params.set("doc_code", docCode)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/gl/journals?${params.toString()}`)
}

export async function getGLJournalDetails(docNo: number): Promise<any> {
  return fetchAPI(`/gl/journals/${docNo}`)
}

export async function getGLTrialBalance(period: number = 1, search?: string, limit: number = 100, offset: number = 0): Promise<GLTrialBalanceResponse> {
  const params = new URLSearchParams()
  params.set("period", period.toString())
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/gl/trial-balance?${params.toString()}`)
}

// ─── Ideas & Subcontractor Service Management (IDEASRC / IDM110) ─

export interface SubcontractorLinkItem {
  status: string
  primary_vendor: string
  primary_vendor_name: string
  sub_vendor: string
  sub_vendor_name: string
  service_type: string
  service_type_desc: string
}

export interface SubcontractorListResponse {
  total: number
  items: SubcontractorLinkItem[]
  limit: number
  offset: number
}

export interface IdeaJobsResponse {
  status: string
  service_dispatch_summary: Array<{
    service_type: string
    total_links: number
    total_primary_vendors: number
    total_subcontractors: number
  }>
}

export async function getSubcontractors(search?: string, serviceType?: string, limit: number = 100, offset: number = 0): Promise<SubcontractorListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (serviceType) params.set("service_type", serviceType)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/idea/subcontractors?${params.toString()}`)
}

export async function addSubcontractor(primaryVendor: string, subVendor: string, serviceType: string = "P"): Promise<{ message: string }> {
  return fetchAPI(`/idea/subcontractors`, {
    method: "POST",
    body: JSON.stringify({ primary_vendor: primaryVendor, sub_vendor: subVendor, service_type: serviceType }),
  })
}

export async function deleteSubcontractor(primaryVendor: string, subVendor: string): Promise<{ message: string }> {
  return fetchAPI(`/idea/subcontractors/${primaryVendor}/${subVendor}`, {
    method: "DELETE",
  })
}

export async function getIdeaJobs(): Promise<IdeaJobsResponse> {
  return fetchAPI(`/idea/jobs`)
}

// ─── Inventory Control (INVSRC / ICM110, ICM120, ICQ110) ─────

export interface InventoryItemMaster {
  status: string
  item_code: string
  thai_name: string
  eng_name: string
  unit_thai: string
  unit_eng: string
  standard_cost: number
  retail_price: number
  display_name: string
}

export interface InventoryItemListResponse {
  total: number
  items: InventoryItemMaster[]
  limit: number
  offset: number
}

export interface PhysicalStockItem {
  status: string
  item_code: string
  item_name: string
  color_code: string
  serial_no: string
  warehouse_code: string
  on_hand_qty: number
  unit_cost: number
  total_cost: number
}

export interface PhysicalStockResponse {
  total: number
  total_on_hand_qty: number
  total_stock_value: number
  items: PhysicalStockItem[]
  limit: number
  offset: number
}

export interface InventoryValuationSummary {
  distinct_items: number
  total_units: number
  total_qty: number
  total_value: number
  by_warehouse: Array<{
    warehouse_code: string
    total_units: number
    total_qty: number
    total_value: number
  }>
}

export async function getInventoryItems(search?: string, limit: number = 100, offset: number = 0): Promise<InventoryItemListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/inv/items?${params.toString()}`)
}

export async function getPhysicalStock(search?: string, warehouse?: string, limit: number = 100, offset: number = 0): Promise<PhysicalStockResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (warehouse) params.set("warehouse", warehouse)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/inv/stock?${params.toString()}`)
}

export async function getInventoryValuation(): Promise<InventoryValuationSummary> {
  return fetchAPI(`/inv/summary`)
}

export async function transferStockUnit(itemCode: string, serialNo: string, fromWarehouse: string, toWarehouse: string): Promise<{ message: string }> {
  return fetchAPI(`/inv/transfer`, {
    method: "POST",
    body: JSON.stringify({
      item_code: itemCode,
      serial_no: serialNo,
      from_warehouse: fromWarehouse,
      to_warehouse: toWarehouse,
    }),
  })
}

// ─── ICM110C: ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง ─────────────

export interface ICM110VoucherItem {
  status: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  doc_date: number
  doc_date_formatted: string
  period: string
  movement_code: string
  movement_name: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  item_count: number
  total_qty: number
  total_amount: number
  description: string
  remarks_1: string
  remarks_2: string
  user_id: string
}

export interface ICM110LineItem {
  seq_no: number
  status: string
  movement_code: string
  movement_name: string
  from_whs: string
  from_whs_name: string
  to_whs: string
  to_whs_name: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  serial_no: string
  engine_no: string
  qty: number
  qty2: number
  unit: string
  unit_cost: number
  total_amount: number
  description: string
  remarks_1: string
  remarks_2: string
}

export interface ICM110VoucherDetailResponse {
  header: {
    status: string
    company_code: string
    company_name: string
    branch_code: string
    branch_name: string
    doc_code: string
    doc_code_name: string
    doc_no: number
    doc_date: number
    doc_date_formatted: string
    period: string
    movement_code: string
    movement_name: string
    from_whs: string
    from_whs_name: string
    to_whs: string
    to_whs_name: string
    description: string
    remarks_1: string
    remarks_2: string
    user_id: string
    total_items: number
    total_qty: number
    total_amount: number
  }
  items: ICM110LineItem[]
}

export interface ICM110ListResponse {
  total: number
  items: ICM110VoucherItem[]
  limit: number
  offset: number
}

export interface ICM110SavePayload {
  company_code?: string
  branch_code?: string
  doc_code: string
  period?: string
  doc_date: string
  doc_no?: number
  description?: string
  from_whs?: string
  to_whs?: string
  remarks_1?: string
  remarks_2?: string
  items: Array<{
    seq_no?: number
    movement_code?: string
    from_whs?: string
    to_whs?: string
    item_code: string
    item_name?: string
    color_code?: string
    color_name?: string
    serial_no?: string
    engine_no?: string
    qty: number
    qty2?: number
    unit_cost: number
    total_amount?: number
    description?: string
    remarks_1?: string
    remarks_2?: string
  }>
  header?: Record<string, any>
}

export async function listICM110Vouchers(params?: {
  doc_code?: string
  warehouse?: string
  date_from?: string
  date_to?: string
  period?: string
  search?: string
  limit?: number
  offset?: number
}): Promise<ICM110ListResponse> {
  const q = new URLSearchParams()
  if (params?.doc_code) q.set("doc_code", params.doc_code)
  if (params?.warehouse) q.set("warehouse", params.warehouse)
  if (params?.date_from) q.set("date_from", params.date_from)
  if (params?.date_to) q.set("date_to", params.date_to)
  if (params?.period) q.set("period", params.period)
  if (params?.search) q.set("search", params.search)
  if (params?.limit) q.set("limit", params.limit.toString())
  if (params?.offset) q.set("offset", params.offset.toString())
  return fetchAPI(`/inv/icm110?${q.toString()}`)
}

export async function getICM110VoucherDetail(
  docCode: string,
  docNo: number,
  companyCode: string = "99",
  branchCode: string = "00"
): Promise<ICM110VoucherDetailResponse> {
  return fetchAPI(`/inv/icm110/${encodeURIComponent(docCode)}/${docNo}?company_code=${companyCode}&branch_code=${branchCode}`)
}

export async function createICM110Voucher(data: ICM110SavePayload): Promise<any> {
  return fetchAPI(`/inv/icm110`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function cancelICM110Voucher(docCode: string, docNo: number): Promise<any> {
  return fetchAPI(`/inv/icm110/${encodeURIComponent(docCode)}/${docNo}/cancel`, {
    method: "POST",
  })
}

export interface ICR110VoucherItem {
  status: string | null
  company_code: string
  branch_code: string
  doc_code: string
  doc_code_name: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  ref_doc: string
  total_amount: number
  vat_amount: number
  from_wh: string
  from_wh_name: string
  to_wh: string
  to_wh_name: string
  movement_code: string
  movement_name?: string
  line_count: number
  total_qty: number
  items_summary: string
  serials_summary: string
}

export interface ICR110ListResponse {
  total: number
  total_amount: number
  items: ICR110VoucherItem[]
}

export interface ICR110FilterParams {
  company_code?: string
  branch_code?: string
  year?: string
  doc_code?: string
  doc_no_from?: number
  doc_no_to?: number
  doc_no?: number
  date_from?: number
  date_to?: number
  search?: string
  limit?: number
  offset?: number
}

export async function getICR110Vouchers(params: ICR110FilterParams = {}): Promise<ICR110ListResponse> {
  const query = new URLSearchParams()
  if (params.company_code) query.set("company_code", params.company_code)
  if (params.branch_code && params.branch_code !== "ALL") query.set("branch_code", params.branch_code)
  if (params.year) query.set("year", params.year)
  if (params.doc_code && params.doc_code !== "ALL") query.set("doc_code", params.doc_code)
  if (params.doc_no_from !== undefined && !isNaN(params.doc_no_from)) query.set("doc_no_from", params.doc_no_from.toString())
  if (params.doc_no_to !== undefined && !isNaN(params.doc_no_to)) query.set("doc_no_to", params.doc_no_to.toString())
  if (params.doc_no !== undefined && !isNaN(params.doc_no)) query.set("doc_no", params.doc_no.toString())
  if (params.search) query.set("search", params.search)
  if (params.limit) query.set("limit", params.limit.toString())
  if (params.offset) query.set("offset", params.offset.toString())
  return fetchAPI(`/inv/icr110?${query.toString()}`)
}

export async function getICR110VoucherDetail(
  docCode: string,
  docNo: number,
  companyCode: string = "99",
  branchCode: string = "00"
): Promise<ICM110VoucherDetailResponse> {
  return fetchAPI(`/inv/icr110/${encodeURIComponent(docCode)}/${encodeURIComponent(docNo)}?company_code=${encodeURIComponent(companyCode)}&branch_code=${encodeURIComponent(branchCode)}`)
}

export async function getICR110BatchVouchers(
  vouchers: Array<{ doc_code: string; doc_no: number; company_code?: string; branch_code?: string }>
): Promise<{ count: number; vouchers: ICM110VoucherDetailResponse[] }> {
  return fetchAPI(`/inv/icr110/batch-vouchers`, {
    method: "POST",
    body: JSON.stringify({ vouchers }),
  })
}

export async function getMovementLookups(docCode?: string): Promise<Array<{ code: string; name: string }>> {
  const q = docCode ? `?doc_code=${encodeURIComponent(docCode)}` : ""
  return fetchAPI(`/inv/lookups/movements${q}`)
}

export async function getProductLookups(search?: string, whs?: string, limit: number = 100): Promise<Array<{
  item_code: string
  item_name: string
  unit: string
  standard_cost: number
  retail_price: number
  on_hand_qty: number
  total_cost: number
}>> {
  const q = new URLSearchParams()
  if (search) q.set("search", search)
  if (whs) q.set("whs", whs)
  q.set("limit", limit.toString())
  return fetchAPI(`/inv/lookups/products?${q.toString()}`)
}

export async function getSerialLookups(search?: string, whs?: string, limit: number = 100): Promise<Array<{
  serial_no: string
  frame_no: string
  engine_no: string
  item_code: string
  item_name: string
  color_code: string
  color_name: string
  current_whs: string
  whs_name: string
  on_hand_qty: number
  unit_cost: number
}>> {
  const q = new URLSearchParams()
  if (search) q.set("search", search)
  if (whs) q.set("whs", whs)
  q.set("limit", limit.toString())
  return fetchAPI(`/inv/lookups/serials?${q.toString()}`)
}


// ─── Kick Back Control (KBSRC / KBM110, KBM210, KBR110) ──────

export interface KickBackItem {
  status: string
  company_code: string
  branch_code: string
  seq_no: number
  order_date: number | null
  order_date_formatted: string
  payee_code: string
  item_code: string
  item_name: string
  serial_no: string
  color_code: string
  qty: number
  unit_rate: number
  total_amount: number
  is_approved: boolean
  description: string
}

export interface KickBackListResponse {
  total: number
  total_amount: number
  items: KickBackItem[]
  limit: number
  offset: number
}

export interface KickBackSummaryResponse {
  total_payees: number
  grand_total_commission: number
  by_payee: Array<{
    payee_code: string
    total_records: number
    total_units: number
    total_commission_amount: number
    approved_records: number
  }>
}

export async function getKickBackRecords(search?: string, approved?: string, limit: number = 100, offset: number = 0): Promise<KickBackListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (approved) params.set("approved", approved)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/kb/records?${params.toString()}`)
}

export async function getKickBackDetails(seqNo: number): Promise<any> {
  return fetchAPI(`/kb/records/${seqNo}`)
}

export async function approveKickBackRecord(seqNo: number, approvedBy: string, notes?: string): Promise<{ message: string }> {
  return fetchAPI(`/kb/records/${seqNo}/approve`, {
    method: "POST",
    body: JSON.stringify({ approved_by: approvedBy, notes }),
  })
}

export async function createKickBackRecord(data: {
  branch_code?: string
  order_date: number
  payee_code: string
  item_code: string
  serial_no?: string
  color_code?: string
  qty: number
  unit_rate: number
  description?: string
}): Promise<{ message: string; seq_no: number; total_amount: number }> {
  return fetchAPI(`/kb/records`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function getKickBackSummary(): Promise<KickBackSummaryResponse> {
  return fetchAPI(`/kb/summary`)
}

// ─── Monthly Operations & EOM Closing (MONSRC / ICM200, ICP120) 

export interface MonthlyAuditItem {
  item_code: string
  item_name: string
  serial_no: string
  warehouse_code: string
  system_qty: number
  physical_qty: number
  variance_qty: number
  unit_cost: number
  total_value: number
}

export interface MonthlyAuditResponse {
  total: number
  total_value: number
  items: MonthlyAuditItem[]
  limit: number
  offset: number
}

export interface MonthlyStatusResponse {
  current_fiscal_year: number
  current_period: number
  period_status: string
  last_closed_period: string
  pending_batches: Array<{
    module: string
    status: string
    records_to_process: number
  }>
}

export interface MonthlyReconciliationResponse {
  fiscal_year: number
  period: number
  inventory_subledger_total: number
  gl_inventory_account_balance: number
  variance: number
  reconciliation_status: string
  verified_at: string
}

export async function getMonthlyAudit(warehouse?: string, limit: number = 100, offset: number = 0): Promise<MonthlyAuditResponse> {
  const params = new URLSearchParams()
  if (warehouse) params.set("warehouse", warehouse)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/monthly/audit?${params.toString()}`)
}

export async function getMonthlyStatus(): Promise<MonthlyStatusResponse> {
  return fetchAPI(`/monthly/status`)
}

export async function closeMonthlyPeriod(year: number, month: number, closedBy: string = "ADMIN"): Promise<any> {
  return fetchAPI(`/monthly/close-month`, {
    method: "POST",
    body: JSON.stringify({ period_year: year, period_month: month, closed_by: closedBy }),
  })
}

export async function getMonthlyReconciliation(): Promise<MonthlyReconciliationResponse> {
  return fetchAPI(`/monthly/reconciliation`)
}

// ─── Payroll & Compensation (PAYSRC / PRM110, PRC201, PRR110) ─

export interface EmployeeItem {
  status: string
  emp_no: number
  prefix_code: string
  first_name: string
  last_name: string
  full_name: string
  company_code: string
  department: string
  position_code: string
  basic_salary: number
  bank_code: string
  bank_account: string
}

export interface EmployeeListResponse {
  total: number
  total_basic_salary: number
  items: EmployeeItem[]
  limit: number
  offset: number
}

export interface PayrollCalculationLine {
  emp_no: number
  emp_name: string
  department: string
  basic_salary: number
  social_security: number
  withholding_tax: number
  net_payable: number
}

export interface PayrollCalculationResponse {
  period: string
  total_employees: number
  total_gross_salary: number
  total_social_security: number
  total_withholding_tax: number
  total_net_payable: number
  calculated_at: string
  lines: PayrollCalculationLine[]
}

export interface PayTableItem {
  status: string
  format_code: string
  code_id: string
  code_no: string
  seq_no: number
  thai_desc: string
  eng_desc: string
  value_1: number
  percentage: number
}

export async function getEmployees(search?: string, department?: string, limit: number = 100, offset: number = 0): Promise<EmployeeListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (department) params.set("department", department)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/payroll/employees?${params.toString()}`)
}

export async function addEmployee(data: {
  emp_no: number
  prefix_code?: string
  first_name: string
  last_name: string
  department?: string
  position_code?: string
  salary: number
  bank_code?: string
  bank_account?: string
}): Promise<{ message: string; emp_no: number }> {
  return fetchAPI(`/payroll/employees`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function getPayTables(formatType?: string): Promise<{ total: number; items: PayTableItem[] }> {
  const params = new URLSearchParams()
  if (formatType) params.set("format_type", formatType)
  return fetchAPI(`/payroll/pay-tables?${params.toString()}`)
}

export async function calculatePayroll(year: number = 2026, month: number = 1): Promise<PayrollCalculationResponse> {
  return fetchAPI(`/payroll/calculate`, {
    method: "POST",
    body: JSON.stringify({ period_year: year, period_month: month }),
  })
}

export async function getPayrollSummary(): Promise<{ departments: Array<{ department: string; total_employees: number; total_department_salary: number }> }> {
  return fetchAPI(`/payroll/summary`)
}

// ─── Promotions & Customer Payment (PMTSRC / PMM110, PMM120) ─

export interface PromotionItem {
  status: string
  fiscal_year: number
  period: number
  company_code: string
  branch_code: string
  doc_code: string
  promo_no: number
  seq_no: number
  promo_date: number | null
  promo_date_formatted: string
  campaign_name: string
}

export interface PromotionListResponse {
  total: number
  items: PromotionItem[]
  limit: number
  offset: number
}

export interface PaymentRequestItem {
  status: string
  fiscal_year: number
  customer_no: string
  customer_name: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  request_date: number | null
  request_date_formatted: string
  request_amount: number
  balance_amount: number
}

export interface PaymentRequestListResponse {
  total: number
  total_amount: number
  items: PaymentRequestItem[]
  limit: number
  offset: number
}

export interface SettledReceiptItem {
  status: string
  fiscal_year: number
  customer_no: string
  customer_name: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  receipt_date: number | null
  receipt_date_formatted: string
  receipt_amount: number
}

export interface SettledReceiptListResponse {
  total: number
  total_amount: number
  items: SettledReceiptItem[]
  limit: number
  offset: number
}

export interface PaymentSummaryResponse {
  total_payment_requests: number
  total_request_amount: number
  total_settled_receipts: number
  total_settled_amount: number
  active_promotions: number
}

export async function getPromotions(search?: string, limit: number = 100, offset: number = 0): Promise<PromotionListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/pmt/promotions?${params.toString()}`)
}

export async function getPaymentRequests(search?: string, customerNo?: string, limit: number = 100, offset: number = 0): Promise<PaymentRequestListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (customerNo) params.set("customer_no", customerNo)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/pmt/payment-requests?${params.toString()}`)
}

export async function processPaymentRequest(docNo: number, receiptNo?: string, processedBy: string = "CASHIER"): Promise<{ message: string }> {
  return fetchAPI(`/pmt/payment-requests/${docNo}/process`, {
    method: "POST",
    body: JSON.stringify({ receipt_no: receiptNo, processed_by: processedBy }),
  })
}

export async function getSettledReceipts(search?: string, limit: number = 100, offset: number = 0): Promise<SettledReceiptListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/pmt/receipts?${params.toString()}`)
}

export async function getPaymentSummary(): Promise<PaymentSummaryResponse> {
  return fetchAPI(`/pmt/summary`)
}

// ─── Purchasing & Goods Inward (PURSRC / PUR210, APM130, PUR230) ─

export interface PurchaseOrderItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  seq_no: number
  order_date: number | null
  order_date_formatted: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  order_qty: number
  unit_price: number
  total_amount: number
}

export interface PurchaseOrderListResponse {
  total: number
  total_spend: number
  items: PurchaseOrderItem[]
  limit: number
  offset: number
}

export interface PurchaseOrderLine {
  seq_no: number
  item_code: string
  item_name: string
  order_qty: number
  unit_price: number
  total_amount: number
}

export interface PurchaseOrderDetailResponse {
  order_no: number
  order_date_formatted: string
  vendor_code: string
  vendor_name: string
  status: string
  lines: PurchaseOrderLine[]
}

export interface PurchasingSummaryResponse {
  total_orders: number
  total_vendors: number
  total_spend: number
  top_vendors: Array<{
    vendor_code: string
    vendor_name: string
    total_orders: number
    total_qty: number
    total_spend: number
  }>
}

export async function getPurchaseOrders(search?: string, vendorCode?: string, limit: number = 100, offset: number = 0): Promise<PurchaseOrderListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (vendorCode) params.set("vendor_code", vendorCode)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/purchasing/orders?${params.toString()}`)
}

export async function getPurchaseOrderDetails(orderNo: number): Promise<PurchaseOrderDetailResponse> {
  return fetchAPI(`/purchasing/orders/${orderNo}`)
}

export async function createPurchaseOrder(data: {
  vendor_code: string
  item_code: string
  order_date: number
  order_qty: number
  unit_price: number
  branch_code?: string
  notes?: string
}): Promise<{ message: string; order_no: number; total_amount: number }> {
  return fetchAPI(`/purchasing/orders`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function receivePurchaseOrder(orderNo: number, receivedQty: number = 1, warehouseCode: string = "W01"): Promise<{ message: string }> {
  return fetchAPI(`/purchasing/orders/${orderNo}/receive`, {
    method: "POST",
    body: JSON.stringify({ received_qty: receivedQty, warehouse_code: warehouseCode }),
  })
}

export async function getPurchasingSummary(): Promise<PurchasingSummaryResponse> {
  return fetchAPI(`/purchasing/summary`)
}

// ─── Receipts & Purchase Analysis (RECSRC / PAQ110, PAR110, PAR120) ─

export interface ReceiptAnalysisItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number | null
  doc_date_formatted: string
  department: string
  ref_code: string
  ref_no: number
  receipt_code: string
  receipt_no: string
}

export interface ReceiptAnalysisListResponse {
  total: number
  items: ReceiptAnalysisItem[]
  limit: number
  offset: number
}

export interface VendorPerformanceItem {
  vendor_code: string
  vendor_name: string
  total_po: number
  total_ordered_qty: number
  total_received_qty: number
  fulfillment_rate: number
}

export interface PriceVarianceItem {
  order_no: number
  item_code: string
  item_name: string
  vendor_code: string
  vendor_name: string
  order_qty: number
  purchase_price: number
  standard_cost: number
  unit_variance: number
  total_variance: number
}

export interface ReceiptsSummaryResponse {
  total_receipt_records: number
  total_parts_transactions: number
  received_orders_count: number
  total_received_units: number
  average_fulfillment_rate: number
}

export async function getReceiptsAnalysis(search?: string, limit: number = 100, offset: number = 0): Promise<ReceiptAnalysisListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/rec/analysis?${params.toString()}`)
}

export async function getVendorPerformance(): Promise<{ vendors: VendorPerformanceItem[] }> {
  return fetchAPI(`/rec/vendor-performance`)
}

export async function getPriceVariance(limit: number = 50): Promise<{ items: PriceVarianceItem[] }> {
  return fetchAPI(`/rec/price-variance?limit=${limit}`)
}

export async function getReceiptsSummary(): Promise<ReceiptsSummaryResponse> {
  return fetchAPI(`/rec/summary`)
}

// ─── Red Plates Management (REDSRC / RPM110, RPM210, RPM220) ─

export interface RedPlateItem {
  status: string
  company_code: string
  branch_code: string
  department: string
  warehouse: string
  plate_prefix: string
  plate_no: number
  full_plate_number: string
  province_code: string
  purchase_date: number | null
  purchase_date_formatted: string
  deposit_amount: number
  available_flag: string
  is_available: boolean
  remarks: string
}

export interface RedPlateListResponse {
  total: number
  total_deposit_value: number
  items: RedPlateItem[]
  limit: number
  offset: number
}

export interface RedPlateTransactionItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  plate_prefix: string
  plate_no: number
  full_plate_number: string
  trans_date: number | null
  trans_date_formatted: string
  movement_type: string
  movement_name: string
  customer_ref: string
}

export interface RedPlateSummaryResponse {
  total_plates: number
  available_plates: number
  borrowed_plates: number
  total_deposit_value: number
  held_deposit_value: number
}

export async function getRedPlatesInventory(search?: string, availableOnly?: boolean, limit: number = 100, offset: number = 0): Promise<RedPlateListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (availableOnly !== undefined) params.set("available_only", availableOnly.toString())
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/red/plates?${params.toString()}`)
}

export async function registerRedPlate(data: {
  plate_prefix: string
  plate_no: number
  province_code?: string
  deposit_amount?: number
  branch_code?: string
}): Promise<{ message: string; plate_number: string }> {
  return fetchAPI(`/red/plates`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function borrowRedPlate(plateId: string, data: {
  customer_no: string
  customer_name?: string
  sales_rep?: string
  deposit_amount?: number
  borrow_date?: number
}): Promise<{ message: string }> {
  return fetchAPI(`/red/plates/${plateId}/borrow`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function returnRedPlate(plateId: string, data: {
  return_date?: number
  refund_deposit?: boolean
  notes?: string
}): Promise<{ message: string }> {
  return fetchAPI(`/red/plates/${plateId}/return`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function getRedPlateTransactions(): Promise<{ total: number; items: RedPlateTransactionItem[] }> {
  return fetchAPI(`/red/transactions`)
}

export async function getRedPlateSummary(): Promise<RedPlateSummaryResponse> {
  return fetchAPI(`/red/summary`)
}

// ─── Vehicle Registration (REGSRC / RGM110, RGM210, RGM220) ──

export interface RegistrationItem {
  status: string
  fiscal_year: number
  customer_no: string
  customer_name: string
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number | null
  doc_date_formatted: string
  plate_no: string
  province_code: string
  road_tax_amount: number
  reg_fee_amount: number
  total_fee_amount: number
}

export interface RegistrationListResponse {
  total: number
  total_fee_value: number
  items: RegistrationItem[]
  limit: number
  offset: number
}

export interface RegistrationExpenseItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  seq_no: number
  expense_code: string
  expense_amount: number
  description: string
}

export interface RegistrationSummaryResponse {
  total_jobs: number
  completed_jobs: number
  pending_jobs: number
  total_fees: number
  total_road_tax: number
}

export async function getRegistrations(search?: string, status?: string, limit: number = 100, offset: number = 0): Promise<RegistrationListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (status) params.set("status", status)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/reg/registrations?${params.toString()}`)
}

export async function createRegistration(data: {
  customer_no: string
  plate_no: string
  doc_date: number
  road_tax_amount: number
  compulsory_ins_amount: number
  reg_fee_amount: number
  province_code?: string
  branch_code?: string
}): Promise<{ message: string; doc_no: number; total_fee: number }> {
  return fetchAPI(`/reg/registrations`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function completeRegistration(docNo: number): Promise<{ message: string }> {
  return fetchAPI(`/reg/registrations/${docNo}/complete`, {
    method: "POST",
  })
}

export async function getRegistrationExpenses(limit: number = 50): Promise<{ total: number; items: RegistrationExpenseItem[] }> {
  return fetchAPI(`/reg/expenses?limit=${limit}`)
}

export async function getRegistrationSummary(): Promise<RegistrationSummaryResponse> {
  return fetchAPI(`/reg/summary`)
}

// ─── Sales Analysis (SALSRC / SAQ110, SAR110, SAR210, SAR290) ──

export interface SalesAnalysisItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  order_no: number
  seq_no: number
  order_date: number | null
  order_date_formatted: string
  department: string
  customer_no: string
  customer_name: string
  product_code: string
  product_name: string
  series_code: string
  order_qty: number
  unit_price: number
  net_amount: number
  unit_cost: number
  gross_profit: number
}

export interface SalesAnalysisListResponse {
  total: number
  total_sales_value: number
  items: SalesAnalysisItem[]
  limit: number
  offset: number
}

export interface SalesByProductItem {
  product_code: string
  product_name: string
  series_code: string
  total_orders: number
  total_qty: number
  total_sales_amount: number
}

export interface SalesByCustomerItem {
  customer_no: string
  customer_name: string
  total_orders: number
  total_units: number
  total_spent: number
}

export interface SalesSummaryResponse {
  total_orders: number
  total_units_sold: number
  total_revenue: number
  total_cost: number
  gross_profit: number
  margin_percentage: number
}

export async function getSalesAnalysis(search?: string, customerNo?: string, productCode?: string, limit: number = 100, offset: number = 0): Promise<SalesAnalysisListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (customerNo) params.set("customer_no", customerNo)
  if (productCode) params.set("product_code", productCode)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/sal/analysis?${params.toString()}`)
}

export async function getSalesByProduct(): Promise<{ total: number; products: SalesByProductItem[] }> {
  return fetchAPI(`/sal/by-product`)
}

export async function getSalesByCustomer(): Promise<{ total: number; customers: SalesByCustomerItem[] }> {
  return fetchAPI(`/sal/by-customer`)
}

export async function getSalesAnalyticsSummary(): Promise<SalesSummaryResponse> {
  return fetchAPI(`/sal/summary`)
}

// ─── Parts & Service (SERVSRC / MRM110, MRM120, MRM130, MRM210) ──

export interface ServiceJobItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  department: string
  job_no: string
  seq_no: number
  repair_date: number | null
  repair_date_formatted: string
  series_code: string
  customer_no: string
  customer_name: string
  plate_no: string
  job_description: string
  labor_amount: number
  parts_amount: number
  total_amount: number
  vat_amount: number
}

export interface ServiceJobListResponse {
  total: number
  total_revenue_value: number
  items: ServiceJobItem[]
  limit: number
  offset: number
}

export interface PartsRequisitionItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  trans_date: number | null
  trans_date_formatted: string
  part_no: string
  issue_qty: number
  unit_price: number
  total_amount: number
}

export interface ServiceSummaryResponse {
  total_jobs: number
  completed_jobs: number
  in_progress_jobs: number
  total_revenue: number
  labor_revenue: number
  parts_revenue: number
  vat_revenue: number
}

export async function getServiceJobs(search?: string, status?: string, limit: number = 100, offset: number = 0): Promise<ServiceJobListResponse> {
  const params = new URLSearchParams()
  if (search) params.set("search", search)
  if (status) params.set("status", status)
  params.set("limit", limit.toString())
  params.set("offset", offset.toString())
  return fetchAPI(`/serv/jobs?${params.toString()}`)
}

export async function createServiceJob(data: {
  customer_no: string
  plate_no: string
  series_code?: string
  repair_date?: number
  labor_charge?: number
  parts_charge?: number
  description?: string
  branch_code?: string
}): Promise<{ message: string; job_no: string; total_amount: number }> {
  return fetchAPI(`/serv/jobs`, {
    method: "POST",
    body: JSON.stringify(data),
  })
}

export async function completeServiceJob(jobNo: string): Promise<{ message: string }> {
  return fetchAPI(`/serv/jobs/${jobNo}/complete`, {
    method: "POST",
  })
}

export async function getPartsRequisitions(limit: number = 50): Promise<{ total: number; items: PartsRequisitionItem[] }> {
  return fetchAPI(`/serv/parts-requisitions?limit=${limit}`)
}

export async function getServiceSummary(): Promise<ServiceSummaryResponse> {
  return fetchAPI(`/serv/summary`)
}





















