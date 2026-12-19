"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Printer,
  RefreshCw,
  Save,
} from "lucide-react"
import { formatDocNo } from "@/lib/utils"
import {
  CompanyOption,
  extractApiError,
  formatGlAccountCode,
  GL_API_BASE,
} from "../_shared/glUtils"
import {
  GlAccountLookupModal,
  GlPrefixLookupModal,
} from "../_shared/GlLookupModals"
import {
  GlCustomerLookupModal,
  GlDocCodeLookupModal,
  GlVendorLookupModal,
} from "../_shared/GlLinkingLookups"
import { Glm210HeaderCard } from "./Glm210HeaderCard"
import { Glm210LineTable } from "./Glm210LineTable"
import { Glm210SubLedgerModals } from "./Glm210SubLedgerModals"
import { Glm210PrintModal } from "./Glm210PrintModal"
import {
  createBlankLine,
  Glm210BranchOption,
  Glm210HeaderForm,
  Glm210LineForm,
  Glm210SubLedgerPayload,
  SubLedgerLinkType,
} from "./types"

interface Glm210EntryStepProps {
  initialHeader: Glm210HeaderForm
  initialLines: Glm210LineForm[]
  companies: CompanyOption[]
  branches: Glm210BranchOption[]
  years: string[]
  lockDateDmy: string
  onCompanyChange: (cmp: string) => void
  onBack: () => void
  onSaved: (message: string) => void
  onCancelled: (message: string) => void
}

function syncSubLedgerStatus(
  sl: Glm210SubLedgerPayload,
  nextStatus: "A" | "I"
): Glm210SubLedgerPayload {
  return {
    ...sl,
    status: nextStatus,
    ...(Array.isArray(sl.items)
      ? { items: sl.items.map((it) => ({ ...it, status: nextStatus })) }
      : {}),
    ...(Array.isArray(sl.asset_items)
      ? { asset_items: sl.asset_items.map((it) => ({ ...it, status: nextStatus })) }
      : {}),
    ...(Array.isArray(sl.prepaid_items)
      ? { prepaid_items: sl.prepaid_items.map((it) => ({ ...it, status: nextStatus })) }
      : {}),
  }
}

