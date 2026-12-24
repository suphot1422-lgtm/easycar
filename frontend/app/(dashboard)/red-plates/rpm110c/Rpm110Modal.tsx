"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import {
  AS400LiveSearchInput,
  AS400LiveSearchOption,
} from "@/components/ui/as400-live-search-input"
import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { fmtThaiMoney, getTodayDmy, RED_API_BASE } from "../_shared/redUtils"
import { ProvinceLookupItem, ProvinceLookupModal } from "../_shared/RedPlateLookupModals"
import {
  BranchOption,
  CompanyOption,
  DepartmentOption,
  ProvinceOption,
  RedPlateItem,
} from "./types"

interface Rpm110ModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultCompany: string
  defaultBranch: string
  companies: CompanyOption[]
  branches: BranchOption[]
  departments: DepartmentOption[]
  provinces: ProvinceOption[]
  editItem: RedPlateItem | null
  onSuccess: (message: string) => void
}

type InvalidKey =
  | "company"
  | "branch"
  | "prefix"
  | "plate_no"
  | "province"
  | "department"
  | "deposit"
  | "other"
  | "license_no"
  | "license_date"
  | null

const errInputCls =
  "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"

export function Rpm110Modal({
  open,
  onOpenChange,
  defaultCompany,
  defaultBranch,
  companies,
  branches,
  departments,
  provinces,
  editItem,
  onSuccess,
}: Rpm110ModalProps) {
  const isEdit = Boolean(editItem)
  const [step, setStep] = useState<"edit" | "confirm">("edit")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [platePrefix, setPlatePrefix] = useState("ก")
  const [plateNo, setPlateNo] = useState("")
  const [provinceCode, setProvinceCode] = useState("01")
  const [department, setDepartment] = useState("01")
  const [depositVal, setDepositVal] = useState(3000)
  const [otherVal, setOtherVal] = useState(0)
  const [licenseNo, setLicenseNo] = useState("")
  const [licenseDate, setLicenseDate] = useState(getTodayDmy())
  const [availableFlag, setAvailableFlag] = useState<"Y" | "N">("Y")
  const [statusFlag, setStatusFlag] = useState<"A" | "I">("A")
  const [remark, setRemark] = useState("")

  const [formError, setFormError] = useState<string | null>(null)
  const [invalidField, setInvalidField] = useState<InvalidKey>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [openProvinceLookup, setOpenProvinceLookup] = useState(false)

  useEffect(() => {
    if (!open) return
    setStep("edit")
    setFormError(null)
    setInvalidField(null)
    if (editItem) {
      setCompanyCode(editItem.company_code || "99")
      setBranchCode(editItem.branch_code || "00")
      setPlatePrefix(editItem.plate_prefix || "")
      setPlateNo(String(parseInt(String(editItem.plate_no ?? "0"), 10) || "").padStart(4, "0").replace(/^0000$/, ""))
      setProvinceCode(editItem.province_code || "01")
      setDepartment(editItem.department || "")
      setDepositVal(Number(editItem.deposit_amount ?? 0))
      setOtherVal(Number(editItem.other_amount ?? editItem.fee_amount ?? 0))
      setLicenseNo((editItem.license_no || editItem.book_no || "").replace(/^-$/, ""))
      setLicenseDate(editItem.license_date || editItem.purchase_date || getTodayDmy())
      setAvailableFlag(editItem.available_flag === "N" ? "N" : "Y")
      setStatusFlag(editItem.status_flag === "I" ? "I" : "A")
      setRemark(editItem.remark || "")
    } else {
      const initCmp = defaultCompany && defaultCompany !== "ALL" ? defaultCompany : "99"
      const initBrn = defaultBranch && defaultBranch !== "ALL" ? defaultBranch : "00"
      setCompanyCode(initCmp)
      setBranchCode(initBrn)
      setPlatePrefix("ก")
      setPlateNo("")
      setProvinceCode("01")
      setDepartment("01")
      setDepositVal(3000)
      setOtherVal(0)
      setLicenseNo("")
      setLicenseDate(getTodayDmy())
      setAvailableFlag("Y")
      setStatusFlag("A")
      setRemark("")
    }
  }, [open, editItem, defaultCompany, defaultBranch])

  const provinceName = useMemo(() => {
    const found = provinces.find((p) => p.code === provinceCode.trim())
    return found?.name || (editItem?.province_code === provinceCode ? editItem?.province_name : "") || ""
  }, [provinces, provinceCode, editItem])

  const companyName = useMemo(() => {
    return companies.find((c) => c.code === companyCode)?.name || ""
  }, [companies, companyCode])

  const branchOptions = useMemo(() => {
    const filtered = branches.filter((b) => b.company_code === companyCode)
    return filtered.length > 0 ? filtered : branches.filter((b) => b.company_code === "99")
  }, [branches, companyCode])

  const branchName = useMemo(() => {
    return branchOptions.find((b) => b.code === branchCode)?.name || ""
  }, [branchOptions, branchCode])

  const totalVal = Math.round((depositVal + otherVal) * 100) / 100

  const clearErr = useCallback(() => {
    setFormError(null)
    setInvalidField(null)
  }, [])

  const fetchProvinceOptions = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<ProvinceLookupItem>[]> => {
      const qs = new URLSearchParams()
      if (q) qs.set("search", q)
      const res = await fetch(`${RED_API_BASE}/lookup/provinces?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return ((data.items || []) as ProvinceLookupItem[]).map((p) => ({
        key: p.code,
        code: p.code,
        label: p.name || p.eng_name || "",
        raw: p,
      }))
    },
    []
  )

  const validateAndProceed = () => {
    const pfx = platePrefix.trim().toUpperCase()
    const num = parseInt(plateNo.trim(), 10)
    const prv = provinceCode.trim()
    const dep = department.trim()
    const lic = licenseNo.trim()

    if (!companyCode.trim()) {
      setInvalidField("company")
      setFormError("กรุณาเลือกรหัสบริษัท")
      return
    }
    if (!branchCode.trim()) {
      setInvalidField("branch")
      setFormError("กรุณาเลือกรหัสสาขา")
      return
    }
    if (!pfx || pfx.length > 2) {
      setInvalidField("prefix")
      setFormError("กรุณากรอกหมวดอักษรป้ายแดง (ไม่เกิน 2 ตัวอักษร)")
      return
    }
    if (!plateNo.trim() || !Number.isInteger(num) || num <= 0 || num > 9999) {
      setInvalidField("plate_no")
      setFormError("กรุณากรอกเลขทะเบียนป้ายแดงเป็นตัวเลข 1 ถึง 9999")
      return
    }
    if (!prv || (provinces.length > 0 && !provinces.some((p) => p.code === prv))) {
      setInvalidField("province")
      setFormError("ไม่พบรหัสจังหวัดในฐานข้อมูล กรุณากดค้นหาจังหวัด (F2)")
      return
    }
    if (dep && departments.length > 0 && !departments.some((d) => d.code === dep)) {
      setInvalidField("department")
      setFormError("ไม่พบรหัสแผนกในระบบ")
      return
    }
    if (depositVal <= 0 || depositVal > 9999999.99) {
      setInvalidField("deposit")
      setFormError("กรุณากรอกค่าใบเสร็จ / มัดจำ มากกว่า 0.00 และไม่เกิน 9,999,999.99 บาท")
      return
    }
    if (otherVal < 0 || otherVal > 9999999.99) {
      setInvalidField("other")
      setFormError("ค่าอื่นๆ ต้องอยู่ระหว่าง 0.00 ถึง 9,999,999.99 บาท")
      return
    }
    if (!lic) {
      setInvalidField("license_no")
      setFormError("กรุณากรอกเลขที่ใบอนุญาต")
      return
    }
    if (!licenseDate.trim() || !parseAS400Date(licenseDate)) {
      setInvalidField("license_date")
      setFormError("กรุณาระบุวันที่ใบอนุญาตให้ถูกต้อง (วว/ดด/ปป)")
      return
    }

    setFormError(null)
    setInvalidField(null)
    setStep("confirm")
  }

  const handleConfirmSave = useCallback(async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setFormError(null)
    try {
      const payload = {
        company_code: companyCode.trim(),
        branch_code: branchCode.trim(),
        department: department.trim(),
        plate_prefix: platePrefix.trim().toUpperCase(),
        plate_no: parseInt(plateNo.trim(), 10),
        province_code: provinceCode.trim(),
        deposit_amount: depositVal,
        other_amount: otherVal,
        license_no: licenseNo.trim(),
        license_date: licenseDate.trim(),
        available_flag: availableFlag,
        status_flag: statusFlag,
        remark: remark.trim(),
      }
      const res = await fetch(`${RED_API_BASE}/rpm110c/plates`, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStep("edit")
        const errText = String(data.detail || "")
        if (errText.includes("ทะเบียน") || errText.includes("เลขป้าย") || errText.includes("ซ้ำ")) {
          setInvalidField("plate_no")
        } else if (errText.includes("จังหวัด")) {
          setInvalidField("province")
        } else if (errText.includes("แผนก")) {
          setInvalidField("department")
        } else if (errText.includes("สาขา")) {
          setInvalidField("branch")
        } else if (errText.includes("บริษัท")) {
          setInvalidField("company")
        } else if (errText.includes("ใบอนุญาต") && errText.includes("วัน")) {
          setInvalidField("license_date")
        } else if (errText.includes("ใบอนุญาต")) {
          setInvalidField("license_no")
        } else if (errText.includes("มัดจำ") || errText.includes("ใบเสร็จ")) {
          setInvalidField("deposit")
        } else if (errText.includes("ค่าใช้จ่ายอื่น")) {
          setInvalidField("other")
        } else {
          setInvalidField(null)
        }
        setFormError(errText || "ไม่สามารถบันทึกข้อมูลทะเบียนป้ายแดงได้")
        return
      }
      onOpenChange(false)
      onSuccess(data.message || (isEdit ? "แก้ไขข้อมูลทะเบียนป้ายแดงเรียบร้อยแล้ว" : "เพิ่มทะเบียนป้ายแดงเรียบร้อยแล้ว"))
    } catch {
      setStep("edit")
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }, [
    companyCode,
    branchCode,
    department,
    platePrefix,
    plateNo,
    provinceCode,
    depositVal,
    otherVal,
    licenseNo,
    licenseDate,
    availableFlag,
    statusFlag,
    remark,
    isEdit,
    onOpenChange,
    onSuccess,
  ])

  useEffect(() => {
    if (!open || openProvinceLookup) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2" && step === "edit" && !isEdit) {
        e.preventDefault()
        setOpenProvinceLookup(true)
      } else if (e.key === "Enter" && step === "confirm" && !submittingRef.current) {
        const tag = (e.target as HTMLElement)?.tagName
        if (tag !== "BUTTON") {
          e.preventDefault()
          handleConfirmSave()
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (step === "confirm") {
          setStep("edit")
        } else {
          onOpenChange(false)
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, openProvinceLookup, step, isEdit, onOpenChange, handleConfirmSave])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          showClose={false}
          className="max-w-2xl p-0 overflow-hidden rounded-xl bg-white border border-slate-200 shadow-2xl text-slate-900"
        >
          <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {step === "confirm"
                ? "ยืนยันการบันทึกข้อมูลทะเบียนป้ายแดง"
                : isEdit
                ? "แก้ไขข้อมูลทะเบียนป้ายแดง"
                : "เพิ่มข้อมูลทะเบียนป้ายแดงใหม่"}
            </DialogTitle>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {companyCode} {companyName ? `— ${companyName}` : ""}
            </span>
          </DialogHeader>

          {step === "edit" ? (
            <div className="p-4 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">
                    บริษัท *
                  </label>
                  <select
                    disabled={isEdit}
                    value={companyCode}
                    onChange={(e) => {
                      const nextCmp = e.target.value
                      setCompanyCode(nextCmp)
                      const nextBranches = branches.filter((b) => b.company_code === nextCmp)
                      if (nextBranches.length > 0 && !nextBranches.some((b) => b.code === branchCode)) {
                        setBranchCode(nextBranches[0].code)
                      }
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 text-xs rounded border bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                      invalidField === "company" ? errInputCls : "border-slate-300"
                    )}
                  >
                    {companies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">
                    สาขา *
                  </label>
                  <select
                    disabled={isEdit}
                    value={branchCode}
                    onChange={(e) => {
                      setBranchCode(e.target.value)
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 text-xs rounded border bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-600",
                      invalidField === "branch" ? errInputCls : "border-slate-300"
                    )}
                  >
                    {branchOptions.map((b) => (
                      <option key={`${b.company_code}-${b.code}`} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">
                    หมวดอักษร *
                  </label>
                  <Input
                    value={platePrefix}
                    disabled={isEdit}
                    maxLength={2}
                    onChange={(e) => {
                      setPlatePrefix(e.target.value.toUpperCase())
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center disabled:bg-slate-100 disabled:text-rose-700",
                      invalidField === "prefix" ? errInputCls : "border-slate-300"
                    )}
                    autoFocus={!isEdit}
                  />
                </div>
                <div className="md:col-span-3 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    เลขป้าย *
                  </label>
                  <Input
                    value={plateNo}
                    disabled={isEdit}
                    maxLength={4}
                    onChange={(e) => {
                      setPlateNo(e.target.value.replace(/\D/g, ""))
                      clearErr()
                    }}
                    placeholder="0001"
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-center disabled:bg-slate-100 disabled:text-rose-700",
                      invalidField === "plate_no" ? errInputCls : "border-slate-300"
                    )}
                  />
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">
                    จังหวัด *
                  </label>
                  {isEdit ? (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <Input
                        value={provinceCode}
                        disabled
                        className="h-7 w-14 text-xs font-mono text-center bg-slate-100 text-slate-700"
                      />
                      <Input
                        value={provinceName || "-"}
                        readOnly
                        className="h-7 flex-1 min-w-0 text-xs bg-slate-100 border-slate-200 text-slate-700"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <AS400LiveSearchInput<ProvinceLookupItem>
                        value={provinceCode}
                        onChange={(val) => {
                          setProvinceCode(val)
                          clearErr()
                        }}
                        onSelect={(opt) => {
                          setProvinceCode(opt.code)
                          clearErr()
                        }}
                        fetchOptions={fetchProvinceOptions}
                        onOpenLookup={() => setOpenProvinceLookup(true)}
                        maxLength={2}
                        placeholder="01"
                        buttonStyle="button"
                        buttonLabel="F2"
                        buttonTitle="ค้นหาจังหวัด (F2)"
                        wrapperClassName="w-28 shrink-0"
                        inputClassName={cn(
                          "h-7 text-xs font-mono text-center",
                          invalidField === "province" ? errInputCls : "border-slate-300"
                        )}
                      />
                      <Input
                        value={provinceName || (provinceCode ? "ไม่พบรหัสจังหวัด" : "")}
                        readOnly
                        className="h-7 flex-1 min-w-0 text-xs bg-slate-100 border-slate-200 text-slate-700"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-16">
                    แผนก
                  </label>
                  <select
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value)
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 px-2 text-xs rounded border bg-white text-slate-900",
                      invalidField === "department" ? errInputCls : "border-slate-300"
                    )}
                  >
                    <option value="">-- ไม่ระบุ --</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ใบอนุญาต *
                  </label>
                  <Input
                    value={licenseNo}
                    maxLength={10}
                    onChange={(e) => {
                      setLicenseNo(e.target.value)
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono",
                      invalidField === "license_no" ? errInputCls : "border-slate-300"
                    )}
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    วันที่อนุญาต *
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={licenseDate}
                      onChange={(val) => {
                        setLicenseDate(val)
                        clearErr()
                      }}
                      inputClassName={cn(
                        "h-7 text-xs",
                        invalidField === "license_date" ? errInputCls : ""
                      )}
                    />
                  </div>
                </div>
              </div>

              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ค่ามัดจำ *
                  </label>
                  <AS400AmountInput
                    value={depositVal}
                    onChange={(val) => {
                      setDepositVal(val)
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs bg-white",
                      invalidField === "deposit" ? errInputCls : "border-slate-300"
                    )}
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ค่าอื่นๆ
                  </label>
                  <AS400AmountInput
                    value={otherVal}
                    onChange={(val) => {
                      setOtherVal(val)
                      clearErr()
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs bg-white",
                      invalidField === "other" ? errInputCls : "border-slate-300"
                    )}
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">
                    ยอดรวม
                  </label>
                  <Input
                    value={fmtThaiMoney(totalVal)}
                    readOnly
                    className="h-7 flex-1 min-w-0 text-xs font-mono text-right font-bold text-rose-700 bg-slate-100 border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-20">
                    สถานะใช้งาน
                  </label>
                  <select
                    value={availableFlag}
                    onChange={(e) => setAvailableFlag(e.target.value === "N" ? "N" : "Y")}
                    className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-slate-300 bg-white text-slate-900"
                  >
                    <option value="Y">ว่าง (พร้อมใช้งาน)</option>
                    <option value="N">ถูกใช้งาน (ยืม)</option>
                  </select>
                </div>
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-20">
                    สถานะรายการ
                  </label>
                  <select
                    value={statusFlag}
                    onChange={(e) => setStatusFlag(e.target.value === "I" ? "I" : "A")}
                    className="h-7 flex-1 min-w-0 px-2 text-xs rounded border border-slate-300 bg-white text-slate-900"
                  >
                    <option value="A">ปกติ</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap w-20">
                    หมายเหตุ
                  </label>
                  <Input
                    value={remark}
                    maxLength={60}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="ระบุหมายเหตุเพิ่มเติม (ถ้ามี)..."
                    className="h-7 flex-1 min-w-0 text-xs border-slate-300"
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="p-5 space-y-3 text-xs">
              <div className="rounded border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                <span>กรุณาตรวจสอบข้อมูลให้ถูกต้อง แล้วกด &ldquo;ยืนยันบันทึกข้อมูล&rdquo; หรือกด F12 เพื่อกลับไปแก้ไข</span>
              </div>

              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50">
                <div className="grid grid-cols-2 px-4 py-2">
                  <span className="text-slate-500">บริษัท / สาขา</span>
                  <span className="font-semibold text-slate-900">
                    {companyCode} {companyName ? `— ${companyName}` : ""} / {branchCode} {branchName ? `— ${branchName}` : ""}
                  </span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2">
                  <span className="text-slate-500">ทะเบียนป้ายแดง</span>
                  <span className="font-mono font-bold text-rose-700 text-sm">
                    {platePrefix.trim().toUpperCase()}-{plateNo.trim().padStart(4, "0")}
                  </span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2">
                  <span className="text-slate-500">จังหวัด / แผนก</span>
                  <span className="font-medium text-slate-800">
                    {provinceCode} — {provinceName || "-"} / แผนก {department || "-"}
                  </span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2">
                  <span className="text-slate-500">เลขที่ใบอนุญาต / วันที่ใบอนุญาต</span>
                  <span className="font-mono text-slate-800">{licenseNo} · {licenseDate}</span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2">
                  <span className="text-slate-500">ค่าใบเสร็จ/มัดจำ + ค่าอื่นๆ = รวม</span>
                  <span className="font-mono font-bold text-slate-900">
                    {fmtThaiMoney(depositVal)} + {fmtThaiMoney(otherVal)} ={" "}
                    <span className="text-rose-700">{fmtThaiMoney(totalVal)} บาท</span>
                  </span>
                </div>
                <div className="grid grid-cols-2 px-4 py-2">
                  <span className="text-slate-500">สถานะใช้งาน / สถานะรายการ</span>
                  <span className="font-semibold text-slate-800">
                    {availableFlag === "Y" ? "ว่าง (พร้อมใช้งาน)" : "ถูกใช้งาน (ยืม)"} ·{" "}
                    {statusFlag === "A" ? "ปกติ" : "ยกเลิก"}
                  </span>
                </div>
                {remark.trim() && (
                  <div className="grid grid-cols-2 px-4 py-2">
                    <span className="text-slate-500">หมายเหตุ</span>
                    <span className="text-slate-700">{remark.trim()}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between sm:justify-between">
            {step === "confirm" ? (
              <>
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs gap-1" onClick={() => setStep("edit")} disabled={submitting}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  กลับไปแก้ไข (F12)
                </Button>
                <Button type="button" size="sm" className="h-7 text-xs bg-emerald-700 hover:bg-emerald-800 text-white" disabled={submitting} onClick={handleConfirmSave}>
                  {submitting ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูล"}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)}>
                  ยกเลิก (F12)
                </Button>
                <Button type="button" size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={validateAndProceed}>
                  ตรวจสอบและบันทึก
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProvinceLookupModal
        open={openProvinceLookup}
        onOpenChange={setOpenProvinceLookup}
        onSelect={(item) => {
          setProvinceCode(item.code)
          clearErr()
        }}
      />
    </>
  )
}
