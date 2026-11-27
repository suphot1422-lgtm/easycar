"use client"

import React, { useEffect, useState } from "react"
import {
  AlertCircle, Briefcase, Clock, CreditCard, GraduationCap, Heart, UserCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import {
  makeEmptyForm, Prm170EmployeeRow, Prm170FormState, Prm170IdCardRow, Prm170Lookups,
} from "./types"
import { Prm170EmploymentTab, Prm170PersonalTab } from "./Prm170ModalTabsA"
import {
  Prm170EducationTab, Prm170FamilyTab, Prm170IdCardsTab, Prm170ShiftSalaryTab,
} from "./Prm170ModalTabsB"

const API = ""
// ซ่อนแท็บ 2-6 ไว้ก่อน เนื่องจากยังไม่ได้ใช้งานระบบ Payroll (ใช้เฉพาะชื่อและข้อมูลพื้นฐานพนักงาน)
const SHOW_PAYROLL_TABS = false

type ModalTabKey = "personal" | "employment" | "family" | "education" | "cards" | "shift"

interface Props {
  open: boolean
  onOpenChange: (v: boolean) => void
  editEmpNo: number | null
  lookups: Prm170Lookups
  onSaved: (empNo: number) => void
}

function rowToForm(r: Prm170EmployeeRow): Prm170FormState {
  return {
    emp_no: r.emp_code || String(r.emp_no),
    status: r.status || "A",
    company_code: r.company_code || "99",
    div_code: r.div_code || "0",
    dept_code: r.dept_code || "",
    sec_code: r.sec_code || "",
    prefix_code: r.prefix_code || "1",
    first_name: r.first_name || "",
    last_name: r.last_name || "",
    sex: r.sex || "M",
    marital_status: r.marital_status || "S",
    birth_date: r.birth_date || "",
    nationality: r.nationality || "THA",
    race: r.race || "THA",
    religion: r.religion || "001",
    address1: r.address1 || "",
    address2: r.address2 || "",
    zip_code: r.zip_code || "",
    phone: r.phone || "",
    time_card_no: r.time_card_no ? String(r.time_card_no) : "",
    hire_type: r.hire_type || "P",
    position_code: r.position_code || "",
    probation_months: String(r.probation_months ?? 4),
    hire_date: r.hire_date || "",
    emp_type: r.emp_type || "M",
    pay_type: String(r.pay_type ?? 3),
    office_or_factory: r.office_or_factory || "O",
    emp_calc_class: r.emp_calc_class || "",
    pay_period_times: String(r.pay_period_times ?? 1),
    pay_method: r.pay_method || "B",
    bank_code: r.bank_code || "",
    bank_account: r.bank_account || "",
    who_pays_tax: r.who_pays_tax || "E",
    work_status: r.work_status || "Y",
    resign_date: r.resign_date || "",
    marriage_reg: r.marriage_reg || "N",
    spouse_first_name: r.spouse_first_name || "",
    spouse_last_name: r.spouse_last_name || "",
    marriage_reg_no: r.marriage_reg_no || "",
    marriage_reg_place: r.marriage_reg_place || "",
    spouse_working: r.spouse_working || "N",
    separate_tax: r.separate_tax || "Y",
    children_studying: String(r.children_studying ?? 0),
    children_not_studying: String(r.children_not_studying ?? 0),
    education_code: r.education_code || "",
    education_major: r.education_major || "",
    current_shift: r.current_shift || "",
    new_shift: r.new_shift || "",
    current_group: r.current_group || "",
    new_group: r.new_group || "",
    currency_note: r.currency_note || "BHT",
    exchange_rate: String(r.exchange_rate ?? 1.0),
    formula_code: r.formula_code || "",
    tax_start_date: r.tax_start_date || "",
    fee_code: r.fee_code || "",
  }
}

export function Prm170FormModal({ open, onOpenChange, editEmpNo, lookups, onSaved }: Props) {
  const isEdit = editEmpNo !== null
  const [activeTab, setActiveTab] = useState<ModalTabKey>("personal")
  const [form, setForm] = useState<Prm170FormState>(() => makeEmptyForm())
  const [idCards, setIdCards] = useState<Prm170IdCardRow[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setActiveTab("personal")
    setErrorMsg(null)
    setErrorField(null)

    if (editEmpNo !== null) {
      setLoading(true)
      fetch(`${API}/api/v1/prm170/employees/${editEmpNo}`)
        .then((r) => r.json())
        .then((data: Prm170EmployeeRow) => {
          setForm(rowToForm(data))
          setIdCards(data.id_cards || [])
        })
        .catch(() => setErrorMsg("ไม่สามารถโหลดข้อมูลพนักงานได้"))
        .finally(() => setLoading(false))
    } else {
      setForm(makeEmptyForm(""))
      setIdCards([])
      fetch(`${API}/api/v1/prm170/next-number?company_code=99&div_code=0`)
        .then((r) => r.json())
        .then((d) => {
          if (d?.emp_code) setForm((prev) => ({ ...prev, emp_no: d.emp_code }))
        })
        .catch(() => {})
    }
  }, [open, editEmpNo])

  const patchForm = (patch: Partial<Prm170FormState>) => {
    setForm((prev) => ({ ...prev, ...patch }))
    setErrorMsg(null)
    setErrorField(null)
  }

  const handleSubmit = async () => {
    if (!form.first_name.trim()) {
      setErrorMsg("กรุณากรอกชื่อพนักงาน")
      setErrorField("first_name")
      setActiveTab("personal")
      return
    }
    setSaving(true)
    setErrorMsg(null)
    try {
      const payload = {
        ...form,
        emp_no: form.emp_no.trim() ? parseInt(form.emp_no, 10) : null,
        time_card_no: parseInt(form.time_card_no || "0", 10) || 0,
        probation_months: parseInt(form.probation_months || "0", 10) || 0,
        pay_type: parseInt(form.pay_type || "0", 10) || 0,
        pay_period_times: parseInt(form.pay_period_times || "1", 10) || 1,
        children_studying: parseInt(form.children_studying || "0", 10) || 0,
        children_not_studying: parseInt(form.children_not_studying || "0", 10) || 0,
        exchange_rate: parseFloat(form.exchange_rate || "1") || 1.0,
        id_cards: idCards,
      }
      const url = isEdit ? `${API}/api/v1/prm170/employees/${editEmpNo}` : `${API}/api/v1/prm170/employees`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || "บันทึกข้อมูลพนักงานไม่สำเร็จ")
      onSaved(data.emp_no)
      onOpenChange(false)
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const tabs: { key: ModalTabKey; label: string; icon: React.ReactNode }[] = [
    { key: "personal", label: "1. ข้อมูลส่วนตัวและสังกัด", icon: <UserCheck className="w-3.5 h-3.5" /> },
    { key: "employment", label: "2. การจ้างงานและธนาคาร", icon: <Briefcase className="w-3.5 h-3.5" /> },
    { key: "family", label: "3. ครอบครัวและลดหย่อน", icon: <Heart className="w-3.5 h-3.5" /> },
    { key: "education", label: "4. วุฒิการศึกษา", icon: <GraduationCap className="w-3.5 h-3.5" /> },
    { key: "cards", label: `5. บัตรประจำตัว (${idCards.length})`, icon: <CreditCard className="w-3.5 h-3.5" /> },
    { key: "shift", label: "6. กะ สูตร และค่าธรรมเนียม", icon: <Clock className="w-3.5 h-3.5" /> },
  ]
  const visibleTabs = SHOW_PAYROLL_TABS ? tabs : tabs.filter((t) => t.key === "personal")

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="p-4 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <UserCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div>
                <DialogTitle className="text-base font-bold text-slate-900 dark:text-white">
                  {isEdit ? `ข้อมูลพนักงาน: ${form.emp_no} ${form.first_name} ${form.last_name}` : "เพิ่มข้อมูลพนักงานขายใหม่"}
                </DialogTitle>
                <p className="text-[11px] text-slate-500">
                  {SHOW_PAYROLL_TABS
                    ? "บันทึกและปรับปรุงทะเบียนประวัติพนักงาน สังกัด ตำแหน่ง บัญชีธนาคาร บัตรประจำตัว และเงื่อนไขการทำงาน"
                    : "บันทึกและปรับปรุงข้อมูลส่วนตัวและสังกัดพนักงาน"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">สถานะ:</span>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant={form.status === "A" ? "default" : "outline"}
                  className={cn("h-7 px-3 text-xs", form.status === "A" && "bg-emerald-600 hover:bg-emerald-700 text-white")}
                  onClick={() => patchForm({ status: "A", work_status: "Y" })}>
                  ปกติ
                </Button>
                <Button type="button" size="sm" variant={form.status === "I" ? "default" : "outline"}
                  className={cn("h-7 px-3 text-xs", form.status === "I" && "bg-rose-600 hover:bg-rose-700 text-white")}
                  onClick={() => patchForm({ status: "I", work_status: "N" })}>
                  ยกเลิก / ลาออก
                </Button>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            {visibleTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={cn(
                  "flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md transition-all cursor-pointer",
                  activeTab === t.key
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                )}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {errorMsg && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">กำลังโหลดข้อมูลพนักงาน...</div>
          ) : (
            <>
              {activeTab === "personal" && <Prm170PersonalTab form={form} lookups={lookups} isEdit={isEdit} errorField={errorField} onPatch={patchForm} />}
              {SHOW_PAYROLL_TABS && activeTab === "employment" && <Prm170EmploymentTab form={form} lookups={lookups} onPatch={patchForm} />}
              {SHOW_PAYROLL_TABS && activeTab === "family" && <Prm170FamilyTab form={form} onPatch={patchForm} />}
              {SHOW_PAYROLL_TABS && activeTab === "education" && <Prm170EducationTab form={form} lookups={lookups} onPatch={patchForm} />}
              {SHOW_PAYROLL_TABS && activeTab === "cards" && <Prm170IdCardsTab idCards={idCards} lookups={lookups} onChangeCards={setIdCards} />}
              {SHOW_PAYROLL_TABS && activeTab === "shift" && <Prm170ShiftSalaryTab form={form} lookups={lookups} onPatch={patchForm} />}
            </>
          )}
        </div>

        <DialogFooter className="p-3 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 shrink-0">
          <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => onOpenChange(false)}>
            ยกเลิก (F12)
          </Button>
          <Button type="button" size="sm" disabled={saving || loading} onClick={handleSubmit} className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white">
            {saving ? "กำลังบันทึก..." : "บันทึกข้อมูลพนักงาน (Enter)"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
