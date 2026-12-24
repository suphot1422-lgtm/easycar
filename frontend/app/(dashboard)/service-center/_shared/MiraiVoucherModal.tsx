"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { AlertCircle, CheckCircle2, Lock, Search } from "lucide-react"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { ServiceOptions, fmtMoney, getStatusLabel, isValidDmy } from "./service-utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const MAX_NUM_9_2 = 9_999_999.99

export type MiraiProgId = "mrm210" | "mrm220" | "mrm230" | "mrm240"

export interface MiraiProgramConfig {
  prog: MiraiProgId
  title: string
  dateFilterMode: "single" | "range"
  dateFilterLabel: string
  hasSaleTypeFilter: boolean
  hasGlLock: boolean
  saleTypeEditableInForm: boolean
  showSaleTypeBadgeInForm: boolean
  docNoLabel: string
  docDateLabel: string
  showRecDateField: boolean
  recDateLabel: string
  partyLabel: string
  partyCodeLabel: string
  partyNameLabel: string
  refNoLabel: string
  showDocDateColumn: boolean
  docDateColumnLabel: string
  showRecDateColumn: boolean
  recDateColumnLabel: string
  docNoColumnLabel: string
  refNoColumnLabel: string
  costFieldMode: "none" | "single" | "split"
  singleCostLabel: string
  partsCostLabel: string
  accCostLabel: string
  docNoMaxLength: number
  partyCodeMaxLength: number
  partyNameMaxLength: number
  refNoMaxLength: number
  docDateEditableOnEdit: boolean
  docDateReadOnlyOnAddWhenProvided: boolean
  requirePartyCode: boolean
  requireRefNo: boolean
  requireNonZeroBeforeVat: boolean
  requireRecDate: boolean
  enforceVatTotalNum9_2: boolean
}

export interface MiraiVoucherItem {
  year: number
  seq: number
  company_code: string
  branch_code: string
  doc_no: string
  doc_date: string
  party_code: string
  party_name: string
  ref_no: string
  rec_date: string
  before_vat: number
  vat_amt: number
  total_amt: number
  cost_amt: number
  detail_cost?: number
  parts_cost: number
  acc_cost: number
  sale_type: string
  status: string
}

export interface MiraiSavedInfo {
  year: number
  seq: number
  company_code: string
  branch_code: string
  doc_no: string
  mode: "create" | "update"
}

export function getVoucherKey(item: Pick<MiraiVoucherItem, "year" | "company_code" | "branch_code" | "doc_no" | "seq">): string {
  return `${item.year}|${item.company_code}|${item.branch_code}|${item.doc_no}|${item.seq || 1}`
}

interface Props {
  open: boolean
  config: MiraiProgramConfig
  options: ServiceOptions
  defaultCompanyCode: string
  defaultBranchCode: string
  defaultDate: string
  defaultSaleType: string
  isLocked: boolean
  editItem: MiraiVoucherItem | null
  onClose: () => void
  onSaved: (info: MiraiSavedInfo) => void
}

const ERR_RING = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700 dark:!bg-rose-950/40 dark:!border-rose-700 dark:text-rose-200"
const BASE_INPUT = "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 disabled:bg-slate-100 dark:disabled:bg-slate-800/70 disabled:text-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
const LBL_CLS = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"

function yearFromDmy(dmy: string): number {
  const parts = (dmy || "").trim().split("/")
  if (parts.length !== 3) return new Date().getFullYear() % 100
  const y = Number(parts[2])
  if (!Number.isFinite(y)) return new Date().getFullYear() % 100
  if (y >= 2400) return (y - 543) % 100
  if (y >= 1900) return y % 100
  return y >= 43 ? (2000 + (y - 43)) % 100 : y
}

