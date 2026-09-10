"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ChevronLeft, ChevronRight, Plus, Pencil, Trash2,
  Tag, Box, Info, Settings, ShieldAlert, DollarSign, Layers
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

// ─────────────────────────────────────────────────
// Types (ตรงตาม iszdta.setup_products / BIKPM1)
// ─────────────────────────────────────────────────
interface ProductRow {
  company: string
  item_no: string
  thai_name_line1: string
  thai_name_line2: string
  eng_name_line1: string
  eng_name_line2: string

  unit_name_th1: string
  unit_name_th2: string
  unit_name_th3: string
  unit_name_en1: string
  unit_name_en2: string
  unit_name_en3: string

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
  def_whs: string

  pct_commission: number
  discount_code: string
  bom_level: number
  cal_depreciation: string
  depreciation_years: number

  item_class: string
  sub_item_class: string
  item_series: string
  acc_code: string

  lot_process: string
  lot_calculation_method: string
  update_stock: string

  frame_format: string
  model_group: string
  item_type: string // V=Vehicle, S=Spare part
  status: string // A=Active, I=Inactive
}

interface ProductListResponse {
  total: number
  page: number
  page_size: number
  items: ProductRow[]
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 12

function rowKey(r: ProductRow) {
  return `${r.company}|${r.item_no}`
}

// ─────────────────────────────────────────────────
// Form Dialog — 4 Tabs Architecture (AS/400 Standard)
// ─────────────────────────────────────────────────
interface SSM130DialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  editTarget: ProductRow | null
  onSuccess: () => void
  defaultType: string
}

const EMPTY_FORM: ProductRow = {
  company: "99",
  item_no: "",
  thai_name_line1: "",
  thai_name_line2: "",
  eng_name_line1: "",
  eng_name_line2: "",
  unit_name_th1: "",
  unit_name_th2: "",
  unit_name_th3: "",
  unit_name_en1: "",
  unit_name_en2: "",
  unit_name_en3: "",
  conv_qty1: 1.0,
  conv_qty2: 1.0,
  std_cost1: 0,
  std_cost2: 0,
  std_cost3: 0,
  avg_cost1: 0,
  avg_cost2: 0,
  avg_cost3: 0,
  price1: 0,
  price2: 0,
  price3: 0,
  crit_stock1: 0,
  crit_stock2: 0,
  crit_stock3: 0,
  def_whs: "",
  pct_commission: 0,
  discount_code: "",
  bom_level: 0,
  cal_depreciation: "N",
  depreciation_years: 0,
  item_class: "",
  sub_item_class: "",
  item_series: "",
  acc_code: "",
  lot_process: "N",
  lot_calculation_method: "1",
  update_stock: "Y",
  frame_format: "",
  model_group: "",
  item_type: "S",
  status: "A",
}

type TabKey = "general" | "units" | "pricing" | "control"

