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
  company: string
  branch: string
  vend_no: string
  vend_name_th: string
  vend_name_en: string
  
  addr1_line1: string
  addr1_line2: string
  addr1_line3: string
  zip_code1: string
  tel_no1: string

  addr2_line1: string
  addr2_line2: string
  addr2_line3: string
  zip_code2: string
  tel_no2: string

  addr3_line1: string
  addr3_line2: string
  addr3_line3: string
  zip_code3: string
  tel_no3: string

  region_code: string
  area_code: string
  sub_area_code: string
  divided_sub_area_code: string
  
  vend_type: string
  contact_person1: string
  contact_person2: string
  order_type: string
  
  tax_id: string
  withholding_tax_type: string
  type_income: string
  pct_tax: number
  
  bank_code: string
  bank_acc_no: string
  beneficiary_charge: string
  head_office: "Y" | "N"
  branch_no: string
  acc_code: string
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  company: "99",
  branch: "9900",
  vend_no: "",
  vend_name_th: "",
  vend_name_en: "",
  
  addr1_line1: "",
  addr1_line2: "",
  addr1_line3: "",
  zip_code1: "",
  tel_no1: "",

  addr2_line1: "",
  addr2_line2: "",
  addr2_line3: "",
  zip_code2: "",
  tel_no2: "",

  addr3_line1: "",
  addr3_line2: "",
  addr3_line3: "",
  zip_code3: "",
  tel_no3: "",

  region_code: "1",
  area_code: "",
  sub_area_code: "",
  divided_sub_area_code: "",
  
  vend_type: "",
  contact_person1: "",
  contact_person2: "",
  order_type: "P",
  
  tax_id: "",
  withholding_tax_type: "2",
  type_income: "01",
  pct_tax: 3.0,
  
  bank_code: "",
  bank_acc_no: "",
  beneficiary_charge: "N",
  head_office: "Y",
  branch_no: "00000",
  acc_code: "211100",
  status: "A",
}

