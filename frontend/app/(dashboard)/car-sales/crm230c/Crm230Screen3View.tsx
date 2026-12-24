"use client"

import { AlertCircle } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { CarOrderDetail } from "./types"

interface Crm230Screen3ViewProps {
  detail: CarOrderDetail
  approvalDate: string
  formError: string | null
}

function ReadBox({
  value,
  mono = false,
  right = false,
  bold = false,
  highlight = false,
  className = "",
}: {
  value: string
  mono?: boolean
  right?: boolean
  bold?: boolean
  highlight?: boolean
  className?: string
}) {
  return (
    <div
      className={[
        "h-7 flex-1 min-w-0 px-2 flex items-center rounded border text-xs truncate",
        highlight
          ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100",
        mono ? "font-mono" : "",
        right ? "justify-end" : "",
        bold ? "font-bold" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {value || "-"}
    </div>
  )
}

export function Crm230Screen3View({
  detail,
  approvalDate,
  formError,
}: Crm230Screen3ViewProps) {
  const isFinance = detail.sale_type === "F"
  const salePrice = detail.sale_price ?? detail.unit_price ?? 0
  const hasVat = (detail.tax_amount || 0) > 0

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-auto">
      {/* Compact 2-row document header (SCRN03 top) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-1.5 shadow-xs text-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">
              รหัสลูกค้า
            </label>
            <ReadBox
              value={`${detail.customer_code} — ${detail.customer_name}`}
              bold
            />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-28 whitespace-nowrap">
              เลขที่ใบคำขอซื้อรถ
            </label>
            <ReadBox value={String(detail.order_no)} mono bold />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">
              รหัสพนักงานขาย
            </label>
            <ReadBox
              value={
                detail.salesman_code
                  ? `${detail.salesman_code} — ${detail.salesman_name}`
                  : "-"
              }
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              แผนก
            </label>
            <ReadBox
              value={`${detail.company_code}-${detail.department_code || "00"}`}
              mono
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
              วันที่อนุมัติ
            </label>
            <ReadBox value={approvalDate || detail.order_date_formatted} mono />
          </div>
        </div>
      </div>

      {/* Vehicle, Pricing, Finance & Commission Card (SCRN03 body — Image 6) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 space-y-2 shadow-xs text-xs">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1">
          รายละเอียดรถยนต์ ราคา และเงื่อนไขการขาย (ขั้นตอนที่ 1 / 2)
        </div>

        {/* Vehicle rows */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-x-5 gap-y-2 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">รุ่นรถยนต์</label>
            <ReadBox value={`${detail.model_code}${detail.model_name && detail.model_name !== detail.model_code ? ` — ${detail.model_name}` : ""}`} bold />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">สีรถ</label>
            <ReadBox value={`${detail.color_code}${detail.color_name ? ` — ${detail.color_name}` : ""}`} />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">เลขตัวถัง</label>
            <ReadBox value={detail.chassis_no} mono bold />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">เลขเครื่อง</label>
            <ReadBox value={detail.engine_no} mono />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">สถานที่เก็บ</label>
            <ReadBox value={`${detail.warehouse}${detail.warehouse_name ? ` — ${detail.warehouse_name}` : ""}`} />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">วันออกรถ</label>
            <ReadBox value={detail.delivery_date_formatted} mono />
          </div>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-2 grid grid-cols-1 md:grid-cols-12 gap-x-5 gap-y-2 items-center">
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ราคาขาย</label>
            <ReadBox value={formatCurrency(salePrice)} mono right />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ส่วนลด</label>
            <ReadBox value={`${detail.discount_pct ? `${detail.discount_pct.toFixed(1)}% / ` : ""}${formatCurrency(detail.discount_amount || 0)}`} mono right />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-700 dark:text-slate-200 shrink-0 w-24 whitespace-nowrap">ราคาสุทธิ</label>
            <ReadBox value={formatCurrency(detail.net_amount)} mono right bold highlight />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ภาษี</label>
            <ReadBox value={`${hasVat ? "Y" : "N"}   ${formatCurrency(detail.tax_amount || 0)}`} mono right />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ขายแบบ</label>
            <ReadBox value={isFinance ? "F — ไฟแนนซ์" : "S — เงินสด"} bold />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">บริษัทไฟแนนซ์</label>
            <ReadBox value={isFinance && detail.finance_code ? `${detail.finance_code}${detail.finance_name ? ` — ${detail.finance_name}` : ""}` : "-"} />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">เงินดาวน์</label>
            <ReadBox value={formatCurrency(detail.down_payment)} mono right />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-700 dark:text-slate-200 shrink-0 w-24 whitespace-nowrap">เงินต้น</label>
            <ReadBox value={formatCurrency(detail.finance_amount)} mono right bold highlight />
          </div>

          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">จำนวนงวด</label>
            <ReadBox value={detail.terms_months > 0 ? String(detail.terms_months) : "-"} mono right />
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">อัตราดอกเบี้ย %</label>
            <ReadBox value={detail.interest_rate > 0 ? `${detail.interest_rate.toFixed(2)} %` : "-"} mono right />
          </div>
          <div className="md:col-span-4 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ค่างวด/เดือน</label>
            <ReadBox value={detail.monthly_payment > 0 ? formatCurrency(detail.monthly_payment) : "-"} mono right bold />
          </div>

          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ค่าคอมมิสชั่น</label>
            <ReadBox value={formatCurrency(detail.commission1 || 0)} mono right />
          </div>
          <div className="md:col-span-6 flex items-center gap-2 min-w-0">
            <label className="font-semibold text-slate-600 dark:text-slate-400 shrink-0 w-24 whitespace-nowrap">ค่าคอม-นำพา</label>
            <ReadBox value={formatCurrency(detail.commission2 || 0)} mono right />
          </div>
        </div>

        {formError && (
          <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
      </div>
    </div>
  )
}
