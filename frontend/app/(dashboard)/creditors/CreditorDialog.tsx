"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type SetupVendor, createVendor, updateVendor } from "@/lib/api"
import { cn } from "@/lib/utils"

interface CreditorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: SetupVendor | null
  onSuccess: () => void
}

type FormData = {
  vend_no: string
  vend_name_th: string
  vend_name_en: string
  pre_name: string
  
  addr1: string
  addr2: string
  addr3: string
  zip_code: string

  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  
  vend_type: string
  contact1: string
  contact2: string
  order_type: string
  
  tax_id: string
  tax_type: string
  type_income: string
  pct_tax: number
  
  bank_code: string
  bank_acc_no: string
  beneficiary_chg: string
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  vend_no: "",
  vend_name_th: "",
  vend_name_en: "",
  pre_name: "",
  
  addr1: "",
  addr2: "",
  addr3: "",
  zip_code: "",

  region_code: "1",
  area_code: "",
  sub_area_code: "",
  amphur_code: "",
  
  vend_type: "",
  contact1: "",
  contact2: "",
  order_type: "P",
  
  tax_id: "",
  tax_type: "2",
  type_income: "01",
  pct_tax: 3.0,
  
  bank_code: "",
  bank_acc_no: "",
  beneficiary_chg: "N",
  status: "A",
}

