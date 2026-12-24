"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  fmtMoney,
  getCurrentPeriodMmyy,
  getTodayDmy,
  OpenReceivableRow,
  Rgm260GlLine,
  Rgm260Options,
  Rgm260ReceiptDetail,
} from "./types"

interface AllocDraft {
  department: string
  ref_year: number
  ref_dcd: string
  ref_doc_no: number
  ref_seq: number
  ref_date: string
  receipt_type: string
  amount: string
  is_advance: boolean
  label: string
}

interface Props {
  options: Rgm260Options
  editDetail: Rgm260ReceiptDetail | null
  onCancel: () => void
  onSaved: (msg: string) => void
}

const ERR_CLS = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700"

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
  const [paymentMethod, setPaymentMethod] = useState(editDetail?.payment_method || "1")
  const [amount, setAmount] = useState(editDetail ? String(editDetail.amount) : "")
  const [payInType, setPayInType] = useState(editDetail?.pay_in_type || "")
  const [bankCode, setBankCode] = useState(editDetail?.bank_code || options.cash_bank_by_branch["00"] || "PTC")
  const [chequeNo, setChequeNo] = useState(editDetail?.cheque_no || "")
  const [chequeDueDate, setChequeDueDate] = useState(editDetail?.cheque_due_date || "")
  const [refTransferNo, setRefTransferNo] = useState(editDetail?.ref_transfer_no || "")
  const [notes, setNotes] = useState(editDetail?.notes || "")

  const [openReceivables, setOpenReceivables] = useState<OpenReceivableRow[]>([])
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
          label: a.is_advance ? "รับเงินล่วงหน้า" : `ใบคำขอ ${a.ref_doc_no}`,
        }))
      : []
  )
  const [glLines, setGlLines] = useState<Rgm260GlLine[]>(editDetail?.gl_lines || [])

  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custQuery, setCustQuery] = useState("")
  const [custResults, setCustResults] = useState<{ customer_code: string; customer_name: string; customer_group: string }[]>([])

  const [glModalIdx, setGlModalIdx] = useState<number | null>(null)
  const [glQuery, setGlQuery] = useState("")
  const [glResults, setGlResults] = useState<{ acct_code: string; acct_name: string }[]>([])

  useEffect(() => {
    if (glModalIdx === null) return
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/v1/registration/rgm260c/gl-accounts?company_code=${companyCode}&q=${encodeURIComponent(glQuery)}&limit=40`
        )
        const d = await res.json()
        setGlResults(d.items || [])
      } catch {
        setGlResults([])
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [glModalIdx, glQuery, companyCode])

  const [formError, setFormError] = useState("")
  const [errField, setErrField] = useState("")
  const [saving, setSaving] = useState(false)

  const branchChoices = options.branches.filter((b) => b.company_code === companyCode)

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
      .then((d) => {
        if (d.doc_no_fmt) setPreviewDocNo(d.doc_no_fmt)
      })
      .catch(() => {})
  }, [editDetail, companyCode, branchCode, receiptDate])

  useEffect(() => {
    if (!editDetail && paymentMethod === "1") {
      setBankCode(options.cash_bank_by_branch[branchCode] || "SB0")
      setPayInType("")
      setChequeNo("")
      setChequeDueDate("")
    }
  }, [editDetail, paymentMethod, branchCode, options.cash_bank_by_branch])

  const searchCustomers = useCallback(async (qStr: string) => {
    const grp = custType === "1" ? "INDIVIDUAL" : "CORPORATE"
    const res = await fetch(`/api/v1/registration/lookups/customers?q=${encodeURIComponent(qStr)}&customer_group=${grp}&limit=40`)
    const data = await res.json()
    setCustResults(data.items || [])
  }, [custType])

  useEffect(() => {
    if (custModalOpen) searchCustomers(custQuery)
  }, [custModalOpen, custQuery, searchCustomers])

  const loadReceivablesAndGoStep2 = async () => {
    setFormError("")
    setErrField("")
    if (!customerCode.trim()) {
      setErrField("customer")
      return setFormError("กรุณาเลือกรหัสลูกค้าก่อนดำเนินการต่อ")
    }
    const amtNum = parseFloat(amount)
    if (!amtNum || amtNum <= 0) {
      setErrField("amount")
      return setFormError("จำนวนเงินรับต้องมากกว่า 0")
    }
    if ((paymentMethod === "2" || paymentMethod === "3") && (!payInType || !chequeNo.trim() || !chequeDueDate.trim())) {
      setErrField("cheque")
      return setFormError("กรุณากรอกประเภทในเขต/ต่างจังหวัด เลขที่เช็ค/โอน และวันครบกำหนดให้ครบถ้วน")
    }
    const res = await fetch(
      `/api/v1/registration/rgm260c/open-receivables?company_code=${companyCode}&branch_code=${branchCode}&customer_code=${encodeURIComponent(customerCode.trim())}`
    )
    const data = await res.json()
    setOpenReceivables(data.items || [])
    setStep(2)
  }

  const addReceivableLine = (row: OpenReceivableRow) => {
    if (allocations.some((a) => a.ref_doc_no === row.ref_doc_no && a.ref_seq === row.ref_seq && !a.is_advance)) return
    setAllocations((prev) => [
      ...prev,
      {
        department: row.department || "01",
        ref_year: row.ref_year,
        ref_dcd: row.ref_dcd,
        ref_doc_no: row.ref_doc_no,
        ref_seq: row.ref_seq,
        ref_date: row.ref_date,
        receipt_type: "04",
        amount: String(row.balance),
        is_advance: false,
        label: `ใบคำขอ ${row.ref_doc_no} (${row.model_name || row.chassis_no})`,
      },
    ])
  }

  const addAdvanceLine = () => {
    const remaining = Math.max(0, (parseFloat(amount) || 0) - allocations.reduce((s, a) => s + (parseFloat(a.amount) || 0), 0))
    setAllocations((prev) => [
      ...prev,
      {
        department: "01",
        ref_year: 0,
        ref_dcd: "",
        ref_doc_no: 0,
        ref_seq: 0,
        ref_date: "",
        receipt_type: "04",
        amount: String(remaining || parseFloat(amount) || 0),
        is_advance: true,
        label: "รับเงินล่วงหน้า (ไม่อ้างอิงใบคำขอ)",
      },
    ])
  }


  const buildPayload = () => ({
    is_edit: Boolean(editDetail),
    doc_no: editDetail?.doc_no || null,
    company_code: companyCode,
    branch_code: branchCode,
    period_mmyy: periodMmyy,
    receipt_date: receiptDate,
    customer_type: custType,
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
  })

  const goStep3 = async () => {
    setFormError("")
    if (allocations.length === 0) {
      return setFormError("กรุณาเพิ่มรายการตัดยอดหรือรายการรับเงินล่วงหน้าอย่างน้อย 1 รายการ")
    }
    const res = await fetch("/api/v1/registration/rgm260c/preview-gl", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload()),
    })
    const data = await res.json()
    if (!res.ok) return setFormError(data.detail || "ไม่สามารถสร้างรายการบัญชีอัตโนมัติได้")
    setGlLines(data.lines || [])
    setStep(3)
  }

  const handleSave = async () => {
    setFormError("")
    const dr = glLines.filter((g) => g.dcr === "D").reduce((s, g) => s + Number(g.amount || 0), 0)
    const cr = glLines.filter((g) => g.dcr === "C").reduce((s, g) => s + Number(g.amount || 0), 0)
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
  }

  const allocTotal = allocations.reduce((s, a) => {
    const rt = options.receipt_types.find((t) => t.code === a.receipt_type)
    const val = parseFloat(a.amount) || 0
    return s + (rt?.is_cpn ? -val : val)
  }, 0)
  const glDr = glLines.filter((g) => g.dcr === "D").reduce((s, g) => s + Number(g.amount || 0), 0)
  const glCr = glLines.filter((g) => g.dcr === "C").reduce((s, g) => s + Number(g.amount || 0), 0)
  const glDiff = Math.round((glDr - glCr) * 100) / 100

  return (
    <div className="p-4 max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h1 className="text-base font-bold text-slate-900">
            {editDetail ? `แก้ไขใบรับเงินแทนเลขที่ ${editDetail.doc_no_fmt}` : "บันทึกใบรับเงินแทนทะเบียนใหม่"}
          </h1>
          <p className="text-xs text-slate-500">เลขที่เอกสารประมาณการ: {previewDocNo || "-"} · วันปิดงวด: {options.lock_date || "-"}</p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          {([1, 2, 3] as const).map((sNum) => (
            <span
              key={sNum}
              className={`px-3 py-1 rounded-full border ${step === sNum ? "bg-emerald-600 text-white border-emerald-600" : step > sNum ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-white text-slate-500 border-slate-200"}`}
            >
              {sNum === 1 ? "1. หัวเอกสาร" : sNum === 2 ? "2. ตัดยอดค้างรับ" : "3. ลงบัญชี"}
            </span>
          ))}
        </div>
      </div>

      {formError && (
        <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {step === 1 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-sm text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">บริษัท</label>
              <select disabled={Boolean(editDetail)} value={companyCode} onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("00") }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                {options.companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">สาขา</label>
              <select disabled={Boolean(editDetail)} value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                {branchChoices.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันที่รับเงิน *</label>
              <div className="flex-1 min-w-0"><AS400DatePicker value={receiptDate} onChange={setReceiptDate} className="w-full h-7" /></div>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">งวดบัญชี</label>
              <Input value={periodMmyy} onChange={(e) => setPeriodMmyy(e.target.value)} placeholder="ดด/ปป" className="h-7 flex-1 min-w-0 text-xs font-mono" />
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ประเภทลูกค้า</label>
              <select value={custType} onChange={(e) => setCustType(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="1">บุคคลธรรมดา</option>
                <option value="2">นิติบุคคล / บริษัท</option>
              </select>
            </div>
            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">รหัสลูกค้า *</label>
              <Input
                value={customerCode}
                onChange={(e) => { setCustomerCode(e.target.value); if (errField === "customer") setErrField("") }}
                placeholder="รหัสลูกค้า"
                className={`h-7 text-xs font-mono w-28 shrink-0 ${errField === "customer" ? ERR_CLS : ""}`}
              />
              <Input value={customerName} readOnly placeholder="ชื่อลูกค้า" className="h-7 text-xs bg-slate-50 flex-1 min-w-0" />
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs shrink-0" onClick={() => setCustModalOpen(true)}>
                <Search className="w-3.5 h-3.5 mr-1" /> ค้นหา
              </Button>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ยอดรับรวม *</label>
              <AS400AmountInput
                value={parseFloat(amount) || 0}
                onChange={(val) => { setAmount(String(val)); if (errField === "amount") setErrField("") }}
                className={`h-7 flex-1 min-w-0 text-xs text-right font-semibold ${errField === "amount" ? ERR_CLS : ""}`}
              />
            </div>

            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วิธีรับเงิน</label>
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="1">เงินสด</option>
                <option value="2">โอนเงิน</option>
                <option value="3">เช็ค</option>
                <option value="4">บัตรเครดิต</option>
              </select>
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">ธนาคาร/บัญชี *</label>
              <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-2 bg-white text-xs">
                <option value="">-- เลือกบัญชี --</option>
                {options.banks.map((bk) => <option key={bk.code} value={bk.code}>{bk.code} — {bk.name}</option>)}
              </select>
            </div>
            {(paymentMethod === "2" || paymentMethod === "3") && (
              <>
                <div className="md:col-span-2 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เขต *</label>
                  <select value={payInType} onChange={(e) => setPayInType(e.target.value)} className={`h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs ${errField === "cheque" ? ERR_CLS : ""}`}>
                    <option value="">เลือก</option>
                    <option value="L">ในเขต</option>
                    <option value="U">ต่างจังหวัด</option>
                  </select>
                </div>
                <div className="md:col-span-2 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขเช็ค *</label>
                  <Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} className={`h-7 flex-1 min-w-0 text-xs font-mono ${errField === "cheque" ? ERR_CLS : ""}`} />
                </div>
                <div className="md:col-span-2 flex items-center gap-2 min-w-0">
                  <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">วันเช็ค *</label>
                  <div className="flex-1 min-w-0"><AS400DatePicker value={chequeDueDate} onChange={setChequeDueDate} className="w-full h-7" /></div>
                </div>
              </>
            )}
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">เลขที่โอนเงิน</label>
              <Input value={refTransferNo} onChange={(e) => setRefTransferNo(e.target.value)} placeholder="เลขอ้างอิงโอน (ถ้ามี)" className="h-7 flex-1 min-w-0 text-xs font-mono" />
            </div>
            <div className="md:col-span-9 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 shrink-0 whitespace-nowrap">รายละเอียด</label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="ค่าเริ่มต้นจะใส่คำว่ารับเงินค่าทะเบียน + ชื่อลูกค้าให้อัตโนมัติ" className="h-7 flex-1 min-w-0 text-xs" />
            </div>
          </div>

          <div className="flex justify-between pt-2 border-t border-slate-100">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onCancel}>
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> ย้อนกลับรายการ
            </Button>
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={loadReceivablesAndGoStep2}>
              ถัดไป: ตัดยอดค้างรับ
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-800">รายการค้างรับค่าทะเบียนของลูกค้า ({customerName})</h3>
              <Button size="sm" variant="outline" onClick={addAdvanceLine}>
                <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มรับเงินล่วงหน้า (ไม่อ้างอิงใบคำขอ)
              </Button>
            </div>
            {openReceivables.length === 0 ? (
              <p className="text-slate-500 py-3">ไม่พบรายการค้างรับค่าทะเบียนที่เปิดอยู่ — สามารถกด “เพิ่มรับเงินล่วงหน้า” ได้</p>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 text-left">ใบคำขอ</th>
                      <th className="px-3 py-2 text-left">วันที่</th>
                      <th className="px-3 py-2 text-left">รุ่นรถ / คัสซี</th>
                      <th className="px-3 py-2 text-right">ยอดตั้ง</th>
                      <th className="px-3 py-2 text-right">คงเหลือ</th>
                      <th className="px-3 py-2 text-center">เลือก</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {openReceivables.map((r) => (
                      <tr key={`${r.ref_doc_no}-${r.ref_seq}`}>
                        <td className="px-3 py-2 font-mono">{r.ref_doc_no}</td>
                        <td className="px-3 py-2">{r.ref_date}</td>
                        <td className="px-3 py-2">{r.model_name} {r.chassis_no ? `(${r.chassis_no})` : ""}</td>
                        <td className="px-3 py-2 text-right">{fmtMoney(r.amount)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-700">{fmtMoney(r.balance)}</td>
                        <td className="px-3 py-2 text-center">
                          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => addReceivableLine(r)}>เลือกตัดยอด</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-800">รายการที่เลือกตัดยอด ({allocations.length} รายการ)</h3>
              <div className="text-slate-700">
                ยอดหัวเอกสาร: <strong>{fmtMoney(parseFloat(amount) || 0)}</strong> · ยอดตัดรวม: <strong>{fmtMoney(allocTotal)}</strong>
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-3 py-2 text-left">รายการอ้างอิง</th>
                    <th className="px-3 py-2 text-left">แผนก</th>
                    <th className="px-3 py-2 text-left">ประเภทเงินรับแทน</th>
                    <th className="px-3 py-2 text-right w-40">จำนวนเงิน</th>
                    <th className="px-3 py-2 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allocations.map((a, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2">{a.label}</td>
                      <td className="px-3 py-2">
                        <select value={a.department} onChange={(e) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, department: e.target.value } : x)))} className="h-7 border rounded px-2 bg-white text-xs">
                          {options.departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select value={a.receipt_type} onChange={(e) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, receipt_type: e.target.value } : x)))} className="h-7 border rounded px-2 bg-white text-xs">
                          {options.receipt_types.map((t) => <option key={t.code} value={t.code}>{t.code} — {t.name}</option>)}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <AS400AmountInput value={parseFloat(a.amount) || 0} onChange={(val) => setAllocations((p) => p.map((x, i) => (i === idx ? { ...x, amount: String(val) } : x)))} className="h-7 text-xs text-right font-semibold" />
                      </td>
                      <td className="px-3 py-2 text-center">
                        <button onClick={() => setAllocations((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between pt-2">
              <Button variant="outline" onClick={() => setStep(1)}>ย้อนกลับขั้นตอนที่ 1</Button>
              <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={goStep3}>ถัดไป: ตรวจสอบรายการลงบัญชี</Button>
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-slate-800">ตรวจสอบและยืนยันการลงบัญชี</h3>
              <Button
                size="sm" variant="outline" className="h-7 text-xs"
                onClick={() => setGlLines((p) => [...p, { prefix: `${branchCode}01`, acct_code: "", acct_name: "", dcr: "D", amount: 0, narration: notes, cheque_no: chequeNo }])}
              >
                <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มแถวบัญชี
              </Button>
            </div>
            <div className="flex items-center gap-4">
              <span>เดบิต: <strong>{fmtMoney(glDr)}</strong></span>
              <span>เครดิต: <strong>{fmtMoney(glCr)}</strong></span>
              <span className={Math.abs(glDiff) < 0.01 ? "text-emerald-700 font-bold" : "text-rose-600 font-bold"}>
                ผลต่าง: {fmtMoney(glDiff)}
              </span>
            </div>
          </div>
          <div className="border border-slate-200 rounded-lg overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="px-2 py-2 text-left w-24">หน่วยงาน</th>
                  <th className="px-2 py-2 text-left w-36">รหัสบัญชี</th>
                  <th className="px-2 py-2 text-left">ชื่อบัญชี</th>
                  <th className="px-2 py-2 text-left w-24">ฝั่ง</th>
                  <th className="px-2 py-2 text-right w-32">จำนวนเงิน</th>
                  <th className="px-2 py-2 text-left">คำอธิบาย</th>
                  <th className="px-2 py-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {glLines.map((g, idx) => (
                  <tr key={idx}>
                    <td className="px-2 py-1.5"><Input value={g.prefix} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, prefix: e.target.value } : x)))} className="h-7 text-xs font-mono" /></td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1">
                        <Input value={g.acct_code} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, acct_code: e.target.value } : x)))} className="h-7 text-xs font-mono flex-1 min-w-0" />
                        <Button type="button" size="sm" variant="outline" className="h-7 px-1.5 shrink-0" onClick={() => { setGlQuery(g.acct_code || ""); setGlModalIdx(idx) }} title="ค้นหาผังบัญชี">
                          <Search className="w-3 h-3" />
                        </Button>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-slate-600">{g.acct_name || "-"}</td>
                    <td className="px-2 py-1.5">
                      <select value={g.dcr} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, dcr: e.target.value } : x)))} className="h-7 border rounded px-2 bg-white text-xs">
                        <option value="D">เดบิต</option>
                        <option value="C">เครดิต</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5"><AS400AmountInput value={g.amount} onChange={(val) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, amount: val } : x)))} className="h-7 text-xs text-right font-semibold" /></td>
                    <td className="px-2 py-1.5"><Input value={g.narration} onChange={(e) => setGlLines((p) => p.map((x, i) => (i === idx ? { ...x, narration: e.target.value } : x)))} className="h-7 text-xs" /></td>
                    <td className="px-2 py-1.5 text-center">
                      <button type="button" onClick={() => setGlLines((p) => p.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-between pt-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setStep(2)}>ย้อนกลับขั้นตอนที่ 2</Button>
            <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleSave} disabled={saving || Math.abs(glDiff) >= 0.01}>
              <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกใบรับเงินแทน"}
            </Button>
          </div>
        </div>
      )}

      {custModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="px-4 py-3 border-b flex items-center justify-between bg-slate-50 rounded-t-xl">
              <span className="text-sm font-bold text-slate-800">ค้นหาลูกค้า ({custType === "1" ? "บุคคลธรรมดา" : "นิติบุคคล"})</span>
              <button onClick={() => setCustModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3 border-b">
              <Input value={custQuery} onChange={(e) => setCustQuery(e.target.value)} placeholder="พิมพ์รหัสหรือชื่อลูกค้าเพื่อค้นหา..." className="h-7 text-xs" />
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 text-xs">
              {custResults.map((c) => (
                <button
                  key={c.customer_code}
                  type="button"
                  onClick={() => { setCustomerCode(c.customer_code); setCustomerName(c.customer_name); setCustModalOpen(false); setErrField("") }}
                  className="w-full px-4 py-2 text-left hover:bg-emerald-50 flex justify-between items-center"
                >
                  <span><strong className="font-mono text-slate-700">{c.customer_code}</strong> — {c.customer_name}</span>
                  <span className="text-emerald-700 font-semibold">เลือก</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {glModalIdx !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="px-4 py-2.5 border-b flex items-center justify-between bg-slate-50 rounded-t-xl">
              <span className="text-sm font-bold text-slate-800">ค้นหาผังบัญชี</span>
              <button onClick={() => setGlModalIdx(null)} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3 border-b">
              <Input value={glQuery} onChange={(e) => setGlQuery(e.target.value)} placeholder="พิมพ์รหัสบัญชีหรือชื่อบัญชี..." className="h-7 text-xs" autoFocus />
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100 text-xs">
              {glResults.length === 0 ? (
                <div className="p-6 text-center text-slate-400">ไม่พบผังบัญชี</div>
              ) : glResults.map((acc) => (
                <button
                  key={acc.acct_code}
                  type="button"
                  onClick={() => {
                    setGlLines((p) => p.map((x, i) => (i === glModalIdx ? { ...x, acct_code: acc.acct_code, acct_name: acc.acct_name } : x)))
                    setGlModalIdx(null)
                  }}
                  className="w-full px-4 py-2 text-left hover:bg-emerald-50 flex justify-between items-center"
                >
                  <span><strong className="font-mono text-slate-700">{acc.acct_code}</strong> — {acc.acct_name}</span>
                  <span className="text-emerald-700 font-semibold">เลือก</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
