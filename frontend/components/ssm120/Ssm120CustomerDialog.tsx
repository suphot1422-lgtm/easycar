"use client"

import { useState, useEffect, useCallback } from "react"
import { Users, Layers, FileText, Pencil, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { CustomerRow, DepartmentAccountRow, LookupsData } from "./types"

// ─────────────────────────────────────────────────
// SSM120 Customer Modal with 3 Tabs (SCRN02 + BIKAM3)
// ─────────────────────────────────────────────────
export interface Ssm120CustomerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: CustomerRow | null
  lookups: LookupsData
  onSuccess: (savedCode: string) => void
}

export function Ssm120CustomerDialog({ open, onOpenChange, editTarget, lookups, onSuccess }: Ssm120CustomerDialogProps) {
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
      const res = await fetch(`/api/v1/ssm120/customers/${encodeURIComponent(cCode)}/ar-accounts`)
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
        ? `/api/v1/ssm120/customers/${encodeURIComponent(targetCode)}`
        : `/api/v1/ssm120/customers`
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
      const res = await fetch(`/api/v1/ssm120/customers/${encodeURIComponent(targetCode)}/ar-accounts`, {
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
      const res = await fetch(`/api/v1/ssm120/customers/${encodeURIComponent(targetCode)}/ar-accounts/${encodeURIComponent(accType)}`, {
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
