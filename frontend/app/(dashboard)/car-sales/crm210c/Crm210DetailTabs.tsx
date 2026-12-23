"use client"

import React, { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Car, Gift, ShieldCheck, FileText, Search, Plus, Trash2 } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { AccessoryItem, Crm210FormState, createEmptyAccessory } from "./types"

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
  onOpenFinanceModal: () => void
  onOpenAccessoryModal: (rowIndex: number) => void
  onOpenCompulsoryInsModal: () => void
  onOpenVoluntaryInsModal: () => void
}

const ERR_CLS =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

const QUICK_ACCESSORIES = [
  "ฟิล์มกรองแสง",
  "ประกันภัยชั้น 1",
  "พรมปูพื้น",
  "กรอบป้ายทะเบียน",
  "เคลือบสีรถ",
  "กันสาดข้าง",
  "กล้องติดหน้ารถ",
]

const QUICK_REMARKS = [
  "รับรถภายในเดือนนี้",
  "แถมฟรี พ.ร.บ. + ประกันภัยชั้น 1",
  "ลูกค้าชำระเงินดาวน์วันรับรถ",
  "รอผลอนุมัติสินเชื่อไฟแนนซ์",
  "ส่งมอบรถที่สาขาสำนักงานใหญ่",
]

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
  onOpenFinanceModal,
  onOpenAccessoryModal,
  onOpenCompulsoryInsModal,
  onOpenVoluntaryInsModal,
}: Crm210DetailTabsProps) {
  const [activeTab, setActiveTab] = useState<"vehicle" | "accessories" | "insurance" | "summary">("vehicle")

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

    onChange({
      ...next,
      discount_pct: discPct,
      discount_amount: discAmt,
      net_price: net,
      tax_amount: vat,
      finance_amount: finAmt,
      monthly_payment: monthly,
    })
  }

  const updateAccessory = (idx: number, patch: Partial<AccessoryItem>) => {
    const list = [...form.accessories]
    const curr = { ...list[idx], ...patch }
    const qty = Number(curr.quantity) || 0
    const up = Number(curr.unit_price) || 0
    const dp = Number(curr.discount_pct) || 0
    const gross = qty * up
    const disc = (gross * dp) / 100
    curr.total_amount = curr.is_free ? 0 : Math.max(0, Math.round((gross - disc) * 100) / 100)
    list[idx] = curr
    onChange({ accessories: list })
  }

  const addQuickAccessory = (name: string) => {
    if (isReadOnly) return
    const list = [...form.accessories]
    const emptyIdx = list.findIndex((a) => !a.item_name && !a.item_code)
    const newItem: AccessoryItem = { ...createEmptyAccessory(), item_code: name.slice(0, 20), item_name: name }
    if (emptyIdx >= 0) {
      list[emptyIdx] = newItem
    } else {
      list.push(newItem)
    }
    onChange({ accessories: list })
  }

  const tabs = [
    { id: "vehicle" as const, label: "1. ข้อมูลรถยนต์และการเงิน", icon: Car },
    { id: "accessories" as const, label: `2. ของแถมและอุปกรณ์ (${form.accessories.filter((a) => a.item_name || a.item_code).length})`, icon: Gift },
    { id: "insurance" as const, label: "3. ประกันภัย พ.ร.บ. และรับชำระ", icon: ShieldCheck },
    { id: "summary" as const, label: "4. บันทึกช่วยจำและสรุปรายการ", icon: FileText },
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
            {/* Vehicle Section — ตรงตามลำดับ AS/400 CRM210 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 border border-slate-200 dark:border-slate-800 rounded-md p-3">
              <div className="md:col-span-6 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                  รุ่นรถยนต์ *
                </label>
                <Input
                  readOnly
                  value={
                    form.model_code
                      ? `${form.model_code}${form.model_name ? ` - ${form.model_name}` : ""}`
                      : ""
                  }
                  placeholder="กดค้นหาแบบรุ่น..."
                  className={`h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-950 ${
                    invalidField === "model_code" ? ERR_CLS : ""
                  }`}
                />
                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onOpenModelModal}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="w-3.5 h-3.5 mr-1" />
                    ค้นหา
                  </Button>
                )}
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                  สีรถ
                </label>
                <Input
                  readOnly
                  value={
                    form.color_code
                      ? `${form.color_code}${form.color_name ? ` - ${form.color_name}` : ""}`
                      : ""
                  }
                  placeholder="กดค้นหาสี..."
                  className="h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-950"
                />
                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onOpenColorModal}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="w-3.5 h-3.5 mr-1" />
                    ค้นหา
                  </Button>
                )}
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                  เลขตัวถัง
                </label>
                <Input
                  disabled={isReadOnly}
                  value={form.chassis_no}
                  onChange={(e) => onChange({ chassis_no: e.target.value })}
                  placeholder="กรอกหรือกดค้นหาเลขตัวถัง..."
                  className="h-7 flex-1 text-xs font-mono"
                />
                {!isReadOnly && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onOpenChassisModal}
                    className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                  >
                    <Search className="w-3.5 h-3.5 mr-1" />
                    ค้นหา
                  </Button>
                )}
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                  เลขเครื่อง
                </label>
                <Input
                  disabled={isReadOnly}
                  value={form.engine_no}
                  onChange={(e) => onChange({ engine_no: e.target.value })}
                  placeholder="เลขเครื่องยนต์"
                  className="h-7 flex-1 text-xs font-mono"
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                  ชนิดรถ
                </label>
                <select
                  disabled={isReadOnly}
                  value={form.product_type}
                  onChange={(e) => onChange({ product_type: e.target.value })}
                  className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                >
                  <option value="N">N — รถใหม่</option>
                  <option value="O">O — รถเก่า</option>
                  <option value="U">U — รถใช้แล้ว</option>
                </select>
              </div>

              <div className="md:col-span-4 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-20">
                  โกดัง
                </label>
                <Input
                  disabled={isReadOnly}
                  value={form.warehouse}
                  onChange={(e) => onChange({ warehouse: e.target.value.toUpperCase() })}
                  maxLength={3}
                  className="h-7 flex-1 text-xs font-mono"
                />
              </div>

              <div className="md:col-span-4 flex items-center gap-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                  วันออกรถ
                </label>
                <div className="flex-1">
                  <AS400DatePicker
                    value={form.delivery_date}
                    onChange={(v) => onChange({ delivery_date: v })}
                    disabled={isReadOnly}
                  />
                </div>
              </div>
            </div>

            {/* Pricing, Finance & Extra Items Section — แบ่งซ้าย/ขวาตรงตามหน้าจอ AS/400 CRM210 */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 border border-slate-200 dark:border-slate-800 rounded-md p-3">
              {/* ฝั่งซ้าย: ราคาขาย ส่วนลด ราคาสุทธิ ภาษี ขายแบบ ไฟแนนซ์ เงินดาวน์ เงินต้น งวด ดอกเบี้ย */}
              <div className="md:col-span-7 space-y-2">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    ราคาขาย
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.car_price || ""}
                    onChange={(e) => recalcFinancials({ car_price: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    ส่วนลด
                  </label>
                  <Input
                    type="number"
                    step="0.1"
                    disabled={isReadOnly}
                    value={form.discount_pct || ""}
                    onChange={(e) => recalcFinancials({ discount_pct: Number(e.target.value) || 0 })}
                    className="h-7 w-20 text-xs text-right font-mono"
                  />
                  <span className="text-slate-500 font-semibold">%</span>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.discount_amount || ""}
                    onChange={(e) => recalcFinancials({ discount_amount: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                  <span className="text-slate-500 whitespace-nowrap">บาท</span>
                </div>

                <div className="flex items-center gap-2">
                  <label className="font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap w-24">
                    ราคาสุทธิ
                  </label>
                  <Input
                    readOnly
                    value={formatCurrency(form.net_price)}
                    className="h-7 flex-1 text-xs text-right font-mono font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    ภาษี
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={form.vat_included}
                    onChange={(e) => recalcFinancials({ vat_included: e.target.value as "Y" | "N" })}
                    className="h-7 w-28 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                  >
                    <option value="Y">Y — คิด VAT 7%</option>
                    <option value="N">N — ไม่คิด VAT</option>
                  </select>
                  <Input
                    readOnly
                    value={formatCurrency(form.tax_amount)}
                    className="h-7 flex-1 text-xs text-right font-mono bg-slate-50 dark:bg-slate-950"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    ขายแบบ
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={form.sale_type}
                    onChange={(e) => recalcFinancials({ sale_type: e.target.value as "S" | "F" })}
                    className="h-7 flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs"
                  >
                    <option value="S">S — เงินสด</option>
                    <option value="F">F — ไฟแนนซ์</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    บริษัทไฟแนนซ์
                  </label>
                  <Input
                    readOnly
                    value={
                      form.finance_code
                        ? `${form.finance_code}${form.finance_name ? ` - ${form.finance_name}` : ""}`
                        : ""
                    }
                    placeholder={form.sale_type === "F" ? "กดค้นหาบริษัทไฟแนนซ์..." : "ขายเงินสด"}
                    className="h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-950"
                  />
                  {!isReadOnly && form.sale_type === "F" && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onOpenFinanceModal}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="w-3.5 h-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-2">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                      เงินดาวน์
                    </label>
                    <Input
                      type="number"
                      disabled={isReadOnly || form.sale_type !== "F"}
                      value={form.down_payment || ""}
                      onChange={(e) => recalcFinancials({ down_payment: Number(e.target.value) || 0 })}
                      className="h-7 flex-1 text-xs text-right font-mono disabled:bg-slate-50 dark:disabled:bg-slate-950"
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
                      disabled={isReadOnly || form.sale_type !== "F"}
                      value={form.terms_months || ""}
                      onChange={(e) => recalcFinancials({ terms_months: Number(e.target.value) || 0 })}
                      className="h-7 flex-1 text-xs text-right font-mono disabled:bg-slate-50 dark:disabled:bg-slate-950"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      อัตราดอกเบี้ย
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      disabled={isReadOnly || form.sale_type !== "F"}
                      value={form.interest_rate || ""}
                      onChange={(e) => recalcFinancials({ interest_rate: Number(e.target.value) || 0 })}
                      className="h-7 flex-1 text-xs text-right font-mono disabled:bg-slate-50 dark:disabled:bg-slate-950"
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
              </div>

              {/* ฝั่งขวา: รายการเพิ่มเติม 5 รายการ (CM2..CM5, CM1) + รวมเพิ่ม */}
              <div className="md:col-span-5 md:border-l md:border-slate-200 dark:md:border-slate-800 md:pl-4 space-y-2">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    เพิ่ม-ประกัน
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.red_plate_deposit || ""}
                    onChange={(e) => recalcFinancials({ red_plate_deposit: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    แม็คยาง
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.reg_fee || ""}
                    onChange={(e) => recalcFinancials({ reg_fee: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    ซัพดาวน์
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.booking_deposit || ""}
                    onChange={(e) => recalcFinancials({ booking_deposit: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    ไลเนอร์
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.insurance_fee || ""}
                    onChange={(e) => recalcFinancials({ insurance_fee: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap w-24">
                    อื่นๆ
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.other_expenses || ""}
                    onChange={(e) => recalcFinancials({ other_expenses: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>
                <div className="flex items-center gap-2 pt-1.5 border-t border-slate-200 dark:border-slate-700">
                  <label className="font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap w-24">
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
                    className="h-7 flex-1 text-xs text-right font-mono font-bold bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "accessories" && (
          <div className="space-y-2.5">
            {!isReadOnly && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500">เพิ่มด่วน:</span>
                  {QUICK_ACCESSORIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => addQuickAccessory(q)}
                      className="px-2 py-0.5 rounded-full text-[11px] border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      + {q}
                    </button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    onChange({ accessories: [...form.accessories, createEmptyAccessory()] })
                  }
                  className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  เพิ่มรายการ
                </Button>
              </div>
            )}

            <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
              <Table className="w-full text-xs border-collapse">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="divide-x divide-slate-200/70 dark:divide-slate-700/70">
                    <TableHead className="w-8 px-1 py-1 text-center font-bold">#</TableHead>
                    <TableHead className="py-1 px-1.5 font-bold">รหัส/รายการอุปกรณ์ตกแต่ง</TableHead>
                    <TableHead className="w-20 py-1 px-1.5 font-bold text-center">คลัง</TableHead>
                    <TableHead className="w-16 py-1 px-1.5 font-bold text-right">จำนวน</TableHead>
                    <TableHead className="w-24 py-1 px-1.5 font-bold text-right">ราคา/หน่วย</TableHead>
                    <TableHead className="w-16 py-1 px-1.5 font-bold text-right">ส่วนลด%</TableHead>
                    <TableHead className="w-20 py-1 px-1.5 font-bold text-center">ประเภท</TableHead>
                    <TableHead className="w-24 py-1 px-1.5 font-bold text-right">รวมเงิน</TableHead>
                    {!isReadOnly && <TableHead className="w-8 px-1 py-1 text-center font-bold">ลบ</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {form.accessories.map((acc, idx) => (
                    <TableRow
                      key={idx}
                      className="divide-x divide-slate-200/70 dark:divide-slate-700/70"
                    >
                      <TableCell className="p-0.5 text-center font-mono text-slate-500">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="p-0.5">
                        <div className="flex items-center gap-1">
                          <Input
                            disabled={isReadOnly}
                            value={acc.item_name}
                            onChange={(e) =>
                              updateAccessory(idx, {
                                item_name: e.target.value,
                                item_code: acc.item_code || e.target.value.slice(0, 20),
                              })
                            }
                            placeholder="ระบุชื่อของแถม / อุปกรณ์..."
                            className="h-7 text-xs flex-1"
                          />
                          {!isReadOnly && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => onOpenAccessoryModal(idx)}
                              className="h-7 px-1.5 shrink-0"
                              title="ค้นหาสินค้า"
                            >
                              <Search className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="p-0.5">
                        <Input
                          disabled={isReadOnly}
                          value={acc.warehouse}
                          onChange={(e) =>
                            updateAccessory(idx, { warehouse: e.target.value.toUpperCase() })
                          }
                          maxLength={3}
                          className="h-7 text-xs text-center font-mono"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <Input
                          type="number"
                          disabled={isReadOnly}
                          value={acc.quantity || ""}
                          onChange={(e) =>
                            updateAccessory(idx, { quantity: Number(e.target.value) || 0 })
                          }
                          className="h-7 text-xs text-right font-mono"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <Input
                          type="number"
                          disabled={isReadOnly}
                          value={acc.unit_price || ""}
                          onChange={(e) =>
                            updateAccessory(idx, { unit_price: Number(e.target.value) || 0 })
                          }
                          className="h-7 text-xs text-right font-mono"
                        />
                      </TableCell>
                      <TableCell className="p-0.5">
                        <Input
                          type="number"
                          disabled={isReadOnly}
                          value={acc.discount_pct || ""}
                          onChange={(e) =>
                            updateAccessory(idx, { discount_pct: Number(e.target.value) || 0 })
                          }
                          className="h-7 text-xs text-right font-mono"
                        />
                      </TableCell>
                      <TableCell className="p-0.5 text-center">
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => updateAccessory(idx, { is_free: !acc.is_free })}
                          className={`px-2 py-1 rounded text-[11px] font-semibold ${
                            acc.is_free
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                          }`}
                        >
                          {acc.is_free ? "แถมฟรี" : "คิดเงิน"}
                        </button>
                      </TableCell>
                      <TableCell className="p-0.5 text-right font-mono font-semibold pr-2">
                        {formatCurrency(acc.total_amount)}
                      </TableCell>
                      {!isReadOnly && (
                        <TableCell className="p-0.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const next = form.accessories.filter((_, i) => i !== idx)
                              onChange({
                                accessories: next.length > 0 ? next : [createEmptyAccessory()],
                              })
                            }}
                            className="p-1 text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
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
                  <Input
                    readOnly
                    value={
                      form.compulsory_ins_code
                        ? `${form.compulsory_ins_code}${form.compulsory_ins_name ? ` - ${form.compulsory_ins_name}` : ""}`
                        : ""
                    }
                    placeholder="กดค้นหาบริษัทประกัน..."
                    className="h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-950"
                  />
                  {!isReadOnly && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onOpenCompulsoryInsModal}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="w-3.5 h-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  )}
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
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.compulsory_premium || ""}
                    onChange={(e) => onChange({ compulsory_premium: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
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
                  <Input
                    readOnly
                    value={
                      form.voluntary_ins_code
                        ? `${form.voluntary_ins_code}${form.voluntary_ins_name ? ` - ${form.voluntary_ins_name}` : ""}`
                        : ""
                    }
                    placeholder="กดค้นหาบริษัทประกัน..."
                    className="h-7 flex-1 text-xs bg-slate-50 dark:bg-slate-950"
                  />
                  {!isReadOnly && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onOpenVoluntaryInsModal}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                    >
                      <Search className="w-3.5 h-3.5 mr-1" />
                      ค้นหา
                    </Button>
                  )}
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    ทุนประกัน
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.voluntary_sum_insured || ""}
                    onChange={(e) => onChange({ voluntary_sum_insured: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    เบี้ยประกันภัย
                  </label>
                  <Input
                    type="number"
                    disabled={isReadOnly}
                    value={form.voluntary_premium || ""}
                    onChange={(e) => onChange({ voluntary_premium: Number(e.target.value) || 0 })}
                    className="h-7 flex-1 text-xs text-right font-mono"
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
                    เลขที่รับรถ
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
                    ผู้รับรถ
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
                    เงื่อนไขชำระเงิน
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
            {/* 4 Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="border border-slate-200 dark:border-slate-800 rounded-md p-2.5 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-[11px] font-bold text-slate-500">ลูกค้า</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {form.customer_name || "-"}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">{form.customer_code || "-"}</div>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-md p-2.5 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-[11px] font-bold text-slate-500">รถยนต์ที่จอง</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {form.model_name || form.model_code || "-"}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  ตัวถัง: {form.chassis_no || "-"}
                </div>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-md p-2.5 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-[11px] font-bold text-slate-500">การชำระเงิน</div>
                <div className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                  {formatCurrency(form.net_price)} บาท
                </div>
                <div className="text-[11px] text-slate-500">
                  {form.sale_type === "F"
                    ? `ไฟแนนซ์ ${form.terms_months || 0} งวด (${formatCurrency(form.monthly_payment)}/ด.)`
                    : "ขายเงินสด"}
                </div>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-md p-2.5 bg-slate-50/70 dark:bg-slate-950/50">
                <div className="text-[11px] font-bold text-slate-500">ของแถม / อุปกรณ์</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {form.accessories.filter((a) => a.item_name || a.item_code).length} รายการ
                </div>
                <div className="text-[11px] text-slate-500">
                  พนักงานขาย: {form.salesman_name || "-"}
                </div>
              </div>
            </div>

            {/* Narration 6 Lines */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-200">
                  บันทึกช่วยจำ / หมายเหตุท้ายใบขอซื้อ (สูงสุด 6 บรรทัด)
                </span>
                {!isReadOnly && (
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_REMARKS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          const lines = [...form.narration_lines]
                          const emptyIdx = lines.findIndex((x) => !x.trim())
                          if (emptyIdx >= 0) {
                            lines[emptyIdx] = r
                          } else {
                            lines[0] = r
                          }
                          onChange({ narration_lines: lines, notes: lines[0] })
                        }}
                        className="px-2 py-0.5 rounded-full text-[11px] border border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
                      >
                        + {r}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {[0, 1, 2, 3, 4, 5].map((idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-16 text-[11px] text-slate-500">บรรทัด {idx + 1}</span>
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
    </div>
  )
}