export function MiraiVoucherModal({
  open, config, options, defaultCompanyCode, defaultBranchCode,
  defaultDate, defaultSaleType, isLocked, editItem, onClose, onSaved,
}: Props) {
  const [step, setStep] = useState<"edit" | "confirm">("edit")
  const [activeEdit, setActiveEdit] = useState<MiraiVoucherItem | null>(null)
  const [cmpCode, setCmpCode] = useState("")
  const [brnCode, setBrnCode] = useState("")
  const [docNo, setDocNo] = useState("")
  const [docDate, setDocDate] = useState("")
  const [recDate, setRecDate] = useState("")
  const [partyCode, setPartyCode] = useState("")
  const [partyName, setPartyName] = useState("")
  const [refNo, setRefNo] = useState("")
  const [saleType, setSaleType] = useState("1")
  const [befVat, setBefVat] = useState(0)
  const [vatAmt, setVatAmt] = useState(0)
  const [costAmt, setCostAmt] = useState(0)
  const [partsCost, setPartsCost] = useState(0)
  const [accCost, setAccCost] = useState(0)
  const [status, setStatus] = useState("A")
  const [saving, setSaving] = useState(false)
  const [lookingUp, setLookingUp] = useState(false)
  const [lookupHint, setLookupHint] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)
  const formRef = useRef<HTMLDivElement>(null)

  const populateFromItem = useCallback((item: MiraiVoucherItem) => {
    setActiveEdit(item)
    setCmpCode(item.company_code)
    setBrnCode(item.branch_code)
    setDocNo(item.doc_no)
    setDocDate(item.doc_date)
    setRecDate(item.rec_date || item.doc_date)
    setPartyCode(item.party_code)
    setPartyName(item.party_name)
    setRefNo(item.ref_no)
    setSaleType(item.sale_type || "1")
    setBefVat(Number(item.before_vat) || 0)
    setVatAmt(Number(item.vat_amt) || 0)
    setCostAmt(Number(item.cost_amt) || 0)
    setPartsCost(Number(item.parts_cost) || 0)
    setAccCost(Number(item.acc_cost) || 0)
    setStatus(item.status || "A")
  }, [])

  useEffect(() => {
    if (!open) return
    setStep("edit")
    setFormError(null)
    setErrorField(null)
    setLookupHint(null)
    if (editItem) {
      populateFromItem(editItem)
    } else {
      setActiveEdit(null)
      setCmpCode(defaultCompanyCode && defaultCompanyCode !== "ALL" ? defaultCompanyCode : (options.companies[0]?.code || "99"))
      setBrnCode(defaultBranchCode && defaultBranchCode !== "ALL" ? defaultBranchCode : "")
      setDocNo("")
      setDocDate(defaultDate)
      setRecDate(defaultDate)
      setPartyCode("")
      setPartyName("")
      setRefNo("")
      setSaleType(defaultSaleType || "1")
      setBefVat(0)
      setVatAmt(0)
      setCostAmt(0)
      setPartsCost(0)
      setAccCost(0)
      setStatus("A")
    }
  }, [open, editItem, defaultCompanyCode, defaultBranchCode, defaultDate, defaultSaleType, options.companies, populateFromItem])


  const availableBranches = useMemo(
    () => options.branches.filter((b) => !b.company_code || b.company_code === cmpCode),
    [options.branches, cmpCode],
  )

  const totalCalc = useMemo(() => Math.round((befVat + vatAmt) * 100) / 100, [befVat, vatAmt])
  const isEditing = Boolean(activeEdit)
  const isDocDateDisabled = isEditing
    ? !config.docDateEditableOnEdit
    : (config.docDateReadOnlyOnAddWhenProvided && Boolean(defaultDate.trim()))

  const fail = useCallback((field: string, msg: string) => {
    setErrorField(field)
    setFormError(msg)
    return false
  }, [])

  const validateForm = useCallback((): boolean => {
    setFormError(null)
    setErrorField(null)
    if (!cmpCode.trim() || cmpCode === "ALL") return fail("company_code", "กรุณาเลือกบริษัท")
    if (!brnCode.trim() || brnCode === "ALL") return fail("branch_code", "กรุณาเลือกสาขา")
    if (!docNo.trim()) return fail("doc_no", `กรุณาระบุ${config.docNoLabel}`)
    if (!isValidDmy(docDate)) return fail("doc_date", `กรุณาระบุ${config.docDateLabel}ให้ถูกต้อง`)
    if (config.showRecDateField && config.requireRecDate && !isValidDmy(recDate)) {
      return fail("rec_date", `กรุณาระบุ${config.recDateLabel}ให้ถูกต้อง`)
    }
    if (config.requirePartyCode && !partyCode.trim()) {
      return fail("party_code", `กรุณาระบุ${config.partyCodeLabel}`)
    }
    if (!partyName.trim()) return fail("party_name", `กรุณาระบุ${config.partyNameLabel}`)
    if (config.requireRefNo && !refNo.trim()) return fail("ref_no", `กรุณาระบุ${config.refNoLabel}`)
    if (config.requireNonZeroBeforeVat && befVat === 0) {
      return fail("before_vat", "ยอดเงินก่อนภาษีต้องไม่เท่ากับศูนย์")
    }
    if (config.enforceVatTotalNum9_2) {
      if (Math.abs(vatAmt) > MAX_NUM_9_2) {
        return fail("vat_amt", "ภาษีมูลค่าเพิ่มเกินขอบเขตที่ระบบรองรับ (สูงสุด ±9,999,999.99 บาท)")
      }
      if (Math.abs(totalCalc) > MAX_NUM_9_2) {
        return fail("before_vat", "ยอดรวมทั้งสิ้นเกินขอบเขตที่ระบบรองรับ (สูงสุด ±9,999,999.99 บาท)")
      }
    }
    if (status !== "A" && status !== "I") return fail("status", "สถานะเอกสารต้องเป็น ปกติ หรือ ยกเลิก เท่านั้น")
    return true
  }, [cmpCode, brnCode, docNo, docDate, recDate, partyCode, partyName, refNo, befVat, vatAmt, totalCalc, status, config, fail])

  const handleLookupDoc = useCallback(async () => {
    if (isEditing || !docNo.trim() || !cmpCode.trim() || !brnCode.trim()) return
    setLookingUp(true)
    setLookupHint(null)
    setFormError(null)
    try {
      const refYr = yearFromDmy(config.showRecDateField && config.requireRecDate ? (recDate || docDate) : docDate)
      const qs = new URLSearchParams({
        year: String(refYr),
        company_code: cmpCode.trim(),
        branch_code: brnCode.trim(),
        doc_no: docNo.trim(),
      })
      const res = await fetch(`${API_BASE}/api/v1/service-center/${config.prog}/lookup?${qs.toString()}`)
      if (!res.ok) return
      const data = await res.json()
      if (data?.found && data.item) {
        populateFromItem(data.item)
        setLookupHint(`พบเอกสารเลขที่ ${data.item.doc_no} ในระบบแล้ว เปลี่ยนเป็นโหมดแก้ไขอัตโนมัติ`)
      } else {
        setLookupHint("ไม่พบเอกสารเดิม สามารถเพิ่มรายการใหม่ได้")
      }
    } catch {
      // ignore optional lookup errors
    } finally {
      setLookingUp(false)
    }
  }, [isEditing, docNo, cmpCode, brnCode, docDate, recDate, config.prog, config.showRecDateField, config.requireRecDate, populateFromItem])

  const handleProceedConfirm = useCallback(() => {
    if (isLocked) return
    if (validateForm()) setStep("confirm")
  }, [isLocked, validateForm])

  const handleSave = useCallback(async () => {
    if (saving || isLocked) return
    if (!validateForm()) {
      setStep("edit")
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const mode: "create" | "update" = activeEdit ? "update" : "create"
      const payload: Record<string, unknown> = {
        mode,
        company_code: activeEdit?.company_code || cmpCode.trim(),
        branch_code: activeEdit?.branch_code || brnCode.trim(),
        doc_no: docNo.trim(),
        doc_date: docDate.trim(),
        rec_date: config.showRecDateField ? recDate.trim() : docDate.trim(),
        party_code: partyCode.trim(),
        party_name: partyName.trim(),
        ref_no: refNo.trim(),
        sale_type: saleType,
        before_vat: befVat,
        vat_amt: vatAmt,
        cost_amt: costAmt,
        parts_cost: partsCost,
        acc_cost: accCost,
        status,
      }
      if (activeEdit) {
        payload.orig_year = activeEdit.year
        payload.orig_seq = activeEdit.seq || 1
        payload.orig_doc_no = activeEdit.doc_no
      }
      const res = await fetch(`${API_BASE}/api/v1/service-center/${config.prog}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.detail || "บันทึกข้อมูลไม่สำเร็จ")
      onSaved({
        year: Number(data.year) || yearFromDmy(docDate),
        seq: Number(data.seq) || 1,
        company_code: data.company_code || cmpCode.trim(),
        branch_code: data.branch_code || brnCode.trim(),
        doc_no: data.doc_no || docNo.trim(),
        mode,
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ")
      setStep("edit")
    } finally {
      setSaving(false)
    }
  }, [
    saving, isLocked, validateForm, activeEdit, cmpCode, brnCode, docNo, docDate,
    recDate, partyCode, partyName, refNo, saleType, befVat, vatAmt, costAmt,
    partsCost, accCost, status, config.showRecDateField, config.prog, onSaved,
  ])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        if (step === "confirm") setStep("edit")
        else onClose()
      } else if (e.key === "F2" && step === "edit" && !isEditing) {
        e.preventDefault()
        e.stopPropagation()
        handleLookupDoc()
      } else if (e.key === "Enter" && step === "confirm") {
        e.preventDefault()
        e.stopPropagation()
        handleSave()
      }
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [open, step, isEditing, onClose, handleLookupDoc, handleSave])

  const handleFieldKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      handleProceedConfirm()
    }
  }

  if (!open) return null
  const errCls = (field: string) => (errorField === field ? ERR_RING : "")
  const cmpName = options.companies.find((c) => c.code === cmpCode)?.name || cmpCode
  const brnName = options.branches.find((b) => (!b.company_code || b.company_code === cmpCode) && b.code === brnCode)?.name || brnCode
  const saleBadgeText = saleType === "2" ? "เงินเชื่อ" : "เงินสด"


  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden text-xs">
        {/* Fixed Header */}
        <div className="shrink-0 px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
              {step === "confirm"
                ? `ยืนยันการบันทึก${config.title}`
                : isEditing
                  ? `แก้ไข${config.title} — ${activeEdit?.doc_no}`
                  : `เพิ่ม${config.title}ใหม่`}
            </h2>
            {config.showSaleTypeBadgeInForm && (
              <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 ${saleType === "2" ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300" : "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"}`}>
                ประเภท: {saleBadgeText}
              </span>
            )}
          </div>
          <div className="flex items-center bg-white dark:bg-slate-950 p-0.5 rounded border border-slate-300 dark:border-slate-700 h-7 shrink-0">
            <button type="button" disabled={step === "confirm"} onClick={() => setStatus("A")} className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer disabled:cursor-default ${status === "A" ? "bg-emerald-600 text-white" : "text-slate-600 dark:text-slate-400"}`}>ปกติ</button>
            <button type="button" disabled={step === "confirm"} onClick={() => setStatus("I")} className={`h-5 px-2.5 text-[11px] font-semibold rounded-xs cursor-pointer disabled:cursor-default ${status === "I" ? "bg-rose-600 text-white" : "text-slate-600 dark:text-slate-400"}`}>ยกเลิก</button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div ref={formRef} className="flex-1 overflow-y-auto p-4 space-y-3">
          {step === "edit" ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>บริษัท <span className="text-rose-500">*</span></label>
                <select value={cmpCode} disabled={isEditing} onChange={(e) => { setCmpCode(e.target.value); setBrnCode("") }} className={`${BASE_INPUT} ${errCls("company_code")}`}>
                  <option value="">-- เลือกบริษัท --</option>
                  {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>สาขา <span className="text-rose-500">*</span></label>
                <select value={brnCode} disabled={isEditing} onChange={(e) => setBrnCode(e.target.value)} className={`${BASE_INPUT} ${errCls("branch_code")}`}>
                  <option value="">-- เลือกสาขา --</option>
                  {availableBranches.map((b) => <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>)}
                </select>
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>{config.docNoLabel} <span className="text-rose-500">*</span></label>
                <div className="flex items-center gap-1 flex-1 min-w-0">
                  <input type="text" disabled={isEditing} value={docNo} onChange={(e) => setDocNo(e.target.value)} onKeyDown={handleFieldKeyDown} maxLength={config.docNoMaxLength} className={`${BASE_INPUT} font-mono ${errCls("doc_no")}`} />
                  {!isEditing && (
                    <button type="button" onClick={handleLookupDoc} disabled={lookingUp || !docNo.trim() || !brnCode.trim()} title="ตรวจสอบเลขที่เอกสาร (F2)" className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shrink-0 flex items-center gap-1 cursor-pointer disabled:opacity-40">
                      <Search className="w-3.5 h-3.5" />
                      <span className="text-[11px] font-semibold">F2</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>{config.docDateLabel} <span className="text-rose-500">*</span></label>
                <div className="flex-1 min-w-0">
                  <AS400DatePicker value={docDate} onChange={setDocDate} onKeyDown={handleFieldKeyDown} disabled={isDocDateDisabled} inputClassName={`font-mono ${errCls("doc_date")}`} />
                </div>
              </div>

              {config.showRecDateField && (
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={`${LBL_CLS} w-28 text-right`}>{config.recDateLabel} {config.requireRecDate && <span className="text-rose-500">*</span>}</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker value={recDate} onChange={setRecDate} onKeyDown={handleFieldKeyDown} inputClassName={`font-mono ${errCls("rec_date")}`} />
                  </div>
                </div>
              )}
              {config.saleTypeEditableInForm && (
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={`${LBL_CLS} w-28 text-right`}>ประเภทการขาย</label>
                  <select value={saleType} onChange={(e) => setSaleType(e.target.value)} className={BASE_INPUT}>
                    <option value="1">1 — เงินสด</option>
                    <option value="2">2 — เงินเชื่อ</option>
                  </select>
                </div>
              )}

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>{config.partyCodeLabel} {config.requirePartyCode && <span className="text-rose-500">*</span>}</label>
                <input type="text" value={partyCode} onChange={(e) => setPartyCode(e.target.value)} onKeyDown={handleFieldKeyDown} maxLength={config.partyCodeMaxLength} className={`${BASE_INPUT} font-mono ${errCls("party_code")}`} />
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>{config.refNoLabel} {config.requireRefNo && <span className="text-rose-500">*</span>}</label>
                <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} onKeyDown={handleFieldKeyDown} maxLength={config.refNoMaxLength} className={`${BASE_INPUT} font-mono ${errCls("ref_no")}`} />
              </div>

              <div className="md:col-span-12 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>{config.partyNameLabel} <span className="text-rose-500">*</span></label>
                <input type="text" value={partyName} onChange={(e) => setPartyName(e.target.value)} onKeyDown={handleFieldKeyDown} maxLength={config.partyNameMaxLength} className={`${BASE_INPUT} ${errCls("party_name")}`} />
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>ก่อนภาษี (บาท) {config.requireNonZeroBeforeVat && <span className="text-rose-500">*</span>}</label>
                <div className="flex-1 min-w-0">
                  <AS400AmountInput value={befVat} onChange={setBefVat} onKeyDown={handleFieldKeyDown} className={errCls("before_vat")} />
                </div>
              </div>
              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>ภาษีมูลค่าเพิ่ม</label>
                <div className="flex-1 min-w-0">
                  <AS400AmountInput value={vatAmt} onChange={setVatAmt} onKeyDown={handleFieldKeyDown} className={errCls("vat_amt")} />
                </div>
              </div>

              <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                <label className={`${LBL_CLS} w-28 text-right`}>ยอดรวมทั้งสิ้น</label>
                <div className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-end font-mono font-bold text-blue-700 dark:text-blue-400">
                  {fmtMoney(totalCalc)}
                </div>
              </div>

              {config.costFieldMode === "single" && (
                <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                  <label className={`${LBL_CLS} w-28 text-right`}>{config.singleCostLabel}</label>
                  <div className="flex-1 min-w-0">
                    <AS400AmountInput value={costAmt} onChange={setCostAmt} onKeyDown={handleFieldKeyDown} />
                  </div>
                </div>
              )}

              {config.costFieldMode === "split" && (
                <>
                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className={`${LBL_CLS} w-28 text-right`}>{config.partsCostLabel}</label>
                    <div className="flex-1 min-w-0">
                      <AS400AmountInput value={partsCost} onChange={setPartsCost} onKeyDown={handleFieldKeyDown} />
                    </div>
                  </div>
                  <div className="md:col-span-6 flex items-center gap-2 min-w-0">
                    <label className={`${LBL_CLS} w-28 text-right`}>{config.accCostLabel}</label>
                    <div className="flex-1 min-w-0">
                      <AS400AmountInput value={accCost} onChange={setAccCost} onKeyDown={handleFieldKeyDown} />
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-blue-800 dark:text-blue-300 font-bold text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>ตรวจสอบข้อมูลก่อนยืนยันการบันทึก (กด Enter เพื่อยืนยัน หรือ F12 เพื่อกลับไปแก้ไข)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                <div><span className="text-slate-500 dark:text-slate-400">บริษัท/สาขา:</span> <strong>{cmpCode} {cmpName} / {brnCode} {brnName}</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">สถานะเอกสาร:</span> <strong>{getStatusLabel(status)}</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">{config.docNoLabel}:</span> <strong className="font-mono">{docNo}</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">{config.docDateLabel}:</span> <strong className="font-mono">{docDate}</strong></div>
                {config.showRecDateField && <div><span className="text-slate-500 dark:text-slate-400">{config.recDateLabel}:</span> <strong className="font-mono">{recDate}</strong></div>}
                {(config.saleTypeEditableInForm || config.showSaleTypeBadgeInForm) && <div><span className="text-slate-500 dark:text-slate-400">ประเภทการขาย:</span> <strong>{saleBadgeText}</strong></div>}
                <div><span className="text-slate-500 dark:text-slate-400">{config.partyCodeLabel}:</span> <strong className="font-mono">{partyCode || "-"}</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">{config.refNoLabel}:</span> <strong className="font-mono">{refNo || "-"}</strong></div>
                <div className="md:col-span-2"><span className="text-slate-500 dark:text-slate-400">{config.partyNameLabel}:</span> <strong>{partyName}</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">ยอดก่อนภาษี:</span> <strong className="font-mono">{fmtMoney(befVat)} บาท</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">ภาษีมูลค่าเพิ่ม:</span> <strong className="font-mono">{fmtMoney(vatAmt)} บาท</strong></div>
                <div><span className="text-slate-500 dark:text-slate-400">ยอดรวมทั้งสิ้น:</span> <strong className="font-mono text-blue-700 dark:text-blue-400">{fmtMoney(totalCalc)} บาท</strong></div>
                {config.costFieldMode === "single" && <div><span className="text-slate-500 dark:text-slate-400">{config.singleCostLabel}:</span> <strong className="font-mono">{fmtMoney(costAmt)} บาท</strong></div>}
                {config.costFieldMode === "split" && (
                  <>
                    <div><span className="text-slate-500 dark:text-slate-400">{config.partsCostLabel}:</span> <strong className="font-mono">{fmtMoney(partsCost)} บาท</strong></div>
                    <div><span className="text-slate-500 dark:text-slate-400">{config.accCostLabel}:</span> <strong className="font-mono">{fmtMoney(accCost)} บาท</strong></div>
                  </>
                )}
              </div>
            </div>
          )}

          {lookupHint && (
            <div className="rounded border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 text-xs text-sky-800 dark:text-sky-300 font-medium">
              {lookupHint}
            </div>
          )}
          {isLocked && (
            <div className="rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-300 font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>งวดเดือนนี้ถูกประมวลผลโอนเข้าบัญชีแยกประเภทแล้ว ไม่สามารถบันทึกเปลี่ยนแปลงได้</span>
            </div>
          )}
          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="shrink-0 px-4 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            {step === "confirm" ? "Enter ยืนยันบันทึก • F12 กลับไปแก้ไข" : "F2 ตรวจสอบเลขที่เดิม • Enter ตรวจสอบข้อมูล • F12 ปิด"}
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={() => (step === "confirm" ? setStep("edit") : onClose())} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer">
              {step === "confirm" ? "กลับไปแก้ไข (F12)" : "ยกเลิก (F12)"}
            </button>
            {step === "edit" ? (
              <button type="button" disabled={isLocked} onClick={handleProceedConfirm} className="h-7 px-4 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                ตรวจสอบเพื่อบันทึก
              </button>
            ) : (
              <button type="button" disabled={saving || isLocked} onClick={handleSave} className="h-7 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูล (Enter)"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
