"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400LiveSearchInput, AS400LiveSearchOption } from "@/components/ui/as400-live-search-input"
import { BankOpt, ServiceOptions, fmtMoney, getTodayCeDmy } from "./service-utils"
import { ReceiptDetail } from "./ServiceReceiptPrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const CASH_BANK_DEFAULT: Record<string, string> = {
  "99": "SBH", "00": "SUR", "01": "SB1", "02": "SB2", "03": "SB3",
  "04": "SB4", "05": "SB5", "06": "SB6", "07": "SB7", "08": "SB8", "09": "SK9",
}
const ERR_CLS = "!bg-rose-50 !border-rose-400 ring-1 ring-rose-300 text-rose-700 dark:!bg-rose-950/40 dark:!border-rose-700 dark:text-rose-200"
const LOCKED_PK_CLS = "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor] disabled:bg-slate-100 dark:disabled:bg-slate-800"

interface CustItem {
  code: string
  name: string
  addr1: string
  addr2: string
  tax_id: string
  phone?: string
  customer_type?: string
  ctyp?: string
}

interface Props {
  mode: "mrm130" | "mrm260"
  title: string
  options: ServiceOptions
  editDetail: ReceiptDetail | null
  onBack: () => void
  onSaved: (saved: ReceiptDetail) => void
}

function fmtAcct6(raw: string): string {
  const s = (raw || "").padStart(6, "0")
  return `${s[0]}-${s[1]}-${s.slice(2, 4)}-${s.slice(4, 6)}`
}

