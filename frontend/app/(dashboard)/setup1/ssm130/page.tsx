"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ChevronLeft, ChevronRight, Plus, Pencil,
  Tag, Box, Info, Settings, DollarSign, Layers, Shield, FileText,
  Upload, Trash2, Maximize2, Car, Image as ImageIcon, Building2,
  AlertCircle, X, Lock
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
import { cn, as400SortCompare } from "@/lib/utils"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { calcLevel1FromLevel2, calcLevel2FromLevel1, effectiveCvt, formatDecimal } from "@/lib/unit-conversion"

// ─────────────────────────────────────────────────
// Types (ตรงตาม AS/400 SCRN03 / BIKPM1 100%)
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
  unit_name_th3?: string
  unit_name_en1: string
  unit_name_en2: string
  unit_name_en3?: string

  conv_qty1: number
  conv_qty2?: number

  std_cost1: number
  std_cost2: number
  std_cost3?: number

  avg_cost1: number
  avg_cost2: number
  avg_cost3?: number

  price1: number
  price2: number
  price3?: number

  crit_stock1?: number
  crit_stock2?: number
  crit_stock3?: number
  def_whs: string

  pct_commission: number
  discount_code: string
  bom_level?: number
  cal_depreciation: string
  depreciation_years: number

  item_class: string
  sub_item_class?: string
  item_series: string
  acc_code?: string

  lot_process: string
  lot_calculation_method?: string
  update_stock: string

  // AS/400 SCRN03 / BIKPM1 specific columns
  brand_code: string
  cylinder_capacity: number
  insurance_code: number
  insurance_amount1: number
  insurance_amount2: number
  abb_code: string
  image_url?: string

  frame_format?: string
  model_group?: string
  item_type: string // V=Vehicle, S=Spare part
  status: string // A=Active, I=Inactive

  // Lookups descriptions
  class_name?: string
  brand_name?: string
  series_name?: string
  cust_name?: string
  has_transactions?: boolean
}

interface LookupOption {
  code: string
  name: string
  brand?: string
  full_code?: string
}

interface LookupsData {
  classes: LookupOption[]
  brands: LookupOption[]
  series: LookupOption[]
  insurers: { code: number; name: string }[]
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

const EMPTY_FORM: ProductRow = {
  company: "99",
  item_no: "",
  thai_name_line1: "",
  thai_name_line2: "",
  eng_name_line1: "",
  eng_name_line2: "",
  unit_name_th1: "",
  unit_name_th2: "",
  unit_name_en1: "",
  unit_name_en2: "",
  conv_qty1: 1,
  std_cost1: 0,
  std_cost2: 0,
  avg_cost1: 0,
  avg_cost2: 0,
  price1: 0,
  price2: 0,
  def_whs: "W00",
  pct_commission: 0,
  discount_code: "0",
  cal_depreciation: "N",
  depreciation_years: 0,
  item_class: "1",
  item_series: "",
  lot_process: "N",
  update_stock: "Y",
  brand_code: "01",
  cylinder_capacity: 0,
  insurance_code: 0,
  insurance_amount1: 0,
  insurance_amount2: 0,
  abb_code: "",
  image_url: "",
  item_type: "S",
  status: "A",
}

type TabKey = "general" | "units" | "pricing" | "control"

// ─────────────────────────────────────────────────
// Form Dialog — 4 Tabs Architecture (AS/400 SCRN03 100%)
// ─────────────────────────────────────────────────
interface SSM130DialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  editTarget: ProductRow | null
  onSuccess: () => void
  defaultType: string
  lookups: LookupsData
}

