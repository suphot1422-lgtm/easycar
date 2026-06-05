const getApiBase = () => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL
  if (!envUrl) return "http://localhost:8000/api/v1"
  return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`
}
const API_BASE = getApiBase()

async function fetchAPI<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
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
}

export interface MainCodeListResponse {
  total: number
  items: MainCodeCategory[]
}

export async function getMainCodes(search?: string): Promise<MainCodeListResponse> {
  const params = search ? `?search=${encodeURIComponent(search)}` : ""
  return fetchAPI(`/codes/${params}`)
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
  return fetchAPI(`/codes/`, {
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
  return fetchAPI(`/doc-numbers/${qs}`)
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
  return fetchAPI(`/doc-numbers/`, {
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
  return fetchAPI(`/products/${qs}`)
}

export async function getProduct(
  company: string,
  item_no: string
): Promise<SetupProduct> {
  return fetchAPI(`/products/${encodeURIComponent(company)}/${encodeURIComponent(item_no)}`)
}

export async function createProduct(data: Partial<SetupProduct>): Promise<SetupProduct> {
  return fetchAPI(`/products/`, {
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
  company: string
  branch: string
  vend_no: string
  vend_name_en: string | null
  vend_name_th: string | null

  addr1_line1: string | null
  addr1_line2: string | null
  addr1_line3: string | null
  zip_code1: string | null
  tel_no1: string | null

  addr2_line1: string | null
  addr2_line2: string | null
  addr2_line3: string | null
  zip_code2: string | null
  tel_no2: string | null

  addr3_line1: string | null
  addr3_line2: string | null
  addr3_line3: string | null
  zip_code3: string | null
  tel_no3: string | null

  region_code: string | null
  area_code: string | null
  sub_area_code: string | null
  divided_sub_area_code: string | null
  
  vend_type: string | null
  contact_person1: string | null
  contact_person2: string | null
  order_type: string | null
  
  tax_id: string | null
  withholding_tax_type: string | null
  type_income: string | null
  pct_tax: number
  
  bank_code: string | null
  bank_acc_no: string | null
  beneficiary_charge: string | null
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
  if (params?.company) q.set("company", params.company)
  if (params?.branch) q.set("branch", params.branch)
  if (params?.page) q.set("page", String(params.page))
  if (params?.page_size) q.set("page_size", String(params.page_size))
  const qs = q.toString() ? `?${q.toString()}` : ""
  return fetchAPI(`/vendors/${qs}`)
}

export async function getVendor(
  company: string,
  branch: string,
  vend_no: string
): Promise<SetupVendor> {
  return fetchAPI(`/vendors/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(vend_no)}`)
}

export async function createVendor(data: Partial<SetupVendor>): Promise<SetupVendor> {
  return fetchAPI(`/vendors/`, {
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
  return fetchAPI(`/vendors/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(vend_no)}`, {
    method: "PUT",
    body: JSON.stringify(data),
  })
}

export async function deleteVendor(
  company: string,
  branch: string,
  vend_no: string
): Promise<void> {
  await fetchAPI(`/vendors/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(vend_no)}`, {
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
  return fetchAPI(`/customers/${qs}`)
}

export async function getCustomer(
  company: string,
  branch: string,
  cust_no: string
): Promise<SetupCustomer> {
  return fetchAPI(`/customers/${encodeURIComponent(company)}/${encodeURIComponent(branch)}/${encodeURIComponent(cust_no)}`)
}

export async function createCustomer(data: Partial<SetupCustomer>): Promise<SetupCustomer> {
  return fetchAPI(`/customers/`, {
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
  return fetchAPI(`/red-plates/${qs}`)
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
  return fetchAPI(`/red-plates/`, {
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
  return fetchAPI(`/company-tax/${qs}`)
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
  return fetchAPI(`/company-tax/`, {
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