export function CreditorDialog({
  open, onOpenChange, editTarget, onSuccess,
}: CreditorDialogProps) {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM)
  const [activeTab, setActiveTab] = useState<"general" | "addresses" | "financial">("general")
  const [addressSubTab, setAddressSubTab] = useState<"addr1" | "addr2" | "addr3">("addr1")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("general")
      setAddressSubTab("addr1")
      if (editTarget) {
        setForm({
          company: editTarget.company,
          branch: editTarget.branch,
          vend_no: editTarget.vend_no,
          vend_name_th: editTarget.vend_name_th || "",
          vend_name_en: editTarget.vend_name_en || "",
          
          addr1_line1: editTarget.addr1_line1 || "",
          addr1_line2: editTarget.addr1_line2 || "",
          addr1_line3: editTarget.addr1_line3 || "",
          zip_code1: editTarget.zip_code1 || "",
          tel_no1: editTarget.tel_no1 || "",

          addr2_line1: editTarget.addr2_line1 || "",
          addr2_line2: editTarget.addr2_line2 || "",
          addr2_line3: editTarget.addr2_line3 || "",
          zip_code2: editTarget.zip_code2 || "",
          tel_no2: editTarget.tel_no2 || "",

          addr3_line1: editTarget.addr3_line1 || "",
          addr3_line2: editTarget.addr3_line2 || "",
          addr3_line3: editTarget.addr3_line3 || "",
          zip_code3: editTarget.zip_code3 || "",
          tel_no3: editTarget.tel_no3 || "",

          region_code: editTarget.region_code || "1",
          area_code: editTarget.area_code || "",
          sub_area_code: editTarget.sub_area_code || "",
          divided_sub_area_code: editTarget.divided_sub_area_code || "",
          
          vend_type: editTarget.vend_type || "",
          contact_person1: editTarget.contact_person1 || "",
          contact_person2: editTarget.contact_person2 || "",
          order_type: editTarget.order_type || "P",
          
          tax_id: editTarget.tax_id || "",
          withholding_tax_type: editTarget.withholding_tax_type || "2",
          type_income: editTarget.type_income || "",
          pct_tax: editTarget.pct_tax,
          
          bank_code: editTarget.bank_code || "",
          bank_acc_no: editTarget.bank_acc_no || "",
          beneficiary_charge: editTarget.beneficiary_charge || "N",
          head_office: (editTarget.head_office as "Y" | "N") || "Y",
          branch_no: editTarget.branch_no || "",
          acc_code: editTarget.acc_code || "",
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
        company: form.company.trim(),
        branch: form.branch.trim(),
        vend_no: form.vend_no.toUpperCase().trim(),
      }

      if (isEdit) {
        const updatePayload = { ...payload }
        delete updatePayload.company
        delete updatePayload.branch
        delete updatePayload.vend_no

        await updateVendor(editTarget.company, editTarget.branch, editTarget.vend_no, updatePayload)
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
              financial: "บัญชี บัญชีธนาคาร & ภาษี"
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
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสสาขา *</label>
                  <select
                    value={form.branch}
                    onChange={setStr("branch")}
                    disabled={isEdit}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-red-600/30"
                  >
                    <option value="9900">9900 - ส่วนกลาง (เกาะแก้ว)</option>
                    <option value="9901">9901 - สาขาเกาะแก้ว</option>
                    <option value="9902">9902 - สาขาภูเก็ต</option>
                    <option value="9903">9903 - สาขาอ่าวลึก</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสเจ้าหนี้ *</label>
                  <Input
                    value={form.vend_no}
                    onChange={setStr("vend_no")}
                    disabled={isEdit}
                    placeholder="เช่น VM-001"
                    className="font-mono text-xs h-8 uppercase"
                    maxLength={10}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ชื่อผู้ขายภาษาไทย *</label>
                  <Input value={form.vend_name_th} onChange={setStr("vend_name_th")} placeholder="ชื่อบริษัท/ร้านค้าภาษาไทย" className="text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ชื่อผู้ขายภาษาอังกฤษ</label>
                  <Input value={form.vend_name_en} onChange={setStr("vend_name_en")} placeholder="Company Name in English" className="text-xs h-8" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทเจ้าหนี้ (Type)</label>
                  <Input value={form.vend_type} onChange={setStr("vend_type")} placeholder="เช่น 001" className="font-mono text-xs h-8" maxLength={3} />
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
                  <Input value={form.area_code} onChange={setStr("area_code")} placeholder="เช่น 01" className="font-mono text-xs h-8" maxLength={2} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">สั่งซื้อผ่านช่องทาง (Order)</label>
                  <select
                    value={form.order_type}
                    onChange={setStr("order_type")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="P">P - โทรศัพท์ (Phone)</option>
                    <option value="S">S - พนักงานขาย (Salesman)</option>
                    <option value="E">E - อีเมล (Email)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ผู้ติดต่อที่ 1</label>
                  <Input value={form.contact_person1} onChange={setStr("contact_person1")} placeholder="ชื่อผู้ติดต่อหลัก" className="text-xs h-8" maxLength={10} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ผู้ติดต่อที่ 2</label>
                  <Input value={form.contact_person2} onChange={setStr("contact_person2")} placeholder="ชื่อผู้ติดต่อสำรอง" className="text-xs h-8" maxLength={10} />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Addresses */}
          {activeTab === "addresses" && (
            <div className="space-y-4">
              {/* Address sub-tabs */}
              <div className="flex bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg text-[10px] font-medium gap-1 max-w-sm">
                {(["addr1", "addr2", "addr3"] as const).map((sub) => {
                  const labels = {
                    addr1: "1. ที่อยู่จดทะเบียน/ภาษี",
                    addr2: "2. ที่อยู่ปัจจุบัน/ส่งของ",
                    addr3: "3. ที่อยู่อื่นๆ"
                  }
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setAddressSubTab(sub)}
                      className={cn(
                        "flex-1 py-1 rounded transition-colors text-center",
                        addressSubTab === sub
                          ? "bg-background text-foreground shadow-sm font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {labels[sub]}
                    </button>
                  )
                })}
              </div>

              {/* Dynamic Address Inputs */}
              {addressSubTab === "addr1" && (
                <div className="space-y-3.5 border p-3 rounded-lg bg-card">
                  <h4 className="text-[10px] font-bold text-red-600">ที่อยู่จดทะเบียนตามทะเบียนภาษี (Tax Address)</h4>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 1</label>
                      <Input value={form.addr1_line1} onChange={setStr("addr1_line1")} placeholder="เลขที่, หมู่บ้าน, ถนน..." className="text-xs h-8" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 2</label>
                      <Input value={form.addr1_line2} onChange={setStr("addr1_line2")} placeholder="ตำบล, อำเภอ..." className="text-xs h-8" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 3</label>
                      <Input value={form.addr1_line3} onChange={setStr("addr1_line3")} placeholder="จังหวัด..." className="text-xs h-8" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">รหัสไปรษณีย์</label>
                      <Input value={form.zip_code1} onChange={setStr("zip_code1")} placeholder="เช่น 10900" className="font-mono text-xs h-8" maxLength={5} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">เบอร์โทรศัพท์ติดต่อ</label>
                      <Input value={form.tel_no1} onChange={setStr("tel_no1")} placeholder="เช่น 02-xxx-xxxx" className="font-mono text-xs h-8" />
                    </div>
                  </div>
                </div>
              )}

              {addressSubTab === "addr2" && (
                <div className="space-y-3.5 border p-3 rounded-lg bg-card">
                  <h4 className="text-[10px] font-bold text-slate-600">ที่อยู่สำนักงาน / จัดส่งสินค้า (Office/Delivery Address)</h4>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 1</label>
                      <Input value={form.addr2_line1} onChange={setStr("addr2_line1")} className="text-xs h-8" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 2</label>
                      <Input value={form.addr2_line2} onChange={setStr("addr2_line2")} className="text-xs h-8" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 3</label>
                      <Input value={form.addr2_line3} onChange={setStr("addr2_line3")} className="text-xs h-8" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">รหัสไปรษณีย์</label>
                      <Input value={form.zip_code2} onChange={setStr("zip_code2")} className="font-mono text-xs h-8" maxLength={5} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">เบอร์โทรศัพท์ติดต่อ</label>
                      <Input value={form.tel_no2} onChange={setStr("tel_no2")} className="font-mono text-xs h-8" />
                    </div>
                  </div>
                </div>
              )}

              {addressSubTab === "addr3" && (
                <div className="space-y-3.5 border p-3 rounded-lg bg-card">
                  <h4 className="text-[10px] font-bold text-slate-600">ที่อยู่อื่นๆ (Other Address)</h4>
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 1</label>
                      <Input value={form.addr3_line1} onChange={setStr("addr3_line1")} className="text-xs h-8" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 2</label>
                      <Input value={form.addr3_line2} onChange={setStr("addr3_line2")} className="text-xs h-8" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">ที่อยู่ บรรทัดที่ 3</label>
                      <Input value={form.addr3_line3} onChange={setStr("addr3_line3")} className="text-xs h-8" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">รหัสไปรษณีย์</label>
                      <Input value={form.zip_code3} onChange={setStr("zip_code3")} className="font-mono text-xs h-8" maxLength={5} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">เบอร์โทรศัพท์ติดต่อ</label>
                      <Input value={form.tel_no3} onChange={setStr("tel_no3")} className="font-mono text-xs h-8" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Financial & Tax */}
          {activeTab === "financial" && (
            <div className="space-y-4">
              {/* Tax invoice specs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">หมายเลขประจำตัวผู้เสียภาษี *</label>
                  <Input value={form.tax_id} onChange={setStr("tax_id")} placeholder="เช่น 0105517006854" className="font-mono text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">สำนักงานใหญ่ / สาขา</label>
                  <div className="flex gap-1 h-8">
                    {(["Y", "N"] as const).map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, head_office: h }))}
                        className={cn(
                          "flex-1 rounded border text-[10px] font-semibold transition-colors",
                          form.head_office === h
                            ? "bg-red-500/10 border-red-500/30 text-red-600"
                            : "bg-muted text-muted-foreground border-border hover:bg-accent"
                        )}
                      >
                        {h === "Y" ? "สำนักงานใหญ่" : "สาขา"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสสาขาภาษี (5 หลัก)</label>
                  <Input
                    value={form.branch_no}
                    onChange={setStr("branch_no")}
                    disabled={form.head_office === "Y"}
                    placeholder="เช่น 00002"
                    className="font-mono text-xs h-8"
                    maxLength={5}
                  />
                </div>
              </div>

              {/* Withholding Tax Specification */}
              <div className="p-3 border rounded-lg bg-card grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทภาษีหัก ณ ที่จ่าย</label>
                  <select
                    value={form.withholding_tax_type}
                    onChange={setStr("withholding_tax_type")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="1">1 - ภ.ง.ด.3 (บุคคลธรรมดา)</option>
                    <option value="2">2 - ภ.ง.ด.53 (นิติบุคคล)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทเงินได้หัก ณ ที่จ่าย</label>
                  <Input value={form.type_income} onChange={setStr("type_income")} placeholder="เช่น 01 (ค่าบริการ)" className="font-mono text-xs h-8" maxLength={2} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">อัตราภาษีหัก ณ ที่จ่าย (%)</label>
                  <Input type="number" step="0.1" value={form.pct_tax} onChange={setNum("pct_tax")} className="font-mono text-xs h-8 text-right" />
                </div>
              </div>

              {/* Banking & Accounting */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสธนาคาร (Bank Code)</label>
                  <Input value={form.bank_code} onChange={setStr("bank_code")} placeholder="เช่น BBL, KBANK" className="font-mono text-xs h-8 uppercase" maxLength={10} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">เลขที่บัญชีธนาคาร</label>
                  <Input value={form.bank_acc_no} onChange={setStr("bank_acc_no")} placeholder="เช่น 123-x-xxxxx-x" className="font-mono text-xs h-8" maxLength={20} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสผังบัญชี (Account Code)</label>
                  <Input value={form.acc_code} onChange={setStr("acc_code")} placeholder="เช่น 211100" className="font-mono text-xs h-8" maxLength={7} />
                </div>
              </div>

              {/* Beneficiary Charge & Status */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ค่าธรรมเนียมผู้รับผลประโยชน์</label>
                  <div className="flex gap-1 h-8">
                    {(["Y", "N"] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, beneficiary_charge: b }))}
                        className={cn(
                          "flex-1 rounded border text-[10px] font-medium transition-colors",
                          form.beneficiary_charge === b
                            ? "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900"
                            : "bg-muted text-muted-foreground border-border hover:bg-accent"
                        )}
                      >
                        {b === "Y" ? "Y - มีค่าธรรมเนียม" : "N - ไม่มี"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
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
