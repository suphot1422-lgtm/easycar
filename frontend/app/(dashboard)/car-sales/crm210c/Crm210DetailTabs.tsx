"use client"

import React, { useEffect, useState } from "react"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { Car, Gift, ShieldCheck, FileText, Search, Receipt } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { Crm210FormState } from "./types"
import { Crm210TabAccessories } from "./Crm210TabAccessories"
import { Crm210TabExpenses } from "./Crm210TabExpenses"

interface Crm210DetailTabsProps {
  form: Crm210FormState
  isReadOnly: boolean
  invalidField: string
  autoPrintAfterSave: boolean
  onAutoPrintChange: (v: boolean) => void
  onChange: (patch: Partial<Crm210FormState>, clearField?: string) => void
  onOpenChassisModal: () => void
  onOpenModelModal: () => void
  onOpenColorModal: () => void
  onOpenWarehouseModal: () => void
  onOpenFinanceModal: () => void
  onOpenAccessoryModal: (rowIndex: number) => void
  onOpenExpenseTypeModal: (rowIndex: number) => void
  onOpenCompulsoryInsModal: () => void
  onOpenVoluntaryInsModal: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Crm210DetailTabs({
  form,
  isReadOnly,
  invalidField,
  autoPrintAfterSave,
  onAutoPrintChange,
  onChange,
  onOpenChassisModal,
  onOpenModelModal,
  onOpenColorModal,
  onOpenWarehouseModal,
  onOpenFinanceModal,
  onOpenAccessoryModal,
  onOpenExpenseTypeModal,
  onOpenCompulsoryInsModal,
  onOpenVoluntaryInsModal,
}: Crm210DetailTabsProps) {
  const [activeTab, setActiveTab] = useState<
    "vehicle" | "insurance" | "accessories" | "expenses" | "summary"
  >("vehicle")
  const [imgError, setImgError] = useState(false)
  const [zoomModelImage, setZoomModelImage] = useState(false)

  useEffect(() => {
    setImgError(false)
  }, [form.model_image_url])

  const recalcFinancials = (next: Partial<Crm210FormState>) => {
    const merged = { ...form, ...next }
    const price = Number(merged.car_price) || 0
    let discPct = Number(merged.discount_pct) || 0
    let discAmt = Number(merged.discount_amount) || 0

    if ("discount_pct" in next && !("discount_amount" in next)) {
      discAmt = Math.round((price * discPct) / 100 * 100) / 100
    } else if ("discount_amount" in next && !("discount_pct" in next)) {
      discPct = price > 0 ? Math.round((discAmt / price) * 1000) / 10 : 0
    } else if ("car_price" in next && discPct > 0) {
      discAmt = Math.round((price * discPct) / 100 * 100) / 100
    }

    const fees =
      (Number(merged.other_expenses) || 0) +
      (Number(merged.red_plate_deposit) || 0) +
      (Number(merged.reg_fee) || 0) +
      (Number(merged.booking_deposit) || 0) +
      (Number(merged.insurance_fee) || 0)

    const net = Math.max(0, price - discAmt + fees)
    const vat = merged.vat_included === "Y" ? Math.round((net * 7) / 107 * 100) / 100 : 0

    const down = Number(merged.down_payment) || 0
    const finAmt = merged.sale_type === "F" ? Math.max(0, net - down) : 0
    const terms = Number(merged.terms_months) || 0
    const rate = Number(merged.interest_rate) || 0

    let monthly = 0
    if (merged.sale_type === "F" && finAmt > 0 && terms > 0) {
      const years = terms / 12
      const totalInterest = (finAmt * years * rate) / 100
      monthly = Math.ceil((finAmt + totalInterest) / terms)
    }

    const clearFinance = next.sale_type === "S"
    onChange({
      ...next,
      ...(clearFinance
        ? {
            finance_code: "",
            finance_name: "",
            down_payment: 0,
            terms_months: 0,
            interest_rate: 0,
          }
        : {}),
      discount_pct: discPct,
      discount_amount: discAmt,
      net_price: net,
      tax_amount: vat,
      finance_amount: clearFinance ? 0 : finAmt,
      monthly_payment: clearFinance ? 0 : monthly,
    })
  }

  const tabs = [
    { id: "vehicle" as const, label: "1. ข้อมูลรถยนต์และราคา", icon: Car },
    { id: "insurance" as const, label: "2. พ.ร.บ. และประกันภัยชั้นหนึ่ง", icon: ShieldCheck },
    {
      id: "accessories" as const,
      label: `3. สินค้า/ของแถม (${form.accessories.filter((a) => a.item_name || a.item_code).length})`,
      icon: Gift,
    },
    {
      id: "expenses" as const,
      label: `4. ค่าใช้จ่าย (${form.expenses.filter((e) => e.expense_code).length})`,
      icon: Receipt,
    },
    { id: "summary" as const, label: "5. บันทึกช่วยจำ", icon: FileText },
  ]

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
      {/* Tab Header */}
      <div className="shrink-0 flex items-center gap-1 px-3 pt-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 overflow-x-auto">
        {tabs.map((t) => {
          const Icon = t.icon
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-t-md border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? "border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 min-h-0 overflow-auto p-3.5 text-xs">
        {activeTab === "vehicle" && (
          <div className="space-y-3">
            {/* Vehicle Section — แยก 2 กล่องคู่ซ้าย-ขวา (กล่องละ 2 แถว) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* กล่องซ้าย: รุ่นรถยนต์ / สีรถ / เลขตัวถัง / เลขเครื่อง */}
              <div className="md:col-span-8 border border-slate-200 dark:border-slate-800 rounded-md p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2 items-center">
                <div className="flex items-center gap-2 min-w-0">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-16 shrink-0">
                    รุ่นรถยนต์ *
                  </label>
                  <div className="relative flex-1 min-w-0">
                    <Input
                      readOnly
                      value={
                        form.model_code
                          ? `${form.model_code}${form.model_name ? ` - ${form.model_name}` : ""}`
                          : ""
                      }
                      placeholder="กดค้นหาแบบรุ่น..."
                      className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                        form.model_image_url && !imgError
                          ? !isReadOnly ? "pr-[72px]" : "pr-12"
                          : !isReadOnly ? "pr-7" : ""
                      } ${invalidField === "model_code" ? ERR_CLS : ""}`}
                    />
                    <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      {form.model_image_url && !imgError && (
                        <button
                          type="button"
                          onClick={() => setZoomModelImage(true)}
                          title="คลิกเพื่อดูรูปรถขนาดใหญ่"
                          className="relative group h-5 w-9 shrink-0 rounded-xs border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden hover:ring-1 hover:ring-emerald-500 transition-all cursor-zoom-in"
                        >
                          <img
                            src={form.model_image_url}
                            alt={form.model_code || "รุ่นรถยนต์"}
                            onError={() => setImgError(true)}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                          />
                        </button>
                      )}
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={onOpenModelModal}
                          title="ค้นหารุ่นรถยนต์"
                          className="p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-16 shrink-0">
                    สีรถ
                  </label>
                  <div className="relative flex-1 min-w-0">
                    <Input
                      readOnly
                      value={
                        form.color_code
                          ? `${form.color_code}${form.color_name ? ` - ${form.color_name}` : ""}`
                          : ""
                      }
                      placeholder="กดค้นหาสี..."
                      className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${!isReadOnly ? "pr-7" : ""}`}
                    />
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={onOpenColorModal}
                        title="ค้นหาสีรถยนต์"
                        className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-16 shrink-0">
                    เลขตัวถัง
                  </label>
                  <div className="relative flex-1 min-w-0">
                    <Input
                      disabled={isReadOnly}
                      value={form.chassis_no}
                      onChange={(e) => onChange({ chassis_no: e.target.value })}
                      placeholder="กรอกหรือกดค้นหาเลขตัวถัง..."
                      className={`h-7 w-full text-xs font-mono ${!isReadOnly ? "pr-7" : ""}`}
                    />
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={onOpenChassisModal}
                        title="ค้นหาเลขตัวถัง"
                        className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-16 shrink-0">
                    เลขเครื่อง
                  </label>
                  <Input
                    disabled={isReadOnly}
                    value={form.engine_no}
                    onChange={(e) => onChange({ engine_no: e.target.value })}
                    placeholder="เลขเครื่องยนต์"
                    className="h-7 flex-1 min-w-0 text-xs font-mono"
                  />
                </div>
              </div>

              {/* กล่องขวา: ชนิดรถ + โกดัง / วันออกรถ */}
              <div className="md:col-span-4 border border-slate-200 dark:border-slate-800 rounded-md p-2.5 space-y-2">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-7 flex items-center gap-1.5 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-14 shrink-0">
                      ชนิดรถ
                    </label>
                    <select
                      disabled={isReadOnly}
                      value={form.product_type}
                      onChange={(e) => onChange({ product_type: e.target.value })}
                      className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs"
                    >
                      <option value="N">N — รถใหม่</option>
                      <option value="O">O — รถเก่า</option>
                      <option value="U">U — รถใช้แล้ว</option>
                    </select>
                  </div>

                  <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      โกดัง
                    </label>
                    <div className="relative flex-1 min-w-0">
                      <Input
                        disabled={isReadOnly}
                        value={form.warehouse}
                        onChange={(e) => onChange({ warehouse: e.target.value.toUpperCase() })}
                        maxLength={3}
                        className={`h-7 w-full text-xs font-mono ${!isReadOnly ? "pr-7" : ""}`}
                      />
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={onOpenWarehouseModal}
                          title="ค้นหาโกดัง"
                          className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                        >
                          <Search className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-14 shrink-0">
                    วันออกรถ
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={form.delivery_date}
                      onChange={(v) => onChange({ delivery_date: v })}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Pricing, Finance & Extra Items Section — แบ่งซ้าย/ขวาตรงตามหน้าจอ AS/400 CRM210 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 border border-slate-200 dark:border-slate-800 rounded-md p-3">
              {/* ฝั่งซ้าย: ราคาขาย ส่วนลด ราคาสุทธิ ภาษี ขายแบบ ไฟแนนซ์ เงินดาวน์ เงินต้น งวด ดอกเบี้ย */}
              <div className="md:col-span-7 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-5 flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24 shrink-0">
                      ราคาขาย
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.car_price || 0}
                      onChange={(v) => recalcFinancials({ car_price: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-7 flex items-center gap-1.5 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      ส่วนลด
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.discount_pct || 0}
                      onChange={(v) => recalcFinancials({ discount_pct: v })}
                      className="h-7 w-16 shrink-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                    <span className="text-slate-500 font-semibold shrink-0">%</span>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.discount_amount || 0}
                      onChange={(v) => recalcFinancials({ discount_amount: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                    <span className="text-slate-500 whitespace-nowrap shrink-0">บาท</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-5 flex items-center gap-2 min-w-0">
                    <label className="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap w-24 shrink-0">
                      ราคาสุทธิ
                    </label>
                    <Input
                      readOnly
                      value={formatCurrency(form.net_price)}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                    />
                  </div>

                  <div className="sm:col-span-7 flex items-center gap-1.5 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      ภาษี
                    </label>
                    <select
                      disabled={isReadOnly}
                      value={form.vat_included}
                      onChange={(e) => recalcFinancials({ vat_included: e.target.value as "Y" | "N" })}
                      className="h-7 w-24 shrink-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 text-xs"
                    >
                      <option value="Y">VAT 7%</option>
                      <option value="N">ไม่คิด VAT</option>
                    </select>
                    <Input
                      readOnly
                      value={formatCurrency(form.tax_amount)}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-5 flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24 shrink-0">
                      ขายแบบ
                    </label>
                    <select
                      disabled={isReadOnly}
                      value={form.sale_type}
                      onChange={(e) => recalcFinancials({ sale_type: e.target.value as "S" | "F" })}
                      className="h-7 flex-1 min-w-0 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                    >
                      <option value="S">S — เงินสด</option>
                      <option value="F">F — ไฟแนนซ์</option>
                    </select>
                  </div>

                  {form.sale_type === "F" && (
                    <div className="sm:col-span-7 flex items-center gap-2 min-w-0">
                      <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                        บริษัทไฟแนนซ์
                      </label>
                      <div className="relative flex-1 min-w-0">
                        <Input
                          readOnly
                          value={
                            form.finance_code
                              ? `${form.finance_code}${form.finance_name ? ` - ${form.finance_name}` : ""}`
                              : ""
                          }
                          placeholder="กดค้นหาบริษัทไฟแนนซ์..."
                          className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${
                            !isReadOnly ? "pr-7" : ""
                          }`}
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={onOpenFinanceModal}
                            title="ค้นหาบริษัทไฟแนนซ์"
                            className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {form.sale_type === "F" && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="flex items-center gap-2">
                        <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                          เงินดาวน์
                        </label>
                        <AS400AmountInput
                          disabled={isReadOnly}
                          value={form.down_payment || 0}
                          onChange={(v) => recalcFinancials({ down_payment: v })}
                          className="h-7 flex-1 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-950"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20">
                          เงินต้น
                        </label>
                        <Input
                          readOnly
                          value={formatCurrency(form.finance_amount)}
                          className="h-7 flex-1 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950 font-semibold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="flex items-center gap-2">
                        <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24 sm:w-auto">
                          จำนวนงวด
                        </label>
                        <Input
                          type="number"
                          disabled={isReadOnly}
                          value={form.terms_months || ""}
                          onChange={(e) => recalcFinancials({ terms_months: Number(e.target.value) || 0 })}
                          className="h-7 flex-1 text-xs text-right font-mono disabled:bg-slate-50 dark:disabled:bg-slate-950"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          อัตราดอกเบี้ย
                        </label>
                        <AS400AmountInput
                          disabled={isReadOnly}
                          value={form.interest_rate || 0}
                          onChange={(v) => recalcFinancials({ interest_rate: v })}
                          className="h-7 flex-1 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-950"
                        />
                        <span className="text-slate-500 font-semibold">%</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          ค่างวด/ด.
                        </label>
                        <Input
                          readOnly
                          value={formatCurrency(form.monthly_payment)}
                          className="h-7 flex-1 text-xs text-right font-mono bg-emerald-50 dark:bg-emerald-950/30 font-bold text-emerald-700 dark:text-emerald-300"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* ฝั่งขวา: รายการเพิ่มเติม 5 รายการ (ครึ่งความกว้าง) + รวมเพิ่มวางขวาด้านล่าง */}
              <div className="md:col-span-5 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-end content-start">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20 shrink-0">
                      เพิ่ม-ประกัน
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.red_plate_deposit || 0}
                      onChange={(v) => recalcFinancials({ red_plate_deposit: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20 shrink-0">
                      แม็คยาง
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.reg_fee || 0}
                      onChange={(v) => recalcFinancials({ reg_fee: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20 shrink-0">
                      ซัพดาวน์
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.booking_deposit || 0}
                      onChange={(v) => recalcFinancials({ booking_deposit: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20 shrink-0">
                      ไลเนอร์
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.insurance_fee || 0}
                      onChange={(v) => recalcFinancials({ insurance_fee: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20 shrink-0">
                      อื่นๆ
                    </label>
                    <AS400AmountInput
                      disabled={isReadOnly}
                      value={form.other_expenses || 0}
                      onChange={(v) => recalcFinancials({ other_expenses: v })}
                      className="h-7 flex-1 min-w-0 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 min-w-0">
                  <label className="font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                    รวมเพิ่ม
                  </label>
                  <Input
                    readOnly
                    value={formatCurrency(
                      (Number(form.red_plate_deposit) || 0) +
                        (Number(form.reg_fee) || 0) +
                        (Number(form.booking_deposit) || 0) +
                        (Number(form.insurance_fee) || 0) +
                        (Number(form.other_expenses) || 0)
                    )}
                    className="h-7 flex-1 min-w-0 text-xs text-right font-mono font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "accessories" && (
          <Crm210TabAccessories
            accessories={form.accessories}
            isReadOnly={isReadOnly}
            onChange={(next) => onChange({ accessories: next })}
            onOpenAccessoryModal={onOpenAccessoryModal}
          />
        )}

        {activeTab === "expenses" && (
          <Crm210TabExpenses
            expenses={form.expenses}
            isReadOnly={isReadOnly}
            onChange={(next) => onChange({ expenses: next })}
            onOpenExpenseTypeModal={onOpenExpenseTypeModal}
          />
        )}

        {activeTab === "insurance" && (
          <div className="space-y-3">
            {/* พ.ร.บ. */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                ข้อมูล พ.ร.บ. (ประกันภัยภาคบังคับ)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2">
                <div className="md:col-span-6 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
                    บริษัท พ.ร.บ.
                  </label>
                  <div className="relative flex-1 min-w-0">
                    <Input
                      readOnly
                      value={
                        form.compulsory_ins_code
                          ? `${form.compulsory_ins_code}${form.compulsory_ins_name ? ` - ${form.compulsory_ins_name}` : ""}`
                          : ""
                      }
                      placeholder="กดค้นหาบริษัทประกัน..."
                      className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${!isReadOnly ? "pr-7" : ""}`}
                    />
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={onOpenCompulsoryInsModal}
                        title="ค้นหาบริษัท พ.ร.บ."
                        className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    เลขที่กรมธรรม์
                  </label>
                  <Input
                    disabled={isReadOnly}
                    value={form.compulsory_contract_no}
                    onChange={(e) => onChange({ compulsory_contract_no: e.target.value })}
                    className="h-7 flex-1 text-xs"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    เบี้ย พ.ร.บ.
                  </label>
                  <AS400AmountInput
                    disabled={isReadOnly}
                    value={form.compulsory_premium || 0}
                    onChange={(v) => onChange({ compulsory_premium: v })}
                    className="h-7 flex-1 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
                    วันเริ่มต้นคุ้มครอง
                  </label>
                  <div className="flex-1">
                    <AS400DatePicker
                      value={form.compulsory_start_date}
                      onChange={(v) => onChange({ compulsory_start_date: v })}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    วันสิ้นสุดคุ้มครอง
                  </label>
                  <div className="flex-1">
                    <AS400DatePicker
                      value={form.compulsory_end_date}
                      onChange={(v) => onChange({ compulsory_end_date: v })}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* ประกันภัยภาคสมัครใจ */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                ข้อมูลประกันภัยรถยนต์ (ภาคสมัครใจ)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2">
                <div className="md:col-span-6 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
                    บริษัทประกันภัย
                  </label>
                  <div className="relative flex-1 min-w-0">
                    <Input
                      readOnly
                      value={
                        form.voluntary_ins_code
                          ? `${form.voluntary_ins_code}${form.voluntary_ins_name ? ` - ${form.voluntary_ins_name}` : ""}`
                          : ""
                      }
                      placeholder="กดค้นหาบริษัทประกัน..."
                      className={`h-7 w-full text-xs bg-slate-50 dark:bg-slate-950 ${!isReadOnly ? "pr-7" : ""}`}
                    />
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={onOpenVoluntaryInsModal}
                        title="ค้นหาบริษัทประกันภัย"
                        className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    ทุนประกัน
                  </label>
                  <AS400AmountInput
                    disabled={isReadOnly}
                    value={form.voluntary_sum_insured || 0}
                    onChange={(v) => onChange({ voluntary_sum_insured: v })}
                    className="h-7 flex-1 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    เบี้ยประกันภัย
                  </label>
                  <AS400AmountInput
                    disabled={isReadOnly}
                    value={form.voluntary_premium || 0}
                    onChange={(v) => onChange({ voluntary_premium: v })}
                    className="h-7 flex-1 text-xs text-right font-mono dark:bg-slate-950 dark:border-slate-700 dark:text-slate-100"
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-28">
                    วันเริ่มต้นประกัน
                  </label>
                  <div className="flex-1">
                    <AS400DatePicker
                      value={form.voluntary_start_date}
                      onChange={(v) => onChange({ voluntary_start_date: v })}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    วันสิ้นสุดประกัน
                  </label>
                  <div className="flex-1">
                    <AS400DatePicker
                      value={form.voluntary_end_date}
                      onChange={(v) => onChange({ voluntary_end_date: v })}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* การรับเอกสารและชำระเงิน */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                รายละเอียดการรับเอกสารและชำระเงิน
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2">
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    วันที่รับรถ/เอกสาร
                  </label>
                  <div className="flex-1">
                    <AS400DatePicker
                      value={form.receive_doc_date}
                      onChange={(v) => onChange({ receive_doc_date: v })}
                      disabled={isReadOnly}
                    />
                  </div>
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    เลขที่รับแจ้ง
                  </label>
                  <Input
                    disabled={isReadOnly}
                    value={form.receive_doc_no}
                    onChange={(e) => onChange({ receive_doc_no: e.target.value })}
                    className="h-7 flex-1 text-xs"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    ผู้รับแจ้ง
                  </label>
                  <Input
                    disabled={isReadOnly}
                    value={form.receive_person}
                    onChange={(e) => onChange({ receive_person: e.target.value })}
                    className="h-7 flex-1 text-xs"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    วิธีชำระค่างวด
                  </label>
                  <Input
                    disabled={isReadOnly}
                    value={form.payment_method}
                    onChange={(e) => onChange({ payment_method: e.target.value })}
                    className="h-7 flex-1 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "summary" && (
          <div className="space-y-3">
            {/* แถบสรุปข้อมูลรถยนต์และเงื่อนไขการผ่อน (ตรงตามหน้าบันทึกช่วยจำ) */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 bg-slate-50/70 dark:bg-slate-950/50 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-1.5 text-xs">
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="font-semibold text-slate-500 w-20 shrink-0">รุ่นรถยนต์:</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                  {form.model_code ? `${form.model_code}${form.model_name ? ` — ${form.model_name}` : ""}` : "-"}
                </span>
              </div>
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="font-semibold text-slate-500 w-20 shrink-0">สีรถยนต์:</span>
                <span className="text-slate-800 dark:text-slate-100">
                  {form.color_name || form.color_code || "-"}
                </span>
              </div>
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="font-semibold text-slate-500 w-20 shrink-0">เลขตัวถัง:</span>
                <span className="font-mono text-slate-800 dark:text-slate-100">{form.chassis_no || "-"}</span>
              </div>
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="font-semibold text-slate-500 w-20 shrink-0">เลขเครื่อง:</span>
                <span className="font-mono text-slate-800 dark:text-slate-100">{form.engine_no || "-"}</span>
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <span className="font-semibold text-slate-500 w-20 shrink-0">ราคาสุทธิ:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(form.net_price)} บาท
                </span>
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <span className="font-semibold text-slate-500 w-20 shrink-0">เงินดาวน์:</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                  {formatCurrency(form.down_payment)} บาท
                </span>
              </div>
              <div className="md:col-span-4 flex items-center gap-2">
                <span className="font-semibold text-slate-500 shrink-0">ผ่อน:</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                  {form.sale_type === "F"
                    ? `${form.terms_months || 0} งวด @ ${formatCurrency(form.monthly_payment)} บาท`
                    : "ขายเงินสด"}
                </span>
              </div>
            </div>

            {/* บันทึกช่วยจำ 6 บรรทัด */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                บันทึกช่วยจำ (สูงสุด 6 บรรทัด)
              </div>

              <div className="space-y-1.5">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-16 text-[11px] text-slate-500 shrink-0">บรรทัด {idx + 1}</span>
                    <Input
                      disabled={isReadOnly}
                      value={form.narration_lines[idx] || ""}
                      onChange={(e) => {
                        const lines = [...form.narration_lines]
                        lines[idx] = e.target.value
                        onChange({
                          narration_lines: lines,
                          notes: idx === 0 ? e.target.value : form.notes,
                        })
                      }}
                      maxLength={75}
                      className="h-7 flex-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {!isReadOnly && (
              <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={autoPrintAfterSave}
                  onChange={(e) => onAutoPrintChange(e.target.checked)}
                  className="rounded border-slate-300"
                />
                เปิดหน้าต่างพิมพ์ใบขอซื้อรถยนต์ทันทีหลังบันทึกสำเร็จ
              </label>
            )}
          </div>
        )}
      </div>

      {/* Modal ดูรูปรถขนาดใหญ่ */}
      <Dialog
        open={zoomModelImage && !!form.model_image_url}
        onOpenChange={setZoomModelImage}
      >
        <DialogContent className="max-w-2xl p-0 overflow-hidden gap-0">
          <DialogHeader className="bg-slate-900 text-white px-4 py-2.5">
            <DialogTitle className="text-sm font-bold">
              {form.model_code}
              {form.model_name && form.model_name !== form.model_code
                ? ` — ${form.model_name}`
                : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="bg-slate-50 dark:bg-slate-950 p-4 flex items-center justify-center">
            {form.model_image_url && (
              <img
                src={form.model_image_url}
                alt={form.model_code || "รุ่นรถยนต์"}
                className="max-h-[70vh] w-auto object-contain rounded border border-slate-200 dark:border-slate-800 bg-white"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