function SSM130Dialog({ open, onOpenChange, editTarget, onSuccess, defaultType }: SSM130DialogProps) {
  const [form, setForm] = useState<ProductRow>({ ...EMPTY_FORM })
  const [activeTab, setActiveTab] = useState<TabKey>("general")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("general")
      if (editTarget) {
        setForm({ ...editTarget })
      } else {
        setForm({ ...EMPTY_FORM, item_type: defaultType })
      }
    }
  }, [open, editTarget, defaultType])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.item_no.trim()) return setError("กรุณาระบุรหัสสินค้า (Item No)")
    if (!form.thai_name_line1.trim()) return setError("กรุณาระบุชื่อสินค้าภาษาไทย")

    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm130/products/${encodeURIComponent(form.company)}/${encodeURIComponent(form.item_no)}`
        : `${API}/api/v1/ssm130/products`
      const resp = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}))
        throw new Error(d.detail || `Error ${resp.status}`)
      }
      onSuccess()
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[88vh] flex flex-col p-0 overflow-hidden bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="p-4 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Tag className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {isEdit ? `ข้อมูลสินค้า: ${form.item_no} ${form.thai_name_line1}` : "เพิ่มข้อมูลสินค้า/วัตถุดิบใหม่"}
                </DialogTitle>
                <p className="text-[11px] text-slate-500">
                  ระบบจัดการรายละเอียดสินค้า หน่วยนับ ราคาขาย ต้นทุนมาตรฐาน และการควบคุมสต็อก (SSM130)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">สถานะ:</span>
              <div className="flex gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={form.status === "A" ? "default" : "outline"}
                  className={cn("h-7 px-3 text-xs", form.status === "A" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                  onClick={() => setForm({ ...form, status: "A" })}
                >
                  Active
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={form.status === "I" ? "default" : "outline"}
                  className={cn("h-7 px-3 text-xs", form.status === "I" && "bg-slate-600 hover:bg-slate-700 text-white")}
                  onClick={() => setForm({ ...form, status: "I" })}
                >
                  Inactive
                </Button>
              </div>
            </div>
          </div>

          {/* 4 แท็บ ด้านในหน้าต่างแก้ไขตามมาตรฐาน AS/400 SCRN03 */}
          <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("general")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "general"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Info className="h-3.5 w-3.5" />
              1. ข้อมูลทั่วไปและชื่อสินค้า
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("units")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "units"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Box className="h-3.5 w-3.5" />
              2. หน่วยนับและการแปลงหน่วย
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("pricing")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "pricing"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <DollarSign className="h-3.5 w-3.5" />
              3. ราคาขายและต้นทุน
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("control")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "control"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Settings className="h-3.5 w-3.5" />
              4. หมวดหมู่และการควบคุมสต็อก
            </button>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded text-xs">
                {error}
              </div>
            )}

            {/* แท็บที่ 1: ข้อมูลทั่วไปและชื่อสินค้า */}
            {activeTab === "general" && (
              <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      บริษัท
                    </label>
                    <Input
                      value={form.company}
                      disabled
                      className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสสินค้า
                    </label>
                    <Input
                      value={form.item_no}
                      disabled={isEdit}
                      maxLength={20}
                      onChange={(e) => setForm({ ...form, item_no: e.target.value.toUpperCase() })}
                      className={cn(
                        "h-8 text-xs font-mono uppercase",
                        isEdit && "font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      )}
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ประเภทสินค้า
                    </label>
                    <select
                      value={form.item_type}
                      onChange={(e) => setForm({ ...form, item_type: e.target.value })}
                      className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    >
                      <option value="S">สินค้า / อะไหล่ / วัตถุดิบ (S)</option>
                      <option value="V">ยานพาหนะ / รถยนต์ (V)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาไทย บรรทัด 1
                    </label>
                    <Input
                      value={form.thai_name_line1}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, thai_name_line1: e.target.value })}
                      className="h-8 text-xs"
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาไทย บรรทัด 2
                    </label>
                    <Input
                      value={form.thai_name_line2}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, thai_name_line2: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาอังกฤษ บรรทัด 1
                    </label>
                    <Input
                      value={form.eng_name_line1}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, eng_name_line1: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาอังกฤษ บรรทัด 2
                    </label>
                    <Input
                      value={form.eng_name_line2}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, eng_name_line2: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      คลังสินค้าเริ่มต้น
                    </label>
                    <Input
                      value={form.def_whs}
                      maxLength={3}
                      onChange={(e) => setForm({ ...form, def_whs: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสย่อ
                    </label>
                    <Input
                      value={form.acc_code}
                      maxLength={6}
                      onChange={(e) => setForm({ ...form, acc_code: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสประกัน / ผู้ขายอ้างอิง
                    </label>
                    <Input
                      value={form.discount_code}
                      maxLength={7}
                      onChange={(e) => setForm({ ...form, discount_code: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* แท็บที่ 2: หน่วยนับและการแปลงหน่วย */}
            {activeTab === "units" && (
              <div className="space-y-3">
                <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-100 dark:border-slate-800">
                    หน่วยนับหลัก (ระดับ 1)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาไทย (ระดับ 1)
                      </label>
                      <Input
                        value={form.unit_name_th1}
                        maxLength={10}
                        onChange={(e) => setForm({ ...form, unit_name_th1: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาอังกฤษ (ระดับ 1)
                      </label>
                      <Input
                        value={form.unit_name_en1}
                        maxLength={10}
                        onChange={(e) => setForm({ ...form, unit_name_en1: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-100 dark:border-slate-800">
                    อัตราส่วนการแปลงหน่วย (ระดับ 1 เป็น ระดับ 2)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        สัดส่วนแปลงหน่วย 1 เป็น 2
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.conv_qty1}
                        onChange={(e) => setForm({ ...form, conv_qty1: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาไทย (ระดับ 2)
                      </label>
                      <Input
                        value={form.unit_name_th2}
                        maxLength={10}
                        onChange={(e) => setForm({ ...form, unit_name_th2: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาอังกฤษ (ระดับ 2)
                      </label>
                      <Input
                        value={form.unit_name_en2}
                        maxLength={10}
                        onChange={(e) => setForm({ ...form, unit_name_en2: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* แท็บที่ 3: ราคาขายและต้นทุน */}
            {activeTab === "pricing" && (
              <div className="space-y-3">
                <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-100 dark:border-slate-800">
                    ราคาและต้นทุน (หน่วยนับระดับ 1)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ราคาขายมาตรฐาน ระดับ 1
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.price1}
                        onChange={(e) => setForm({ ...form, price1: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ต้นทุนมาตรฐาน ระดับ 1
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.std_cost1}
                        onChange={(e) => setForm({ ...form, std_cost1: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ต้นทุนเฉลี่ย ระดับ 1
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.avg_cost1}
                        onChange={(e) => setForm({ ...form, avg_cost1: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-100 dark:border-slate-800">
                    ราคาและต้นทุน (หน่วยนับระดับ 2)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ราคาขายมาตรฐาน ระดับ 2
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.price2}
                        onChange={(e) => setForm({ ...form, price2: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ต้นทุนมาตรฐาน ระดับ 2
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.std_cost2}
                        onChange={(e) => setForm({ ...form, std_cost2: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ต้นทุนเฉลี่ย ระดับ 2
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.avg_cost2}
                        onChange={(e) => setForm({ ...form, avg_cost2: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        เปอร์เซ็นต์คอมมิชชั่น (%)
                      </label>
                      <Input
                        type="number"
                        step="any"
                        value={form.pct_commission}
                        onChange={(e) => setForm({ ...form, pct_commission: parseFloat(e.target.value) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        รหัสส่วนลด
                      </label>
                      <Input
                        value={form.discount_code}
                        maxLength={3}
                        onChange={(e) => setForm({ ...form, discount_code: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* แท็บที่ 4: หมวดหมู่และการควบคุมสต็อก */}
            {activeTab === "control" && (
              <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      หมวดสินค้า
                    </label>
                    <Input
                      value={form.item_class}
                      maxLength={2}
                      onChange={(e) => setForm({ ...form, item_class: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      หมวดย่อย
                    </label>
                    <Input
                      value={form.sub_item_class}
                      maxLength={2}
                      onChange={(e) => setForm({ ...form, sub_item_class: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสกลุ่มรุ่น / ซีรีส์
                    </label>
                    <Input
                      value={form.item_series}
                      maxLength={3}
                      onChange={(e) => setForm({ ...form, item_series: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ปรับปรุงยอดสต็อก
                    </label>
                    <div className="flex gap-1 h-8 items-center">
                      <Button
                        type="button"
                        size="sm"
                        variant={form.update_stock === "Y" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.update_stock === "Y" && "bg-indigo-600 hover:bg-indigo-700 text-white")}
                        onClick={() => setForm({ ...form, update_stock: "Y" })}
                      >
                        ใช่ (Y)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={form.update_stock === "N" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.update_stock === "N" && "bg-slate-600 hover:bg-slate-700 text-white")}
                        onClick={() => setForm({ ...form, update_stock: "N" })}
                      >
                        ไม่ใช่ (N)
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ควบคุมตามล็อตสินค้า
                    </label>
                    <div className="flex gap-1 h-8 items-center">
                      <Button
                        type="button"
                        size="sm"
                        variant={form.lot_process === "Y" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.lot_process === "Y" && "bg-indigo-600 hover:bg-indigo-700 text-white")}
                        onClick={() => setForm({ ...form, lot_process: "Y" })}
                      >
                        คุมล็อต (Y)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={form.lot_process === "N" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.lot_process === "N" && "bg-slate-600 hover:bg-slate-700 text-white")}
                        onClick={() => setForm({ ...form, lot_process: "N" })}
                      >
                        ไม่คุม (N)
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      คำนวณค่าเสื่อมราคา
                    </label>
                    <div className="flex gap-1 h-8 items-center">
                      <Button
                        type="button"
                        size="sm"
                        variant={form.cal_depreciation === "Y" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.cal_depreciation === "Y" && "bg-indigo-600 hover:bg-indigo-700 text-white")}
                        onClick={() => setForm({ ...form, cal_depreciation: "Y" })}
                      >
                        คิดค่าเสื่อม (Y)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={form.cal_depreciation === "N" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.cal_depreciation === "N" && "bg-slate-600 hover:bg-slate-700 text-white")}
                        onClick={() => setForm({ ...form, cal_depreciation: "N" })}
                      >
                        ไม่คิด (N)
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      อายุการใช้งาน (ปี)
                    </label>
                    <Input
                      type="number"
                      value={form.depreciation_years}
                      onChange={(e) => setForm({ ...form, depreciation_years: parseInt(e.target.value, 10) || 0 })}
                      onFocus={(e) => e.target.select()}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>

                  {form.item_type === "V" && (
                    <>
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          รูปแบบตัวถังรถยนต์
                        </label>
                        <Input
                          value={form.frame_format}
                          onChange={(e) => setForm({ ...form, frame_format: e.target.value.toUpperCase() })}
                          className="h-8 text-xs font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          กลุ่มรุ่นรถยนต์
                        </label>
                        <Input
                          value={form.model_group}
                          onChange={(e) => setForm({ ...form, model_group: e.target.value.toUpperCase() })}
                          className="h-8 text-xs font-mono uppercase"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 shrink-0">
            <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
              ยกเลิก (F12)
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลหลัก (Enter)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// SSM130 Main Page
// ─────────────────────────────────────────────────
export default function SSM130Page() {
  const router = useRouter()
  const [tab, setTab] = useState<string>("S") // S = Spare Parts, V = Vehicles
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState<ProductRow[]>([])
  const [total, setTotal] = useState(0)

  const [selectedRow, setSelectedRow] = useState<ProductRow | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<ProductRow | null>(null)

  // ลบข้อมูลสินค้า
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
        item_type: tab,
      })
      if (search) params.set("search", search)

      const r = await fetch(`${API}/api/v1/ssm130/products?${params}`)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const d: ProductListResponse = await r.json()
      setProducts(d.items)
      setTotal(d.total)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [page, search, tab])

  useEffect(() => {
    loadProducts()
    setSelectedRow(null)
  }, [loadProducts])

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value)
    setPage(1)
  }

  const handleTabChange = (newTab: string) => {
    setTab(newTab)
    setPage(1)
    setSearch("")
  }

  const handleAdd = () => {
    setEditTarget(null)
    setDialogOpen(true)
  }

  const handleEdit = (target?: ProductRow) => {
    const row = target || selectedRow
    if (!row) return
    setEditTarget(row)
    setDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!selectedRow) return
    setDeleting(true)
    try {
      const resp = await fetch(
        `${API}/api/v1/ssm130/products/${encodeURIComponent(selectedRow.company)}/${encodeURIComponent(selectedRow.item_no)}`,
        { method: "DELETE" }
      )
      if (!resp.ok) throw new Error("Delete failed")
      setSelectedRow(null)
      loadProducts()
      setDeleteOpen(false)
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการลบข้อมูล")
    } finally {
      setDeleting(false)
    }
  }

  // คีย์ลัดแบบ AS/400 (F1=เพิ่ม, F5=แก้ไข, F3=ออก, F12/Esc=ยกเลิก)
  useEffect(() => {
    const handleKeys = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) handleEdit()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (dialogOpen || deleteOpen) {
          setDialogOpen(false)
          setDeleteOpen(false)
        } else {
          router.push("/setup1")
        }
      }
    }
    window.addEventListener("keydown", handleKeys)
    return () => window.removeEventListener("keydown", handleKeys)
  }, [selectedRow, dialogOpen, deleteOpen, router])

  const maxPages = Math.ceil(total / PAGE_SIZE) || 1

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ─────────────────────────────────────────────────
          TOP HEADER PANEL (CLEAN & ALIGNED)
      ───────────────────────────────────────────────── */}
      <header className="flex-none bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-base font-bold text-slate-800 dark:text-white">
                ปรับปรุงรหัสและรายละเอียดสินค้า/วัตถุดิบ (SSM130)
              </h1>
              <p className="text-[11px] text-slate-500">
                จัดการและปรับปรุงฐานข้อมูลสินค้า รถยนต์ อะไหล่ และวัตถุดิบ (BIKPM1 / BIKACC)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadProducts()}
              disabled={loading}
              className="h-8 text-xs gap-1.5"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              โหลดข้อมูลใหม่
            </Button>
            <Button
              size="sm"
              onClick={handleAdd}
              className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              เพิ่มสินค้า (F1)
            </Button>
          </div>
        </div>

        {/* หมวดหมู่ สินค้า/อะไหล่ vs รถยนต์/ยานพาหนะ */}
        <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleTabChange("S")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
              tab === "S"
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
            )}
          >
            <Box className="h-3.5 w-3.5" />
            สินค้า & อะไหล่สำรอง (Spare Parts)
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("V")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
              tab === "V"
                ? "bg-indigo-600 text-white shadow-sm"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
            )}
          >
            <Tag className="h-3.5 w-3.5" />
            รถยนต์ & ยานพาหนะ (Vehicles)
          </button>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────
          MAIN CONTENT AREA
      ───────────────────────────────────────────────── */}
      <main className="flex-1 overflow-hidden p-3 flex flex-col space-y-2.5">
        {/* Search & Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="relative w-72">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              type="search"
              placeholder="ค้นหารหัส, ชื่อสินค้าภาษาไทย, ภาษาอังกฤษ..."
              value={search}
              onChange={handleSearchChange}
              className="pl-8 h-8 text-xs"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block text-xs text-slate-400">
              ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล
            </span>

            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedRow}
                onClick={() => handleEdit()}
                className="h-8 text-xs"
              >
                <Pencil className="h-3.5 w-3.5 mr-1 text-slate-600" />
                แก้ไข (F5)
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedRow}
                onClick={() => setDeleteOpen(true)}
                className="h-8 text-xs text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 border-red-200 dark:border-red-900"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                ลบรายการ
              </Button>
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow className="text-xs">
                <TableHead className="w-20 font-bold text-center">สถานะ</TableHead>
                <TableHead className="w-36 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="w-64 font-bold">ชื่อสินค้าไทย</TableHead>
                <TableHead className="w-56 font-bold">ชื่อสินค้าอังกฤษ</TableHead>
                <TableHead className="w-20 font-bold text-center">คลัง</TableHead>
                <TableHead className="w-24 font-bold text-center">หน่วยนับ</TableHead>
                {tab === "S" ? (
                  <>
                    <TableHead className="w-32 text-right font-bold">ต้นทุนเฉลี่ย</TableHead>
                    <TableHead className="w-32 text-right font-bold">ราคาขาย</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead className="w-48 font-bold">รูปแบบตัวถังรถ</TableHead>
                    <TableHead className="w-32 text-right font-bold">ราคาขาย</TableHead>
                  </>
                )}
                <TableHead className="w-20 text-center font-bold">การดำเนินการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-500">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-600" />
                    กำลังเรียกข้อมูลสินค้าจากฐานข้อมูล...
                  </TableCell>
                </TableRow>
              ) : products.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-500 font-mono">
                    -- ไม่พบข้อมูลสินค้าตรงตามที่ระบุในฐานข้อมูล --
                  </TableCell>
                </TableRow>
              ) : (
                products.map(r => {
                  const key = rowKey(r)
                  const isSelected = selectedRow && rowKey(selectedRow) === key
                  return (
                    <TableRow
                      key={key}
                      onClick={() => setSelectedRow(r)}
                      onDoubleClick={() => handleEdit(r)}
                      className={cn(
                        "cursor-pointer transition-colors border-b text-xs",
                        isSelected
                          ? "bg-indigo-50/70 dark:bg-indigo-950/40 font-semibold"
                          : "hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                      )}
                    >
                      <TableCell className="text-center">
                        <Badge
                          variant={r.status === "A" ? "default" : "secondary"}
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            r.status === "A" ? "bg-emerald-600" : "bg-slate-400"
                          )}
                        >
                          {r.status === "A" ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {r.item_no}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                        {r.thai_name_line1}
                      </TableCell>
                      <TableCell className="text-slate-500 font-mono">
                        {r.eng_name_line1 || "—"}
                      </TableCell>
                      <TableCell className="font-mono text-center uppercase">
                        {r.def_whs || "—"}
                      </TableCell>
                      <TableCell className="text-center">
                        {r.unit_name_th1 || r.unit_name_en1 || "—"}
                      </TableCell>
                      {tab === "S" ? (
                        <>
                          <TableCell className="font-mono text-right">
                            {r.avg_cost1.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="font-mono text-right font-semibold text-slate-800 dark:text-slate-100">
                            {r.price1.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="font-mono text-slate-700 dark:text-slate-300">
                            {r.frame_format || "—"}
                          </TableCell>
                          <TableCell className="font-mono text-right font-semibold text-indigo-600 dark:text-indigo-400">
                            {r.price1.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </>
                      )}
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-indigo-600"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleEdit(r)
                            }}
                            title="แก้ไขข้อมูล"
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-red-600"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSelectedRow(r)
                              setDeleteOpen(true)
                            }}
                            title="ลบข้อมูล"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </main>

      {/* ─────────────────────────────────────────────────
          BOTTOM PINNED PAGINATION & ACTION BAR (AS/400 STANDARD)
      ───────────────────────────────────────────────── */}
      <footer className="flex-none bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between text-xs text-slate-500 shadow-sm">
        <div className="flex items-center gap-4">
          <span>
            แสดงหน้า <strong>{page}</strong> จากทั้งหมด <strong>{maxPages}</strong> หน้า (ทั้งหมด {total.toLocaleString()} รายการ)
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => setPage(p => p - 1)}
              className="h-7 px-2.5 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              ก่อนหน้า
            </Button>

            <span className="px-2 font-mono font-bold text-slate-800 dark:text-slate-200">
              {page} / {maxPages}
            </span>

            <Button
              size="sm"
              variant="outline"
              disabled={page >= maxPages || loading}
              onClick={() => setPage(p => p + 1)}
              className="h-7 px-2.5 text-xs"
            >
              ถัดไป
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>

        {/* F3=ออก วางตำแหน่งมุมล่างขวาสุดเสมอตามมาตรฐาน AS/400 (SSM110 Blueprint) */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={() => router.push("/setup1")}
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* Edit Form Dialog component (4 Tabs Architecture) */}
      <SSM130Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        defaultType={tab}
        onSuccess={loadProducts}
      />

      {/* Delete Confirmation Alert Dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600 font-bold text-sm">
              <ShieldAlert className="h-5 w-5" />
              ยืนยันการลบข้อมูลสินค้า
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs py-3">
            <p className="text-slate-600 dark:text-slate-400">คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลสินค้านี้ออกจากระบบ?</p>
            {selectedRow && (
              <div className="bg-slate-50 dark:bg-slate-900 p-2.5 rounded border border-slate-200 dark:border-slate-800 font-mono">
                <p><b>รหัสสินค้า:</b> <span className="text-rose-600 font-bold">{selectedRow.item_no}</span></p>
                <p><b>ชื่อสินค้า:</b> {selectedRow.thai_name_line1}</p>
                <p><b>ประเภท:</b> {selectedRow.item_type === "V" ? "ยานพาหนะ" : "สินค้า/อะไหล่"}</p>
              </div>
            )}
            <p className="text-red-500 font-semibold mt-2">⚠️ การกระทำนี้ไม่สามารถย้อนคืนได้ ข้อมูลใน PostgreSQL schema iszdta จะถูกลบออกถาวร</p>
          </div>
          <DialogFooter className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>
              ยกเลิก
            </Button>
            <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting}>
              {deleting ? "กำลังลบ..." : "ยืนยันการลบข้อมูล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