function SSM130Dialog({
  open,
  onOpenChange,
  editTarget,
  onSuccess,
  defaultType,
  lookups,
}: SSM130DialogProps) {
  const [form, setForm] = useState<ProductRow>({ ...EMPTY_FORM })
  const [activeTab, setActiveTab] = useState<TabKey>("general")
  const [saving, setSaving] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isEdit = !!editTarget

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      setError("ขนาดรูปภาพต้องไม่เกิน 5 MB")
      return
    }

    setUploadingImage(true)
    setError(null)
    try {
      const reader = new FileReader()
      reader.onload = async () => {
        try {
          const base64Data = reader.result as string
          const res = await fetch(`${API}/api/v1/ssm130/upload-image`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              item_no: form.item_no || "PROD",
              filename: file.name,
              data_base64: base64Data,
            }),
          })
          if (!res.ok) {
            const d = await res.json().catch(() => ({}))
            throw new Error(d.detail || "อัปโหลดรูปภาพไม่สำเร็จ")
          }
          const data = await res.json()
          if (data.image_url) {
            setForm(prev => ({ ...prev, image_url: data.image_url }))
          }
        } catch (err: unknown) {
          setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ")
        } finally {
          setUploadingImage(false)
          if (fileInputRef.current) {
            fileInputRef.current.value = ""
          }
        }
      }
      reader.onerror = () => {
        setError("ไม่สามารถอ่านไฟล์รูปภาพได้")
        setUploadingImage(false)
      }
      reader.readAsDataURL(file)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ")
      setUploadingImage(false)
    }
  }

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("general")
      if (editTarget) {
        const cvt = effectiveCvt(editTarget.conv_qty1)
        const p1 = Number(editTarget.price1) || 0
        const rawP2 = Number(editTarget.price2) || 0
        const c1 = Number(editTarget.std_cost1) || 0
        const rawC2 = Number(editTarget.std_cost2) || 0
        setForm({
          ...editTarget,
          price2: cvt > 1 && p1 > 0 && rawP2 === 0 ? calcLevel2FromLevel1(p1, cvt) : rawP2,
          std_cost2: cvt > 1 && c1 > 0 && rawC2 === 0 ? calcLevel2FromLevel1(c1, cvt) : rawC2,
        })
      } else {
        setForm({
          ...EMPTY_FORM,
          item_type: defaultType,
          item_class: defaultType === "X" ? "X" : defaultType === "V" ? "1" : "0",
        })
      }
    }
  }, [open, editTarget, defaultType])

  // Look up descriptions
  const currentClassName = useMemo(() => {
    const found = lookups.classes.find(c => c.code === (form.item_class || "").trim())
    return found ? found.name : ""
  }, [form.item_class, lookups.classes])

  const currentBrandName = useMemo(() => {
    const found = lookups.brands.find(b => b.code === (form.brand_code || "").trim())
    return found ? found.name : ""
  }, [form.brand_code, lookups.brands])

  const currentSeriesName = useMemo(() => {
    const brd = (form.brand_code || "").trim()
    const srs = (form.item_series || "").trim()
    const full = `${brd}${srs}`
    const found = lookups.series.find(s => s.full_code === full || s.code === srs)
    return found ? found.name : ""
  }, [form.brand_code, form.item_series, lookups.series])

  const currentCustName = useMemo(() => {
    const c = Number(form.insurance_code) || 0
    if (!c) return ""
    const found = lookups.insurers.find(i => Number(i.code) === c)
    return found ? found.name : (form.cust_name || "")
  }, [form.insurance_code, form.cust_name, lookups.insurers])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.item_no.trim()) return setError("กรุณาระบุรหัสสินค้า (Item Code)")
    if (!form.thai_name_line1.trim() && !form.eng_name_line1.trim()) {
      return setError("กรุณาระบุชื่อสินค้าอย่างน้อย 1 บรรทัด")
    }
    if (!form.conv_qty1 || form.conv_qty1 < 1) {
      return setError("อัตราแปลงหน่วย (Convt Qty.) ต้องเป็นจำนวนเต็มบวกตั้งแต่ 1 ขึ้นไปเสมอ")
    }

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
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="p-4 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <Tag className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {isEdit ? `แก้ไขข้อมูลสินค้า: ${form.item_no}` : "เพิ่มข้อมูลสินค้า/อะไหล่ (SSM130)"}
                </DialogTitle>
                <p className="text-[11px] text-slate-500">
                  ต้นแบบ IBM AS/400 SCRN03 · ตาราง BIKPM1 (Item Description Master)
                </p>
              </div>
            </div>

            {/* Active / Inactive Toggle (STSPM1) */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">สถานะระเบียน (A/I):</span>
              <div className="flex gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant={form.status === "A" ? "default" : "outline"}
                  className={cn("h-7 px-3 text-xs", form.status === "A" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                  onClick={() => setForm({ ...form, status: "A" })}
                >
                  Active (A)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={form.status === "I" ? "default" : "outline"}
                  className={cn("h-7 px-3 text-xs", form.status === "I" && "bg-slate-600 hover:bg-slate-700 text-white")}
                  onClick={() => setForm({ ...form, status: "I" })}
                >
                  Inactive (I)
                </Button>
              </div>
            </div>
          </div>

          {/* 4 Tabs Navigation */}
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
              3. ราคาขาย, ต้นทุน และประกันภัย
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
              4. หมวดหมู่, ยี่ห้อ, ซีรีส์ และการควบคุม
            </button>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          {error && (
            <div className="mx-4 mt-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center justify-between shadow-xs shrink-0">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-rose-500 hover:text-rose-700 cursor-pointer p-0.5 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-4">

            {/* ─────────────────────────────────────────────────
                แท็บที่ 1: ข้อมูลทั่วไปและชื่อสินค้า
            ───────────────────────────────────────────────── */}
            {activeTab === "general" && (
              <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-4">
                {/* บรรทัดที่ 1: รหัสสินค้า และ รูปภาพประกอบสินค้า */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสสินค้า (Item Code)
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
                      รูปภาพประกอบสินค้า (Product Image)
                    </label>
                    <div className="flex items-center gap-3">
                      {form.image_url ? (
                        <div className="relative w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 shadow-xs">
                          <img
                            src={form.image_url}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/50 dark:bg-slate-800/50 flex items-center justify-center text-slate-400 shrink-0">
                          <ImageIcon className="h-5 w-5 stroke-[1.5]" />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="file"
                          ref={fileInputRef}
                          accept="image/png,image/jpeg,image/webp,image/jpg"
                          className="hidden"
                          onChange={handleImageUpload}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={uploadingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="h-8 text-xs gap-1 font-medium"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {uploadingImage ? "กำลังอัปโหลด..." : form.image_url ? "เปลี่ยนรูป" : "เลือกรูปภาพ"}
                        </Button>
                        {form.image_url && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setForm({ ...form, image_url: "" })}
                            className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 gap-1 px-2"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            ลบรูป
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* บรรทัดที่ 2 & 3: ชื่อภาษาอังกฤษ และ ชื่อภาษาไทย */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาอังกฤษ บรรทัด 1 (English Name Line 1)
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
                      ชื่อสินค้าภาษาอังกฤษ บรรทัด 2 (English Name Line 2)
                    </label>
                    <Input
                      value={form.eng_name_line2}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, eng_name_line2: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาไทย บรรทัด 1 (Thai Name Line 1)
                    </label>
                    <Input
                      value={form.thai_name_line1}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, thai_name_line1: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ชื่อสินค้าภาษาไทย บรรทัด 2 (Thai Name Line 2)
                    </label>
                    <Input
                      value={form.thai_name_line2}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, thai_name_line2: e.target.value })}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                {/* บรรทัดที่ 4 (บรรทัดสุดท้าย): คลังสินค้าเริ่มต้น และ รหัสย่อสินค้า */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      คลังสินค้าเริ่มต้น (Default Warehouse)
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
                      รหัสย่อสินค้า (Abb.Code)
                    </label>
                    <Input
                      value={form.abb_code}
                      maxLength={6}
                      onChange={(e) => setForm({ ...form, abb_code: e.target.value.toUpperCase() })}
                      className="h-8 text-xs font-mono uppercase"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ─────────────────────────────────────────────────
                แท็บที่ 2: หน่วยนับและการแปลงหน่วย
            ───────────────────────────────────────────────── */}
            {activeTab === "units" && (
              <div className="space-y-4">
                <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
                    หน่วยนับระดับ 1 (Unit Level - 1)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาอังกฤษ (Unit Eng.Name)
                      </label>
                      <Input
                        value={form.unit_name_en1}
                        maxLength={7}
                        onChange={(e) => setForm({ ...form, unit_name_en1: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาไทย (Unit Thai Name)
                      </label>
                      <Input
                        value={form.unit_name_th1}
                        maxLength={7}
                        onChange={(e) => setForm({ ...form, unit_name_th1: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
                    <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      หน่วยนับระดับ 2 (Unit Level - 2) & อัตราแปลงหน่วย
                    </h5>
                    {form.conv_qty1 === 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm({
                            ...form,
                            unit_name_en2: form.unit_name_en1,
                            unit_name_th2: form.unit_name_th1,
                          })
                        }}
                        className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-medium cursor-pointer"
                      >
                        คัดลอกชื่อหน่วยจากระดับ 1 (1:1)
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block">
                          อัตราแปลงหน่วย (Convt Qty.)
                        </label>
                        {isEdit && form.has_transactions && (
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium flex items-center gap-0.5">
                            <Lock className="w-3 h-3 inline" /> ล็อก
                          </span>
                        )}
                      </div>
                      <AS400AmountInput
                        decimals={0}
                        disabled={Boolean(isEdit && form.has_transactions)}
                        value={form.conv_qty1}
                        onChange={(val) => {
                          const cvt = Math.max(1, Math.round(val || 1))
                          const hasU2 = Boolean((form.unit_name_th2 || "").trim() || (form.unit_name_en2 || "").trim())
                          setForm({
                            ...form,
                            conv_qty1: cvt,
                            price2: calcLevel2FromLevel1(form.price1, cvt, hasU2),
                            std_cost2: calcLevel2FromLevel1(form.std_cost1, cvt, hasU2),
                          })
                        }}
                        className={cn(
                          "h-8 text-xs font-mono text-right",
                          isEdit && form.has_transactions && "text-red-700 dark:text-red-400 font-bold bg-slate-100 dark:bg-slate-800"
                        )}
                      />
                      <p className="text-[10px] text-slate-500 mt-1">
                        {isEdit && form.has_transactions
                          ? "* ล็อกอัตราแปลงเนื่องจากมีประวัติเอกสาร/สต็อกในระบบแล้ว"
                          : "* 1 หน่วยระดับ 1 = กี่หน่วยระดับ 2 (ขั้นต่ำ 1)"}
                      </p>
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาอังกฤษ ระดับ 2
                      </label>
                      <Input
                        value={form.unit_name_en2}
                        maxLength={7}
                        onChange={(e) => setForm({ ...form, unit_name_en2: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        หน่วยนับภาษาไทย ระดับ 2
                      </label>
                      <Input
                        value={form.unit_name_th2}
                        maxLength={7}
                        onChange={(e) => setForm({ ...form, unit_name_th2: e.target.value })}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─────────────────────────────────────────────────
                แท็บที่ 3: ราคาขาย, ต้นทุน และประกันภัย
            ───────────────────────────────────────────────── */}
            {activeTab === "pricing" && (
              <div className="space-y-4">
                <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
                    ราคาขายและต้นทุนมาตรฐาน (Unit Standard Price & Cost)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Price Level 1 & 2 */}
                    <div className="space-y-2 p-3 bg-white dark:bg-slate-900 rounded border">
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 block">
                        ราคาขายมาตรฐาน (Unit Standard Price)
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-1">Level-1 (2D)</label>
                          <AS400AmountInput
                            decimals={2}
                            value={form.price1}
                            onChange={(val) => {
                              const p1 = Math.max(0, Math.round(val * 100) / 100)
                              const cvt = effectiveCvt(form.conv_qty1)
                              const hasU2 = Boolean((form.unit_name_th2 || "").trim() || (form.unit_name_en2 || "").trim())
                              setForm({
                                ...form,
                                price1: p1,
                                price2: calcLevel2FromLevel1(p1, cvt, hasU2),
                              })
                            }}
                            className="h-8 text-xs font-mono text-right"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-1">Level-2 (3D)</label>
                          <AS400AmountInput
                            decimals={3}
                            value={form.price2}
                            onChange={(val) => {
                              const p2 = Math.max(0, Math.round(val * 1000) / 1000)
                              const cvt = effectiveCvt(form.conv_qty1)
                              setForm({
                                ...form,
                                price2: p2,
                                price1: cvt > 1 ? calcLevel1FromLevel2(p2, cvt) : p2 > 0 ? Math.round(p2 * 100) / 100 : form.price1,
                              })
                            }}
                            className="h-8 text-xs font-mono text-right"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-1 font-mono">
                        {effectiveCvt(form.conv_qty1) > 1
                          ? `แปลงอัตโนมัติ: ${formatDecimal(form.price1, 2)} ÷ ${effectiveCvt(form.conv_qty1)} = ${formatDecimal(calcLevel2FromLevel1(form.price1, effectiveCvt(form.conv_qty1)), 3)}`
                          : "อัตราแปลง 1:1 (กรอก Level-1 จะซิงก์เมื่อมีหน่วย Level-2)"}
                      </p>
                    </div>

                    {/* Cost Level 1 & 2 */}
                    <div className="space-y-2 p-3 bg-white dark:bg-slate-900 rounded border">
                      <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 block">
                        ต้นทุนมาตรฐาน (Unit Standard Cost)
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-1">Level-1 (2D)</label>
                          <AS400AmountInput
                            decimals={2}
                            value={form.std_cost1}
                            onChange={(val) => {
                              const c1 = Math.max(0, Math.round(val * 100) / 100)
                              const cvt = effectiveCvt(form.conv_qty1)
                              const hasU2 = Boolean((form.unit_name_th2 || "").trim() || (form.unit_name_en2 || "").trim())
                              setForm({
                                ...form,
                                std_cost1: c1,
                                std_cost2: calcLevel2FromLevel1(c1, cvt, hasU2),
                              })
                            }}
                            className="h-8 text-xs font-mono text-right"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-500 block mb-1">Level-2 (3D)</label>
                          <AS400AmountInput
                            decimals={3}
                            value={form.std_cost2}
                            onChange={(val) => {
                              const c2 = Math.max(0, Math.round(val * 1000) / 1000)
                              const cvt = effectiveCvt(form.conv_qty1)
                              setForm({
                                ...form,
                                std_cost2: c2,
                                std_cost1: cvt > 1 ? calcLevel1FromLevel2(c2, cvt) : c2 > 0 ? Math.round(c2 * 100) / 100 : form.std_cost1,
                              })
                            }}
                            className="h-8 text-xs font-mono text-right"
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-1 font-mono">
                        {effectiveCvt(form.conv_qty1) > 1
                          ? `แปลงอัตโนมัติ: ${formatDecimal(form.std_cost1, 2)} ÷ ${effectiveCvt(form.conv_qty1)} = ${formatDecimal(calcLevel2FromLevel1(form.std_cost1, effectiveCvt(form.conv_qty1)), 3)}`
                          : "อัตราแปลง 1:1 (กรอก Level-1 จะซิงก์เมื่อมีหน่วย Level-2)"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                  <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1 border-b border-slate-200 dark:border-slate-800">
                    ข้อมูลประกันภัย (Insurance & Default Customer)
                  </h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-1">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        รหัสประกันภัย/ลูกค้า (Insurance Code)
                      </label>
                      <Input
                        type="number"
                        value={form.insurance_code}
                        onChange={(e) => setForm({ ...form, insurance_code: parseInt(e.target.value, 10) || 0 })}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        ชื่อผู้รับประกัน / ลูกค้า (Insurance Customer Name)
                      </label>
                      <Input
                        value={currentCustName || "—"}
                        disabled
                        className="h-8 text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        เบี้ยประกันภัยชั้นหนึ่ง/พรบ. Level-1 (2D)
                      </label>
                      <AS400AmountInput
                        decimals={2}
                        value={form.insurance_amount1}
                        onChange={(val) => setForm({ ...form, insurance_amount1: Math.max(0, Math.round(val * 100) / 100) })}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                        เบี้ยประกันภัยชั้นหนึ่ง/พรบ. Level-2 (2D)
                      </label>
                      <AS400AmountInput
                        decimals={2}
                        value={form.insurance_amount2}
                        onChange={(val) => setForm({ ...form, insurance_amount2: Math.max(0, Math.round(val * 100) / 100) })}
                        className="h-8 text-xs font-mono text-right"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ─────────────────────────────────────────────────
                แท็บที่ 4: หมวดหมู่, ยี่ห้อ, ซีรีส์ และการควบคุม
            ───────────────────────────────────────────────── */}
            {activeTab === "control" && (
              <div className="bg-slate-50/50 dark:bg-slate-950/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Item Class */}
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      หมวดสินค้า (Item Class)
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={form.item_class}
                        maxLength={1}
                        onChange={(e) => setForm({ ...form, item_class: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase w-14 text-center font-bold"
                      />
                      <Input
                        value={currentClassName || "—"}
                        disabled
                        className="h-8 text-xs flex-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  {/* Brand Code */}
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสยี่ห้อ (Brand Code)
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={form.brand_code}
                        maxLength={2}
                        onChange={(e) => setForm({ ...form, brand_code: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase w-14 text-center font-bold"
                      />
                      <Input
                        value={currentBrandName || "—"}
                        disabled
                        className="h-8 text-xs flex-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      />
                    </div>
                  </div>

                  {/* Series Code */}
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสกลุ่มรุ่น / ซีรีส์ (Series Code)
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={form.item_series}
                        maxLength={2}
                        onChange={(e) => setForm({ ...form, item_series: e.target.value.toUpperCase() })}
                        className="h-8 text-xs font-mono uppercase w-14 text-center font-bold"
                      />
                      <Input
                        value={currentSeriesName || "—"}
                        disabled
                        className="h-8 text-xs flex-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                      />
                    </div>
                  </div>
                </div>

                {/* บรรทัดที่ 2: กระบอกสูบ (ซีซี) คู่กับ รหัสส่วนลด */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      กระบอกสูบ (ซีซี) (Cylinder Capacity)
                    </label>
                    <AS400AmountInput
                      decimals={0}
                      value={form.cylinder_capacity}
                      onChange={(val) => setForm({ ...form, cylinder_capacity: Math.max(0, Math.round(val)) })}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      รหัสส่วนลด (Discount Code)
                    </label>
                    <Input
                      value={form.discount_code}
                      maxLength={3}
                      onChange={(e) => setForm({ ...form, discount_code: e.target.value })}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                </div>

                {/* บรรทัดที่ 3: ปรับปรุงยอดสต็อก (Update Stock) คู่กับ คำนวณ Lot (Lot Calculate) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      ปรับปรุงยอดสต็อก (Update Stock)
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
                      คำนวณ Lot (Lot Calculate)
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
                </div>

                {/* บรรทัดที่ 4: คิดค่าเสื่อมราคา (Calculate Depre.) คู่กับ จำนวนปีคิดค่าเสื่อม (Depreciate/Year) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      คิดค่าเสื่อมราคา (Calculate Depre.)
                    </label>
                    <div className="flex gap-1 h-8 items-center">
                      <Button
                        type="button"
                        size="sm"
                        variant={form.cal_depreciation === "Y" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.cal_depreciation === "Y" && "bg-indigo-600 hover:bg-indigo-700 text-white")}
                        onClick={() => setForm({ ...form, cal_depreciation: "Y" })}
                      >
                        ใช่ (Y)
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={form.cal_depreciation === "N" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", form.cal_depreciation === "N" && "bg-slate-600 hover:bg-slate-700 text-white")}
                        onClick={() => setForm({ ...form, cal_depreciation: "N" })}
                      >
                        ไม่ใช่ (N)
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      จำนวนปีคิดค่าเสื่อม (Depreciate/Year)
                    </label>
                    <Input
                      type="number"
                      value={form.depreciation_years}
                      onChange={(e) => setForm({ ...form, depreciation_years: parseInt(e.target.value, 10) || 0 })}
                      onFocus={(e) => e.target.select()}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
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
              {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล (Enter)"}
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
  const [tab, setTab] = useState<string>("V") // V = Vehicles, S = Spare Parts
  const [searchCode, setSearchCode] = useState("")
  const [searchName, setSearchName] = useState("")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [products, setProducts] = useState<ProductRow[]>([])
  const [total, setTotal] = useState(0)
  const [lookups, setLookups] = useState<LookupsData>({
    classes: [],
    brands: [],
    series: [],
    insurers: [],
  })

  const [selectedRow, setSelectedRow] = useState<ProductRow | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<ProductRow | null>(null)
  const [zoomImage, setZoomImage] = useState<{ url: string; item_no: string; name: string } | null>(null)

  // Load Lookups Once
  useEffect(() => {
    fetch(`${API}/api/v1/ssm130/lookups`)
      .then(r => r.json())
      .then(d => {
        if (d && d.classes) setLookups(d)
      })
      .catch(console.error)
  }, [])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        company: "99",
        page: String(page),
        page_size: String(PAGE_SIZE),
        item_type: tab,
      })
      if (searchCode.trim()) params.set("item_no", searchCode.trim())
      if (searchName.trim()) params.set("item_name", searchName.trim())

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
  }, [page, searchCode, searchName, tab])

  useEffect(() => {
    loadProducts()
    setSelectedRow(null)
  }, [loadProducts])

  const handleSearchCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchCode(e.target.value)
    setPage(1)
  }

  const handleSearchNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchName(e.target.value)
    setPage(1)
  }

  const handleTabChange = (newTab: string) => {
    setTab(newTab)
    setPage(1)
    setSearchCode("")
    setSearchName("")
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
        if (dialogOpen) {
          setDialogOpen(false)
        } else {
          router.push("/setup1")
        }
      }
    }
    window.addEventListener("keydown", handleKeys)
    return () => window.removeEventListener("keydown", handleKeys)
  }, [selectedRow, dialogOpen, router])

  const maxPages = Math.ceil(total / PAGE_SIZE) || 1

  return (
    <div className="flex h-[calc(100vh-theme(spacing.16))] flex-col overflow-hidden bg-background font-sans">
      {/* ─────────────────────────────────────────────────
          TOP HEADER PANEL (CLEAN & ALIGNED)
      ───────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM130</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            กำหนดรหัสและชื่อของสินค้าและชิ้นส่วน
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Maintain Item Description Master — BIKPM1)
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* ค้นหารหัสสินค้า */}
          <div className="relative w-36 sm:w-44">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="search"
              placeholder="ค้นหารหัสสินค้า..."
              value={searchCode}
              onChange={handleSearchCodeChange}
              className="pl-8 h-7 text-xs"
            />
          </div>

          {/* ค้นหาชื่อสินค้า */}
          <div className="relative w-44 sm:w-56">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              type="search"
              placeholder="ค้นหาชื่อสินค้า..."
              value={searchName}
              onChange={handleSearchNameChange}
              className="pl-8 h-7 text-xs"
            />
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={() => loadProducts()}
            disabled={loading}
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Tabs Switcher V / S / X */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-muted/10 border-b shrink-0">
        <button
          type="button"
          onClick={() => handleTabChange("V")}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded transition-all",
            tab === "V"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-background text-muted-foreground hover:text-foreground border"
          )}
        >
          <Tag className="h-3.5 w-3.5" />
          รถยนต์ & ยานพาหนะ (Vehicles)
        </button>
        <button
          type="button"
          onClick={() => handleTabChange("S")}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded transition-all",
            tab === "S"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-background text-muted-foreground hover:text-foreground border"
          )}
        >
          <Box className="h-3.5 w-3.5" />
          สินค้า & ชิ้นส่วนอะไหล่ (Spare Parts)
        </button>
        <button
          type="button"
          onClick={() => handleTabChange("X")}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded transition-all",
            tab === "X"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-background text-muted-foreground hover:text-foreground border"
          )}
        >
          <Building2 className="h-3.5 w-3.5" />
          สินทรัพย์ถาวร (Fixed Assets)
        </button>
      </div>

      {/* ─────────────────────────────────────────────────
          MAIN CONTENT TABLE
      ───────────────────────────────────────────────── */}
      <div className="flex-1 overflow-auto">
        <Table className="text-xs">
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10">
            <TableRow className="border-b hover:bg-transparent">
              <TableHead className="w-8 text-center text-[10px]"></TableHead>
              <TableHead className="w-12 text-center font-semibold text-[11px]">รูปภาพ</TableHead>
              <TableHead className="w-16 text-center font-semibold text-[11px]">สถานะ</TableHead>
              <TableHead className="w-36 font-semibold text-[11px]">รหัสสินค้า</TableHead>
              <TableHead className="font-semibold text-[11px]">ชื่อสินค้าภาษาไทย</TableHead>
              <TableHead className="font-semibold text-[11px]">ชื่อสินค้าภาษาอังกฤษ</TableHead>
              <TableHead className="w-24 font-semibold text-[11px]">หมวด / ยี่ห้อ</TableHead>
              <TableHead className="w-16 font-semibold text-center text-[11px]">คลัง</TableHead>
              <TableHead className="w-20 font-semibold text-center text-[11px]">หน่วยนับ</TableHead>
              <TableHead className="w-28 font-semibold text-right text-[11px]">ราคาขาย 1</TableHead>
              <TableHead className="w-28 font-semibold text-right text-[11px]">ต้นทุน 1</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground">
                  <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-600" />
                  กำลังเรียกข้อมูลสินค้าจากฐานข้อมูล...
                </TableCell>
              </TableRow>
            ) : products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="text-center py-12 text-xs text-muted-foreground font-mono">
                  -- ไม่พบข้อมูลสินค้าตรงตามที่ระบุในฐานข้อมูล --
                </TableCell>
              </TableRow>
            ) : (
              products.map((r) => {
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
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40"
                    )}
                  >
                    <TableCell className="text-center font-mono text-[11px] py-1 px-1 text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    {/* คอลัมน์รูปภาพด้านหน้าสุด */}
                    <TableCell className="text-center py-1 px-1">
                      {r.image_url ? (
                        <button
                          type="button"
                          title="คลิก 1 ครั้งเพื่อขยายดูรูปภาพ"
                          onClick={(e) => {
                            e.stopPropagation()
                            setZoomImage({
                              url: r.image_url!,
                              item_no: r.item_no,
                              name: `${r.thai_name_line1 || ""} ${r.thai_name_line2 ? `(${r.thai_name_line2})` : ""}`.trim() || r.eng_name_line1 || r.item_no,
                            })
                          }}
                          className="relative group inline-flex items-center justify-center w-8 h-8 rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:ring-2 hover:ring-indigo-500 transition-all cursor-zoom-in shadow-xs"
                        >
                          <img
                            src={r.image_url}
                            alt={r.item_no}
                            className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                          />
                          <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <Maximize2 className="h-3 w-3 text-white drop-shadow" />
                          </div>
                        </button>
                      ) : (
                        <div className="inline-flex w-8 h-8 rounded-md items-center justify-center bg-slate-100/80 dark:bg-slate-800/60 text-slate-400 border border-slate-200/80 dark:border-slate-800">
                          {tab === "V" ? (
                            <Car className="h-3.5 w-3.5 stroke-[1.5]" />
                          ) : tab === "X" ? (
                            <Building2 className="h-3.5 w-3.5 stroke-[1.5]" />
                          ) : (
                            <Box className="h-3.5 w-3.5 stroke-[1.5]" />
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[9px] px-1.5 py-0 font-bold border-none",
                          r.status === "A"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-500/10 text-slate-600"
                        )}
                      >
                        {r.status === "A" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className={cn("font-mono font-bold text-xs py-1.5", isSelected ? "text-primary-foreground" : "text-indigo-600 dark:text-indigo-400")}>
                      {r.item_no}
                    </TableCell>
                    <TableCell className="text-xs py-1.5 font-medium">
                      {r.thai_name_line1} {r.thai_name_line2 ? `(${r.thai_name_line2})` : ""}
                    </TableCell>
                    <TableCell className={cn("text-xs py-1.5 font-mono", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {r.eng_name_line1 || "—"}
                    </TableCell>
                    <TableCell className="text-xs py-1.5">
                      <span className="font-mono font-semibold">{r.item_class || "—"}</span>
                      {r.brand_code && <span className="text-[10px] text-muted-foreground ml-1">/ {r.brand_name || r.brand_code}</span>}
                    </TableCell>
                    <TableCell className="font-mono text-center uppercase py-1.5">
                      {r.def_whs || "—"}
                    </TableCell>
                    <TableCell className="text-center py-1.5">
                      {r.unit_name_th1 || r.unit_name_en1 || "—"}
                    </TableCell>
                    <TableCell className={cn("font-mono text-right font-semibold py-1.5", isSelected ? "text-primary-foreground" : "text-slate-900 dark:text-slate-100")}>
                      {formatDecimal(r.price1, 2)}
                    </TableCell>
                    <TableCell className={cn("font-mono text-right py-1.5", isSelected ? "text-primary-foreground/90" : "text-slate-600 dark:text-slate-300")}>
                      {formatDecimal(r.std_cost1, 2)}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* ─────────────────────────────────────────────────
          FOOTER — PINNED AT BOTTOM (SSM110 BLUEPRINT)
      ───────────────────────────────────────────────── */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination Row */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/50">
          <span className="text-[10px] text-muted-foreground">
            แสดง {products.length} จาก {total.toLocaleString()} รายการ
            {searchCode && ` (รหัส: "${searchCode}")`}
            {searchName && ` (ชื่อ: "${searchName}")`}
            <span className="ml-2 text-slate-400 hidden sm:inline">(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
          </span>
          {maxPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-5 w-5"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <span className="text-[10px] text-muted-foreground px-1 font-mono">
                {page} / {maxPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-5 w-5"
                onClick={() => setPage(p => Math.min(maxPages, p + 1))}
                disabled={page >= maxPages}
              >
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Action Buttons Row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button
            size="sm"
            className="h-7 text-[11px] font-medium bg-indigo-600 hover:bg-indigo-700 text-white"
            onClick={handleAdd}
          >
            <Plus className="h-3 w-3 mr-1" />
            เพิ่มสินค้า (F1)
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium"
            onClick={() => handleEdit()}
            disabled={!selectedRow}
          >
            <Pencil className="h-3 w-3 mr-1" />
            แก้ไขสินค้า (F5)
          </Button>

          <div className="flex-1" />

          {/* ออก (F3) วางตำแหน่งมุมล่างขวาสุดเสมอตามมาตรฐาน AS/400 (SSM110 Blueprint) */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs font-medium text-slate-700 dark:text-slate-200"
            onClick={() => router.push("/setup1")}
          >
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Form Dialog */}
      <SSM130Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        defaultType={tab}
        onSuccess={loadProducts}
        lookups={lookups}
      />

      {/* ─────────────────────────────────────────────────
          Lightbox Modal ขยายดูรูปภาพขนาดใหญ่
      ───────────────────────────────────────────────── */}
      <Dialog open={!!zoomImage} onOpenChange={(open) => !open && setZoomImage(null)}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="p-4 pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-row items-center justify-between">
            <div className="space-y-1">
              <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <span className="font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                  {zoomImage?.item_no}
                </span>
                <span>{zoomImage?.name}</span>
              </DialogTitle>
            </div>
          </DialogHeader>
          <div className="p-4 flex items-center justify-center bg-slate-950/5 dark:bg-slate-950/50 min-h-[320px]">
            {zoomImage?.url && (
              <img
                src={zoomImage.url}
                alt={zoomImage.name}
                className="max-h-[65vh] w-auto max-w-full rounded-lg object-contain shadow-md border border-slate-200 dark:border-slate-800"
              />
            )}
          </div>
          <div className="p-3 bg-muted/20 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs text-muted-foreground">
            <span>กดปุ่ม Esc หรือคลิกด้านนอกเพื่อปิดรูปภาพ</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setZoomImage(null)}
              className="h-7 text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
