"use client"

import { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { type SetupCustomer, createCustomer, updateCustomer } from "@/lib/api"
import { cn } from "@/lib/utils"

interface DebtorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: SetupCustomer | null
  onSuccess: () => void
}

type FormData = {
  company: string
  branch: string
  cust_no: string
  cust_name_th: string
  cust_name_en: string
  
  addr1_th_line1: string
  addr1_th_line2: string
  addr1_en_line1: string
  addr1_en_line2: string
  zip_code1: string
  tel_no1: string

  addr2_th_line1: string
  addr2_th_line2: string
  addr2_en_line1: string
  addr2_en_line2: string
  zip_code2: string
  tel_no2: string

  addr3_th_line1: string
  addr3_th_line2: string
  addr3_th_line3: string // We can support line 3 if needed, but in our schema we did line 1/2 to match Set_Cust.Master layout
  addr3_en_line1: string
  addr3_en_line2: string
  zip_code3: string
  tel_no3: string

  product_ship_to: string
  document_ship_to: string

  region_code: string
  area_code: string
  sub_area_code: string
  divided_sub_area_code: string
  
  cust_type: string
  salesman_code: string
  contact_person: string
  currency_type: string
  ship_to_cust: string
  ship_by: string
  
  tax_id: string
  head_office: "Y" | "N"
  branch_no: string
  acc_code: string
  status: "A" | "I"
}

const DEFAULT_FORM: FormData = {
  company: "99",
  branch: "9901",
  cust_no: "",
  cust_name_th: "",
  cust_name_en: "",
  
  addr1_th_line1: "",
  addr1_th_line2: "",
  addr1_en_line1: "",
  addr1_en_line2: "",
  zip_code1: "",
  tel_no1: "",

  addr2_th_line1: "",
  addr2_th_line2: "",
  addr2_en_line1: "",
  addr2_en_line2: "",
  zip_code2: "",
  tel_no2: "",

  addr3_th_line1: "",
  addr3_th_line2: "",
  addr3_th_line3: "",
  addr3_en_line1: "",
  addr3_en_line2: "",
  zip_code3: "",
  tel_no3: "",

  product_ship_to: "1",
  document_ship_to: "1",

  region_code: "1",
  area_code: "",
  sub_area_code: "",
  divided_sub_area_code: "",
  
  cust_type: "",
  salesman_code: "",
  contact_person: "",
  currency_type: "THB",
  ship_to_cust: "",
  ship_by: "L",
  
  tax_id: "",
  head_office: "Y",
  branch_no: "00000",
  acc_code: "113100",
  status: "A",
}