function applyLineStatusAutoSync(
  prev: Glm210LineForm[],
  idx: number,
  patch: Partial<Glm210LineForm>
): Glm210LineForm[] {
  const nextStatus = patch.status
  if (!nextStatus) {
    return prev.map((l, i) => (i === idx ? { ...l, ...patch } : l))
  }
  const target = prev[idx]
  if (!target) return prev

  const updatedTarget: Glm210LineForm = {
    ...target,
    ...patch,
    ...(target.sub_ledger && !patch.sub_ledger
      ? { sub_ledger: syncSubLedgerStatus(target.sub_ledger, nextStatus) }
      : {}),
  }

  const next = prev.map((l, i) => (i === idx ? updatedTarget : l))
  const tSl = updatedTarget.sub_ledger
  const isVatLink =
    (updatedTarget.link_type === "1" || updatedTarget.link_type === "2") &&
    Boolean(tSl)
  const tDocType = tSl?.items?.[0]?.doc_type || tSl?.doc_type
  if (!isVatLink || tDocType !== "1" || !tSl) return next

  const invNos = new Set<string>()
  const rawList = Array.isArray(tSl.items) && tSl.items.length > 0 ? tSl.items : [tSl]
  for (const it of rawList) {
    const no = (it.tax_invoice_no || "").trim().toUpperCase()
    if (no) invNos.add(no)
  }
  const vatRate = Number(tSl.items?.[0]?.vat_rate ?? tSl.vat_rate ?? 7) || 7
  const lineVatAmt = Math.max(
    Number(updatedTarget.debit || 0),
    Number(updatedTarget.credit || 0)
  )
  const sumItemsVat = Array.isArray(tSl.items)
    ? tSl.items.reduce((a, it) => a + Number(it.vat_amount || 0), 0)
    : Number(tSl.vat_amount || 0)
  const vatAmt = lineVatAmt > 0 ? lineVatAmt : sumItemsVat

  const isType4Line = (l: Glm210LineForm) =>
    l.status !== "I" &&
    l.link_type === updatedTarget.link_type &&
    Boolean(l.sub_ledger) &&
    (l.sub_ledger?.items?.[0]?.doc_type || l.sub_ledger?.doc_type) === "4"

  const type4Count = next.filter((l, i) => i !== idx && isType4Line(l)).length

  return next.map((other, i) => {
    if (i === idx || !isType4Line(other) || !other.sub_ledger) return other
    const oSl = other.sub_ledger
    const oInv = (
      oSl.items?.[0]?.tax_invoice_no ||
      oSl.tax_invoice_no ||
      ""
    )
      .trim()
      .toUpperCase()
    if (!(oInv && invNos.has(oInv)) && type4Count !== 1) return other

    const baseAmt = Number(oSl.items?.[0]?.base_amount ?? oSl.base_amount ?? 0)
    const oldOtherVat = Number(oSl.items?.[0]?.vat_amount ?? oSl.vat_amount ?? 0)
    const curOtherAmt = Math.max(Number(other.debit || 0), Number(other.credit || 0))
    const isCredit = Number(other.credit || 0) > 0

    if (nextStatus === "I") {
      const patchedSl: Glm210SubLedgerPayload = {
        ...oSl,
        has_vat: "N",
        vat_rate: 0,
        vat_amount: 0,
        ...(Array.isArray(oSl.items)
          ? {
              items: oSl.items.map((it) => ({
                ...it,
                has_vat: "N",
                vat_rate: 0,
                vat_amount: 0,
              })),
            }
          : {}),
      }
      const shouldAdjustAmt =
        baseAmt > 0 && Math.abs(curOtherAmt - (baseAmt + oldOtherVat)) < 0.02
      return {
        ...other,
        sub_ledger: patchedSl,
        ...(shouldAdjustAmt
          ? isCredit
            ? { credit: baseAmt, debit: 0 }
            : { debit: baseAmt, credit: 0 }
          : {}),
      }
    }

    const restoredRate = vatRate > 0 ? vatRate : 7
    const restoredVat =
      vatAmt > 0 ? vatAmt : Math.round(baseAmt * restoredRate) / 100
    const patchedSl: Glm210SubLedgerPayload = {
      ...oSl,
      has_vat: "Y",
      vat_rate: restoredRate,
      vat_amount: restoredVat,
      ...(Array.isArray(oSl.items)
        ? {
            items: oSl.items.map((it) => ({
              ...it,
              has_vat: "Y",
              vat_rate: restoredRate,
              vat_amount: restoredVat,
            })),
          }
        : {}),
    }
    const shouldAdjustAmt = baseAmt > 0 && Math.abs(curOtherAmt - baseAmt) < 0.02
    const totalWithVat = Math.round((baseAmt + restoredVat) * 100) / 100
    return {
      ...other,
      sub_ledger: patchedSl,
      ...(shouldAdjustAmt
        ? isCredit
          ? { credit: totalWithVat, debit: 0 }
          : { debit: totalWithVat, credit: 0 }
        : {}),
    }
  })
}