export function CreditorDialog({
  open, onOpenChange, editTarget, onSuccess,
}: CreditorDialogProps) {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM)
  const [activeTab, setActiveTab] = useState<"general" | "addresses" | "financial">("general")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("general")
      if (editTarget) {
        setForm({
          vend_no: editTarget.vend_no,
          vend_name_th: editTarget.vend_name_th || "",
          vend_name_en: editTarget.vend_name_en || "",
          pre_name: editTarget.pre_name || "",
          
          addr1: editTarget.addr1 || "",
          addr2: editTarget.addr2 || "",
          addr3: editTarget.addr3 || "",
          zip_code: editTarget.zip_code || "",

          region_code: editTarget.region_code || "1",
          area_code: editTarget.area_code || "",
          sub_area_code: editTarget.sub_area_code || "",
          amphur_code: editTarget.amphur_code || "",
          
          vend_type: editTarget.vend_type || "",
          contact1: editTarget.contact1 || "",
          contact2: editTarget.contact2 || "",
          order_type: editTarget.order_type || "P",
          
          tax_id: editTarget.tax_id || "",
          tax_type: editTarget.tax_type || "2",
          type_income: editTarget.type_income || "",
          pct_tax: editTarget.pct_tax || 0,
          
          bank_code: editTarget.bank_code || "",
          bank_acc_no: editTarget.bank_acc_no || "",
          beneficiary_chg: editTarget.beneficiary_chg || "N",
          status: (editTarget.status as "A" | "I") || "A",
        })
      } else {
        setForm(DEFAULT_FORM)
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vend_no.trim() || !form.vend_name_th.trim()) {
      setError("กรุณากรอกรหัสเจ้าหนี้และชื่อภาษาไทย")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SetupVendor> = {
        ...form,
        vend_no: form.vend_no.toUpperCase().trim(),
      }

      if (isEdit) {
        const updatePayload = { ...payload }
        delete updatePayload.vend_no

        await updateVendor("", "", editTarget.vend_no, updatePayload)
      } else {
        await createVendor(payload)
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
            {isEdit ? `แก้ไขข้อมูลเจ้าหนี้: ${editTarget?.vend_no}` : "ลงทะเบียนรหัสเจ้าหนี้ใหม่"}
          </DialogTitle>
        </DialogHeader>

        {/* Tab Headers */}
        <div className="flex border-b border-border mb-4 shrink-0 text-xs gap-1">
          {(["general", "addresses", "financial"] as const).map((tab) => {
            const labels = {
              general: "ข้อมูลทั่วไป & คู่ค้า",
              addresses: "ข้อมูลที่อยู่ติดต่อ",
              financial: "บัญชีธนาคาร & ภาษี"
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
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสเจ้าหนี้ *</label>
                  <Input
                    value={form.vend_no}
                    onChange={setStr("vend_no")}
                    disabled={isEdit}
                    placeholder="เช่น VM001 (สูงสุด 5 ตัวอักษรตาม AS/400)"
                    className="font-mono text-xs h-8 uppercase"
                    maxLength={5}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">คำนำหน้าชื่อ (Pre-name)</label>
                  <Input
                    value={form.pre_name}
                    onChange={setStr("pre_name")}
                    placeholder="เช่น บจก., หจก."
                    className="text-xs h-8"
                    maxLength={14}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ชื่อผู้ขายภาษาไทย *</label>
                  <Input value={form.vend_name_th} onChange={setStr("vend_name_th")} placeholder="ชื่อบริษัท/ร้านค้าภาษาไทย" className="text-xs h-8" maxLength={50} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ชื่อผู้ขายภาษาอังกฤษ</label>
                  <Input value={form.vend_name_en} onChange={setStr("vend_name_en")} placeholder="Company Name in English" className="text-xs h-8" maxLength={35} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทเจ้าหนี้ (Type)</label>
                  <Input value={form.vend_type} onChange={setStr("vend_type")} placeholder="เช่น 01" className="font-mono text-xs h-8" maxLength={2} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ภูมิภาค (Region)</label>
                  <select
                    value={form.region_code}
                    onChange={setStr("region_code")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="1">1 - กรุงเทพฯ (Bangkok)</option>
                    <option value="2">2 - ต่างจังหวัด (Upcountry)</option>
                    <option value="3">3 - ต่างประเทศ (Overseas)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสพื้นที่ (Area)</label>
                  <Input value={form.area_code} onChange={setStr("area_code")} placeholder="เช่น 1" className="font-mono text-xs h-8" maxLength={1} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">สั่งซื้อผ่านช่องทาง (Order)</label>
                  <select
                    value={form.order_type}
                    onChange={setStr("order_type")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="P">P - โทรศัพท์ (Phone)</option>
                    <option value="T">T - โทรศัพท์ (Tel)</option>
                    <option value="S">S - พนักงานขาย (Salesman)</option>
                    <option value="E">E - อีเมล (Email)</option>
                    <option value="L">L - อื่นๆ (Other)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสผู้ติดต่อหลัก (Contact 1)</label>
                  <Input value={form.contact1} onChange={setStr("contact1")} placeholder="เช่น CPS1" className="font-mono text-xs h-8" maxLength={4} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสผู้ติดต่อรอง (Contact 2)</label>
                  <Input value={form.contact2} onChange={setStr("contact2")} placeholder="เช่น CP002" className="font-mono text-xs h-8" maxLength={5} />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Addresses */}
          {activeTab === "addresses" && (
            <div className="space-y-4">
              <div className="space-y-3.5 border p-4 rounded-lg bg-card shadow-sm">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="text-xs font-bold text-red-600">ข้อมูลที่อยู่ติดต่อหลัก (Unified Address Record)</h4>
                  <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded">โครงสร้างตาม AS/400</span>
                </div>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">ที่อยู่ บรรทัดที่ 1 *</label>
                    <Input value={form.addr1} onChange={setStr("addr1")} placeholder="เลขที่, หมู่บ้าน, ถนน..." className="text-xs h-8" maxLength={50} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">ที่อยู่ บรรทัดที่ 2</label>
                    <Input value={form.addr2} onChange={setStr("addr2")} placeholder="ตำบล, อำเภอ..." className="text-xs h-8" maxLength={50} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">ที่อยู่ บรรทัดที่ 3</label>
                    <Input value={form.addr3} onChange={setStr("addr3")} placeholder="จังหวัด..." className="text-xs h-8" maxLength={50} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">รหัสไปรษณีย์ *</label>
                    <Input value={form.zip_code} onChange={setStr("zip_code")} placeholder="เช่น 83000" className="font-mono text-xs h-8" maxLength={5} />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-muted-foreground">รหัสจังหวัด/อำเภอ (Amphur Code)</label>
                    <Input value={form.amphur_code} onChange={setStr("amphur_code")} placeholder="รหัส 2 หลัก เช่น 83" className="font-mono text-xs h-8" maxLength={2} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Financial & Tax */}
          {activeTab === "financial" && (
            <div className="space-y-4">
              {/* Tax specs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-border">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">หมายเลขประจำตัวผู้เสียภาษี *</label>
                  <Input value={form.tax_id} onChange={setStr("tax_id")} placeholder="เลขผู้เสียภาษี 13 หลัก" className="font-mono text-xs h-8" maxLength={13} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทภาษีหัก ณ ที่จ่าย (Tax Type)</label>
                  <select
                    value={form.tax_type}
                    onChange={setStr("tax_type")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="1">1 - ภ.ง.ด.3 (บุคคลธรรมดา)</option>
                    <option value="2">2 - ภ.ง.ด.53 (นิติบุคคล)</option>
                  </select>
                </div>
              </div>

              {/* Withholding Tax Income Details */}
              <div className="p-3.5 border rounded-lg bg-card grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทเงินได้หัก ณ ที่จ่าย (Type Income)</label>
                  <Input value={form.type_income} onChange={setStr("type_income")} placeholder="เช่น 01 (ค่าบริการ), 02 (ค่าขนส่ง)" className="font-mono text-xs h-8" maxLength={2} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">อัตราภาษีหัก ณ ที่จ่าย (%)</label>
                  <Input type="number" step="0.1" value={form.pct_tax} onChange={setNum("pct_tax")} className="font-mono text-xs h-8 text-right" />
                </div>
              </div>

              {/* Banking Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสธนาคาร (Bank Code)</label>
                  <Input value={form.bank_code} onChange={setStr("bank_code")} placeholder="เช่น 002 (BBL), 004 (KBANK)" className="font-mono text-xs h-8 uppercase" maxLength={3} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">เลขที่บัญชีธนาคาร</label>
                  <Input value={form.bank_acc_no} onChange={setStr("bank_acc_no")} placeholder="สูงสุด 15 หลัก" className="font-mono text-xs h-8" maxLength={15} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ค่าธรรมเนียมผู้รับผลประโยชน์</label>
                  <div className="flex gap-1 h-8">
                    {(["Y", "N"] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, beneficiary_chg: b }))}
                        className={cn(
                          "flex-1 rounded border text-[10px] font-medium transition-colors",
                          form.beneficiary_chg === b
                            ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                            : "bg-muted text-muted-foreground border-border hover:bg-accent"
                        )}
                      >
                        {b === "Y" ? "Y - มีค่าธรรมเนียม" : "N - ไม่มี"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Status Section */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-lg border">
                <div className="space-y-1 max-w-xs">
                  <label className="text-[10px] font-semibold text-muted-foreground">สถานะข้อมูลเจ้าหนี้</label>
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
                        {s === "A" ? "Active (ใช้งาน)" : "Inactive (ระงับ)"}
                      </button>
                    ))}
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
              {isEdit ? "บันทึกการแก้ไข" : "บันทึกทะเบียนเจ้าหนี้"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
