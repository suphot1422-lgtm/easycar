"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type SetupProduct, createProduct, updateProduct } from "@/lib/api"
import { cn } from "@/lib/utils"

interface ProductDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: SetupProduct | null
  onSuccess: () => void
}

type FormData = {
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
  cal_depreciation: "Y" | "N"
  depreciation_years: number
  item_class: string
  sub_item_class: string
  item_series: string
  acc_code: string
  lot_process: "Y" | "N"
  lot_calculation_method: "1" | "2" | "3"
  update_stock: "Y" | "N"
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  company: "99",
  item_no: "",
  thai_name_line1: "",
  thai_name_line2: "",
  eng_name_line1: "",
  eng_name_line2: "",
  unit_name_th1: "คัน",
  unit_name_th2: "",
  unit_name_th3: "",
  unit_name_en1: "Unit",
  unit_name_en2: "",
  unit_name_en3: "",
  conv_qty1: 1,
  conv_qty2: 1,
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
  item_class: "1",
  sub_item_class: "",
  item_series: "",
  acc_code: "",
  lot_process: "N",
  lot_calculation_method: "1",
  update_stock: "Y",
  status: "A",
}

export function ProductDialog({
  open, onOpenChange, editTarget, onSuccess,
}: ProductDialogProps) {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM)
  const [activeTab, setActiveTab] = useState<"general" | "units" | "financial" | "system">("general")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("general")
      if (editTarget) {
        setForm({
          company: editTarget.company,
          item_no: editTarget.item_no,
          thai_name_line1: editTarget.thai_name_line1 || "",
          thai_name_line2: editTarget.thai_name_line2 || "",
          eng_name_line1: editTarget.eng_name_line1 || "",
          eng_name_line2: editTarget.eng_name_line2 || "",
          unit_name_th1: editTarget.unit_name_th1 || "",
          unit_name_th2: editTarget.unit_name_th2 || "",
          unit_name_th3: editTarget.unit_name_th3 || "",
          unit_name_en1: editTarget.unit_name_en1 || "",
          unit_name_en2: editTarget.unit_name_en2 || "",
          unit_name_en3: editTarget.unit_name_en3 || "",
          conv_qty1: editTarget.conv_qty1,
          conv_qty2: editTarget.conv_qty2,
          std_cost1: editTarget.std_cost1,
          std_cost2: editTarget.std_cost2,
          std_cost3: editTarget.std_cost3,
          avg_cost1: editTarget.avg_cost1,
          avg_cost2: editTarget.avg_cost2,
          avg_cost3: editTarget.avg_cost3,
          price1: editTarget.price1,
          price2: editTarget.price2,
          price3: editTarget.price3,
          crit_stock1: editTarget.crit_stock1,
          crit_stock2: editTarget.crit_stock2,
          crit_stock3: editTarget.crit_stock3,
          def_whs: editTarget.def_whs || "",
          pct_commission: editTarget.pct_commission,
          discount_code: editTarget.discount_code || "",
          bom_level: editTarget.bom_level,
          cal_depreciation: editTarget.cal_depreciation as "Y" | "N",
          depreciation_years: editTarget.depreciation_years,
          item_class: editTarget.item_class || "1",
          sub_item_class: editTarget.sub_item_class || "",
          item_series: editTarget.item_series || "",
          acc_code: editTarget.acc_code || "",
          lot_process: editTarget.lot_process as "Y" | "N",
          lot_calculation_method: editTarget.lot_calculation_method as "1" | "2" | "3",
          update_stock: editTarget.update_stock as "Y" | "N",
          status: editTarget.status as "A" | "I",
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.item_no.trim() || !form.thai_name_line1.trim()) {
      setError("กรุณากรอกรหัสสินค้าและคำอธิบายภาษาไทย (บรรทัดที่ 1)")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SetupProduct> = {
        ...form,
        company: form.company.trim(),
        item_no: form.item_no.toUpperCase().trim(),
      }

      if (isEdit) {
        const updatePayload = { ...payload }
        delete updatePayload.company
        delete updatePayload.item_no

        await updateProduct(editTarget.company, editTarget.item_no, updatePayload)
      } else {
        await createProduct(payload)
      }
      onSuccess()
    } catch (e: any) {
      setError(e.message || "บันทึกข้อมูลไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const setStr = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [field]: e.target.value }))
  }

  const setNum = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value)
    setForm((f) => ({ ...f, [field]: isNaN(val) ? 0 : val }))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto flex flex-col p-6">
        <DialogHeader className="shrink-0 pb-2">
          <DialogTitle className="text-sm font-bold text-foreground">
            {isEdit ? `แก้ไขข้อมูลสินค้า: ${editTarget?.item_no}` : "ลงทะเบียนรหัสสินค้า/อะไหล่ใหม่"}
          </DialogTitle>
        </DialogHeader>

        {/* Tab Headers */}
        <div className="flex border-b border-border mb-4 shrink-0 text-xs gap-1">
          {(["general", "units", "financial", "system"] as const).map((tab) => {
            const labels = {
              general: "ข้อมูลทั่วไป",
              units: "หน่วยนับ & อัตราแปลง",
              financial: "ต้นทุน & ราคาขาย",
              system: "เงื่อนไขระบบ & บัญชี"
            }
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={cn(
                  "px-3 py-2 border-b-2 font-medium transition-colors hover:text-foreground",
                  activeTab === tab
                    ? "border-red-600 text-red-600 font-semibold"
                    : "border-transparent text-muted-foreground"
                )}
              >
                {labels[tab]}
              </button>
            )
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* TAB 1: General Info */}
          {activeTab === "general" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border border-border/50">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสบริษัท *</label>
                  <select
                    value={form.company}
                    onChange={setStr("company")}
                    disabled={isEdit}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
                  >
                    <option value="01">01 - Isuzu Andaman Co.,Ltd.</option>
                    <option value="99">99 - Isuzu Andaman Sales Co., Ltd.</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสสินค้า/อะไหล่ *</label>
                  <Input
                    value={form.item_no}
                    onChange={setStr("item_no")}
                    disabled={isEdit}
                    placeholder="เช่น TY-CAMRY-2.0G"
                    className="font-mono text-xs h-8 uppercase"
                    maxLength={20}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">กลุ่มสินค้า *</label>
                  <select
                    value={form.item_class}
                    onChange={setStr("item_class")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
                  >
                    <option value="1">1 - รถเก่ง</option>
                    <option value="2">2 - รถกระบะ</option>
                    <option value="3">3 - เชิงพาณิชย์/รถใหญ่</option>
                    <option value="0">0 - ของแถม</option>
                    <option value="E">E - อะไหล่/พัสดุ</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คำอธิบายภาษาไทย (บรรทัดที่ 1) *</label>
                  <Input value={form.thai_name_line1} onChange={setStr("thai_name_line1")} placeholder="ชื่อสินค้าภาษาไทย" className="text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คำอธิบายภาษาไทย (บรรทัดที่ 2)</label>
                  <Input value={form.thai_name_line2} onChange={setStr("thai_name_line2")} placeholder="รายละเอียดเพิ่มเติมภาษาไทย" className="text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คำอธิบายภาษาอังกฤษ (บรรทัดที่ 1)</label>
                  <Input value={form.eng_name_line1} onChange={setStr("eng_name_line1")} placeholder="English name" className="text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คำอธิบายภาษาอังกฤษ (บรรทัดที่ 2)</label>
                  <Input value={form.eng_name_line2} onChange={setStr("eng_name_line2")} placeholder="English detailed description" className="text-xs h-8" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คลังสินค้าเริ่มต้น</label>
                  <Input value={form.def_whs} onChange={setStr("def_whs")} placeholder="เช่น A01" className="font-mono text-xs h-8" maxLength={3} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ยี่ห้อ (Brand)</label>
                  <Input value={form.discount_code} onChange={setStr("discount_code")} placeholder="เช่น TOY" className="font-mono text-xs h-8" maxLength={3} />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Units & Conversions */}
          {activeTab === "units" && (
            <div className="space-y-4">
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                ระบบข้อมูลหลักชิ้นส่วนรองรับหน่วยบรรจุ 3 ระดับ (เช่น กล่อง $\rightarrow$ แกลลอน $\rightarrow$ ลิตร) กรุณาระบุชื่อหน่วยนับและตัวคูณสำหรับแปลงขนาด
              </p>
              
              <div className="grid grid-cols-3 gap-3 border p-3 rounded-lg">
                <div className="space-y-2 border-r pr-2">
                  <h4 className="text-[10px] font-bold text-red-600">ระดับที่ 1 (ใหญ่ที่สุด)</h4>
                  <div className="space-y-1">
                    <label className="text-[9px] text-muted-foreground">ชื่อไทย (เช่น กล่อง)</label>
                    <Input value={form.unit_name_th1} onChange={setStr("unit_name_th1")} className="text-xs h-8" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] text-muted-foreground">ชื่ออังกฤษ (เช่น Box)</label>
                    <Input value={form.unit_name_en1} onChange={setStr("unit_name_en1")} className="text-xs h-8" />
                  </div>
                </div>

                <div className="space-y-2 border-r pr-2">
                  <h4 className="text-[10px] font-bold text-slate-600">ระดับที่ 2 (กลาง)</h4>
                  <div className="space-y-1">
                    <label className="text-[9px] text-muted-foreground">ชื่อไทย (เช่น แกลลอน)</label>
                    <Input value={form.unit_name_th2} onChange={setStr("unit_name_th2")} className="text-xs h-8" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] text-muted-foreground">ชื่ออังกฤษ (เช่น Gallon)</label>
                    <Input value={form.unit_name_en2} onChange={setStr("unit_name_en2")} className="text-xs h-8" />
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold text-slate-600">ระดับที่ 3 (เล็กสุด/ฐาน)</h4>
                  <div className="space-y-1">
                    <label className="text-[9px] text-muted-foreground">ชื่อไทย (เช่น ลิตร)</label>
                    <Input value={form.unit_name_th3} onChange={setStr("unit_name_th3")} className="text-xs h-8" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[9px] text-muted-foreground">ชื่ออังกฤษ (เช่น Litre)</label>
                    <Input value={form.unit_name_en3} onChange={setStr("unit_name_en3")} className="text-xs h-8" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-foreground">
                    ตัวคูณแปลงระดับ 1 $\rightarrow$ 2 (เช่น 1 {form.unit_name_th1 || "กล่อง"} บรรจุได้กี่ {form.unit_name_th2 || "หน่วยนับ 2"})
                  </label>
                  <Input type="number" min={1} value={form.conv_qty1} onChange={setNum("conv_qty1")} className="font-mono text-xs h-8 text-right" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-foreground">
                    ตัวคูณแปลงระดับ 2 $\rightarrow$ 3 (เช่น 1 {form.unit_name_th2 || "แกลลอน"} บรรจุได้กี่ {form.unit_name_th3 || "หน่วยนับ 3"})
                  </label>
                  <Input type="number" min={1} value={form.conv_qty2} onChange={setNum("conv_qty2")} className="font-mono text-xs h-8 text-right" />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Costs & Prices */}
          {activeTab === "financial" && (
            <div className="space-y-4">
              <div className="border rounded-lg overflow-hidden">
                <Table className="text-xs">
                  <TableHeader className="bg-muted/50">
                    <TableRow>
                      <TableHead className="font-semibold">ระดับหน่วยนับ</TableHead>
                      <TableHead className="font-semibold text-right">ต้นทุนมาตรฐาน (Standard Cost)</TableHead>
                      <TableHead className="font-semibold text-right">ต้นทุนเฉลี่ย (Average Cost)</TableHead>
                      <TableHead className="font-semibold text-right">ราคาขาย (Selling Price)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="font-semibold">ระดับ 1 ({form.unit_name_th1 || "ยังไม่ระบุ"})</TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.std_cost1} onChange={setNum("std_cost1")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.avg_cost1} onChange={setNum("avg_cost1")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.price1} onChange={setNum("price1")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-semibold text-slate-500">ระดับ 2 ({form.unit_name_th2 || "ยังไม่ระบุ"})</TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.std_cost2} onChange={setNum("std_cost2")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.avg_cost2} onChange={setNum("avg_cost2")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.price2} onChange={setNum("price2")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-semibold text-slate-500">ระดับ 3 ({form.unit_name_th3 || "ยังไม่ระบุ"})</TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.std_cost3} onChange={setNum("std_cost3")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.avg_cost3} onChange={setNum("avg_cost3")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                      <TableCell><Input type="number" step="0.01" value={form.price3} onChange={setNum("price3")} className="font-mono text-right text-xs h-8 w-32 ml-auto" /></TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              {/* Critical Stock Minimum Limits */}
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border">
                <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-2.5">ระดับจุดเตือนสต็อกต่ำสุด (Critical Stock Levels)</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-medium text-slate-700">ระดับที่ 1 ({form.unit_name_th1 || "L1"})</label>
                    <Input type="number" value={form.crit_stock1} onChange={setNum("crit_stock1")} className="font-mono text-right text-xs h-8" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-medium text-slate-700">ระดับที่ 2 ({form.unit_name_th2 || "L2"})</label>
                    <Input type="number" value={form.crit_stock2} onChange={setNum("crit_stock2")} className="font-mono text-right text-xs h-8" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-medium text-slate-700">ระดับที่ 3 ({form.unit_name_th3 || "L3"})</label>
                    <Input type="number" value={form.crit_stock3} onChange={setNum("crit_stock3")} className="font-mono text-right text-xs h-8" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: System Parameters & Accounts */}
          {activeTab === "system" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คอมมิชชันพนักงานขาย (%)</label>
                  <Input type="number" step="0.1" value={form.pct_commission} onChange={setNum("pct_commission")} className="font-mono text-right text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสบัญชีอ้างอิง</label>
                  <Input value={form.acc_code} onChange={setStr("acc_code")} placeholder="เช่น 541000" className="font-mono text-xs h-8" maxLength={7} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสรุ่นโมเดลย่อย (Series)</label>
                  <Input value={form.item_series} onChange={setStr("item_series")} placeholder="เช่น S10" className="font-mono text-xs h-8" maxLength={3} />
                </div>
              </div>

              {/* Toggles (Depreciation, Update Stock, Lot Process, Status) */}
              <div className="p-3 border rounded-lg space-y-3.5">
                <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-1">สถานะและเงื่อนไขการทำงานในคลังสินค้า</h4>
                
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {/* Status Toggle */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-medium text-slate-500">สถานะบันทึก</span>
                    <div className="flex gap-1 h-8">
                      {(["A", "I"] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, status: s }))}
                          className={cn(
                            "flex-1 rounded border text-[10px] font-medium transition-colors",
                            form.status === s
                              ? s === "A"
                                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600"
                                : "bg-rose-500/10 border-rose-500/30 text-rose-600"
                              : "bg-muted text-muted-foreground border-border hover:bg-accent"
                          )}
                        >
                          {s === "A" ? "Active" : "Inactive"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lot Process Toggle */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-medium text-slate-500">จัดการแบบระบุล็อต (Lot)</span>
                    <div className="flex gap-1 h-8">
                      {(["Y", "N"] as const).map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, lot_process: y }))}
                          className={cn(
                            "flex-1 rounded border text-[10px] font-medium transition-colors",
                            form.lot_process === y
                              ? "bg-blue-500/10 border-blue-500/30 text-blue-600"
                              : "bg-muted text-muted-foreground border-border hover:bg-accent"
                          )}
                        >
                          {y === "Y" ? "ใช่ (Yes)" : "ไม่ใช่ (No)"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Stock Update Toggle */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-medium text-slate-500">อัปเดตปริมาณสต็อกคลัง</span>
                    <div className="flex gap-1 h-8">
                      {(["Y", "N"] as const).map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, update_stock: y }))}
                          className={cn(
                            "flex-1 rounded border text-[10px] font-medium transition-colors",
                            form.update_stock === y
                              ? "bg-blue-500/10 border-blue-500/30 text-blue-600"
                              : "bg-muted text-muted-foreground border-border hover:bg-accent"
                          )}
                        >
                          {y === "Y" ? "ใช่ (Yes)" : "ไม่ใช่ (No)"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Depreciation Toggle */}
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-medium text-slate-500">คำนวณค่าเสื่อมราคา</span>
                    <div className="flex gap-1 h-8">
                      {(["Y", "N"] as const).map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => setForm((f) => ({ ...f, cal_depreciation: y }))}
                          className={cn(
                            "flex-1 rounded border text-[10px] font-medium transition-colors",
                            form.cal_depreciation === y
                              ? "bg-blue-500/10 border-blue-500/30 text-blue-600"
                              : "bg-muted text-muted-foreground border-border hover:bg-accent"
                          )}
                        >
                          {y === "Y" ? "ใช่" : "ไม่"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">วิธีการคำนวณราคาประเมินล็อต</label>
                    <select
                      value={form.lot_calculation_method}
                      onChange={setStr("lot_calculation_method")}
                      className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
                    >
                      <option value="1">1 - FIFO (เข้าก่อนออกก่อน)</option>
                      <option value="2">2 - LIFO (เข้าทีหลังออกก่อน)</option>
                      <option value="3">3 - Identify (เจาะจงเฉพาะ)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">จำนวนปีที่เสื่อมสภาพ (ปี)</label>
                    <Input type="number" value={form.depreciation_years} onChange={setNum("depreciation_years")} disabled={form.cal_depreciation === "N"} className="font-mono text-right text-xs h-8" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive shrink-0">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 shrink-0 pt-2 border-t border-border">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving} className="h-8 text-xs">
              ยกเลิก
            </Button>
            <Button type="submit" disabled={saving} className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white gap-1.5">
              {saving && <RefreshCw className="h-3 w-3 animate-spin" />}
              {isEdit ? "บันทึกการแก้ไข" : "บันทึกชิ้นส่วนหลัก"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