export function Glm210EntryStep({
  initialHeader,
  initialLines,
  companies,
  branches,
  years,
  lockDateDmy,
  onCompanyChange,
  onBack,
  onSaved,
  onCancelled,
}: Glm210EntryStepProps) {
  const [header, setHeader] = useState<Glm210HeaderForm>(initialHeader)
  const [lines, setLines] = useState<Glm210LineForm[]>(
    initialLines.length > 0
      ? initialLines
      : [createBlankLine(1), createBlankLine(2)]
  )
  const [saving, setSaving] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [loadingTemplate, setLoadingTemplate] = useState(false)

  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)
  const [errorLineIndex, setErrorLineIndex] = useState<number | null>(null)

  const [docLookupOpen, setDocLookupOpen] = useState(false)
  const [cpLookupMode, setCpLookupMode] = useState<"customer" | "vendor" | null>(
    null
  )
  const [prefixLineIdx, setPrefixLineIdx] = useState<number | null>(null)
  const [accountLineIdx, setAccountLineIdx] = useState<number | null>(null)
  const [subLedgerLineIdx, setSubLedgerLineIdx] = useState<number | null>(null)
  const [pendingSubLedgerType, setPendingSubLedgerType] = useState<SubLedgerLinkType | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)

  const isReadOnly = header.is_edit && !header.is_editable

  const clearError = useCallback((field?: string) => {
    if (!field) {
      setFormError(null)
      setErrorField(null)
      setErrorLineIndex(null)
      return
    }
    setErrorField((prev) => {
      if (prev === field) {
        setFormError(null)
        setErrorLineIndex(null)
        return null
      }
      return prev
    })
  }, [])

  const handleHeaderChange = (patch: Partial<Glm210HeaderForm>) => {
    setHeader((prev) => {
      const next = { ...prev, ...patch }
      if (patch.company_code && patch.company_code !== prev.company_code) {
        onCompanyChange(patch.company_code)
      }
      return next
    })
  }

  const handleUpdateLine = (idx: number, patch: Partial<Glm210LineForm>) => {
    setLines((prev) => applyLineStatusAutoSync(prev, idx, patch))
    if (errorLineIndex === idx) {
      setErrorLineIndex(null)
      setErrorField(null)
      setFormError(null)
    }
  }

  const handleAddLine = () => {
    setLines((prev) => [...prev, createBlankLine(prev.length + 1)])
  }

  const handleResequence = useCallback(() => {
    setLines((prev) => prev.map((l, i) => ({ ...l, seq_no: i + 1 })))
  }, [])

  const handleChangeSubLedgerType = useCallback(
    (idx: number, nextType: SubLedgerLinkType) => {
      if (nextType === "N") {
        handleUpdateLine(idx, { link_type: "N", sub_ledger: null })
        return
      }
      setPendingSubLedgerType(nextType)
      setSubLedgerLineIdx(idx)
    },
    []
  )

  const handleLoadTemplate = useCallback(async () => {
    if (isReadOnly || !header.doc_code.trim()) return
    setLoadingTemplate(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams({
        company_code: header.company_code,
        branch_code: header.branch_code,
        doc_code: header.doc_code.trim().toUpperCase(),
      })
      const res = await fetch(`${GL_API_BASE}/glm210/template?${qs.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถโหลดแบบฟอร์มได้"))
      }
      const items = Array.isArray(json?.items) ? json.items : []
      if (items.length === 0) {
        setFormError(
          `ไม่พบแบบฟอร์มการลงบัญชีสำหรับรหัสเอกสาร ${header.doc_code.trim().toUpperCase()}`
        )
        return
      }
      const mapped: Glm210LineForm[] = items.map(
        (it: Record<string, unknown>, idx: number) => ({
          ...createBlankLine(idx + 1),
          seq_no: Number(it.seq_no || idx + 1),
          prefix_code: String(it.prefix_code || ""),
          prefix_name: String(it.prefix_name || ""),
          account_code: String(it.account_code || ""),
          full_account_code: String(
            it.full_account_code ||
              formatGlAccountCode(String(it.account_code || ""))
          ),
          account_name: String(it.account_name || ""),
          narration: String(it.narration || ""),
        })
      )
      setLines(mapped)
      if (!header.narration.trim() && mapped[0]?.narration) {
        setHeader((prev) => ({
          ...prev,
          narration: prev.narration.trim() ? prev.narration : mapped[0].narration,
        }))
      }
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถโหลดแบบฟอร์มได้"))
    } finally {
      setLoadingTemplate(false)
    }
  }, [isReadOnly, header.company_code, header.branch_code, header.doc_code, header.narration])

  const buildSubLedgerApiPayload = (
    line: Glm210LineForm
  ): Record<string, unknown> | null => {
    if (line.link_type === "N" || !line.sub_ledger) return null
    const sl = line.sub_ledger
    const fallbackNarration = header.narration.trim() || line.narration || ""
    if ((line.link_type === "1" || line.link_type === "2") && Array.isArray(sl.items) && sl.items.length > 0) {
      return {
        link_type: line.link_type,
        doc_type: sl.doc_type || sl.items[0].doc_type || "1",
        items: sl.items,
      }
    }
    if (line.link_type === "3" || line.link_type === "4") {
      return {
        link_type: line.link_type,
        asset_items: Array.isArray(sl.asset_items) ? sl.asset_items : [],
        doc_type: sl.doc_type || "1",
        branch_code: sl.branch_code || header.branch_code,
        dept_code: sl.dept_code || "00",
        tax_invoice_no: sl.tax_invoice_no || "",
        tax_invoice_date: sl.tax_invoice_date || header.doc_date,
        partner_code: sl.partner_code || header.ref_code || "",
        account_code: sl.account_code || line.account_code,
        asset_group: sl.asset_group || "",
        asset_type: sl.asset_type || "",
        asset_serial: Number(sl.asset_serial || 0),
        dep_type: sl.dep_type || "101",
        start_date: sl.start_date || header.doc_date,
        useful_life: Number(sl.useful_life || 0),
        base_amount: Number(sl.base_amount || 0),
        salvage_value: Number(sl.salvage_value ?? 1),
        depreciated_amt: Number(sl.depreciated_amt || 0),
        asset_name: sl.asset_name || fallbackNarration,
        asset_desc2: sl.asset_desc2 || "",
        status: sl.status || line.status || "A",
      }
    }
    if (line.link_type === "5" || line.link_type === "6") {
      return {
        link_type: line.link_type,
        status: sl.status || line.status || "A",
        branch_code: sl.branch_code || header.branch_code,
        dept_code: sl.dept_code || "00",
        pay_date: sl.pay_date || sl.tax_invoice_date || header.doc_date,
        cert_date: sl.cert_date || sl.pay_date || header.doc_date,
        account_code: sl.account_code || line.account_code,
        account_name: sl.account_name || line.account_name,
        partner_code: sl.partner_code || header.ref_code || "",
        payee_name: sl.payee_name || sl.partner_name || header.ref_name || fallbackNarration,
        address1: sl.address1 || "",
        address2: sl.address2 || "",
        address3: sl.address3 || "",
        address4: sl.address4 || "",
        tax_id: sl.tax_id || "",
        wht_type: sl.wht_type || (line.link_type === "6" ? "R" : "B"),
        wht_doc_code: sl.wht_doc_code || "W53",
        expense_type: sl.expense_type || "",
        wht_rate: Number(sl.wht_rate ?? 3),
        base_amount: Number(sl.base_amount || 0),
        wht_amount: Number(sl.wht_amount || 0),
      }
    }
    if (line.link_type === "7") {
      return {
        link_type: "7",
        prefix_code: sl.prefix_code || line.prefix_code,
        account_code: sl.account_code || "",
        partner_code: sl.partner_code || header.ref_code || "",
        start_date: sl.start_date || header.doc_date,
        num_months: Number(sl.num_months || 1),
        narration: sl.narration || fallbackNarration,
        prepaid_items: Array.isArray(sl.prepaid_items) ? sl.prepaid_items : [],
      }
    }
    return null
  }

  const handleSave = useCallback(async () => {
    if (isReadOnly || saving) return
    setFormError(null)
    setErrorField(null)
    setErrorLineIndex(null)

    if (!header.doc_code.trim()) {
      setErrorField("doc_code")
      setFormError("กรุณาระบุรหัสเอกสาร")
      return
    }
    if (!header.doc_date.trim()) {
      setErrorField("doc_date")
      setFormError("กรุณาระบุวันที่เอกสาร")
      return
    }

    const nonBlankLines = lines.filter(
      (l) =>
        l.account_code.trim() ||
        l.prefix_code.trim() ||
        Number(l.debit) > 0 ||
        Number(l.credit) > 0 ||
        l.narration.trim()
    )
    if (nonBlankLines.length === 0) {
      setFormError("กรุณากรอกรายการลงบัญชีอย่างน้อย 2 บรรทัด")
      return
    }

    let totDr = 0
    let totCr = 0
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const hasContent =
        l.account_code.trim() ||
        l.prefix_code.trim() ||
        Number(l.debit) > 0 ||
        Number(l.credit) > 0 ||
        l.narration.trim()
      if (!hasContent) continue

      if (l.status !== "I") {
        if (!l.prefix_code.trim()) {
          setErrorLineIndex(i)
          setErrorField("prefix_code")
          setFormError(`บรรทัดที่ ${i + 1}: กรุณาระบุรหัสหน่วยงาน`)
          return
        }
        if (!l.account_code.trim()) {
          setErrorLineIndex(i)
          setErrorField("account_code")
          setFormError(`บรรทัดที่ ${i + 1}: กรุณาระบุรหัสบัญชี`)
          return
        }
        const dr = Number(l.debit || 0)
        const cr = Number(l.credit || 0)
        if ((dr <= 0 && cr <= 0) || (dr > 0 && cr > 0)) {
          setErrorLineIndex(i)
          setErrorField("amount")
          setFormError(
            `บรรทัดที่ ${i + 1}: กรุณาระบุยอดเงินด้านเดบิตหรือเครดิตเพียงด้านเดียวและต้องมากกว่า 0`
          )
          return
        }
        totDr += dr
        totCr += cr
      }
    }

    if (totDr <= 0 || Math.abs(totDr - totCr) >= 0.005) {
      setFormError("ยอดรวมเดบิตและยอดรวมเครดิตไม่สมดุล กรุณาตรวจสอบก่อนบันทึก")
      return
    }

    setSaving(true)
    try {
      const payload = {
        company_code: header.company_code,
        branch_code: header.branch_code,
        doc_code: header.doc_code.trim().toUpperCase(),
        doc_no: header.is_edit ? header.doc_no : 0,
        year: header.year,
        period: header.period,
        doc_date: header.doc_date.trim(),
        batch_no: Number(header.batch_no || 0),
        batch_amount: Number(header.batch_amount || 0),
        narration: header.narration.trim() || nonBlankLines[0]?.narration || "",
        ref_code: header.ref_code.trim().toUpperCase(),
        lines: nonBlankLines.map((l, idx) => ({
          seq_no: idx + 1,
          prefix_code: l.prefix_code.trim().toUpperCase(),
          account_code: l.account_code.trim().toUpperCase(),
          narration: header.narration.trim() || l.narration.trim(),
          cheque_no: l.cheque_no.trim().toUpperCase(),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          status: l.status || "A",
          link_type: l.link_type || "N",
          ref_code: l.sub_ledger?.partner_code || l.ref_code || header.ref_code.trim().toUpperCase(),
          ref_doc_code: l.ref_doc_code || "",
          ref_doc_no: l.sub_ledger?.tax_invoice_no || l.ref_doc_no || "",
          ref_date_formatted: l.sub_ledger?.tax_invoice_date || l.ref_date_formatted || "",
          sub_ledger: buildSubLedgerApiPayload(l),
        })),
      }

      const url = header.is_edit
        ? `${GL_API_BASE}/glm210/vouchers/${encodeURIComponent(header.company_code)}/${encodeURIComponent(header.branch_code)}/${encodeURIComponent(header.doc_code)}/${header.doc_no}`
        : `${GL_API_BASE}/glm210/vouchers`

      const res = await fetch(url, {
        method: header.is_edit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถบันทึกใบสำคัญได้"))
      }
      const docFmt = json.doc_no_formatted || formatDocNo(json.doc_no || header.doc_no)
      onSaved(
        json.message ||
          `บันทึกใบสำคัญเลขที่ ${payload.doc_code}-${docFmt} เรียบร้อยแล้ว`
      )
    } catch (err) {
      setFormError(extractApiError(err, "ไม่สามารถบันทึกใบสำคัญได้"))
    } finally {
      setSaving(false)
    }
  }, [isReadOnly, saving, header, lines, onSaved])

  const handleConfirmCancel = async () => {
    if (!header.is_edit || !header.is_cancellable || cancelling) return
    setCancelling(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams({ year: String(header.year) })
      const url = `${GL_API_BASE}/glm210/vouchers/${encodeURIComponent(header.company_code)}/${encodeURIComponent(header.branch_code)}/${encodeURIComponent(header.doc_code)}/${header.doc_no}/cancel?${qs.toString()}`
      const res = await fetch(url, { method: "POST" })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(extractApiError(json, "ไม่สามารถยกเลิกเอกสารได้"))
      }
      setCancelConfirmOpen(false)
      onCancelled(
        json.message ||
          `ยกเลิกใบสำคัญเลขที่ ${header.doc_code}-${formatDocNo(header.doc_no)} เรียบร้อยแล้ว`
      )
    } catch (err) {
      setCancelConfirmOpen(false)
      setFormError(extractApiError(err, "ไม่สามารถยกเลิกเอกสารได้"))
    } finally {
      setCancelling(false)
    }
  }

  const hasAnyModalOpen =
    docLookupOpen ||
    cpLookupMode !== null ||
    prefixLineIdx !== null ||
    accountLineIdx !== null ||
    subLedgerLineIdx !== null ||
    printModalOpen ||
    cancelConfirmOpen

  useEffect(() => {
    if (hasAnyModalOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F10" && !isReadOnly) {
        e.preventDefault()
        handleSave()
      } else if (e.key === "F9" && e.shiftKey && header.is_edit && header.is_cancellable && !isReadOnly) {
        e.preventDefault()
        setCancelConfirmOpen(true)
      } else if (e.key === "F9" && !e.shiftKey && !isReadOnly) {
        e.preventDefault()
        handleLoadTemplate()
      } else if (e.key === "F8" && header.is_edit && header.doc_no > 0) {
        e.preventDefault()
        setPrintModalOpen(true)
      } else if (e.key === "F12") {
        e.preventDefault()
        onBack()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [
    hasAnyModalOpen,
    isReadOnly,
    header.is_edit,
    header.is_cancellable,
    header.doc_no,
    handleSave,
    handleLoadTemplate,
    onBack,
  ])

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <Glm210HeaderCard
        header={header}
        onChange={handleHeaderChange}
        companies={companies}
        branches={branches}
        years={years}
        lockDateDmy={lockDateDmy}
        isReadOnly={isReadOnly}
        loadingTemplate={loadingTemplate}
        formError={formError}
        errorField={errorField}
        onClearError={clearError}
        onOpenDocLookup={() => setDocLookupOpen(true)}
        onOpenCounterpartyLookup={(mode) => setCpLookupMode(mode)}
        onLoadTemplate={handleLoadTemplate}
      />

      <Glm210LineTable
        companyCode={header.company_code}
        lines={lines}
        isReadOnly={isReadOnly}
        batchAmount={header.batch_amount}
        errorLineIndex={errorLineIndex}
        errorField={errorField}
        onUpdateLine={handleUpdateLine}
        onAddLine={handleAddLine}
        onResequence={handleResequence}
        onOpenPrefixLookup={(idx) => setPrefixLineIdx(idx)}
        onOpenAccountLookup={(idx) => setAccountLineIdx(idx)}
        onOpenSubLedger={(idx) => {
          setPendingSubLedgerType(null)
          setSubLedgerLineIdx(idx)
        }}
        onChangeSubLedgerType={handleChangeSubLedgerType}
      />

      {/* Pinned Footer (shrink-0) */}
      <div className="shrink-0 bg-card border-t border-border px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs select-none">
        <span className="text-[11px] text-slate-500">
          {isReadOnly
            ? "โหมดดูข้อมูลอย่างเดียว | F8: พิมพ์ใบสำคัญ | F12: กลับหน้ารายการ"
            : "F4: ค้นหาข้อมูลหลัก | F9: โหลดแบบฟอร์ม | F10: บันทึก | F12: กลับหน้ารายการ"}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          {!isReadOnly && (
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={handleSave}
              className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
            >
              {saving ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {saving ? "กำลังบันทึก..." : "บันทึก (F10)"}
            </Button>
          )}

          {header.is_edit && header.doc_no > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPrintModalOpen(true)}
              className="h-7 px-3 text-xs border-sky-300 text-sky-700 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300 gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              พิมพ์ใบสำคัญ (F8)
            </Button>
          )}

          {!isReadOnly && header.is_edit && header.is_cancellable && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setCancelConfirmOpen(true)}
              className="h-7 px-3 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 gap-1.5"
            >
              <Ban className="w-3.5 h-3.5" />
              ยกเลิกเอกสาร (F21)
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onBack}
            className="h-7 px-3 text-xs gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            กลับหน้ารายการ (F12)
          </Button>
        </div>
      </div>

      {/* F4 Lookup Modals */}
      <GlDocCodeLookupModal
        open={docLookupOpen}
        onOpenChange={setDocLookupOpen}
        onSelect={(item) => {
          handleHeaderChange({
            doc_code: item.code.slice(0, 3).toUpperCase(),
            doc_name: item.display_name || item.thai_name,
          })
          clearError("doc_code")
          setDocLookupOpen(false)
        }}
      />

      <GlCustomerLookupModal
        open={cpLookupMode === "customer"}
        onOpenChange={(o) => {
          if (!o) setCpLookupMode(null)
        }}
        onSelect={(item) => {
          handleHeaderChange({
            ref_code: item.code,
            ref_name: item.display_name || item.thai_name,
          })
          clearError("ref_code")
          setCpLookupMode(null)
        }}
      />

      <GlVendorLookupModal
        open={cpLookupMode === "vendor"}
        onOpenChange={(o) => {
          if (!o) setCpLookupMode(null)
        }}
        onSelect={(item) => {
          handleHeaderChange({
            ref_code: item.code,
            ref_name: item.display_name || item.thai_name,
          })
          clearError("ref_code")
          setCpLookupMode(null)
        }}
      />

      <GlPrefixLookupModal
        open={prefixLineIdx !== null}
        onOpenChange={(o) => {
          if (!o) setPrefixLineIdx(null)
        }}
        companyCode={header.company_code}
        onSelect={(item) => {
          if (prefixLineIdx !== null) {
            handleUpdateLine(prefixLineIdx, {
              prefix_code: item.prefix_code,
              prefix_name: item.display_name || item.thai_name,
            })
          }
          setPrefixLineIdx(null)
        }}
      />

      <GlAccountLookupModal
        open={accountLineIdx !== null}
        onOpenChange={(o) => {
          if (!o) setAccountLineIdx(null)
        }}
        companyCode={header.company_code}
        detailOnly={true}
        onSelect={(item) => {
          if (accountLineIdx !== null) {
            handleUpdateLine(accountLineIdx, {
              account_code: item.account_code,
              full_account_code: item.full_account_code,
              account_name: item.display_name || item.thai_name,
            })
          }
          setAccountLineIdx(null)
        }}
      />

      {/* Sub-Ledger Linkage Modal */}
      <Glm210SubLedgerModals
        open={subLedgerLineIdx !== null}
        onOpenChange={(o) => {
          if (!o) {
            setSubLedgerLineIdx(null)
            setPendingSubLedgerType(null)
          }
        }}
        line={subLedgerLineIdx !== null ? lines[subLedgerLineIdx] || null : null}
        initialLinkType={pendingSubLedgerType}
        companyCode={header.company_code}
        branchCode={header.branch_code}
        year={header.year}
        period={header.period}
        defaultDate={header.doc_date}
        defaultPartnerCode={header.ref_code}
        defaultPartnerName={header.ref_name}
        isReadOnly={isReadOnly}
        onSave={(lt: SubLedgerLinkType, payload: Glm210SubLedgerPayload | null) => {
          if (subLedgerLineIdx !== null) {
            handleUpdateLine(subLedgerLineIdx, {
              link_type: lt,
              sub_ledger: payload,
            })
          }
          setPendingSubLedgerType(null)
        }}
      />

      {/* Print Voucher Modal */}
      <Glm210PrintModal
        open={printModalOpen}
        onOpenChange={setPrintModalOpen}
        year={header.year}
        companyCode={header.company_code}
        branchCode={header.branch_code}
        docCode={header.doc_code}
        docNo={header.doc_no}
      />

      {/* Cancel Confirmation Dialog (showClose={false}, ZERO window.confirm!) */}
      <Dialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <DialogContent
          showClose={false}
          className="max-w-md w-[95vw] p-0 gap-0 overflow-hidden"
        >
          <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
            <DialogTitle className="text-sm font-bold text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ยืนยันการยกเลิกเอกสารใบสำคัญ
            </DialogTitle>
          </DialogHeader>
          <div className="p-4 text-xs text-slate-700 dark:text-slate-300 space-y-2">
            <p>
              คุณต้องการยกเลิกใบสำคัญเลขที่{" "}
              <strong className="font-mono text-rose-700 dark:text-rose-400">
                {header.doc_code}-{formatDocNo(header.doc_no)}
              </strong>{" "}
              ลงวันที่{" "}
              <strong className="font-mono">{header.doc_date}</strong> ใช่หรือไม่?
            </p>
            <p className="text-[11px] text-slate-500">
              เมื่อยกเลิกแล้ว สถานะเอกสารจะเปลี่ยนเป็น &ldquo;ยกเลิก&rdquo;
              และจะไม่สามารถแก้ไขกลับคืนได้
            </p>
          </div>
          <DialogFooter className="px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row justify-end gap-2">
            <Button
              type="button"
              size="sm"
              disabled={cancelling}
              onClick={handleConfirmCancel}
              className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              {cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={cancelling}
              onClick={() => setCancelConfirmOpen(false)}
              className="h-7 px-3 text-xs"
            >
              ไม่ยกเลิก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
