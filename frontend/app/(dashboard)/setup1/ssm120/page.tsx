"use client"

import { useState, useEffect, useCallback, useRef, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import {
  Search, RefreshCw, ChevronLeft, ChevronRight, Plus, Pencil, Trash2,
  Building2, Users, Layers, Landmark, Receipt, FileText
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

// ─────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────
interface CodeItem {
  code: string
  name: string
}

interface IncomeTypeItem {
  code: string
  name: string
  tax_rate: number
}

interface LookupsData {
  departments: CodeItem[]
  banks: CodeItem[]
  income_types: IncomeTypeItem[]
  vendor_types: CodeItem[]
  customer_types: CodeItem[]
  workplaces: CodeItem[]
  regions: CodeItem[]
  areas: CodeItem[]
  sub_areas: CodeItem[]
  amphurs: CodeItem[]
  detailers: CodeItem[]
  currencies: CodeItem[]
  contact_persons: CodeItem[]
}

interface DepartmentAccountRow {
  account_type: string
  department_name: string
  credit_term: number
  credit_limit: number
  status: string
}

interface VendorRow {
  vendor_code: string
  status: string
  thai_name: string
  cheque_name: string
  cheque_addr1: string
  cheque_addr2: string
  cheque_addr3: string
  company_prefix: string
  company_name: string
  tax_addr1: string
  tax_addr2: string
  tax_addr3: string
  vendor_type: string
  vendor_type_name: string
  zip_code: string
  workplace: string
  branch_no: string
  tax_no: string
  bank_code: string
  bank_name: string
  bank_no: string
  beneficiary_charge: string
  income_type: string
  income_type_name: string
  wht_rate: number
  ap_accounts_count: number
}

interface CustomerRow {
  cust_no: string
  status: string
  cust_name_th: string
  cust_name_en: string
  addr1: string
  addr2: string
  addr3: string
  region_code: string
  area_code: string
  sub_area_code: string
  amphur_code: string
  cust_type: string
  cust_type_name: string
  detail_code: string
  salesman_code: string
  contact_person: string
  currency: string
  ship_to: string
  shipped_per: string
  start_date: number
  workplace: string
  branch_no: string
  tax_id: string
  ps_code: string
  tel: string
  income_type: string
  income_type_name: string
  wht_rate: number
  ar_accounts_count: number
}

interface ListResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 18

// ─────────────────────────────────────────────────
// Vendor Modal with 4 Tabs (SCRN02 + SCRN04)
// ─────────────────────────────────────────────────
interface VendorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: VendorRow | null
  lookups: LookupsData
  onSuccess: (savedCode: string) => void
}

function VendorDialog({ open, onOpenChange, editTarget, lookups, onSuccess }: VendorDialogProps) {
  const isEdit = !!editTarget
  const [activeTab, setActiveTab] = useState<"cheque" | "tax_doc" | "banking" | "dept">("cheque")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Main vendor form
  const [form, setForm] = useState({
    vendor_code: "",
    status: "A",
    thai_name: "",
    cheque_name: "",
    cheque_addr1: "",
    cheque_addr2: "",
    cheque_addr3: "",
    company_prefix: "",
    company_name: "",
    tax_addr1: "",
    tax_addr2: "",
    tax_addr3: "",
    vendor_type: "01",
    zip_code: "",
    workplace: "00",
    branch_no: "00000",
    tax_no: "",
    bank_code: "",
    bank_no: "",
    beneficiary_charge: "N",
    income_type: "01",
    wht_rate: 0.0,
  })

  // Department accounts (Tab 4)
  const [deptAccounts, setDeptAccounts] = useState<DepartmentAccountRow[]>([])
  const [loadingDepts, setLoadingDepts] = useState(false)
  const [editingDeptAcc, setEditingDeptAcc] = useState<string | null>(null)
  const [deptForm, setDeptForm] = useState({
    account_type: "9900",
    credit_term: 0,
    credit_limit: 0,
    status: "A",
  })

  const loadDeptAccounts = useCallback(async (vCode: string) => {
    if (!vCode) return
    setLoadingDepts(true)
    try {
      const res = await fetch(`${API}/api/v1/ssm120/vendors/${vCode}/ap-accounts`)
      if (res.ok) {
        const data = await res.json()
        setDeptAccounts(data)
      }
    } catch {
      // silent
    } finally {
      setLoadingDepts(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("cheque")
      setEditingDeptAcc(null)
      setDeptForm({ account_type: "9900", credit_term: 0, credit_limit: 0, status: "A" })

      if (editTarget) {
        const initIncome = editTarget.income_type || ""
        const foundIncome = lookups.income_types.find((p) => p.code === initIncome)
        const initWht = editTarget.wht_rate > 0 ? editTarget.wht_rate : (foundIncome ? foundIncome.tax_rate : 0.0)

        setForm({
          vendor_code: editTarget.vendor_code,
          status: editTarget.status || "A",
          thai_name: editTarget.thai_name || "",
          cheque_name: editTarget.cheque_name || "",
          cheque_addr1: editTarget.cheque_addr1 || "",
          cheque_addr2: editTarget.cheque_addr2 || "",
          cheque_addr3: editTarget.cheque_addr3 || "",
          company_prefix: editTarget.company_prefix || "",
          company_name: editTarget.company_name || "",
          tax_addr1: editTarget.tax_addr1 || "",
          tax_addr2: editTarget.tax_addr2 || "",
          tax_addr3: editTarget.tax_addr3 || "",
          vendor_type: editTarget.vendor_type || "01",
          zip_code: editTarget.zip_code || "",
          workplace: editTarget.workplace || "00",
          branch_no: editTarget.branch_no || "00000",
          tax_no: editTarget.tax_no || "",
          bank_code: editTarget.bank_code || "",
          bank_no: editTarget.bank_no || "",
          beneficiary_charge: editTarget.beneficiary_charge || "N",
          income_type: initIncome,
          wht_rate: initWht,
        })
        loadDeptAccounts(editTarget.vendor_code)
      } else {
        const defaultIncome = lookups.income_types.find((p) => p.code === "01")
        setForm({
          vendor_code: "",
          status: "A",
          thai_name: "",
          cheque_name: "",
          cheque_addr1: "",
          cheque_addr2: "",
          cheque_addr3: "",
          company_prefix: "",
          company_name: "",
          tax_addr1: "",
          tax_addr2: "",
          tax_addr3: "",
          vendor_type: "01",
          zip_code: "",
          workplace: "00",
          branch_no: "00000",
          tax_no: "",
          bank_code: "",
          bank_no: "",
          beneficiary_charge: "N",
          income_type: "01",
          wht_rate: defaultIncome ? defaultIncome.tax_rate : 3.0,
        })
        setDeptAccounts([])
      }
    }
  }, [open, editTarget, lookups, loadDeptAccounts])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vendor_code.trim()) {
      setError("กรุณากรอกรหัสเจ้าหนี้")
      setActiveTab("cheque")
      return
    }
    if (!form.thai_name.trim()) {
      setError("กรุณากรอกชื่อเจ้าหนี้ภาษาไทย")
      setActiveTab("cheque")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm120/vendors/${encodeURIComponent(form.vendor_code.trim())}`
        : `${API}/api/v1/ssm120/vendors`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกข้อมูลไม่สำเร็จ")
      }

      onSuccess(form.vendor_code.trim())
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // Dept account save in Tab 4
  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vendor_code.trim()) return
    try {
      const res = await fetch(`${API}/api/v1/ssm120/vendors/${form.vendor_code.trim()}/ap-accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deptForm),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกแผนกไม่สำเร็จ")
      }
      setEditingDeptAcc(null)
      setDeptForm({ account_type: "9900", credit_term: 0, credit_limit: 0, status: "A" })
      loadDeptAccounts(form.vendor_code.trim())
      onSuccess(form.vendor_code.trim())
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกแผนก")
    }
  }

  const handleDeleteDept = async (accType: string) => {
    if (!form.vendor_code.trim()) return
    if (!confirm(`ต้องการลบข้อมูลแผนก ${accType} หรือไม่?`)) return
    try {
      const res = await fetch(`${API}/api/v1/ssm120/vendors/${form.vendor_code.trim()}/ap-accounts/${accType}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("ลบข้อมูลแผนกไม่สำเร็จ")
      loadDeptAccounts(form.vendor_code.trim())
      onSuccess(form.vendor_code.trim())
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบแผนก")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="p-4 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {isEdit ? `ข้อมูลเจ้าหนี้: ${form.vendor_code} ${form.thai_name}` : "เพิ่มข้อมูลเจ้าหนี้ใหม่"}
                </DialogTitle>
                <p className="text-[11px] text-slate-500">
                  ระบบบริหารจัดการข้อมูลเจ้าหนี้ พิมพ์เช็ค หนังสือรับรอง ภ.ง.ด. ภาษี บัญชีธนาคาร และเครดิตเทอมแผนก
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

          {/* 4 แท็บ ด้านในหน้าต่างแก้ไข */}
          <div className="flex items-center gap-1.5 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("cheque")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "cheque"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Landmark className="h-3.5 w-3.5" />
              1. ข้อมูลผู้ขายและพิมพ์เช็ค
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("tax_doc")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "tax_doc"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              2. ข้อมูลพิมพ์ ภ.ง.ด.
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("banking")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "banking"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Receipt className="h-3.5 w-3.5" />
              3. ข้อมูลภาษี, ธนาคาร และหัก ณ ที่จ่าย
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("dept")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "dept"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              4. เครดิตเทอมแผนก ({deptAccounts.length})
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded text-xs">
              {error}
            </div>
          )}

          {/* แท็บที่ 1: ข้อมูลผู้ขายและชื่อสำหรับพิมพ์เช็ค */}
          {activeTab === "cheque" && (
            <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    รหัสเจ้าหนี้
                  </label>
                  <Input
                    value={form.vendor_code}
                    disabled={isEdit}
                    maxLength={5}
                    onChange={(e) => setForm({ ...form, vendor_code: e.target.value.toUpperCase() })}
                    className={cn(
                      "h-8 text-xs font-mono",
                      isEdit && "font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ชื่อเจ้าหนี้ภาษาไทย
                  </label>
                  <Input
                    value={form.thai_name}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, thai_name: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                  ชื่อเจ้าหนี้ (พิมพ์เช็ค)
                </label>
                <Input
                  value={form.cheque_name}
                  maxLength={35}
                  onChange={(e) => setForm({ ...form, cheque_name: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ (พิมพ์เช็ค) บรรทัดที่ 1
                  </label>
                  <Input
                    value={form.cheque_addr1}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, cheque_addr1: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ (พิมพ์เช็ค) บรรทัดที่ 2
                  </label>
                  <Input
                    value={form.cheque_addr2}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, cheque_addr2: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ (พิมพ์เช็ค) บรรทัดที่ 3
                  </label>
                  <Input
                    value={form.cheque_addr3}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, cheque_addr3: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* แท็บที่ 2: ข้อมูลสำหรับพิมพ์หนังสือรับรองหัก ณ ที่จ่าย ภ.ง.ด. */}
          {activeTab === "tax_doc" && (
            <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    คำนำหน้า
                  </label>
                  <Input
                    value={form.company_prefix}
                    maxLength={14}
                    onChange={(e) => setForm({ ...form, company_prefix: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ชื่อบริษัท (พิมพ์ ภ.ง.ด.)
                  </label>
                  <Input
                    value={form.company_name}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ (พิมพ์ ภ.ง.ด.) บรรทัดที่ 1
                  </label>
                  <Input
                    value={form.tax_addr1}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, tax_addr1: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ (พิมพ์ ภ.ง.ด.) บรรทัดที่ 2
                  </label>
                  <Input
                    value={form.tax_addr2}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, tax_addr2: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ (พิมพ์ ภ.ง.ด.) บรรทัดที่ 3
                  </label>
                  <Input
                    value={form.tax_addr3}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, tax_addr3: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* แท็บที่ 3: ข้อมูลภาษี, บัญชีธนาคาร และหัก ณ ที่จ่าย */}
          {activeTab === "banking" && (
            <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ประเภทผู้จำหน่าย
                  </label>
                  <select
                    value={form.vendor_type}
                    onChange={(e) => setForm({ ...form, vendor_type: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    {lookups.vendor_types.map((vt) => (
                      <option key={vt.code} value={vt.code}>
                        {vt.code} — {vt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    รหัสไปรษณีย์
                  </label>
                  <Input
                    value={form.zip_code}
                    maxLength={5}
                    onChange={(e) => setForm({ ...form, zip_code: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    สถานประกอบการ
                  </label>
                  <select
                    value={form.workplace}
                    onChange={(e) => setForm({ ...form, workplace: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    {lookups.workplaces && lookups.workplaces.length > 0 ? (
                      lookups.workplaces.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="00">00 — สำนักงานใหญ่</option>
                        <option value="01">01 — สาขา</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    สาขาที่
                  </label>
                  <Input
                    value={form.branch_no}
                    maxLength={5}
                    onChange={(e) => setForm({ ...form, branch_no: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    เลขประจำตัวผู้เสียภาษี (Tax No.)
                  </label>
                  <Input
                    value={form.tax_no}
                    maxLength={13}
                    onChange={(e) => setForm({ ...form, tax_no: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ธนาคาร
                  </label>
                  <select
                    value={form.bank_code}
                    onChange={(e) => setForm({ ...form, bank_code: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— เลือกธนาคาร —</option>
                    {lookups.banks.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    เลขที่บัญชีธนาคาร
                  </label>
                  <Input
                    value={form.bank_no}
                    maxLength={15}
                    onChange={(e) => setForm({ ...form, bank_no: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ผู้รับผิดชอบค่าธรรมเนียม
                  </label>
                  <select
                    value={form.beneficiary_charge}
                    onChange={(e) => setForm({ ...form, beneficiary_charge: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="N">N — ไม่รับผิดชอบ</option>
                    <option value="Y">Y — รับผิดชอบ</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ประเภทเงินได้ ภ.ง.ด.
                  </label>
                  <select
                    value={form.income_type}
                    onChange={(e) => {
                      const selectedCode = e.target.value
                      const found = lookups.income_types.find((p) => p.code === selectedCode)
                      setForm((prev) => ({
                        ...prev,
                        income_type: selectedCode,
                        wht_rate: found ? found.tax_rate : 0.0,
                      }))
                    }}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— เลือกประเภทเงินได้ —</option>
                    {lookups.income_types.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    อัตราภาษีหัก ณ ที่จ่าย (%)
                  </label>
                  <Input
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={Number(form.wht_rate || 0).toFixed(2)}
                    className="h-8 text-xs font-mono text-right font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-not-allowed select-none focus-visible:ring-0 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* แท็บที่ 4: เครดิตเทอมแผนก (F1 / SCRN04 จาก BIKYM3) */}
          {activeTab === "dept" && (
            <div className="space-y-4">
              {!isEdit ? (
                <div className="p-8 text-center bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                  กรุณาบันทึกข้อมูลหลักของเจ้าหนี้ก่อน จึงจะสามารถกำหนดเครดิตเทอมแยกตามแผนกได้
                </div>
              ) : (
                <>
                  {/* ตารางแผนกที่มีอยู่ */}
                  <div className="bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col">
                    <div className="px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ตารางแผนกและเครดิตเทอม (BIKYM3)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ผูกแล้ว {deptAccounts.length} แผนก
                      </span>
                    </div>

                    <div className="max-h-[190px] overflow-y-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-sm">
                          <TableRow className="bg-slate-100 dark:bg-slate-800 text-xs">
                            <TableHead className="w-24 font-bold">รหัสแผนก</TableHead>
                            <TableHead className="font-bold">ชื่อแผนก</TableHead>
                            <TableHead className="text-right font-bold">เครดิตเทอม (วัน)</TableHead>
                            <TableHead className="text-right font-bold">วงเงินเครดิต (บาท)</TableHead>
                            <TableHead className="text-center w-24 font-bold">สถานะ</TableHead>
                            <TableHead className="text-center w-24 font-bold">การดำเนินการ</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                        {loadingDepts ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                              กำลังโหลดข้อมูลแผนก...
                            </TableCell>
                          </TableRow>
                        ) : deptAccounts.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                              ยังไม่มีข้อมูลแผนกสำหรับเจ้าหนี้รายนี้ (สามารถเพิ่มแผนกได้ที่ฟอร์มด้านล่าง)
                            </TableCell>
                          </TableRow>
                        ) : (
                          deptAccounts.map((acc) => (
                            <TableRow
                              key={acc.account_type}
                              className={cn("text-xs", editingDeptAcc === acc.account_type && "bg-indigo-50/60 dark:bg-indigo-950/40")}
                            >
                              <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {acc.account_type}
                              </TableCell>
                              <TableCell className="text-slate-700 dark:text-slate-300">
                                {acc.department_name || "—"}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {acc.credit_term} วัน
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {acc.credit_limit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge variant={acc.status === "A" ? "default" : "secondary"} className="text-[10px] px-1.5 py-0">
                                  {acc.status === "A" ? "Active" : "Inactive"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    type="button"
                                    className="h-6 w-6 text-indigo-600"
                                    onClick={() => {
                                      setEditingDeptAcc(acc.account_type)
                                      setDeptForm({
                                        account_type: acc.account_type,
                                        credit_term: acc.credit_term,
                                        credit_limit: acc.credit_limit,
                                        status: acc.status || "A",
                                      })
                                    }}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    type="button"
                                    className="h-6 w-6 text-red-600"
                                    onClick={() => handleDeleteDept(acc.account_type)}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                    </div>
                  </div>

                  {/* ฟอร์มเพิ่ม/แก้ไขแผนก */}
                  <div className="bg-white dark:bg-slate-950 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {editingDeptAcc ? `แก้ไขข้อมูลแผนก: ${editingDeptAcc}` : "เพิ่มแผนกใหม่ให้กับเจ้าหนี้"}
                      </span>
                      {editingDeptAcc && (
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          className="h-6 text-xs text-slate-500"
                          onClick={() => {
                            setEditingDeptAcc(null)
                            setDeptForm({ account_type: "9900", credit_term: 0, credit_limit: 0, status: "A" })
                          }}
                        >
                          ยกเลิกการแก้ไขแผนก
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          รหัสแผนก
                        </label>
                        {editingDeptAcc ? (
                          <Input
                            value={deptForm.account_type}
                            disabled
                            className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          />
                        ) : (
                          <select
                            value={deptForm.account_type}
                            onChange={(e) => setDeptForm({ ...deptForm, account_type: e.target.value })}
                            className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                          >
                            {lookups.departments.map((d) => (
                              <option key={d.code} value={d.code}>
                                {d.code} — {d.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          เครดิตเทอม (วัน)
                        </label>
                        <Input
                          type="number"
                          value={deptForm.credit_term}
                          onChange={(e) => setDeptForm({ ...deptForm, credit_term: parseInt(e.target.value, 10) || 0 })}
                          onFocus={(e) => e.target.select()}
                          className="h-8 text-xs text-right font-mono"
                          min={0}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          วงเงินเครดิต (บาท)
                        </label>
                        <Input
                          type="number"
                          value={deptForm.credit_limit}
                          onChange={(e) => setDeptForm({ ...deptForm, credit_limit: parseFloat(e.target.value) || 0 })}
                          onFocus={(e) => e.target.select()}
                          className="h-8 text-xs text-right font-mono"
                          min={0}
                          step={100}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          สถานะแผนก
                        </label>
                        <div className="flex gap-1 h-8 items-center">
                          <Button
                            type="button"
                            size="sm"
                            variant={deptForm.status === "A" ? "default" : "outline"}
                            className={cn("h-8 flex-1 text-xs", deptForm.status === "A" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                            onClick={() => setDeptForm({ ...deptForm, status: "A" })}
                          >
                            Active
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={deptForm.status === "I" ? "default" : "outline"}
                            className={cn("h-8 flex-1 text-xs", deptForm.status === "I" && "bg-slate-600 hover:bg-slate-700 text-white")}
                            onClick={() => setDeptForm({ ...deptForm, status: "I" })}
                          >
                            Inactive
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveDept}
                        className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        {editingDeptAcc ? "บันทึกการแก้ไขแผนก" : "บันทึกเพิ่มแผนก (Enter)"}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 shrink-0">
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
            ยกเลิก (F12)
          </Button>
          <Button
            size="sm"
            disabled={saving}
            className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            onClick={handleSubmit}
          >
            {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลหลัก (Enter)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// Customer Modal with 3 Tabs (SCRN02 + BIKAM3)
// ─────────────────────────────────────────────────
interface CustomerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: CustomerRow | null
  lookups: LookupsData
  onSuccess: (savedCode: string) => void
}

function CustomerDialog({ open, onOpenChange, editTarget, lookups, onSuccess }: CustomerDialogProps) {
  const isEdit = !!editTarget
  const [activeTab, setActiveTab] = useState<"general" | "tax_info" | "dept">("general")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Customer Code Prefix (1 = บุคคลทั่วไป, 2 = นิติบุคคล) for Add mode
  const [custTypePrefix, setCustTypePrefix] = useState<"1" | "2">("2")
  const [custNumCode, setCustNumCode] = useState("")

  // Start Date string in D/M/Y format
  const [startDateStr, setStartDateStr] = useState("")

  const [form, setForm] = useState({
    cust_no: "",
    status: "A",
    cust_name_th: "",
    cust_name_en: "",
    addr1: "",
    addr2: "",
    addr3: "",
    region_code: "",
    area_code: "",
    sub_area_code: "",
    amphur_code: "",
    cust_type: "11",
    detail_code: "",
    salesman_code: "",
    contact_person: "",
    currency: "BHT",
    ship_to: "",
    shipped_per: "L",
    start_date: 0,
    workplace: "00",
    branch_no: "00000",
    tax_id: "",
    ps_code: "",
    tel: "",
    income_type: "",
    wht_rate: 0.0,
  })

  // Customer Department accounts (BIKAM3)
  const [deptAccounts, setDeptAccounts] = useState<DepartmentAccountRow[]>([])
  const [loadingDepts, setLoadingDepts] = useState(false)
  const [editingDeptAcc, setEditingDeptAcc] = useState<string | null>(null)
  const [deptForm, setDeptForm] = useState({
    account_type: "9900",
    credit_term: 0,
    credit_limit: 0,
    status: "A",
  })

  const loadDeptAccounts = useCallback(async (cCode: string) => {
    if (!cCode) return
    setLoadingDepts(true)
    try {
      const res = await fetch(`${API}/api/v1/ssm120/customers/${encodeURIComponent(cCode)}/ar-accounts`)
      if (res.ok) {
        const data = await res.json()
        setDeptAccounts(data)
      }
    } catch {
      // silent
    } finally {
      setLoadingDepts(false)
    }
  }, [])

  // Helper date conversions (AS/400 D/M/Y format)
  const formatDmy = (val: number): string => {
    if (!val || val === 0) return ""
    const s = String(val).padStart(6, "0")
    return `${s.slice(0, 2)}/${s.slice(2, 4)}/${s.slice(4, 6)}`
  }

  const parseDmy = (str: string): number => {
    const digits = str.replace(/\D/g, "")
    if (!digits) return 0
    return parseInt(digits.slice(0, 6), 10) || 0
  }

  useEffect(() => {
    if (open) {
      setError(null)
      setActiveTab("general")
      setEditingDeptAcc(null)
      setDeptForm({ account_type: "9900", credit_term: 0, credit_limit: 0, status: "A" })

      if (editTarget) {
        const cno = editTarget.cust_no || ""
        const pfx = cno.startsWith("1") ? "1" : "2"
        setCustTypePrefix(pfx)
        setCustNumCode(cno.length > 1 ? cno.slice(1) : "")
        setStartDateStr(formatDmy(editTarget.start_date))

        const initIncome = editTarget.income_type || ""
        const foundIncome = lookups.income_types.find((p) => p.code === initIncome)
        const initWht = editTarget.wht_rate > 0 ? editTarget.wht_rate : (foundIncome ? foundIncome.tax_rate : 0.0)

        setForm({
          cust_no: cno,
          status: editTarget.status || "A",
          cust_name_th: editTarget.cust_name_th || "",
          cust_name_en: editTarget.cust_name_en || "",
          addr1: editTarget.addr1 || "",
          addr2: editTarget.addr2 || "",
          addr3: editTarget.addr3 || "",
          region_code: editTarget.region_code || "",
          area_code: editTarget.area_code || "",
          sub_area_code: editTarget.sub_area_code || "",
          amphur_code: editTarget.amphur_code || "",
          cust_type: editTarget.cust_type || "11",
          detail_code: editTarget.detail_code || "",
          salesman_code: editTarget.salesman_code || "",
          contact_person: editTarget.contact_person || editTarget.salesman_code || "",
          currency: editTarget.currency || "BHT",
          ship_to: editTarget.ship_to || "",
          shipped_per: editTarget.shipped_per || "L",
          start_date: editTarget.start_date || 0,
          workplace: editTarget.workplace || "00",
          branch_no: editTarget.branch_no || "00000",
          tax_id: editTarget.tax_id || "",
          ps_code: editTarget.ps_code || "",
          tel: editTarget.tel || "",
          income_type: initIncome,
          wht_rate: initWht,
        })
        loadDeptAccounts(cno)
      } else {
        setCustTypePrefix("2")
        setCustNumCode("")
        setStartDateStr("")
        setForm({
          cust_no: "2",
          status: "A",
          cust_name_th: "",
          cust_name_en: "",
          addr1: "",
          addr2: "",
          addr3: "",
          region_code: "",
          area_code: "",
          sub_area_code: "",
          amphur_code: "",
          cust_type: "11",
          detail_code: "",
          salesman_code: "",
          contact_person: "",
          currency: "BHT",
          ship_to: "",
          shipped_per: "L",
          start_date: 0,
          workplace: "00",
          branch_no: "00000",
          tax_id: "",
          ps_code: "",
          tel: "",
          income_type: "",
          wht_rate: 0.0,
        })
        setDeptAccounts([])
      }
    }
  }, [open, editTarget, lookups.income_types, loadDeptAccounts])

  const handlePrefixChange = (pfx: "1" | "2") => {
    setCustTypePrefix(pfx)
    const full = `${pfx}${custNumCode.trim()}`
    setForm((prev) => ({ ...prev, cust_no: full }))
  }

  const handleNumCodeChange = (val: string) => {
    const clean = val.toUpperCase().replace(/\s/g, "")
    setCustNumCode(clean)
    setForm((prev) => ({ ...prev, cust_no: `${custTypePrefix}${clean}` }))
  }

  const handleStartDateChange = (val: string) => {
    setStartDateStr(val)
    const num = parseDmy(val)
    setForm((prev) => ({ ...prev, start_date: num }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetCode = form.cust_no.trim()
    if (!targetCode) {
      setError("กรุณากรอกรหัสลูกค้า")
      setActiveTab("general")
      return
    }
    if (!form.cust_name_th.trim()) {
      setError("กรุณากรอกชื่อลูกค้าภาษาไทย")
      setActiveTab("general")
      return
    }

    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm120/customers/${encodeURIComponent(targetCode)}`
        : `${API}/api/v1/ssm120/customers`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกข้อมูลไม่สำเร็จ")
      }

      onSuccess(targetCode)
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetCode = form.cust_no.trim()
    if (!targetCode) return
    try {
      const res = await fetch(`${API}/api/v1/ssm120/customers/${encodeURIComponent(targetCode)}/ar-accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deptForm),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกแผนกไม่สำเร็จ")
      }
      setEditingDeptAcc(null)
      setDeptForm({ account_type: "9900", credit_term: 0, credit_limit: 0, status: "A" })
      loadDeptAccounts(targetCode)
      onSuccess(targetCode)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกแผนก")
    }
  }

  const handleDeleteDept = async (accType: string) => {
    const targetCode = form.cust_no.trim()
    if (!targetCode) return
    if (!confirm(`ต้องการลบข้อมูลแผนก ${accType} หรือไม่?`)) return
    try {
      const res = await fetch(`${API}/api/v1/ssm120/customers/${encodeURIComponent(targetCode)}/ar-accounts/${encodeURIComponent(accType)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("ลบข้อมูลแผนกไม่สำเร็จ")
      loadDeptAccounts(targetCode)
      onSuccess(targetCode)
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการลบแผนก")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="p-4 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {isEdit ? `ข้อมูลลูกค้า: ${form.cust_no} ${form.cust_name_th}` : "เพิ่มข้อมูลลูกค้าใหม่"}
                </DialogTitle>
                <p className="text-[11px] text-slate-500">
                  ระบบบริหารจัดการข้อมูลลูกค้า ภาษี สาขา และเครดิตเทอมแยกตามแผนก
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

          {/* แถบ 3 แท็บตามข้อตกลง */}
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
              <Users className="h-3.5 w-3.5" />
              1. ข้อมูลทั่วไปลูกค้าและการขาย
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("tax_info")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "tax_info"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              2. ข้อมูลภาษีและสาขา
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("dept")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-all",
                activeTab === "dept"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
              )}
            >
              <Layers className="h-3.5 w-3.5" />
              3. เครดิตเทอมแผนก ({deptAccounts.length})
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded text-xs">
              {error}
            </div>
          )}

          {/* ─────────────────────────────────────────────────
              TAB 1: ข้อมูลทั่วไปลูกค้าและการขาย
          ───────────────────────────────────────────────── */}
          {activeTab === "general" && (
            <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              {/* Row 1: ประเภทบุคคล และ รหัสลูกค้า */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-md border border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ประเภทลูกค้า
                  </label>
                  {isEdit ? (
                    <div className="h-8 flex items-center px-2.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {custTypePrefix === "1" ? "1 — บุคคลทั่วไป" : "2 — นิติบุคคล"}
                    </div>
                  ) : (
                    <div className="flex gap-1 h-8 items-center">
                      <Button
                        type="button"
                        size="sm"
                        variant={custTypePrefix === "1" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", custTypePrefix === "1" && "bg-indigo-600 text-white")}
                        onClick={() => handlePrefixChange("1")}
                      >
                        1 — บุคคลทั่วไป
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={custTypePrefix === "2" ? "default" : "outline"}
                        className={cn("h-8 flex-1 text-xs", custTypePrefix === "2" && "bg-indigo-600 text-white")}
                        onClick={() => handlePrefixChange("2")}
                      >
                        2 — นิติบุคคล
                      </Button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    รหัสลูกค้า
                  </label>
                  {isEdit ? (
                    <Input
                      value={form.cust_no}
                      disabled
                      className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    />
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-mono font-bold text-xs rounded">
                        {custTypePrefix}
                      </span>
                      <Input
                        value={custNumCode}
                        maxLength={6}
                        onChange={(e) => handleNumCodeChange(e.target.value)}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    รหัสรวมที่บันทึก
                  </label>
                  <div className="h-8 flex items-center px-2.5 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {form.cust_no || "—"}
                  </div>
                </div>
              </div>

              {/* Row 2: ชื่อภาษาไทย & ภาษาอังกฤษ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ชื่อลูกค้าภาษาไทย
                  </label>
                  <Input
                    value={form.cust_name_th}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, cust_name_th: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ชื่อภาษาอังกฤษ
                  </label>
                  <Input
                    value={form.cust_name_en}
                    maxLength={35}
                    onChange={(e) => setForm({ ...form, cust_name_en: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {/* Row 3: ที่อยู่ 3 บรรทัด */}
              <div className="space-y-2">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ภาษาไทย บรรทัดที่ 1
                  </label>
                  <Input
                    value={form.addr1}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, addr1: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ภาษาไทย บรรทัดที่ 2
                  </label>
                  <Input
                    value={form.addr2}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, addr2: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ที่อยู่ภาษาไทย บรรทัดที่ 3
                  </label>
                  <Input
                    value={form.addr3}
                    maxLength={50}
                    onChange={(e) => setForm({ ...form, addr3: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {/* Row 4: ภาค, เขต, แขวง/ย่อย, อำเภอ/จังหวัด */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ภาค
                  </label>
                  <select
                    value={form.region_code}
                    onChange={(e) => setForm({ ...form, region_code: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {lookups.regions?.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    เขต
                  </label>
                  <select
                    value={form.area_code}
                    onChange={(e) => setForm({ ...form, area_code: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {lookups.areas?.map((a) => (
                      <option key={a.code} value={a.code}>
                        {a.code} — {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    แขวง / ย่อย
                  </label>
                  <select
                    value={form.sub_area_code}
                    onChange={(e) => setForm({ ...form, sub_area_code: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {lookups.sub_areas?.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    อำเภอ / จังหวัด
                  </label>
                  <select
                    value={form.amphur_code}
                    onChange={(e) => setForm({ ...form, amphur_code: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {lookups.amphurs?.map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.code} — {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 5: ประเภทลูกหนี้, ผู้แทนจำหน่าย, ผู้ติดต่อ, สกุลเงิน */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ประเภทลูกหนี้
                  </label>
                  <select
                    value={form.cust_type}
                    onChange={(e) => setForm({ ...form, cust_type: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    {lookups.customer_types?.map((ct) => (
                      <option key={ct.code} value={ct.code}>
                        {ct.code} — {ct.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ผู้แทนจำหน่าย
                  </label>
                  <select
                    value={form.detail_code}
                    onChange={(e) => setForm({ ...form, detail_code: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— ไม่ระบุ —</option>
                    {lookups.detailers?.map((dt) => (
                      <option key={dt.code} value={dt.code}>
                        {dt.code} — {dt.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ผู้ติดต่อ / พนักงาน
                  </label>
                  {lookups.contact_persons && lookups.contact_persons.length > 0 ? (
                    <select
                      value={form.contact_person}
                      onChange={(e) => setForm({ ...form, contact_person: e.target.value, salesman_code: e.target.value })}
                      className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    >
                      <option value="">— ไม่ระบุ —</option>
                      {lookups.contact_persons.map((cp) => (
                        <option key={cp.code} value={cp.code}>
                          {cp.code} — {cp.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      value={form.contact_person}
                      maxLength={4}
                      onChange={(e) => setForm({ ...form, contact_person: e.target.value, salesman_code: e.target.value })}
                      className="h-8 text-xs font-mono"
                    />
                  )}
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    สกุลเงิน
                  </label>
                  <select
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    {lookups.currencies && lookups.currencies.length > 0 ? (
                      lookups.currencies.map((cu) => (
                        <option key={cu.code} value={cu.code}>
                          {cu.code} — {cu.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="BHT">BHT — บาท</option>
                        <option value="USD">USD — ดอลลาร์สหรัฐ</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              {/* Row 6: การจัดส่งทาง & ส่งสินค้าให้ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    การจัดส่งทาง
                  </label>
                  <select
                    value={form.shipped_per}
                    onChange={(e) => setForm({ ...form, shipped_per: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="L">L — ทางบก (Land)</option>
                    <option value="S">S — ทางเรือ (Sea)</option>
                    <option value="A">A — ทางอากาศ (Air)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ส่งสินค้าให้
                  </label>
                  <Input
                    value={form.ship_to}
                    maxLength={7}
                    onChange={(e) => setForm({ ...form, ship_to: e.target.value.toUpperCase() })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────
              TAB 2: ข้อมูลภาษีและสาขา
          ───────────────────────────────────────────────── */}
          {activeTab === "tax_info" && (
            <div className="bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
              {/* Row 1: สถานประกอบการ และ สาขาที่ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    สถานประกอบการ
                  </label>
                  <select
                    value={form.workplace}
                    onChange={(e) => setForm({ ...form, workplace: e.target.value })}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    {lookups.workplaces && lookups.workplaces.length > 0 ? (
                      lookups.workplaces.map((w) => (
                        <option key={w.code} value={w.code}>
                          {w.code} — {w.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="00">00 — สำนักงานใหญ่</option>
                        <option value="01">01 — สาขา</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    สาขาที่
                  </label>
                  <Input
                    value={form.branch_no}
                    maxLength={5}
                    onChange={(e) => setForm({ ...form, branch_no: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 2: เลขผู้เสียภาษี (พร้อมหมายเหตุสีแดงตาม AS/400) & รหัส P.S. */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      เลขประจำตัวผู้เสียภาษี
                    </label>
                    <span className="text-[11px] text-red-600 dark:text-red-400 font-semibold">
                      ( เฉพาะลูกค้าศูนย์บริการ )
                    </span>
                  </div>
                  <Input
                    value={form.tax_id}
                    maxLength={20}
                    onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    รหัส P.S.
                  </label>
                  <Input
                    value={form.ps_code}
                    maxLength={15}
                    onChange={(e) => setForm({ ...form, ps_code: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 3: วันที่เริ่มต้น & เบอร์โทรศัพท์ */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      วันที่เริ่มต้น
                    </label>
                    <span className="text-[10px] text-slate-400 font-mono">
                      (D/M/Y)
                    </span>
                  </div>
                  <Input
                    value={startDateStr}
                    maxLength={8}
                    onChange={(e) => handleStartDateChange(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    เบอร์โทรศัพท์
                  </label>
                  <Input
                    value={form.tel}
                    maxLength={15}
                    onChange={(e) => setForm({ ...form, tel: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 4: ประเภทเงินได้ ภ.ง.ด. & อัตราภาษีหัก ณ ที่จ่าย (%) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    ประเภทเงินได้ ภ.ง.ด.
                  </label>
                  <select
                    value={form.income_type}
                    onChange={(e) => {
                      const selectedCode = e.target.value
                      const found = lookups.income_types.find((p) => p.code === selectedCode)
                      setForm((prev) => ({
                        ...prev,
                        income_type: selectedCode,
                        wht_rate: found ? found.tax_rate : 0.0,
                      }))
                    }}
                    className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">— เลือกประเภทเงินได้ —</option>
                    {lookups.income_types.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    อัตราภาษีหัก ณ ที่จ่าย (%)
                  </label>
                  <Input
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={Number(form.wht_rate || 0).toFixed(2)}
                    className="h-8 text-xs font-mono text-right font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 cursor-not-allowed select-none focus-visible:ring-0 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────
              TAB 3: เครดิตเทอมแผนก (x)
          ───────────────────────────────────────────────── */}
          {activeTab === "dept" && (
            <div className="space-y-4">
              {!isEdit ? (
                <div className="p-8 text-center bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 text-xs">
                  กรุณาบันทึกข้อมูลหลักของลูกหนี้ก่อน จึงจะสามารถกำหนดเครดิตเทอมแยกตามแผนกได้
                </div>
              ) : (
                <>
                  <div className="bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col">
                    <div className="px-3 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        ตารางแผนกและเครดิตเทอมลูกค้า (BIKAM3)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ผูกแล้ว {deptAccounts.length} แผนก
                      </span>
                    </div>

                    <div className="max-h-[190px] overflow-y-auto">
                      <Table>
                        <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-sm">
                          <TableRow className="bg-slate-100 dark:bg-slate-800 text-xs">
                            <TableHead className="w-24 font-bold">รหัสแผนก</TableHead>
                            <TableHead className="font-bold">ชื่อแผนก</TableHead>
                            <TableHead className="text-right font-bold">เครดิตเทอม (วัน)</TableHead>
                            <TableHead className="text-right font-bold">วงเงินเครดิต (OD)</TableHead>
                            <TableHead className="text-center w-24 font-bold">สถานะ</TableHead>
                            <TableHead className="text-center w-24 font-bold">การดำเนินการ</TableHead>
                          </TableRow>
                        </TableHeader>
                      <TableBody>
                        {loadingDepts ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                              กำลังโหลดข้อมูลแผนก...
                            </TableCell>
                          </TableRow>
                        ) : deptAccounts.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={6} className="text-center py-6 text-xs text-slate-500">
                              ยังไม่มีข้อมูลแผนกสำหรับลูกหนี้รายนี้ (สามารถเพิ่มแผนกได้ที่ฟอร์มด้านล่าง)
                            </TableCell>
                          </TableRow>
                        ) : (
                          deptAccounts.map((acc) => (
                            <TableRow
                              key={acc.account_type}
                              className={cn("text-xs", editingDeptAcc === acc.account_type && "bg-indigo-50/60 dark:bg-indigo-950/40")}
                            >
                              <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {acc.account_type}
                              </TableCell>
                              <TableCell className="text-slate-700 dark:text-slate-300">
                                {acc.department_name || "—"}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {acc.credit_term} วัน
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {acc.credit_limit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </TableCell>
                              <TableCell className="text-center">
                                <Badge variant={acc.status === "A" ? "default" : "secondary"} className="text-[10px] px-1.5 py-0">
                                  {acc.status === "A" ? "Active" : "Inactive"}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    type="button"
                                    className="h-6 w-6 text-indigo-600"
                                    onClick={() => {
                                      setEditingDeptAcc(acc.account_type)
                                      setDeptForm({
                                        account_type: acc.account_type,
                                        credit_term: acc.credit_term,
                                        credit_limit: acc.credit_limit,
                                        status: acc.status || "A",
                                      })
                                    }}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    type="button"
                                    className="h-6 w-6 text-red-600"
                                    onClick={() => handleDeleteDept(acc.account_type)}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                    </div>
                  </div>

                  {/* ฟอร์มเพิ่ม/แก้ไขแผนก */}
                  <div className="bg-white dark:bg-slate-950 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm space-y-2.5">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {editingDeptAcc ? `แก้ไขข้อมูลแผนก: ${editingDeptAcc}` : "เพิ่มแผนกใหม่ให้กับลูกหนี้"}
                      </span>
                      {editingDeptAcc && (
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          className="h-6 text-xs text-slate-500"
                          onClick={() => {
                            setEditingDeptAcc(null)
                            setDeptForm({ account_type: "9900", credit_term: 0, credit_limit: 0, status: "A" })
                          }}
                        >
                          ยกเลิกการแก้ไขแผนก
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          รหัสแผนก
                        </label>
                        {editingDeptAcc ? (
                          <Input
                            value={deptForm.account_type}
                            disabled
                            className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-100 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                          />
                        ) : (
                          <select
                            value={deptForm.account_type}
                            onChange={(e) => setDeptForm({ ...deptForm, account_type: e.target.value })}
                            className="w-full h-8 px-2 text-xs rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                          >
                            {lookups.departments.map((d) => (
                              <option key={d.code} value={d.code}>
                                {d.code} — {d.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          เครดิตเทอม (วัน)
                        </label>
                        <Input
                          type="number"
                          value={deptForm.credit_term}
                          onChange={(e) => setDeptForm({ ...deptForm, credit_term: parseInt(e.target.value, 10) || 0 })}
                          onFocus={(e) => e.target.select()}
                          className="h-8 text-xs text-right font-mono"
                          min={0}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          วงเงินเครดิต (บาท) (OD)
                        </label>
                        <Input
                          type="number"
                          value={deptForm.credit_limit}
                          onChange={(e) => setDeptForm({ ...deptForm, credit_limit: parseFloat(e.target.value) || 0 })}
                          onFocus={(e) => e.target.select()}
                          className="h-8 text-xs text-right font-mono"
                          min={0}
                          step={100}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block mb-1">
                          สถานะแผนก
                        </label>
                        <div className="flex gap-1 h-8 items-center">
                          <Button
                            type="button"
                            size="sm"
                            variant={deptForm.status === "A" ? "default" : "outline"}
                            className={cn("h-8 flex-1 text-xs", deptForm.status === "A" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                            onClick={() => setDeptForm({ ...deptForm, status: "A" })}
                          >
                            Active
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={deptForm.status === "I" ? "default" : "outline"}
                            className={cn("h-8 flex-1 text-xs", deptForm.status === "I" && "bg-slate-600 hover:bg-slate-700 text-white")}
                            onClick={() => setDeptForm({ ...deptForm, status: "I" })}
                          >
                            Inactive
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveDept}
                        className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        {editingDeptAcc ? "บันทึกการแก้ไขแผนก" : "บันทึกเพิ่มแผนก (Enter)"}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 shrink-0">
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
            ยกเลิก (F12)
          </Button>
          <Button
            size="sm"
            disabled={saving}
            className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
            onClick={handleSubmit}
          >
            {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลหลัก (Enter)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


// ─────────────────────────────────────────────────
// MAIN PAGE COMPONENT
// ─────────────────────────────────────────────────
function SSM120Content() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const urlTab = searchParams.get("tab") === "customer" ? "customer" : "vendor"
  const [currentTab, setCurrentTab] = useState<"customer" | "vendor">(urlTab)
  const fetchAbortRef = useRef<AbortController | null>(null)
  const fetchSeqRef = useRef(0)

  useEffect(() => {
    setCurrentTab(urlTab)
  }, [urlTab])

  const [lookups, setLookups] = useState<LookupsData>({
    departments: [],
    banks: [],
    income_types: [],
    vendor_types: [],
    customer_types: [],
    workplaces: [],
    regions: [],
    areas: [],
    sub_areas: [],
    amphurs: [],
    detailers: [],
    currencies: [],
    contact_persons: [],
  })

  const [loading, setLoading] = useState(true)
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [vendors, setVendors] = useState<VendorRow[]>([])
  const [total, setTotal] = useState(0)

  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [page, setPage] = useState(1)

  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [vendorModalOpen, setVendorModalOpen] = useState(false)

  const [editCustomer, setEditCustomer] = useState<CustomerRow | null>(null)
  const [editVendor, setEditVendor] = useState<VendorRow | null>(null)

  const [selectedCode, setSelectedCode] = useState<string | null>(null)

  // Load Lookups once
  useEffect(() => {
    fetch(`${API}/api/v1/ssm120/lookups`)
      .then((res) => res.json())
      .then((data) => setLookups(data))
      .catch(() => {})
  }, [])

  // Switch tab helper (instant local state + lightweight URL sync, no blocking RSC reload)
  const handleTabChange = (newTab: "customer" | "vendor") => {
    if (newTab === currentTab) return
    setCurrentTab(newTab)
    setPage(1)
    setSearch("")
    setStatusFilter("ALL")
    setSelectedCode(null)
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/setup1/ssm120?tab=${newTab}`)
    }
  }

  // F3 keyboard shortcut to exit program (AS/400 Standard)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (customerModalOpen || vendorModalOpen) {
          setCustomerModalOpen(false)
          setVendorModalOpen(false)
        } else {
          router.push("/setup1")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [customerModalOpen, vendorModalOpen, router])

  // Fetch data (with AbortController & request sequence guard to prevent race conditions on rapid tab switching)
  const fetchData = useCallback(async () => {
    fetchAbortRef.current?.abort()
    const controller = new AbortController()
    fetchAbortRef.current = controller
    const seq = ++fetchSeqRef.current

    setLoading(true)
    try {
      const qParams = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
      })
      if (search.trim()) qParams.set("search", search.trim())
      if (statusFilter !== "ALL") qParams.set("status", statusFilter)

      if (currentTab === "customer") {
        const res = await fetch(`${API}/api/v1/ssm120/customers?${qParams.toString()}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error("โหลดข้อมูลลูกค้าไม่สำเร็จ")
        const data: ListResponse<CustomerRow> = await res.json()
        if (seq !== fetchSeqRef.current) return
        setCustomers(data.items)
        setTotal(data.total)
      } else {
        const res = await fetch(`${API}/api/v1/ssm120/vendors?${qParams.toString()}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error("โหลดข้อมูลเจ้าหนี้ไม่สำเร็จ")
        const data: ListResponse<VendorRow> = await res.json()
        if (seq !== fetchSeqRef.current) return
        setVendors(data.items)
        setTotal(data.total)
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return
      console.error(err)
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [currentTab, page, search, statusFilter])

  useEffect(() => {
    fetchData()
    return () => {
      fetchAbortRef.current?.abort()
    }
  }, [fetchData])

  const totalPages = Math.ceil(total / PAGE_SIZE) || 1

  const handleAdd = () => {
    if (currentTab === "customer") {
      setEditCustomer(null)
      setCustomerModalOpen(true)
    } else {
      setEditVendor(null)
      setVendorModalOpen(true)
    }
  }

  const handleEdit = (item: CustomerRow | VendorRow) => {
    if (currentTab === "customer") {
      setEditCustomer(item as CustomerRow)
      setCustomerModalOpen(true)
    } else {
      setEditVendor(item as VendorRow)
      setVendorModalOpen(true)
    }
  }


  const handleSaveSuccess = (savedCode: string) => {
    setSelectedCode(savedCode)
    fetchData()
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 font-sans">
      {/* ─────────────────────────────────────────────────
          TOP HEADER & NAVIGATION (CLEAN & ALIGNED)
      ───────────────────────────────────────────────── */}
      <header className="flex-none bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-base font-bold text-slate-800 dark:text-white">
                {currentTab === "customer"
                  ? "ปรับปรุงรหัสและรายละเอียดลูกหนี้"
                  : "ปรับปรุงรหัสและรายละเอียดเจ้าหนี้"}
              </h1>
              <p className="text-[11px] text-slate-500">
                {currentTab === "customer"
                  ? "จัดการข้อมูลหลักลูกหนี้ ที่อยู่ เลขประจำตัวผู้เสียภาษี และเครดิตเทอมแผนก"
                  : "จัดการข้อมูลหลักเจ้าหนี้ ชื่อพิมพ์เช็ค หนังสือรับรอง ภ.ง.ด. ภาษี บัญชีธนาคาร และเครดิตเทอมแผนก"}
              </p>
            </div>
          </div>

          {/* ปุ่มสลับแท็บ เจ้าหนี้ / ลูกหนี้ (เรียงเจ้าหนี้มาก่อนลูกหนี้ตามคำสั่ง) */}
          <div className="flex items-center gap-2">
            <div className="bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg flex items-center border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => handleTabChange("vendor")}
                className={cn(
                  "flex items-center justify-center gap-1.5 w-28 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer focus:outline-none",
                  currentTab === "vendor"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Building2 className="h-3.5 w-3.5" />
                เจ้าหนี้
              </button>

              <button
                type="button"
                onClick={() => handleTabChange("customer")}
                className={cn(
                  "flex items-center justify-center gap-1.5 w-28 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer focus:outline-none",
                  currentTab === "customer"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                <Users className="h-3.5 w-3.5" />
                ลูกหนี้
              </button>
            </div>

            <Button
              size="sm"
              onClick={handleAdd}
              className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              {currentTab === "customer" ? "เพิ่มลูกหนี้" : "เพิ่มเจ้าหนี้"}
            </Button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder={currentTab === "customer" ? "ค้นหารหัส, ชื่อลูกค้า, เลขผู้เสียภาษี..." : "ค้นหารหัสผู้ขาย, ชื่อเช็ค, เลขผู้เสียภาษี..."}
                className="h-8 pl-8 text-xs bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="flex gap-1">
              {(["ALL", "A", "I"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st)
                    setPage(1)
                  }}
                  className={cn(
                    "px-2.5 py-1 text-xs rounded font-medium border transition-colors",
                    statusFilter === st
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100"
                  )}
                >
                  {st === "ALL" ? "ทั้งหมด" : st === "A" ? "Active" : "Inactive"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="hidden sm:inline-block text-slate-400">ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล</span>
            <span>ทั้งหมด <strong>{total}</strong> รายการ</span>
            <Button
              variant="outline"
              size="icon"
              onClick={fetchData}
              disabled={loading}
              className="h-8 w-8 text-slate-600"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────
          MAIN TABLE CONTENT (DOUBLE CLICK SUPPORT)
      ───────────────────────────────────────────────── */}
      <main className="flex-1 overflow-hidden p-3 flex flex-col">
        <div className="flex-1 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          {currentTab === "vendor" ? (
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow className="text-xs">
                  <TableHead className="w-24 font-bold">รหัสผู้ขาย</TableHead>
                  <TableHead className="w-64 font-bold">ชื่อผู้ขายภาษาไทย</TableHead>
                  <TableHead className="w-56 font-bold">ชื่อสั่งจ่ายเช็ค</TableHead>
                  <TableHead className="w-40 font-bold">เลขผู้เสียภาษี</TableHead>
                  <TableHead className="w-24 font-bold">สาขา</TableHead>
                  <TableHead className="w-44 font-bold">ธนาคาร / เลขบัญชี</TableHead>
                  <TableHead className="w-24 text-center font-bold">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-xs text-slate-500">
                      กำลังโหลดข้อมูลเจ้าหนี้...
                    </TableCell>
                  </TableRow>
                ) : vendors.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-xs text-slate-500">
                      ไม่พบข้อมูลเจ้าหนี้ตามเงื่อนไขที่กำหนด
                    </TableCell>
                  </TableRow>
                ) : (
                  vendors.map((v) => {
                    const isSelected = selectedCode === v.vendor_code
                    return (
                      <TableRow
                        key={v.vendor_code}
                        onClick={() => setSelectedCode(v.vendor_code)}
                        onDoubleClick={() => handleEdit(v)}
                        className={cn(
                          "text-xs hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 cursor-pointer transition-colors select-none",
                          isSelected && "bg-indigo-50 dark:bg-indigo-950/50 border-l-4 border-l-indigo-600 font-medium"
                        )}
                        title="ดับเบิลคลิกเพื่อแก้ไขข้อมูล"
                      >
                        <TableCell className="font-mono font-bold text-slate-900 dark:text-white">
                          {v.vendor_code}
                        </TableCell>
                        <TableCell className="text-slate-800 dark:text-slate-200">
                          {v.thai_name || "—"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">
                          {v.cheque_name || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300">
                          {v.tax_no || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-slate-600 dark:text-slate-400">
                          {v.branch_no || "00000"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">
                          {v.bank_code ? `${v.bank_code} (${v.bank_no || "—"})` : "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={v.status === "A" ? "default" : "secondary"}
                            className={cn("text-[10px] px-1.5 py-0", v.status === "A" && "bg-emerald-600 text-white")}
                          >
                            {v.status === "A" ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
                <TableRow className="text-xs">
                  <TableHead className="w-24 font-bold">รหัสลูกค้า</TableHead>
                  <TableHead className="w-64 font-bold">ชื่อลูกค้าภาษาไทย</TableHead>
                  <TableHead className="w-56 font-bold">ชื่อภาษาอังกฤษ</TableHead>
                  <TableHead className="w-40 font-bold">เลขผู้เสียภาษี</TableHead>
                  <TableHead className="w-24 font-bold">สาขาที่</TableHead>
                  <TableHead className="w-36 font-bold">ประเภทลูกค้า</TableHead>
                  <TableHead className="w-24 text-center font-bold">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-xs text-slate-500">
                      กำลังโหลดข้อมูลลูกหนี้...
                    </TableCell>
                  </TableRow>
                ) : customers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12 text-xs text-slate-500">
                      ไม่พบข้อมูลลูกหนี้ตามเงื่อนไขที่กำหนด
                    </TableCell>
                  </TableRow>
                ) : (
                  customers.map((c) => {
                    const isSelected = selectedCode === c.cust_no
                    return (
                      <TableRow
                        key={c.cust_no}
                        onClick={() => setSelectedCode(c.cust_no)}
                        onDoubleClick={() => handleEdit(c)}
                        className={cn(
                          "text-xs hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 cursor-pointer transition-colors select-none",
                          isSelected && "bg-indigo-50 dark:bg-indigo-950/50 border-l-4 border-l-indigo-600 font-medium"
                        )}
                        title="ดับเบิลคลิกเพื่อแก้ไขข้อมูล"
                      >
                        <TableCell className="font-mono font-bold text-slate-900 dark:text-white">
                          {c.cust_no}
                        </TableCell>
                        <TableCell className="text-slate-800 dark:text-slate-200">
                          {c.cust_name_th || "—"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">
                          {c.cust_name_en || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-slate-700 dark:text-slate-300">
                          {c.tax_id || "—"}
                        </TableCell>
                        <TableCell className="font-mono text-slate-600 dark:text-slate-400">
                          {c.branch_no || "00000"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">
                          {c.cust_type_name ? `${c.cust_type} — ${c.cust_type_name}` : c.cust_type || "—"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={c.status === "A" ? "default" : "secondary"}
                            className={cn("text-[10px] px-1.5 py-0", c.status === "A" && "bg-emerald-600 text-white")}
                          >
                            {c.status === "A" ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </main>

      {/* ─────────────────────────────────────────────────
          BOTTOM PINNED PAGINATION & ACTION BAR (RULE 7)
      ───────────────────────────────────────────────── */}
      <footer className="flex-none bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between text-xs text-slate-500 shadow-sm">
        <div className="flex items-center gap-4">
          <span>
            แสดงหน้า <strong>{page}</strong> จากทั้งหมด <strong>{totalPages}</strong> หน้า (ทั้งหมด {total} รายการ)
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="h-7 px-2.5 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              ก่อนหน้า
            </Button>

            <span className="px-2 font-mono font-bold text-slate-800 dark:text-slate-200">
              {page} / {totalPages}
            </span>

            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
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

      {/* ─────────────────────────────────────────────────
          DIALOGS (4 TABS INSIDE VENDOR / 3 TABS IN CUST)
      ───────────────────────────────────────────────── */}
      <VendorDialog
        open={vendorModalOpen}
        onOpenChange={setVendorModalOpen}
        editTarget={editVendor}
        lookups={lookups}
        onSuccess={handleSaveSuccess}
      />

      <CustomerDialog
        open={customerModalOpen}
        onOpenChange={setCustomerModalOpen}
        editTarget={editCustomer}
        lookups={lookups}
        onSuccess={handleSaveSuccess}
      />
    </div>
  )
}

export default function SSM120Page() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-500">กำลังโหลดระบบ...</div>}>
      <SSM120Content />
    </Suspense>
  )
}
