"use client"

import React, { useCallback, useEffect, useState } from "react"
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AllocDraft,
  fmtMoney,
  getCurrentPeriodMmyy,
  getTodayDmy,
  OpenReceivableRow,
  Rgm260GlLine,
  Rgm260Options,
  Rgm260ReceiptDetail,
} from "./types"
import { CustomerHit, Rgm260CustomerModal, Rgm260GlAccountModal } from "./Rgm260LookupModals"
import { Rgm260Step1Header } from "./Rgm260Step1Header"
import { Rgm260Step2Alloc } from "./Rgm260Step2Alloc"
import { Rgm260Step3Gl } from "./Rgm260Step3Gl"

interface Props {
  options: Rgm260Options
  editDetail: Rgm260ReceiptDetail | null
  onCancel: () => void
  onSaved: (msg: string) => void
}

export function Rgm260EntryView({ options, editDetail, onCancel, onSaved }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [companyCode, setCompanyCode] = useState(editDetail?.company_code || "88")
  const [branchCode, setBranchCode] = useState(editDetail?.branch_code || "00")
  const [periodMmyy, setPeriodMmyy] = useState(editDetail?.period_mmyy || getCurrentPeriodMmyy())
  const [receiptDate, setReceiptDate] = useState(editDetail?.receipt_date || getTodayDmy())
  const [previewDocNo, setPreviewDocNo] = useState(editDetail?.doc_no_fmt || "")
  const [custType, setCustType] = useState(editDetail?.customer_type || "1")
  const [customerCode, setCustomerCode] = useState(editDetail?.customer_code || "")
  const [customerName, setCustomerName] = useState(editDetail?.customer_name || "")
  const [customerAddress, setCustomerAddress] = useState(
    editDetail ? [editDetail.print_extras.addr1, editDetail.print_extras.addr2].filter(Boolean).join(" ") : ""
  )
  const [paymentMethod, setPaymentMethod] = useState(editDetail?.payment_method || "1")
  const [amount, setAmount] = useState(editDetail ? String(editDetail.amount) : "")
  const [payInType, setPayInType] = useState(editDetail?.pay_in_type || "")
  const [bankCode, setBankCode] = useState(editDetail?.bank_code || options.cash_bank_by_branch["00"] || "PTC")
  const [chequeNo, setChequeNo] = useState(editDetail?.cheque_no || "")
  const [chequeDueDate, setChequeDueDate] = useState(editDetail?.cheque_due_date || "")
  const [refTransferNo, setRefTransferNo] = useState(editDetail?.ref_transfer_no || "")
  const [notes, setNotes] = useState(editDetail?.notes || "")

  const [seqFilter, setSeqFilter] = useState(companyCode === "88" ? "2" : "ALL")
  const [openReceivables, setOpenReceivables] = useState<OpenReceivableRow[]>([])
  const [loadingReceivables, setLoadingReceivables] = useState(false)
  const [allocations, setAllocations] = useState<AllocDraft[]>(
    editDetail
      ? editDetail.allocations.map((a) => ({
          department: a.department,
          ref_year: editDetail.yar,
          ref_dcd: a.ref_dcd || "102",
          ref_doc_no: a.ref_doc_no,
          ref_seq: a.ref_seq,
          ref_date: a.ref_date,
          receipt_type: a.receipt_type,
          amount: String(a.amount),
          is_advance: a.is_advance,
          label: a.is_advance ? "รับเงินล่วงหน้า" : `ใบคำขอ ${a.ref_doc_no}/${a.ref_seq}`,
        }))
      : []
  )
  const [glLines, setGlLines] = useState<Rgm260GlLine[]>(editDetail?.gl_lines || [])

  const [custModalOpen, setCustModalOpen] = useState(false)
  const [glModalIdx, setGlModalIdx] = useState<number | null>(null)
  const [glModalInitQ, setGlModalInitQ] = useState("")
  const [formError, setFormError] = useState("")
  const [errFields, setErrFields] = useState<Set<string>>(new Set())
  const [saving, setSaving] = useState(false)

  const clearErr = useCallback((k: string) => {
    setErrFields((prev) => {
      if (!prev.has(k)) return prev
      const n = new Set(prev)
      n.delete(k)
      return n
    })
  }, [])

  useEffect(() => {
    if (editDetail) return
    const parts = receiptDate.split("/")
    if (parts.length !== 3) return
    const mm = parseInt(parts[1], 10)
    const yy = parseInt(parts[2], 10)
    if (!mm || !yy) return
    setPeriodMmyy(`${String(mm).padStart(2, "0")}/${String(yy).padStart(2, "0")}`)
    fetch(`/api/v1/registration/rgm260c/preview-no?yy=${yy}&company_code=${companyCode}&branch_code=${branchCode}&month=${mm}`)
      .then((r) => r.json())
      .then((d) => { if (d.doc_no_fmt) setPreviewDocNo(d.doc_no_fmt) })
      .catch(() => {})
  }, [editDetail, companyCode, branchCode, receiptDate])

  useEffect(() => {
    if (!editDetail && paymentMethod === "1") {
      setBankCode(options.cash_bank_by_branch[branchCode] || "PTC")
      setPayInType("")
      setChequeNo("")
      setChequeDueDate("")
    }
  }, [editDetail, paymentMethod, branchCode, options.cash_bank_by_branch])

  const fetchReceivables = useCallback(async (seq: string) => {
    setLoadingReceivables(true)
    try {
      const res = await fetch(
        `/api/v1/registration/rgm260c/open-receivables?company_code=${companyCode}&branch_code=${branchCode}&customer_code=${encodeURIComponent(customerCode.trim())}&seq=${seq}`
      )
      const data = await res.json()
      setOpenReceivables(data.items || [])
    } catch {
      setOpenReceivables([])
    } finally {
      setLoadingReceivables(false)
    }
  }, [companyCode, branchCode, customerCode])

  const buildPayload = useCallback(() => ({
    is_edit: Boolean(editDetail),
    doc_no: editDetail?.doc_no || null,
    company_code: companyCode,
    branch_code: branchCode,
    period_mmyy: periodMmyy,
    receipt_date: receiptDate,
    customer_type: companyCode === "88" ? "1" : custType,
    customer_code: customerCode.trim(),
    payment_method: paymentMethod,
    amount: parseFloat(amount) || 0,
    pay_in_type: payInType,
    bank_code: bankCode,
    cheque_no: chequeNo,
    cheque_due_date: chequeDueDate,
    ref_transfer_no: refTransferNo,
    notes,
    allocations: allocations.map((a) => ({
      department: a.department,
      ref_year: a.ref_year,
      ref_dcd: a.ref_dcd,
      ref_doc_no: a.ref_doc_no,
      ref_seq: a.ref_seq,
      ref_date: a.ref_date,
      receipt_type: a.receipt_type,
      amount: parseFloat(a.amount) || 0,
      is_advance: a.is_advance,
    })),
    gl_lines: step === 3 && glLines.length > 0 ? glLines : null,
  }), [editDetail, companyCode, branchCode, periodMmyy, receiptDate, custType, customerCode, paymentMethod, amount, payInType, bankCode, chequeNo, chequeDueDate, refTransferNo, notes, allocations, step, glLines])

  const loadReceivablesAndGoStep2 = useCallback(async () => {
    setFormError("")
    const errs = new Set<string>()
    if (!receiptDate.trim()) errs.add("receiptDate")
    if (!periodMmyy.trim()) errs.add("periodMmyy")
    if (!customerCode.trim()) errs.add("customer")
    const amtNum = parseFloat(amount)
    if (!amtNum || amtNum <= 0) errs.add("amount")
    if (!bankCode.trim()) errs.add("bankCode")
    if (paymentMethod === "2" || paymentMethod === "3") {
      if (!payInType) errs.add("payInType")
      if (!chequeNo.trim()) errs.add("chequeNo")
      if (!chequeDueDate.trim()) errs.add("chequeDueDate")
    }
    if (errs.size > 0) {
      setErrFields(errs)
      if (errs.has("customer")) return setFormError("กรุณาเลือกรหัสลูกค้าก่อนดำเนินการต่อ")
      if (errs.has("amount")) return setFormError("จำนวนเงินรับต้องมากกว่า 0")
      if (errs.has("bankCode")) return setFormError("กรุณาระบุรหัสธนาคาร / บัญชีเงินสด")
      if (errs.has("payInType") || errs.has("chequeNo") || errs.has("chequeDueDate")) {
        return setFormError("กรุณากรอกประเภทในเขต/ต่างจังหวัด เลขที่เช็ค/โอน และวันครบกำหนดให้ครบถ้วน")
      }
      return setFormError("กรุณากรอกข้อมูลหัวเอกสารที่จำเป็นให้ครบถ้วน")
    }
    setErrFields(new Set())
    const nextSeq = companyCode === "88" ? "2" : "ALL"
    setSeqFilter(nextSeq)
    await fetchReceivables(nextSeq)
    setStep(2)
  }, [receiptDate, periodMmyy, customerCode, amount, bankCode, paymentMethod, payInType, chequeNo, chequeDueDate, companyCode, fetchReceivables])

  const goStep3 = useCallback(async () => {
    setFormError("")
    if (allocations.length === 0) {
      return setFormError("กรุณาเพิ่มรายการตัดยอดหรือรายการรับเงินล่วงหน้าอย่างน้อย 1 รายการ")
    }
    const headerAmt = parseFloat(amount) || 0
    if (companyCode === "88") {
      const bad = allocations.find((a) => Math.abs((parseFloat(a.amount) || 0) - headerAmt) >= 0.01)
      if (bad) {
        return setFormError(`ระบบบริษัท 88 กำหนดให้จำนวนเงินตัดยอด (${fmtMoney(parseFloat(bad.amount) || 0)}) ต้องเท่ากับจำนวนเงินรับ (${fmtMoney(headerAmt)})`)
      }
    }
    const res = await fetch("/api/v1/registration/rgm260c/preview-gl", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload()),
    })
    const data = await res.json()
    if (!res.ok) return setFormError(data.detail || "ไม่สามารถสร้างรายการบัญชีอัตโนมัติได้")
    setGlLines((data.lines || []).map((l: Rgm260GlLine) => ({ ...l, sts: l.sts || "A", link: l.link || "N" })))
    setStep(3)
  }, [allocations, amount, companyCode, buildPayload])

  const handleSave = useCallback(async () => {
    setFormError("")
    const active = glLines.filter((g) => (g.sts || "A") !== "I")
    const dr = active.filter((g) => g.dcr === "D").reduce((s, g) => s + Number(g.amount || 0), 0)
    const cr = active.filter((g) => g.dcr === "C").reduce((s, g) => s + Number(g.amount || 0), 0)
    if (Math.abs(dr - cr) >= 0.01) {
      return setFormError(`ยอดเดบิต (${fmtMoney(dr)}) ไม่เท่ากับเครดิต (${fmtMoney(cr)})`)
    }
    setSaving(true)
    try {
      const res = await fetch("/api/v1/registration/rgm260c/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกใบรับเงินแทนได้")
        setSaving(false)
        return
      }
      onSaved(data.message || "บันทึกใบรับเงินแทนเรียบร้อยแล้ว")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
      setSaving(false)
    }
  }, [glLines, buildPayload, onSaved])

  useEffect(() => {
    if (custModalOpen || glModalIdx !== null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12") {
        e.preventDefault()
        if (step === 1) onCancel()
        else if (step === 2) setStep(1)
        else setStep(2)
      } else if (e.key === "F1") {
        e.preventDefault()
        if (step === 1) loadReceivablesAndGoStep2()
        else if (step === 2) goStep3()
      } else if (e.key === "F10" && step === 3 && !saving) {
        e.preventDefault()
        handleSave()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [step, saving, custModalOpen, glModalIdx, onCancel, loadReceivablesAndGoStep2, goStep3, handleSave])

  const activeGl = glLines.filter((g) => (g.sts || "A") !== "I")
  const glDr = activeGl.filter((g) => g.dcr === "D").reduce((s, g) => s + Number(g.amount || 0), 0)
  const glCr = activeGl.filter((g) => g.dcr === "C").reduce((s, g) => s + Number(g.amount || 0), 0)
  const glBalanced = Math.abs(glDr - glCr) < 0.01

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden text-xs bg-slate-50/40">
      <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            {editDetail ? `แก้ไขใบรับเงินแทนทะเบียน เลขที่ ${editDetail.doc_no_fmt}` : "บันทึกใบรับเงินแทนทะเบียนใหม่"}
          </h1>
          <p className="text-[11px] text-slate-500">
            เลขที่เอกสาร: <span className="font-mono font-semibold text-slate-700">{previewDocNo || "-"}</span> · วันปิดงวด: {options.lock_date || "-"}
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          {([1, 2, 3] as const).map((sNum) => (
            <span
              key={sNum}
              className={`px-2.5 py-0.5 rounded-full border ${step === sNum ? "bg-emerald-600 text-white border-emerald-600" : step > sNum ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-white text-slate-500 border-slate-200"}`}
            >
              {sNum === 1 ? "1. หัวเอกสาร" : sNum === 2 ? "2. ตัดยอดค้างรับ" : "3. ลงบัญชี"}
            </span>
          ))}
        </div>
      </div>

      {formError && (
        <div className="mx-4 mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden p-3 flex flex-col">
        {step === 1 && (
          <div className="overflow-y-auto flex-1 min-h-0">
            <Rgm260Step1Header
              options={options} editDetail={editDetail}
              companyCode={companyCode} setCompanyCode={setCompanyCode}
              branchCode={branchCode} setBranchCode={setBranchCode}
              periodMmyy={periodMmyy} setPeriodMmyy={setPeriodMmyy}
              receiptDate={receiptDate} setReceiptDate={setReceiptDate}
              custType={custType} setCustType={setCustType}
              customerCode={customerCode} setCustomerCode={setCustomerCode}
              customerName={customerName} setCustomerName={setCustomerName}
              customerAddress={customerAddress} setCustomerAddress={setCustomerAddress}
              paymentMethod={paymentMethod} setPaymentMethod={setPaymentMethod}
              amount={amount} setAmount={setAmount}
              payInType={payInType} setPayInType={setPayInType}
              bankCode={bankCode} setBankCode={setBankCode}
              chequeNo={chequeNo} setChequeNo={setChequeNo}
              chequeDueDate={chequeDueDate} setChequeDueDate={setChequeDueDate}
              refTransferNo={refTransferNo} setRefTransferNo={setRefTransferNo}
              notes={notes} setNotes={setNotes}
              errFields={errFields} clearErr={clearErr}
              onOpenCustomerModal={() => setCustModalOpen(true)}
            />
          </div>
        )}

        {step === 2 && (
          <Rgm260Step2Alloc
            options={options} companyCode={companyCode} customerName={customerName}
            headerAmount={parseFloat(amount) || 0}
            seqFilter={seqFilter}
            onChangeSeqFilter={(seq) => { setSeqFilter(seq); fetchReceivables(seq) }}
            openReceivables={openReceivables} loadingReceivables={loadingReceivables}
            allocations={allocations} setAllocations={setAllocations}
            onSetError={setFormError}
          />
        )}

        {step === 3 && (
          <Rgm260Step3Gl
            companyCode={companyCode} branchCode={branchCode} notes={notes} chequeNo={chequeNo}
            glLines={glLines} setGlLines={setGlLines}
            onOpenGlModal={(idx, q) => { setGlModalInitQ(q); setGlModalIdx(idx) }}
          />
        )}
      </div>

      <div className="px-4 py-2 bg-white border-t border-slate-200 flex items-center justify-between gap-2 overflow-x-auto whitespace-nowrap shrink-0">
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => (step === 1 ? onCancel() : setStep(step === 3 ? 2 : 1))}>
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> {step === 1 ? "กลับหน้ารายการ (F12)" : `ย้อนกลับขั้นที่ ${step - 1} (F12)`}
        </Button>
        <div className="flex items-center gap-2">
          {step === 1 && (
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={loadReceivablesAndGoStep2}>
              ถัดไป: ตัดยอดค้างรับ (F1) <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          )}
          {step === 2 && (
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={goStep3}>
              ถัดไป: ตรวจสอบลงบัญชี (F1) <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          )}
          {step === 3 && (
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSave} disabled={saving || !glBalanced}>
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> {saving ? "กำลังบันทึก..." : "ยืนยันบันทึก (F10)"}
            </Button>
          )}
        </div>
      </div>

      <Rgm260CustomerModal
        open={custModalOpen}
        companyCode={companyCode}
        initialGroup={custType === "2" ? "CORPORATE" : "INDIVIDUAL"}
        onClose={() => setCustModalOpen(false)}
        onSelect={(c: CustomerHit) => {
          setCustomerCode(c.customer_code)
          setCustomerName(c.customer_name)
          if (companyCode !== "88") setCustType(c.customer_group === "CORPORATE" ? "2" : "1")
          setCustModalOpen(false)
          clearErr("customer")
        }}
      />

      <Rgm260GlAccountModal
        open={glModalIdx !== null}
        companyCode={companyCode}
        initialQuery={glModalInitQ}
        onClose={() => setGlModalIdx(null)}
        onSelect={(acc) => {
          if (glModalIdx !== null) {
            setGlLines((p) => p.map((x, i) => (i === glModalIdx ? { ...x, acct_code: acc.acct_code, acct_name: acc.acct_name } : x)))
          }
          setGlModalIdx(null)
        }}
      />
    </div>
  )
}