export function ServiceReceiptEntryForm({ mode, title, options, editDetail, onBack, onSaved }: Props) {
  const is415 = mode === "mrm260"
  const isEdit = Boolean(editDetail)
  const endpoint = is415 ? "/api/v1/service-center/mrm260" : "/api/v1/service-center/mrm130"

  const [companyCode, setCompanyCode] = useState(editDetail?.company_code || (is415 ? "88" : "99"))
  const [branchCode, setBranchCode] = useState(editDetail?.branch_code || "00")
  const [receiptDate, setReceiptDate] = useState(editDetail?.receipt_date || getTodayCeDmy())
  const [nextNo, setNextNo] = useState(editDetail?.receipt_no || "")
  const [payType, setPayType] = useState(editDetail?.pay_type || "1")
  const [ctyp, setCtyp] = useState<"1" | "2">(() => {
    if (is415) return "2"
    if (editDetail?.customer_code?.startsWith("1")) return "1"
    return "2"
  })
  const [customerCode, setCustomerCode] = useState(
    editDetail?.customer_code || (is415 ? "2880088" : "2992299"),
  )
  const [customerName, setCustomerName] = useState(editDetail?.customer_name || "")
  const [address1, setAddress1] = useState(editDetail?.address_1 || "")
  const [address2, setAddress2] = useState(editDetail?.address_2 || "")
  const [taxId, setTaxId] = useState(editDetail?.tax_id || "")
  const [payMethod, setPayMethod] = useState(editDetail?.pay_method || "1")
  const [bankCode, setBankCode] = useState(
    editDetail?.bank_code || CASH_BANK_DEFAULT[editDetail?.branch_code || "00"] || "SUR",
  )
  const [bankName, setBankName] = useState(editDetail?.bank_name || "")
  const [chequeNo, setChequeNo] = useState(editDetail?.cheque_no || "")
  const [dueDate, setDueDate] = useState(editDetail?.due_date || "")
  const [checkArea, setCheckArea] = useState(editDetail?.check_area || "L")
  const [amount, setAmount] = useState<number>(editDetail?.amount || 0)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errField, setErrField] = useState<string>("")

  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custQuery, setCustQuery] = useState("")
  const [custTypeFilter, setCustTypeFilter] = useState<"ALL" | "1" | "2">("ALL")
  const [custResults, setCustResults] = useState<CustItem[]>([])

  useEffect(() => {
    const bk = options.banks.find((b) => b.code === bankCode)
    if (bk) setBankName(bk.name)
  }, [options.banks, bankCode])

  useEffect(() => {
    if (isEdit) return
    const qs = new URLSearchParams({
      company_code: is415 ? "88" : companyCode,
      branch_code: branchCode,
      receipt_date: receiptDate,
    })
    fetch(`${API_BASE}${endpoint}/next-no?${qs.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setNextNo(d.next_receipt_no || ""))
      .catch(() => {})
  }, [isEdit, is415, companyCode, branchCode, receiptDate, endpoint])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12") {
        e.preventDefault()
        e.stopPropagation()
        if (custModalOpen) setCustModalOpen(false)
        else onBack()
      } else if (e.key === "F4" && !is415 && !custModalOpen) {
        e.preventDefault()
        setCustQuery("")
        setCustTypeFilter("ALL")
        setCustModalOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [custModalOpen, is415, onBack])

  useEffect(() => {
    if (!custModalOpen) return
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ ctyp })
      if (custQuery.trim()) qs.set("q", custQuery.trim())
      if (ctyp === "2" && custTypeFilter !== "ALL") qs.set("customer_type", custTypeFilter)
      fetch(`${API_BASE}/api/v1/service-center/mrm130/customers?${qs.toString()}`)
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => setCustResults(Array.isArray(d.items) ? d.items : []))
        .catch(() => setCustResults([]))
    }, 150)
    return () => clearTimeout(t)
  }, [custModalOpen, ctyp, custQuery, custTypeFilter])

  const filteredBranches = useMemo(
    () => options.branches.filter((b) => !b.company_code || b.company_code === (is415 ? "88" : companyCode)),
    [options.branches, is415, companyCode],
  )

  const handleBranchChange = (newBrn: string) => {
    setBranchCode(newBrn)
    if (payMethod === "1") {
      const defBk = CASH_BANK_DEFAULT[newBrn] || ""
      if (defBk) {
        setBankCode(defBk)
        const found = options.banks.find((b) => b.code === defBk)
        setBankName(found?.name || "")
      }
    }
  }

  const handlePayMethodChange = (nextMethod: string) => {
    setPayMethod(nextMethod)
    if (nextMethod === "1") {
      const defBk = CASH_BANK_DEFAULT[branchCode] || ""
      if (defBk) {
        setBankCode(defBk)
        const found = options.banks.find((b) => b.code === defBk)
        setBankName(found?.name || "")
      }
      setChequeNo("")
      setDueDate("")
      setCheckArea("")
    } else if (nextMethod === "4") {
      setChequeNo("")
      setDueDate("")
      setCheckArea("")
    } else if (!checkArea) {
      setCheckArea("L")
    }
  }

  const fetchCustLive = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<CustItem>[]> => {
      const qs = new URLSearchParams({ ctyp, q })
      const res = await fetch(`${API_BASE}/api/v1/service-center/mrm130/customers?${qs.toString()}`)
      if (!res.ok) return []
      const d = await res.json()
      const arr: CustItem[] = Array.isArray(d.items) ? d.items : []
      return arr.map((it) => ({
        key: it.code,
        code: it.code,
        label: it.name,
        sublabel: it.tax_id || it.phone || "",
        raw: it,
      }))
    },
    [ctyp],
  )

  const fetchBankLive = useCallback(
    async (q: string): Promise<AS400LiveSearchOption<BankOpt>[]> => {
      const low = q.toLowerCase()
      return options.banks
        .filter((b) => b.code.toLowerCase().includes(low) || b.name.toLowerCase().includes(low))
        .map((b) => ({
          key: b.code,
          code: b.code,
          label: b.name,
          sublabel: b.gl_account ? fmtAcct6(b.gl_account) : "",
          raw: b,
        }))
    },
    [options.banks],
  )

  const applyCustomer = (it: CustItem) => {
    setCustomerCode(it.code)
    setCustomerName(it.name)
    setAddress1(it.addr1 || "")
    setAddress2(it.addr2 || "")
    setTaxId(it.tax_id || "")
    setErrField("")
  }

  const typeLabel = is415
    ? (payType === "1" ? "รับเงินค่าน้ำมันดำ" : "รับเงินค่าอื่นๆ")
    : (payType === "1" ? "รับเงินมัดจำค่าอะไหล่" : "รับเงินค่า EXCESS")

  const glNarration = is415
    ? customerName.trim().slice(0, 50)
    : `${customerName.trim()}  ${typeLabel}`.trim().slice(0, 50)

  const selectedBank = options.banks.find((b) => b.code === bankCode)
  const crAcct6 = is415 ? (payType === "1" ? "860970" : "860975") : "578000"
  const crAcctName = is415
    ? (payType === "1" ? "รายได้ค่าน้ำมันดำ" : "รายได้อื่นๆ")
    : "เงินมัดจำรับล่วงหน้า"
  const glPrefix = `${branchCode}${payType === "1" ? "02" : "03"}`

  const handleSave = async () => {
    setFormError(null)
    setErrField("")
    if (!receiptDate.trim()) {
      setFormError("กรุณาระบุวันที่รับเงิน")
      setErrField("receiptDate")
      return
    }
    if (!customerName.trim()) {
      setFormError("กรุณาระบุชื่อลูกค้า")
      setErrField("customerName")
      return
    }
    if (!address1.trim()) {
      setFormError("กรุณาระบุที่อยู่บรรทัดที่ 1")
      setErrField("address1")
      return
    }
    if (!bankCode.trim()) {
      setFormError("กรุณาระบุรหัสธนาคาร")
      setErrField("bankCode")
      return
    }
    if (!amount || amount <= 0) {
      setFormError("กรุณาระบุจำนวนเงินรับมากกว่า 0")
      setErrField("amount")
      return
    }
    if (payMethod === "2" || payMethod === "3") {
      if (!chequeNo.trim()) {
        setFormError("กรุณาระบุเลขที่เช็ค / อ้างอิง")
        setErrField("chequeNo")
        return
      }
      if (!dueDate.trim()) {
        setFormError("กรุณาระบุวันที่ครบกำหนด")
        setErrField("dueDate")
        return
      }
    }

    const parts = receiptDate.split("/")
    const periodMmyy = parts.length === 3 ? `${parts[1].padStart(2, "0")}/${parts[2].slice(-2)}` : ""

    setSaving(true)
    try {
      const bodyPayload = {
        company_code: is415 ? "88" : companyCode,
        branch_code: branchCode,
        receipt_date: receiptDate.trim(),
        period_mmyy: periodMmyy,
        pay_type: payType,
        customer_code: is415 ? (payType === "1" ? "2880088" : "2880099") : customerCode.trim() || "2992299",
        customer_name: customerName.trim(),
        address_1: address1.trim(),
        address_2: address2.trim(),
        tax_id: taxId.trim(),
        pay_method: payMethod,
        bank_code: bankCode.trim().toUpperCase(),
        cheque_no: payMethod === "2" || payMethod === "3" ? chequeNo.trim() : "",
        due_date: payMethod === "2" || payMethod === "3" ? dueDate.trim() : "",
        check_area: payMethod === "2" || payMethod === "3" ? checkArea : "",
        amount,
      }
      const url = isEdit && editDetail
        ? `${API_BASE}${endpoint}/${editDetail.year}/${encodeURIComponent(editDetail.company_code)}/${encodeURIComponent(editDetail.branch_code)}/${editDetail.receipt_no_int}`
        : `${API_BASE}${endpoint}`
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "บันทึกใบรับเงินไม่สำเร็จ")
      onSaved(data)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกใบรับเงินไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  const LBL = "text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap"
  const INP = "h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-xs">
      <div className="shrink-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {isEdit ? `แก้ไขใบรับเงิน — ${title}` : `เพิ่มใบรับเงิน — ${title}`}
          </h1>
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-300">
            เลขที่: <strong className="text-red-700 dark:text-red-400">{nextNo || "-"}</strong>
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {isEdit ? "โหมดแก้ไขเอกสารเดิม (คงเลขที่ใบรับเงิน)" : "ออกเลขที่เอกสารอัตโนมัติตามงวดเดือน"}
        </span>
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1.5">
            1. ข้อมูลหัวเอกสารและลูกค้า
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>บริษัท</label>
              <select
                disabled={is415 || isEdit}
                value={companyCode}
                onChange={(e) => { setCompanyCode(e.target.value); setBranchCode("00") }}
                className={`${INP} ${is415 || isEdit ? LOCKED_PK_CLS : ""}`}
              >
                {options.companies.map((c) => (
                  <option key={c.code} value={c.code}>{c.code} — {c.name}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>สาขา</label>
              <select
                disabled={isEdit}
                value={branchCode}
                onChange={(e) => handleBranchChange(e.target.value)}
                className={`${INP} ${isEdit ? LOCKED_PK_CLS : ""}`}
              >
                {filteredBranches.map((b) => (
                  <option key={`${b.company_code}-${b.code}`} value={b.code}>{b.code} — {b.name}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>วันที่รับเงิน <span className="text-rose-600">*</span></label>
              <div className="flex-1 min-w-0">
                <AS400DatePicker
                  value={receiptDate}
                  onChange={(v) => { setReceiptDate(v); if (errField === "receiptDate") setErrField("") }}
                  placeholder=""
                  maxLength={8}
                  inputClassName={`h-7 font-mono ${errField === "receiptDate" ? ERR_CLS : ""}`}
                />
              </div>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>ประเภทเงินรับ</label>
              <select
                value={payType}
                onChange={(e) => {
                  const v = e.target.value
                  setPayType(v)
                  if (is415) setCustomerCode(v === "1" ? "2880088" : "2880099")
                }}
                className={INP}
              >
                {is415 ? (
                  <>
                    <option value="1">1 — น้ำมันดำ</option>
                    <option value="2">2 — อื่นๆ</option>
                  </>
                ) : (
                  <>
                    <option value="1">1 — มัดจำค่าอะไหล่</option>
                    <option value="2">2 — บริการ (ค่า EXCESS)</option>
                  </>
                )}
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>กลุ่มลูกค้า</label>
              <select
                disabled={is415}
                value={ctyp}
                onChange={(e) => {
                  setCtyp(e.target.value as "1" | "2")
                  setCustomerCode(e.target.value === "2" ? "2992299" : "")
                }}
                className={`${INP} ${is415 ? "disabled:bg-slate-100 dark:disabled:bg-slate-800" : ""}`}
              >
                <option value="1">1 — ลูกค้าศูนย์บริการ</option>
                <option value="2">2 — ลูกหนี้การค้า</option>
              </select>
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>รหัสลูกค้า</label>
              {is415 ? (
                <input
                  type="text"
                  disabled
                  value={customerCode}
                  className={`${INP} font-mono ${LOCKED_PK_CLS}`}
                />
              ) : (
                <AS400LiveSearchInput<CustItem>
                  value={customerCode}
                  onChange={setCustomerCode}
                  onSelect={(opt) => applyCustomer(opt.raw)}
                  fetchOptions={fetchCustLive}
                  onOpenLookup={() => {
                    setCustQuery("")
                    setCustTypeFilter("ALL")
                    setCustModalOpen(true)
                  }}
                  maxLength={7}
                  wrapperClassName="flex-1 min-w-0"
                  inputClassName="h-7 font-mono"
                />
              )}
            </div>

            <div className="md:col-span-8 flex items-center gap-2 min-w-0">
              <label className={LBL}>ชื่อลูกค้า <span className="text-rose-600">*</span></label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => { setCustomerName(e.target.value); if (errField === "customerName") setErrField("") }}
                maxLength={50}
                className={`${INP} ${errField === "customerName" ? ERR_CLS : ""}`}
              />
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>เลขผู้เสียภาษี</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                maxLength={13}
                className={`${INP} font-mono`}
              />
            </div>

            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className={LBL}>ที่อยู่ 1 <span className="text-rose-600">*</span></label>
              <input
                type="text"
                value={address1}
                onChange={(e) => { setAddress1(e.target.value); if (errField === "address1") setErrField("") }}
                maxLength={50}
                className={`${INP} ${errField === "address1" ? ERR_CLS : ""}`}
              />
            </div>

            <div className="md:col-span-6 flex items-center gap-2 min-w-0">
              <label className={LBL}>ที่อยู่ 2</label>
              <input
                type="text"
                value={address2}
                onChange={(e) => setAddress2(e.target.value)}
                maxLength={50}
                className={INP}
              />
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2.5">
          <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-1.5">
            2. รายละเอียดการรับชำระเงิน
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <label className={LBL}>วิธีชำระ <span className="text-rose-600">*</span></label>
              <select value={payMethod} onChange={(e) => handlePayMethodChange(e.target.value)} className={INP}>
                <option value="1">1 — เงินสด</option>
                <option value="2">2 — เงินโอน</option>
                <option value="3">3 — เช็ค</option>
                <option value="4">4 — บัตรเครดิต</option>
              </select>
            </div>

            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <label className={LBL}>ธนาคาร <span className="text-rose-600">*</span></label>
              <AS400LiveSearchInput<BankOpt>
                value={bankCode}
                onChange={(v) => {
                  setBankCode(v)
                  const hit = options.banks.find((b) => b.code.toUpperCase() === v.toUpperCase())
                  setBankName(hit?.name || "")
                  if (errField === "bankCode") setErrField("")
                }}
                onSelect={(opt) => {
                  setBankCode(opt.raw.code)
                  setBankName(opt.raw.name)
                  setErrField("")
                }}
                fetchOptions={fetchBankLive}
                maxLength={3}
                uppercase
                minChars={1}
                wrapperClassName="w-24 shrink-0"
                inputClassName={`h-7 font-mono ${errField === "bankCode" ? ERR_CLS : ""}`}
              />
              <input
                type="text"
                readOnly
                value={bankName}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 truncate"
              />
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <label className={LBL}>จำนวนเงินรับ <span className="text-rose-600">*</span></label>
              <AS400AmountInput
                value={amount}
                onChange={(val) => { setAmount(val); if (errField === "amount") setErrField("") }}
                className={`h-7 flex-1 min-w-0 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right font-mono font-bold text-xs text-slate-900 dark:text-slate-100 ${errField === "amount" ? ERR_CLS : ""}`}
              />
            </div>

            {(payMethod === "2" || payMethod === "3") && (
              <>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>เลขที่เช็ค / อ้างอิง <span className="text-rose-600">*</span></label>
                  <input
                    type="text"
                    value={chequeNo}
                    onChange={(e) => { setChequeNo(e.target.value); if (errField === "chequeNo") setErrField("") }}
                    maxLength={8}
                    className={`${INP} font-mono ${errField === "chequeNo" ? ERR_CLS : ""}`}
                  />
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>วันครบกำหนด <span className="text-rose-600">*</span></label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={dueDate}
                      onChange={(v) => { setDueDate(v); if (errField === "dueDate") setErrField("") }}
                      placeholder=""
                      maxLength={8}
                      inputClassName={`h-7 font-mono ${errField === "dueDate" ? ERR_CLS : ""}`}
                    />
                  </div>
                </div>
                <div className="md:col-span-4 flex items-center gap-2 min-w-0">
                  <label className={LBL}>เขตเช็ค <span className="text-rose-600">*</span></label>
                  <select value={checkArea} onChange={(e) => setCheckArea(e.target.value)} className={INP}>
                    <option value="L">ในเขต</option>
                    <option value="U">ต่างจังหวัด</option>
                  </select>
                </div>
              </>
            )}

            <div className="md:col-span-12 flex items-center gap-2 min-w-0">
              <label className={LBL}>รายละเอียดบันทึกบัญชี</label>
              <input
                type="text"
                readOnly
                value={glNarration}
                className="h-7 flex-1 min-w-0 px-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
              />
            </div>
          </div>

          {formError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200">
            3. ตัวอย่างการลงบัญชีแยกประเภท
          </div>
          <table className="w-full text-xs border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-1.5 px-3 text-center w-12">ลำดับ</th>
                <th className="py-1.5 px-3 text-left w-32">รหัสบัญชี</th>
                <th className="py-1.5 px-3 text-left">ชื่อบัญชี</th>
                <th className="py-1.5 px-3 text-center w-24">รหัสย่อย</th>
                <th className="py-1.5 px-3 text-right w-32">เดบิต</th>
                <th className="py-1.5 px-3 text-right w-32">เครดิต</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              <tr>
                <td className="py-1.5 px-3 text-center font-mono">1</td>
                <td className="py-1.5 px-3 font-mono">{selectedBank?.gl_account ? fmtAcct6(selectedBank.gl_account) : "-"}</td>
                <td className="py-1.5 px-3">{bankName || "-"}</td>
                <td className="py-1.5 px-3 text-center font-mono">{glPrefix}</td>
                <td className="py-1.5 px-3 text-right font-mono font-semibold">{fmtMoney(amount)}</td>
                <td className="py-1.5 px-3 text-right font-mono">-</td>
              </tr>
              <tr>
                <td className="py-1.5 px-3 text-center font-mono">2</td>
                <td className="py-1.5 px-3 font-mono">{fmtAcct6(crAcct6)}</td>
                <td className="py-1.5 px-3">{crAcctName}</td>
                <td className="py-1.5 px-3 text-center font-mono">{glPrefix}</td>
                <td className="py-1.5 px-3 text-right font-mono">-</td>
                <td className="py-1.5 px-3 text-right font-mono font-semibold">{fmtMoney(amount)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="shrink-0 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-7 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>กลับหน้ารายการ (F12)</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="h-7 px-4 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{saving ? "กำลังบันทึก..." : isEdit ? "บันทึกการแก้ไข" : "บันทึกและลงบัญชี"}</span>
        </button>
      </div>

      {custModalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3">
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl w-full max-w-3xl overflow-hidden text-xs"
          >
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">ค้นหาข้อมูลลูกค้า</h3>
                <input
                  type="text"
                  autoFocus
                  value={custQuery}
                  onChange={(e) => setCustQuery(e.target.value)}
                  className="h-7 w-64 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">แหล่งข้อมูล:</span>
                  {([
                    ["1", "1 — ลูกค้าศูนย์บริการ"],
                    ["2", "2 — ลูกหนี้การค้า"],
                  ] as const).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => { setCtyp(val); setCustTypeFilter("ALL") }}
                      className={`h-6 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        ctyp === val
                          ? "bg-orange-600 text-white border-orange-600"
                          : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {ctyp === "2" && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">ประเภทลูกค้า:</span>
                    {([
                      ["ALL", "ทั้งหมด"],
                      ["1", "1 — บุคคลธรรมดา"],
                      ["2", "2 — บริษัท / นิติบุคคล"],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCustTypeFilter(val)}
                        className={`h-6 px-2.5 rounded-full text-[11px] font-semibold border cursor-pointer ${
                          custTypeFilter === val
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="py-1.5 px-3 text-left w-24">รหัส</th>
                    <th className="py-1.5 px-3 text-left">ชื่อลูกค้า</th>
                    <th className="py-1.5 px-3 text-left w-36">เลขผู้เสียภาษี</th>
                    <th className="py-1.5 px-3 text-left">ที่อยู่</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {custResults.map((c) => (
                    <tr
                      key={c.code}
                      onClick={() => { applyCustomer(c); setCustModalOpen(false) }}
                      className="hover:bg-blue-50/50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <td className="py-1.5 px-3 font-mono font-bold text-red-700 dark:text-red-400">{c.code}</td>
                      <td className="py-1.5 px-3 font-medium text-slate-900 dark:text-slate-100">{c.name}</td>
                      <td className="py-1.5 px-3 font-mono text-slate-600 dark:text-slate-300">{c.tax_id || "-"}</td>
                      <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400 truncate max-w-[200px]">{c.addr1 || "-"}</td>
                    </tr>
                  ))}
                  {custResults.length === 0 && (
                    <tr><td colSpan={4} className="py-6 text-center text-slate-400">ไม่พบข้อมูลลูกค้า</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-end">
              <button type="button" onClick={() => setCustModalOpen(false)} className="h-7 px-3 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer">
                ปิด (Esc)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