export function DebtorDialog({
  open, onOpenChange, editTarget, onSuccess,
}: DebtorDialogProps) {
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
          cust_no: editTarget.cust_no,
          cust_name_th: editTarget.cust_name_th || "",
          cust_name_en: editTarget.cust_name_en || "",
          
          addr1_th_line1: editTarget.addr1_th_line1 || "",
          addr1_th_line2: editTarget.addr1_th_line2 || "",
          addr1_en_line1: editTarget.addr1_en_line1 || "",
          addr1_en_line2: editTarget.addr1_en_line2 || "",
          zip_code1: editTarget.zip_code1 || "",
          tel_no1: editTarget.tel_no1 || "",

          addr2_th_line1: editTarget.addr2_th_line1 || "",
          addr2_th_line2: editTarget.addr2_th_line2 || "",
          addr2_en_line1: editTarget.addr2_en_line1 || "",
          addr2_en_line2: editTarget.addr2_en_line2 || "",
          zip_code2: editTarget.zip_code2 || "",
          tel_no2: editTarget.tel_no2 || "",

          addr3_th_line1: editTarget.addr3_th_line1 || "",
          addr3_th_line2: editTarget.addr3_th_line2 || "",
          addr3_th_line3: "",
          addr3_en_line1: editTarget.addr3_en_line1 || "",
          addr3_en_line2: editTarget.addr3_en_line2 || "",
          zip_code3: editTarget.zip_code3 || "",
          tel_no3: editTarget.tel_no3 || "",

          product_ship_to: editTarget.product_ship_to || "1",
          document_ship_to: editTarget.document_ship_to || "1",

          region_code: editTarget.region_code || "1",
          area_code: editTarget.area_code || "",
          sub_area_code: editTarget.sub_area_code || "",
          divided_sub_area_code: editTarget.divided_sub_area_code || "",
          
          cust_type: editTarget.cust_type || "",
          salesman_code: editTarget.salesman_code || "",
          contact_person: editTarget.contact_person || "",
          currency_type: editTarget.currency_type || "THB",
          ship_to_cust: editTarget.ship_to_cust || "",
          ship_by: editTarget.ship_by || "L",
          
          tax_id: editTarget.tax_id || "",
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
    if (!form.cust_no.trim() || !form.cust_name_th.trim()) {
      setError("กรุณากรอกรหัสลูกค้าและชื่อภาษาไทย")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload: Partial<SetupCustomer> = {
        ...form,
        company: form.company.trim(),
        branch: form.branch.trim(),
        cust_no: form.cust_no.toUpperCase().trim(),
      }

      if (isEdit) {
        const updatePayload = { ...payload }
        delete updatePayload.company
        delete updatePayload.branch
        delete updatePayload.cust_no

        await updateCustomer(editTarget.company, editTarget.branch, editTarget.cust_no, updatePayload)
      } else {
        await createCustomer(payload)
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto flex flex-col p-6">
        <DialogHeader className="shrink-0 pb-2">
          <DialogTitle className="text-sm font-bold text-foreground">
            {isEdit ? `แก้ไขข้อมูลลูกหนี้: ${editTarget?.cust_no}` : "ลงทะเบียนรหัสลูกหนี้ใหม่"}
          </DialogTitle>
        </DialogHeader>

        {/* Tab Headers */}
        <div className="flex border-b border-border mb-4 shrink-0 text-xs gap-1">
          {(["general", "addresses", "financial"] as const).map((tab) => {
            const labels = {
              general: "ข้อมูลทั่วไป & คลาส",
              addresses: "ข้อมูลที่อยู่ (Addresses)",
              financial: "การจัดส่ง & ภาษีอ้างอิง"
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
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสลูกค้า *</label>
                  <Input
                    value={form.cust_no}
                    onChange={setStr("cust_no")}
                    disabled={isEdit}
                    placeholder="เช่น CM-001"
                    className="font-mono text-xs h-8 uppercase"
                    maxLength={10}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้าภาษาไทย *</label>
                  <Input value={form.cust_name_th} onChange={setStr("cust_name_th")} placeholder="ชื่อบริษัท/ชื่อบุคคล ภาษาไทย" className="text-xs h-8" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้าภาษาอังกฤษ</label>
                  <Input value={form.cust_name_en} onChange={setStr("cust_name_en")} placeholder="Customer Name in English" className="text-xs h-8" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ประเภทลูกค้า (Type)</label>
                  <Input value={form.cust_type} onChange={setStr("cust_type")} placeholder="เช่น 101" className="font-mono text-xs h-8" maxLength={3} />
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
                  <label className="text-[10px] font-semibold text-muted-foreground">พนักงานดูแล (Salesman)</label>
                  <Input value={form.salesman_code} onChange={setStr("salesman_code")} placeholder="เช่น SL-001" className="font-mono text-xs h-8 uppercase" maxLength={10} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">สกุลเงิน (Currency)</label>
                  <Input value={form.currency_type} onChange={setStr("currency_type")} placeholder="THB" className="font-mono text-xs h-8 uppercase" maxLength={3} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ผู้ติดต่อประสานงาน</label>
                  <Input value={form.contact_person} onChange={setStr("contact_person")} placeholder="ชื่อผู้ติดต่อประสานงานหลัก" className="text-xs h-8" maxLength={10} />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสพื้นที่ (Area)</label>
                  <Input value={form.area_code} onChange={setStr("area_code")} placeholder="เช่น 01" className="font-mono text-xs h-8" maxLength={2} />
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
                    addr2: "2. ที่อยู่ส่งของ/สำนักงาน",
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
                <div className="space-y-3 border p-3 rounded-lg bg-card">
                  <h4 className="text-[10px] font-bold text-red-600">ที่อยู่จดทะเบียนตามทะเบียนภาษี (Tax Invoice Address)</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <span className="text-[9px] font-semibold text-slate-500">ที่อยู่ภาษาไทย</span>
                      <Input value={form.addr1_th_line1} onChange={setStr("addr1_th_line1")} placeholder="บรรทัดที่ 1 (เลขที่, หมู่, ถนน...)" className="text-xs h-8" />
                      <Input value={form.addr1_th_line2} onChange={setStr("addr1_th_line2")} placeholder="บรรทัดที่ 2 (ตำบล, อำเภอ, จังหวัด...)" className="text-xs h-8" />
                    </div>
                    <div className="space-y-2">
                      <span className="text-[9px] font-semibold text-slate-500">ที่อยู่ภาษาอังกฤษ (English Address)</span>
                      <Input value={form.addr1_en_line1} onChange={setStr("addr1_en_line1")} placeholder="Line 1" className="text-xs h-8" />
                      <Input value={form.addr1_en_line2} onChange={setStr("addr1_en_line2")} placeholder="Line 2" className="text-xs h-8" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">รหัสไปรษณีย์</label>
                      <Input value={form.zip_code1} onChange={setStr("zip_code1")} placeholder="เช่น 83000" className="font-mono text-xs h-8" maxLength={5} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[9px] text-muted-foreground">เบอร์โทรศัพท์ติดต่อ</label>
                      <Input value={form.tel_no1} onChange={setStr("tel_no1")} placeholder="เช่น 076-xxx-xxx" className="font-mono text-xs h-8" />
                    </div>
                  </div>
                </div>
              )}

              {addressSubTab === "addr2" && (
                <div className="space-y-3 border p-3 rounded-lg bg-card">
                  <h4 className="text-[10px] font-bold text-slate-600">ที่อยู่จัดส่งสินค้า / สำนักงาน (Delivery/Office Address)</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <span className="text-[9px] font-semibold text-slate-500">ที่อยู่ภาษาไทย</span>
                      <Input value={form.addr2_th_line1} onChange={setStr("addr2_th_line1")} className="text-xs h-8" />
                      <Input value={form.addr2_th_line2} onChange={setStr("addr2_th_line2")} className="text-xs h-8" />
                    </div>
                    <div className="space-y-2">
                      <span className="text-[9px] font-semibold text-slate-500">ที่อยู่ภาษาอังกฤษ (English Address)</span>
                      <Input value={form.addr2_en_line1} onChange={setStr("addr2_en_line1")} className="text-xs h-8" />
                      <Input value={form.addr2_en_line2} onChange={setStr("addr2_en_line2")} className="text-xs h-8" />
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
                <div className="space-y-3 border p-3 rounded-lg bg-card">
                  <h4 className="text-[10px] font-bold text-slate-600">ที่อยู่อื่นๆ (Other Address)</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <span className="text-[9px] font-semibold text-slate-500">ที่อยู่ภาษาไทย</span>
                      <Input value={form.addr3_th_line1} onChange={setStr("addr3_th_line1")} className="text-xs h-8" />
                      <Input value={form.addr3_th_line2} onChange={setStr("addr3_th_line2")} className="text-xs h-8" />
                    </div>
                    <div className="space-y-2">
                      <span className="text-[9px] font-semibold text-slate-500">ที่อยู่ภาษาอังกฤษ (English Address)</span>
                      <Input value={form.addr3_en_line1} onChange={setStr("addr3_en_line1")} className="text-xs h-8" />
                      <Input value={form.addr3_en_line2} onChange={setStr("addr3_en_line2")} className="text-xs h-8" />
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

          {/* TAB 3: Shipping & Tax */}
          {activeTab === "financial" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-lg border">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">หมายเลขประจำตัวผู้เสียภาษี *</label>
                  <Input value={form.tax_id} onChange={setStr("tax_id")} placeholder="เลขบัตร ปชช / ทะเบียนภาษี" className="font-mono text-xs h-8" />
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
                            ? "bg-red-600 text-white"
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
                    placeholder="เช่น 00001"
                    className="font-mono text-xs h-8"
                    maxLength={5}
                  />
                </div>
              </div>

              {/* Shipping settings */}
              <div className="p-3 border rounded-lg bg-card grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">จัดส่งสินค้าสำเร็จรูปไปยัง (Ship To)</label>
                  <select
                    value={form.product_ship_to}
                    onChange={setStr("product_ship_to")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="1">1 - ตามที่อยู่ทะเบียนภาษี</option>
                    <option value="2">2 - ตามที่อยู่สำนักงาน/ส่งของ</option>
                    <option value="3">3 - ตามที่อยู่อื่นๆ</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">จัดส่งเอกสารและบิลไปยัง (Bill To)</label>
                  <select
                    value={form.document_ship_to}
                    onChange={setStr("document_ship_to")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="1">1 - ตามที่อยู่ทะเบียนภาษี</option>
                    <option value="2">2 - ตามที่อยู่สำนักงาน/ส่งของ</option>
                    <option value="3">3 - ตามที่อยู่อื่นๆ</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">ขนส่งผ่านช่องทาง (Ship By)</label>
                  <select
                    value={form.ship_by}
                    onChange={setStr("ship_by")}
                    className="h-8 w-full rounded-md border border-input bg-card px-2.5 py-1 text-xs focus-visible:outline-none"
                  >
                    <option value="L">L - ทางบก (Land)</option>
                    <option value="S">S - ทางทะเล (Sea)</option>
                    <option value="A">A - ทางอากาศ (Air)</option>
                  </select>
                </div>
              </div>

              {/* Account mapping & status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-muted-foreground">รหัสผังบัญชีควบคุม (AR Account)</label>
                  <Input value={form.acc_code} onChange={setStr("acc_code")} placeholder="เช่น 113100" className="font-mono text-xs h-8" maxLength={7} />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[10px] font-semibold text-muted-foreground">สถานะบันทึกลูกหนี้</label>
                  <div className="flex gap-1 h-8">
                    {(["A", "I"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, status: s }))}
                        className={cn(
                          "flex-1 rounded border text-[10px] font-semibold transition-colors",
                          form.status === s
                            ? s === "A"
                              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-600"
                              : "bg-rose-500/10 border-rose-500/30 text-rose-600"
                            : "bg-muted text-muted-foreground border-border hover:bg-accent"
                        )}
                      >
                        {s === "A" ? "Active (ใช้งานได้)" : "Inactive (ระงับชั่วคราว)"}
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
              {isEdit ? "บันทึกการแก้ไข" : "บันทึกทะเบียนลูกหนี้"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
