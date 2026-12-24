export interface CarOrderListItem {
  status: string;
  order_year?: number;
  order_no: number;
  order_date: number;
  order_date_formatted: string;
  company_code: string;
  branch_code: string;
  department_code: string;
  department_name: string;
  customer_code: string;
  customer_name: string;
  model_code: string;
  model_name: string;
  model_image_url?: string;
  color_code: string;
  color_name: string;
  chassis_no: string;
  engine_no: string;
  unit_price: number;
  net_amount: number;
  sale_type: string;
  salesman_code: number;
  salesman_name: string;
  is_approved: boolean;
  is_printed: boolean;
  is_editable: boolean;
  is_cancellable: boolean;
}

export interface AccessoryItem {
  seq_no?: number;
  item_code: string;
  item_name: string;
  color_code?: string;
  serial_no?: string;
  quantity: number;
  quantity2?: number;
  unit_price: number;
  unit_price2?: number;
  discount_pct: number;
  total_amount: number;
  is_free: boolean;
  warehouse: string;
  status?: "A" | "I";
}

export interface ExpenseItem {
  seq_no?: number;
  expense_code: string;
  expense_name: string;
  amount: number;
  payer_type: "1" | "2" | "3" | "4" | "5";
  collector_type: "1" | "2";
  status: "A" | "I";
}

export interface ExpenseTypeOption {
  code: string;
  name: string;
}

export interface FreeGiftModelOption {
  model_code: string;
  model_name_thai: string;
  items_count: number;
  total_standard_amount: number;
}

export interface Crm210FormState {
  order_year?: number;
  company_code: string;
  branch_code: string;
  department_code: string;
  order_no: number;
  order_date: string;
  customer_type: "1" | "2";
  customer_code: string;
  customer_name: string;
  customer_address1?: string;
  customer_address2?: string;
  customer_phone?: string;
  customer_tax_id?: string;
  salesman_code: number;
  salesman_name: string;
  broker_code: string;
  broker_name: string;
  co_buyer_1: string;
  co_buyer_2: string;

  // Vehicle (SCRN04)
  model_code: string;
  model_name: string;
  model_image_url?: string;
  color_code: string;
  color_name: string;
  chassis_no: string;
  engine_no: string;
  product_type: string;
  warehouse: string;
  delivery_date: string;

  // Financial (SCRN04)
  car_price: number;
  discount_pct: number;
  discount_amount: number;
  net_price: number;
  tax_amount: number;
  vat_included: "Y" | "N";
  sale_type: "S" | "F";
  finance_code: string;
  finance_name: string;
  down_payment: number;
  finance_amount: number;
  terms_months: number;
  interest_rate: number;
  monthly_payment: number;

  // Fees (CM1..CM5)
  other_expenses: number;
  red_plate_deposit: number;
  reg_fee: number;
  booking_deposit: number;
  insurance_fee: number;

  // Insurance & Payment (SCRN10)
  compulsory_ins_code: string;
  compulsory_ins_name: string;
  compulsory_contract_no: string;
  compulsory_premium: number;
  compulsory_start_date: string;
  compulsory_end_date: string;
  voluntary_ins_code: string;
  voluntary_ins_name: string;
  voluntary_sum_insured: number;
  voluntary_premium: number;
  voluntary_start_date: string;
  voluntary_end_date: string;
  receive_doc_date: string;
  receive_doc_no: string;
  receive_person: string;
  payment_method: string;

  // Notes & Accessories & Expenses
  notes: string;
  narration_lines: string[];
  accessories: AccessoryItem[];
  expenses: ExpenseItem[];
}

export interface LookupOption {
  code: string;
  name: string;
}

export interface CustomerOption {
  code: string;
  code_formatted: string;
  name: string;
  address1: string;
  address2: string;
  tel: string;
  tax_id: string;
  customer_type: string;
  customer_type_label: string;
}

export interface SalesmanOption {
  code: number;
  code_formatted: string;
  name: string;
  department: string;
}

export interface ChassisOption {
  frame_no: string;
  engine_no: string;
  item_code: string;
  item_name: string;
  color_code: string;
  color_name: string;
  current_whs: string;
  unit_cost: number;
  image_url?: string;
}

export interface ModelOption {
  code: string;
  name: string;
  category: string;
  image_url?: string;
}

export interface ColorOption {
  code: string;
  name: string;
  eng_name?: string;
}

export interface FinanceOption {
  code: string;
  name: string;
  address?: string;
}

export interface AccessoryItemOption {
  item_code: string;
  item_name_thai: string;
  item_name_eng: string;
  unit_price: number;
  unit_label: string;
}

export function getFirstDayOfMonthDDMMYY(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(-2);
  return `01/${mm}/${yy}`;
}

export function getTodayDDMMYY(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
}

export function createEmptyAccessory(): AccessoryItem {
  return {
    item_code: "",
    item_name: "",
    color_code: "",
    serial_no: "",
    quantity: 1,
    quantity2: 0,
    unit_price: 0,
    unit_price2: 0,
    discount_pct: 0,
    total_amount: 0,
    is_free: true,
    warehouse: "GD1",
    status: "A",
  };
}

export function createEmptyExpense(): ExpenseItem {
  return {
    expense_code: "",
    expense_name: "",
    amount: 0,
    payer_type: "1",
    collector_type: "1",
    status: "A",
  };
}

export function createInitialFormState(
  companyCode = "99",
  branchCode = "00",
  departmentCode = "00"
): Crm210FormState {
  return {
    company_code: companyCode,
    branch_code: branchCode,
    department_code: departmentCode,
    order_no: 0,
    order_date: getTodayDDMMYY(),
    customer_type: "1",
    customer_code: "",
    customer_name: "",
    customer_address1: "",
    customer_address2: "",
    customer_phone: "",
    customer_tax_id: "",
    salesman_code: 0,
    salesman_name: "",
    broker_code: "",
    broker_name: "",
    co_buyer_1: "",
    co_buyer_2: "",
    model_code: "",
    model_name: "",
    model_image_url: "",
    color_code: "",
    color_name: "",
    chassis_no: "",
    engine_no: "",
    product_type: "N",
    warehouse: branchCode === "00" ? "W00" : `W${branchCode}`,
    delivery_date: "",
    car_price: 0,
    discount_pct: 0,
    discount_amount: 0,
    net_price: 0,
    tax_amount: 0,
    vat_included: "Y",
    sale_type: "S",
    finance_code: "",
    finance_name: "",
    down_payment: 0,
    finance_amount: 0,
    terms_months: 0,
    interest_rate: 0,
    monthly_payment: 0,
    other_expenses: 0,
    red_plate_deposit: 0,
    reg_fee: 0,
    booking_deposit: 0,
    insurance_fee: 0,
    compulsory_ins_code: "",
    compulsory_ins_name: "",
    compulsory_contract_no: "",
    compulsory_premium: 0,
    compulsory_start_date: "",
    compulsory_end_date: "",
    voluntary_ins_code: "",
    voluntary_ins_name: "",
    voluntary_sum_insured: 0,
    voluntary_premium: 0,
    voluntary_start_date: "",
    voluntary_end_date: "",
    receive_doc_date: "",
    receive_doc_no: "",
    receive_person: "",
    payment_method: "",
    notes: "",
    narration_lines: ["", "", "", "", "", ""],
    accessories: [createEmptyAccessory()],
    expenses: [],
  };
}
