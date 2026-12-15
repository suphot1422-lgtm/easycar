export interface AiCompanyOption {
  code: string
  name: string
}

export interface StockCategoryCount {
  key: string
  label: string
  count: number
  value: number
}

export interface DeadStockSummary {
  total_sku: number
  total_qty: number
  total_stock_value: number
  dead_stock_value: number
  dead_stock_pct: number
  dead_stock_count: number
  critical_value: number
  high_risk_value: number
  watch_value: number
  anomaly_value: number
  anomaly_count: number
  healthy_value: number
  carrying_cost_year: number
  carrying_cost_month: number
  carrying_cost_day: number
  potential_cash_release_30pct: number
}

export interface DeadStockTier {
  tier: string
  label: string
  count: number
  value: number
  pct: number
}

export interface DeadStockWarehouse {
  warehouse: string
  warehouse_name: string
  sku_count: number
  total_value: number
  dead_value: number
}

export interface DeadStockItem {
  company_code: string
  item_code: string
  item_name: string
  item_category_code: string
  item_category_name: string
  stock_category: string
  color_name: string
  frame_no: string
  warehouse: string
  warehouse_name: string
  qty: number
  unit: string
  cost_value: number
  receive_date: string
  age_days: number | null
  annual_usage: number
  mov_count: number
  risk_score: number
  risk_tier: string
  carrying_cost_month: number
  carrying_cost_day: number
  ai_action: string
}

export interface DeadStockResponse {
  company_code: string
  stock_category: string
  as_of_date: string
  as_of_date_iso: string
  carrying_rate_pct: number
  category_counts: StockCategoryCount[]
  summary: DeadStockSummary
  by_tier: DeadStockTier[]
  by_warehouse: DeadStockWarehouse[]
  warehouses: { code: string; name: string }[]
  priority_actions: DeadStockItem[]
  pagination: {
    page: number
    page_size: number
    total_items: number
    total_pages: number
  }
  items: DeadStockItem[]
}

export interface CashflowForecastPeriod {
  bucket: string
  label: string
  inflow_ar: number
  outflow_ap: number
  net_flow: number
  cumulative_net: number
}

export interface CashflowAnomaly {
  severity: "critical" | "warning" | "info"
  category: string
  title: string
  detail: string
  amount_thb: number
  action: string
}

export interface CashflowDebtor {
  customer_code: string
  customer_name: string
  doc_count: number
  balance: number
  overdue_amount: number
  share_pct: number
  nearest_due_date: string
}

export interface CashflowVendor {
  vendor_code: string
  vendor_name: string
  doc_count: number
  amount: number
  share_pct: number
  nearest_due_date: string
}

export interface CashflowResponse {
  company_code: string
  anchor_date: string
  gl_cash: {
    cash_in_hand: number
    bank_deposits: number
    gl_cash_net: number
  }
  ar: {
    total_open: number
    doc_count: number
    buckets: Record<string, number>
    top_debtors: CashflowDebtor[]
  }
  ap: {
    total_open: number
    doc_count: number
    buckets: Record<string, number>
    top_vendors: CashflowVendor[]
    peak_due_date: string
    peak_due_amount: number
  }
  dead_stock_link: {
    total_stock_value: number
    dead_stock_value: number
    dead_stock_pct: number
    carrying_cost_day: number
    carrying_cost_month: number
  }
  summary_90d: {
    inflow_90d: number
    outflow_90d: number
    net_90d: number
    ar_overdue: number
    ap_overdue: number
    daily_ar_target: number
    daily_ap_avg: number
  }
  what_if: {
    dead_stock_clearance_pct: number
    discount_pct: number
    ar_acceleration_pct: number
    ar_base_amount: number
    cash_from_dead_stock: number
    cash_from_ar_accel: number
    total_unlocked_cash: number
    daily_cash_boost_90d: number
    saved_carrying_cost_month: number
  }
  forecast: CashflowForecastPeriod[]
  anomalies: CashflowAnomaly[]
}

export interface NiaLayerItem {
  id: string
  layer_no: string
  title: string
  status: string
  role_summary: string
  capabilities: string[]
  connects_to: string
}

export interface NiaBlueprintResponse {
  company_code: string
  budget_mode: "lean" | "full"
  nia_track: string
  living_lab_baseline: {
    total_sku: number
    total_stock_value: number
    vehicle_stock_value: number
    parts_stock_value: number
    dead_stock_value: number
    dead_stock_pct: number
    ar_open_total: number
    ap_open_total: number
    gl_cash_net: number
  }
  layers: NiaLayerItem[]
  budget_rows: {
    part: string
    category: string
    scope_note: string
    total_thb: number
    nia_75_thb: number
    company_25_thb: number
  }[]
  budget_summary: {
    total_budget: number
    nia_75_total: number
    company_25_total: number
    internal_salary_ratio_pct: number
    covered_by_existing_payroll: number
    net_new_cash_required: number
    net_new_cash_pct_of_project: number
  }
}

export function getAiApiBase(): string {
  if (typeof window !== "undefined") {
    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      return "/api/v1"
    }
  }
  const envUrl = process.env.NEXT_PUBLIC_API_URL
  if (!envUrl) return "http://localhost:8000/api/v1"
  return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`
}

export function fmtThb(val: number | null | undefined, digits = 0): string {
  const num = Number(val || 0)
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}
