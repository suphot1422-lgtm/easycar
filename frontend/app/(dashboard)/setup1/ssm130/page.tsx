"use client"

import { useState, useEffect, useCallback } from "react"
import { Search, RefreshCw, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Tag, Box, Info, Settings, ShieldAlert, DollarSign } from "lucide-react"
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
// Types (ตรงตาม iszdta.setup_products)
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
// Form Dialog — เพิ่ม/แก้ไข สินค้า/วัตถุดิบ
// ─────────────────────────────────────────────────
interface SSM130DialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  editTarget: ProductRow | null
  onSuccess: () => void
  defaultType: string
}

const EMPTY_FORM: Omit<ProductRow, ""> = {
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

function SSM130Dialog({ open, onOpenChange, editTarget, onSuccess, defaultType }: SSM130DialogProps) {
  const [form, setForm] = useState<ProductRow>({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({ ...editTarget })
      } else {
        setForm({ ...EMPTY_FORM, item_type: defaultType })
      }
    }
  }, [open, editTarget, defaultType])

  const setStr = (field: keyof ProductRow) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(f => ({ ...f, [field]: e.target.value }))
  }

  const setNum = (field: keyof ProductRow) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [field]: Number(e.target.value) || 0 }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.item_no.trim()) return setError("กรุณาระบุรหัสสินค้า (Item No)")
    setSaving(true); setError(null)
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
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto p-6 space-y-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Tag className="h-5 w-5 text-primary" />
            {isEdit ? "แก้ไขรหัสและรายละเอียดสินค้า" : "เพิ่มสินค้าใหม่"} (SSM130 - AS/400)
          </DialogTitle>
        </DialogHeader>

        {error && (
          <div className="p-3 bg-red-50 text-red-600 rounded text-xs border border-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          {/* Section 1: ข้อมูลพื้นฐาน */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <Info className="h-4 w-4" /> ข้อมูลทั่วไป (General Info)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">บริษัท (Company)</label>
                <Input value={form.company} onChange={setStr("company")} disabled={isEdit} required className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">รหัสสินค้า/รหัสรถ (Item No)</label>
                <Input value={form.item_no} onChange={setStr("item_no")} disabled={isEdit} required className="h-8 font-mono uppercase" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ประเภทสินค้า</label>
                <select value={form.item_type} onChange={setStr("item_type")} disabled className="w-full h-8 px-2 rounded border bg-muted">
                  <option value="S">สินค้า/อะไหล่/วัตถุดิบ (S)</option>
                  <option value="V">ยานพาหนะ/รถยนต์ (V)</option>
                </select>
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">สถานะ</label>
                <select value={form.status} onChange={setStr("status")} className="w-full h-8 px-2 rounded border">
                  <option value="A">Active</option>
                  <option value="I">Inactive</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">ชื่อภาษาไทย บรรทัด 1 (Thai Name 1)</label>
                <Input value={form.thai_name_line1} onChange={setStr("thai_name_line1")} required className="h-8" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ชื่อภาษาไทย บรรทัด 2 (Thai Name 2)</label>
                <Input value={form.thai_name_line2} onChange={setStr("thai_name_line2")} className="h-8" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ชื่อภาษาอังกฤษ บรรทัด 1 (English Name 1)</label>
                <Input value={form.eng_name_line1} onChange={setStr("eng_name_line1")} className="h-8" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ชื่อภาษาอังกฤษ บรรทัด 2 (English Name 2)</label>
                <Input value={form.eng_name_line2} onChange={setStr("eng_name_line2")} className="h-8" />
              </div>
            </div>
          </div>

          {/* Section 2: คลังสินค้าและหน่วยนับ */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <Box className="h-4 w-4" /> หน่วยนับและการแปลงหน่วย (Units & Packing)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">หน่วยนับไทย 1</label>
                <Input value={form.unit_name_th1} onChange={setStr("unit_name_th1")} className="h-8" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">หน่วยนับไทย 2</label>
                <Input value={form.unit_name_th2} onChange={setStr("unit_name_th2")} className="h-8" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">หน่วยนับอังกฤษ 1</label>
                <Input value={form.unit_name_en1} onChange={setStr("unit_name_en1")} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">หน่วยนับอังกฤษ 2</label>
                <Input value={form.unit_name_en2} onChange={setStr("unit_name_en2")} className="h-8 font-mono" />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">สัดส่วนแปลงหน่วย 1 เป็น 2 (Conversion Ratio)</label>
                <Input type="number" step="any" value={form.conv_qty1} onChange={setNum("conv_qty1")} className="h-8 font-mono text-right" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">คลังเริ่มต้น (Default Warehouse)</label>
                <Input value={form.def_whs} onChange={setStr("def_whs")} maxLength={3} className="h-8 font-mono uppercase" />
              </div>
              {form.item_type === "V" && (
                <div>
                  <label className="block text-muted-foreground mb-1">รูปแบบตัวถังรถ (Frame Format)</label>
                  <Input value={form.frame_format} onChange={setStr("frame_format")} className="h-8 font-mono" />
                </div>
              )}
            </div>
          </div>

          {/* Section 3: ต้นทุนและราคา */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <DollarSign className="h-4 w-4" /> ต้นทุนและราคา (Costing & Pricing)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">ต้นทุนมาตรฐาน 1 (Std Cost 1)</label>
                <Input type="number" step="any" value={form.std_cost1} onChange={setNum("std_cost1")} className="h-8 font-mono text-right" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ต้นทุนเฉลี่ย 1 (Avg Cost 1)</label>
                <Input type="number" step="any" value={form.avg_cost1} onChange={setNum("avg_cost1")} className="h-8 font-mono text-right" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ราคาขาย 1 (Price 1)</label>
                <Input type="number" step="any" value={form.price1} onChange={setNum("price1")} className="h-8 font-mono text-right" />
              </div>

              <div>
                <label className="block text-muted-foreground mb-1">ต้นทุนมาตรฐาน 2 (Std Cost 2)</label>
                <Input type="number" step="any" value={form.std_cost2} onChange={setNum("std_cost2")} className="h-8 font-mono text-right" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ต้นทุนเฉลี่ย 2 (Avg Cost 2)</label>
                <Input type="number" step="any" value={form.avg_cost2} onChange={setNum("avg_cost2")} className="h-8 font-mono text-right" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ราคาขาย 2 (Price 2)</label>
                <Input type="number" step="any" value={form.price2} onChange={setNum("price2")} className="h-8 font-mono text-right" />
              </div>
            </div>
          </div>

          {/* Section 4: การจัดกลุ่มและการคำนวณ */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <Settings className="h-4 w-4" /> ตัวเลือกและการจัดกลุ่ม (Classifications & Settings)
            </h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">หมวดสินค้า (Item Class)</label>
                <Input value={form.item_class} onChange={setStr("item_class")} maxLength={2} className="h-8 font-mono uppercase" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">หมวดย่อย (Sub Item Class)</label>
                <Input value={form.sub_item_class} onChange={setStr("sub_item_class")} maxLength={2} className="h-8 font-mono uppercase" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">รหัสกลุ่มรุ่น/ซีรีส์ (Series)</label>
                <Input value={form.item_series} onChange={setStr("item_series")} maxLength={3} className="h-8 font-mono uppercase" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">รหัสส่วนลด (Discount Code)</label>
                <Input value={form.discount_code} onChange={setStr("discount_code")} maxLength={3} className="h-8 font-mono uppercase" />
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1">คิดสต็อกคงคลัง</label>
                <select value={form.update_stock} onChange={setStr("update_stock")} className="w-full h-8 px-2 rounded border">
                  <option value="Y">ใช่ (Update Stock)</option>
                  <option value="N">ไม่ใช่ (No Stock)</option>
                </select>
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">ควบคุมล็อตสินค้า</label>
                <select value={form.lot_process} onChange={setStr("lot_process")} className="w-full h-8 px-2 rounded border">
                  <option value="Y">คุมล็อต (Lot Process)</option>
                  <option value="N">ไม่คุม (No Lot)</option>
                </select>
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">คิดค่าเสื่อมราคา</label>
                <select value={form.cal_depreciation} onChange={setStr("cal_depreciation")} className="w-full h-8 px-2 rounded border">
                  <option value="Y">คิดค่าเสื่อม (Deprec.)</option>
                  <option value="N">ไม่คิด (No Deprec.)</option>
                </select>
              </div>
              <div>
                <label className="block text-muted-foreground mb-1">อายุการใช้งาน (ปี)</label>
                <Input type="number" value={form.depreciation_years} onChange={setNum("depreciation_years")} className="h-8 font-mono text-right" />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4 border-t flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              ยกเลิก (F12)
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? "กำลังบันทึก..." : "ยืนยันการบันทึก"}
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

  const handleEdit = () => {
    if (!selectedRow) return
    setEditTarget(selectedRow)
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

  // คีย์ลัดแบบ AS/400 (F1=เพิ่ม, F5=แก้ไข, F12/Esc=ยกเลิก)
  useEffect(() => {
    const handleKeys = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedRow) handleEdit()
      }
    }
    window.addEventListener("keydown", handleKeys)
    return () => window.removeEventListener("keydown", handleKeys)
  }, [selectedRow])

  const maxPages = Math.ceil(total / PAGE_SIZE) || 1

  return (
    <div className="flex flex-col h-full bg-background text-foreground text-xs space-y-4 overflow-hidden">
      {/* Header Panel */}
      <div className="flex items-center justify-between border-b pb-2 bg-white/60 backdrop-blur-md sticky top-0 z-10">
        <div>
          <h1 className="text-sm font-bold flex items-center gap-1.5 text-slate-800">
            <Tag className="h-4 w-4 text-primary" />
            SSM130 — กำหนดรหัสและรายละเอียดสินค้า/วัตถุดิบ
          </h1>
          <p className="text-[10px] text-muted-foreground">
            จัดการและปรับปรุงฐานข้อมูล Product Master consolidated (BIKPM1 + BIKACC) ใน schema iszdta
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => loadProducts()} disabled={loading} className="h-7 text-xs">
            <RefreshCw className={cn("h-3 w-3 mr-1", loading && "animate-spin")} />
            โหลดข้อมูลใหม่
          </Button>
          <Button size="sm" onClick={handleAdd} className="h-7 text-xs">
            <Plus className="h-3 w-3 mr-1" />
            เพิ่มข้อมูล (F1)
          </Button>
        </div>
      </div>

      {/* Tabs Menu - white background cleaner style */}
      <div className="flex border-b border-muted">
        <button
          onClick={() => handleTabChange("S")}
          className={cn(
            "px-4 py-2 font-medium border-b-2 text-xs transition-colors",
            tab === "S"
              ? "border-primary text-primary font-bold bg-slate-50/50"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          สินค้า & อะไหล่สำรอง (Spare Parts)
        </button>
        <button
          onClick={() => handleTabChange("V")}
          className={cn(
            "px-4 py-2 font-medium border-b-2 text-xs transition-colors",
            tab === "V"
              ? "border-primary text-primary font-bold bg-slate-50/50"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          รถยนต์ / ยานพาหนะ (Vehicles)
        </button>
      </div>

      {/* Search & Actions Bar */}
      <div className="flex flex-col sm:flex-row gap-2 justify-between items-center bg-white/50 p-2 border rounded-lg">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            type="search"
            placeholder="ค้นหารหัส / ชื่อสินค้าภาษาไทย / ภาษาอังกฤษ..."
            value={search}
            onChange={handleSearchChange}
            className="pl-8 h-8 text-xs font-mono"
          />
        </div>

        {/* Action Panel */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={!selectedRow}
            onClick={handleEdit}
            className="h-7 text-xs border-muted-foreground/30"
          >
            <Pencil className="h-3 w-3 mr-1" />
            แก้ไข (F5)
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!selectedRow}
            onClick={() => setDeleteOpen(true)}
            className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
          >
            <Trash2 className="h-3 w-3 mr-1" />
            ลบรายการ
          </Button>
        </div>
      </div>

      {/* Main Table Screen Layout */}
      <div className="flex-1 border rounded-lg overflow-hidden bg-white/70 shadow-sm flex flex-col min-h-[300px]">
        <div className="flex-1 overflow-y-auto">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100/90 backdrop-blur-sm z-10">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16">สถานะ</TableHead>
                <TableHead className="w-40">รหัสสินค้า</TableHead>
                <TableHead className="w-64">ชื่อสินค้าไทย</TableHead>
                <TableHead className="w-64">ชื่อสินค้าอังกฤษ</TableHead>
                <TableHead className="w-20">คลัง</TableHead>
                <TableHead className="w-24">หน่วยนับ</TableHead>
                {tab === "S" ? (
                  <>
                    <TableHead className="text-right">ต้นทุนเฉลี่ย</TableHead>
                    <TableHead className="text-right">ราคาขาย</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead className="w-48">รูปแบบตัวถังรถ (Frame Format)</TableHead>
                    <TableHead className="text-right">ราคาขาย</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
                    กำลังเรียกข้อมูลสินค้าจากฐานข้อมูล...
                  </TableCell>
                </TableRow>
              ) : products.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-10 text-muted-foreground font-mono">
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
                      className={cn(
                        "cursor-pointer transition-colors border-b",
                        isSelected ? "bg-primary/10 hover:bg-primary/15 font-semibold" : "hover:bg-slate-50/50"
                      )}
                    >
                      <TableCell>
                        <Badge variant={r.status === "A" ? "active" : "inactive"} className="px-1.5 py-0.5">
                          {r.status === "A" ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-primary font-bold">{r.item_no}</TableCell>
                      <TableCell className="truncate max-w-[200px]" title={r.thai_name_line1}>
                        {r.thai_name_line1 || "—"}
                      </TableCell>
                      <TableCell className="truncate max-w-[200px] text-muted-foreground font-mono" title={r.eng_name_line1}>
                        {r.eng_name_line1 || "—"}
                      </TableCell>
                      <TableCell className="font-mono uppercase">{r.def_whs || "—"}</TableCell>
                      <TableCell>{r.unit_name_th1 || r.unit_name_en1 || "—"}</TableCell>
                      {tab === "S" ? (
                        <>
                          <TableCell className="font-mono text-right">
                            {r.avg_cost1.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="font-mono text-right font-semibold text-slate-800">
                            {r.price1.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell className="font-mono text-slate-700">{r.frame_format || "—"}</TableCell>
                          <TableCell className="font-mono text-right font-semibold text-primary">
                            {r.price1.toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer */}
        <div className="p-3 bg-slate-50/60 border-t flex items-center justify-between z-10">
          <p className="text-[10px] text-muted-foreground">
            ทั้งหมด <b>{total.toLocaleString()}</b> รายการ | หน้า {page} จาก {maxPages}
          </p>
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage(p => p - 1)}
              className="h-7 w-7 p-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= maxPages || loading}
              onClick={() => setPage(p => p + 1)}
              className="h-7 w-7 p-0"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Edit Form Dialog component */}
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
            <p className="text-slate-600">คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลสินค้านี้ออกจากระบบ?</p>
            {selectedRow && (
              <div className="bg-slate-50 p-2.5 rounded border font-mono">
                <p><b>รหัสสินค้า:</b> <span className="text-rose-600">{selectedRow.item_no}</span></p>
                <p><b>ชื่อสินค้า:</b> {selectedRow.thai_name_line1}</p>
                <p><b>ประเภท:</b> {selectedRow.item_type === "V" ? "ยานพาหนะ" : "สินค้า/อะไหล่"}</p>
              </div>
            )}
            <p className="text-red-500 font-semibold mt-2">⚠️ การกระทำนี้ไม่สามารถย้อนคืนได้ ข้อมูลใน PostgreSQL schema iszdta จะถูกลบออกถาวร</p>
          </div>
          <DialogFooter className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>ยกเลิก</Button>
            <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting}>
              {deleting ? "กำลังลบ..." : "ยืนยันการลบข้อมูล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
