"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight, Building2, User, FileText, CreditCard, Banknote, CheckCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// ── AS/400 SCRN01: A/P Detail Record Types ──────────────────────────────────
const DOC_TYPES = [
  { code: "01", label: "Debit Note Adjust Unit Price",       docCode: "131" },
  { code: "02", label: "Debit Note Adjust A/P Amount",       docCode: "132" },
  { code: "03", label: "Debit Note Adjust C/N Goods Return", docCode: "133" },
  { code: "04", label: "Payment Tax Invoice",                docCode: "171" },
  { code: "05", label: "Credit Note Adjust A/P Amount",      docCode: "152" },
  { code: "06", label: "Credit Note Adjust Goods Return",    docCode: "153" },
]

// ── AP Outstanding row (BIKYM1) ──────────────────────────────────────────────
interface ApOutstanding {
  company: string
  branch: string
  year_as400: number
  vend_no: string    // VNOYM1
  doc_type: string   // DCDYM1
  doc_no: string     // DNOYM1
  seq: number        // SEQYM1
  dep_code: string | null
  doc_date_n: number | null
  due_date_n: number | null
  doc_date: string | null
  due_date: string | null
  orig_amt: number   // AMTYM1
  balance: number    // BALYM1
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

const toDateN = (dmy: string): number | null => {
  // Accept dd/mm/yy or dd/mm/yyyy
  const parts = dmy.replace(/-/g, "/").split("/")
  if (parts.length !== 3) return null
  const [d, m, y] = parts.map(Number)
  const yy = y > 99 ? y - 2000 : y
  if (isNaN(d) || isNaN(m) || isNaN(yy)) return null
  return yy * 10000 + m * 100 + d
}

const fromDateN = (n: number | null): string => {
  if (!n) return ""
  const s = String(n).padStart(6, "0")
  return `${s.slice(4, 6)}/${s.slice(2, 4)}/${s.slice(0, 2)}`
}

type ScreenStep = "type-select" | "filter" | "invoice-list" | "payment-input" | "apply" | "confirm"

const PAGE_SIZE = 10

export default function SSM230Page() {
  const router = useRouter()

  // ── Screen Step (ตาม AS/400 RPGSTS 01→06→02→03→04) ─────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("type-select")

  // ── SCRN01: Doc Type Selection ─────────────────────────────────────────
  const [detailType, setDetailType] = useState<string>("")      // 01-06
  const [detailTypeInput, setDetailTypeInput] = useState<string>("")

  // ── SCRN00: Company / Branch / Vendor ──────────────────────────────────
  const [company, setCompany]  = useState("99")
  const [branch, setBranch]   = useState("00")
  const [vendNo, setVendNo]   = useState("")

  // ── SCRN02: AP Invoice List (SFLDSP SCRSFL) ────────────────────────────
  const [invoices, setInvoices]     = useState<ApOutstanding[]>([])
  const [totalInv, setTotalInv]     = useState(0)
  const [pageInv, setPageInv]       = useState(1)
  const [loadingInv, setLoadingInv] = useState(false)

  // SCRN02 Payment input fields
  const [docNoInput, setDocNoInput]     = useState("")        // DNOA#2
  const [dateInput, setDateInput]       = useState("")        // IDTA#2 (DMY)
  const [amtInput, setAmtInput]         = useState("")        // AMTA#2
  const [payType, setPayType]           = useState("1")       // PTP# 1=Cash 2=Draft 3=Cheque
  const [pinType, setPinType]           = useState("L")       // PINTP# L=Local U=Upcountry
  const [bankCode, setBankCode]         = useState("")        // BKCD#
  const [chequeNo, setChequeNo]         = useState("")        // CQNO#
  const [chequeDateInput, setChequeDateInput] = useState("") // CQDTE#

  // ── SCRN03: Apply to Invoice ───────────────────────────────────────────
  const [selectedInv, setSelectedInv]   = useState<ApOutstanding | null>(null)
  const [adjustAmt, setAdjustAmt]       = useState("")        // ADJA#3
  const [docBalance, setDocBalance]     = useState(0)         // AMTA@3 (remaining)

  // ── SCRN04: Confirm (Before/After) ────────────────────────────────────
  const [balBefore, setBalBefore]       = useState(0)
  const [balAfter, setBalAfter]         = useState(0)

  // ── Status ─────────────────────────────────────────────────────────────
  const [saving, setSaving]     = useState(false)
  const [savedOk, setSavedOk]   = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const [seqCounter, setSeqCounter] = useState(1)

  // ─────────────────────────────────────────────────────────────────────────
  const fetchInvoices = useCallback(async (pg: number) => {
    if (!company || !branch) return
    setLoadingInv(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        company,
        branch,
        page: String(pg),
        page_size: String(PAGE_SIZE),
      })
      if (vendNo.trim()) params.set("vend_no", vendNo.trim())
      const res = await fetch(`${API}/api/v1/setup1/ap-outstanding?${params}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      setInvoices(json.items || [])
      setTotalInv(json.total || 0)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "ไม่สามารถโหลดรายการได้")
    } finally {
      setLoadingInv(false)
    }
  }, [company, branch, vendNo])

  useEffect(() => {
    if (screenStep === "invoice-list") {
      fetchInvoices(pageInv)
    }
  }, [screenStep, pageInv, fetchInvoices])

  // ─────────────────────────────────────────────────────────────────────────
  // SCRN01 → Enter
  const handleTypeSelect = () => {
    const code = detailTypeInput.trim()
    const found = DOC_TYPES.find(d => d.code === code)
    if (!found) { setError("กรุณาป้อนตัวเลข 01-06"); return }
    setDetailType(code)
    setError(null)
    setScreenStep("filter")
  }

  // SCRN00 → Enter
  const handleFilterSubmit = () => {
    if (!company.trim() || !branch.trim()) { setError("กรุณาระบุบริษัทและสาขา"); return }
    setError(null)
    setPageInv(1)
    setScreenStep("invoice-list")
  }

  // SCRN02: Proceed to enter payment details
  const handlePaymentInput = () => {
    if (!docNoInput.trim() || !dateInput.trim() || !amtInput.trim()) {
      setError("กรุณากรอก Document No., Date และ Amount"); return
    }
    const amt = parseFloat(amtInput.replace(/,/g, ""))
    if (isNaN(amt) || amt <= 0) { setError("ยอดเงินต้องมากกว่า 0"); return }
    if (payType === "2" || payType === "3") {
      if (!bankCode.trim()) { setError("กรุณาระบุรหัสธนาคาร"); return }
      if (!chequeNo.trim()) { setError("กรุณาระบุเลขที่เช็ค"); return }
      if (!chequeDateInput.trim()) { setError("กรุณาระบุวันที่เช็ค"); return }
    }
    setDocBalance(amt)
    setAdjustAmt(fmtAmt(amt))
    setError(null)
    setSeqCounter(1)
    setSelectedInv(null)
    setScreenStep("apply")
  }

  // SCRN03: Select invoice row → confirm adjust amount
  const handleApplyToInvoice = (inv: ApOutstanding) => {
    setSelectedInv(inv)
    const docBal = docBalance
    const invBal = inv.balance
    const adjAmt = Math.min(docBal, invBal)
    setAdjustAmt(fmtAmt(adjAmt))
    setBalBefore(invBal)
    setBalAfter(invBal - adjAmt)
    setScreenStep("confirm")
  }

  // SCRN04: Confirm → Save
  const handleConfirmSave = async () => {
    if (!selectedInv) return
    setSaving(true)
    setError(null)

    const adjAmt = parseFloat(adjustAmt.replace(/,/g, ""))
    const payDateN = toDateN(dateInput)
    const cheqDateN = chequeDateInput ? toDateN(chequeDateInput) : 0

    const docTypeCode = DOC_TYPES.find(d => d.code === detailType)?.docCode || "171"

    const payload = {
      company,
      branch,
      vend_no: vendNo || selectedInv.vend_no,
      doc_type:      docTypeCode,
      doc_no_n:      parseInt(docNoInput, 10),
      pay_date_n:    payDateN,
      pay_amt:       parseFloat(amtInput.replace(/,/g, "")),
      adjust_amt:    adjAmt,
      seq:           seqCounter,
      detail_type:   detailType,
      pay_type:      payType,
      pin_type:      pinType,
      bank_code:     bankCode || null,
      cheque_no:     chequeNo || null,
      cheque_date_n: cheqDateN,
      inv_year_as400: selectedInv.year_as400,
      inv_doc_type:   selectedInv.doc_type,
      inv_doc_no:     selectedInv.doc_no,
      inv_seq:        selectedInv.seq,
    }

    try {
      const res = await fetch(`${API}/api/v1/setup1/ap-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }))
        throw new Error(err.detail || "บันทึกไม่สำเร็จ")
      }
      const result = await res.json()
      const newDocBal = docBalance - adjAmt
      setDocBalance(newDocBal)
      setSeqCounter(prev => prev + 1)
      setSavedOk(true)

      if (newDocBal <= 0) {
        // All paid — go back to invoice list
        setTimeout(() => {
          setSavedOk(false)
          setDocNoInput("")
          setDateInput("")
          setAmtInput("")
          setScreenStep("invoice-list")
          fetchInvoices(pageInv)
        }, 1500)
      } else {
        // Still balance remaining — go back to apply screen for next invoice
        setTimeout(() => {
          setSavedOk(false)
          setAdjustAmt(fmtAmt(newDocBal))
          setScreenStep("apply")
          fetchInvoices(pageInv)
        }, 1000)
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด")
    } finally {
      setSaving(false)
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  const totalPages = Math.ceil(totalInv / PAGE_SIZE)
  const docTypeInfo = DOC_TYPES.find(d => d.code === detailType)

  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-slate-100 font-mono">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="border-b border-slate-700/50 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="flex items-center justify-between px-4 py-2">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost" size="sm"
              className="h-7 w-7 p-0 text-slate-400 hover:text-slate-100"
              onClick={() => router.back()}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div>
              <span className="text-xs text-slate-500 uppercase tracking-wider">Setup1</span>
              <h1 className="text-sm font-semibold text-slate-100 leading-none">
                SSM230 — บันทึก/แก้ไข การชำระยอดค้างชำระเจ้าหนี้
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500">Post A/P Detail Record To Master File</span>
            <Badge variant="outline" className="text-xs border-blue-500/40 text-blue-400 font-mono">
              SSM230
            </Badge>
          </div>
        </div>
      </div>

      {/* ── Error bar ─────────────────────────────────────────────────────── */}
      {error && (
        <div className="mx-4 mt-3 px-3 py-2 bg-red-900/40 border border-red-500/40 rounded text-red-300 text-xs animate-pulse">
          ⚠ {error}
        </div>
      )}

      {/* ── Success toast ─────────────────────────────────────────────────── */}
      {savedOk && (
        <div className="fixed top-16 right-4 z-50 px-4 py-3 bg-emerald-900/80 border border-emerald-500/50 rounded-lg text-emerald-300 text-sm flex items-center gap-2 shadow-xl animate-in slide-in-from-right">
          <CheckCircle className="h-4 w-4" />
          บันทึกสำเร็จ — BIKYM2 + BIKST2 + BIKYM1 Updated
        </div>
      )}

      <div className="max-w-5xl mx-auto p-4 space-y-4">

        {/* ════════════════════════════════════════════════════════════════
            SCRN01: เลือกประเภท A/P Detail Record
            ════════════════════════════════════════════════════════════════ */}
        {screenStep === "type-select" && (
          <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-700/50 flex items-center gap-2">
              <FileText className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-semibold text-blue-300">A/P Detail Record Description</span>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 gap-1.5">
                {DOC_TYPES.map(dt => (
                  <button
                    key={dt.code}
                    onClick={() => { setDetailTypeInput(dt.code); setDetailType(dt.code) }}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-all",
                      detailTypeInput === dt.code || detailType === dt.code
                        ? "bg-blue-600/30 border border-blue-500/60 text-blue-200"
                        : "hover:bg-slate-700/50 border border-transparent text-slate-300"
                    )}
                  >
                    <span className="font-mono text-xs bg-slate-700/70 px-2 py-0.5 rounded text-yellow-300 min-w-[28px] text-center">
                      {dt.code}
                    </span>
                    <span>{dt.label}</span>
                    <span className="ml-auto text-xs text-slate-500 font-mono">[{dt.docCode}]</span>
                  </button>
                ))}
              </div>

              <div className="border-t border-slate-700/50 pt-4">
                <div className="flex items-center gap-3">
                  <label className="text-xs text-slate-400 whitespace-nowrap">
                    Enter Number of A/P Detail:
                  </label>
                  <Input
                    id="ssm230-type-input"
                    value={detailTypeInput}
                    onChange={e => setDetailTypeInput(e.target.value)}
                    onKeyDown={e => e.key === "Enter" && handleTypeSelect()}
                    maxLength={2}
                    className="w-16 h-7 text-xs text-center font-mono bg-slate-700/50 border-slate-600 text-yellow-300"
                    placeholder="01"
                  />
                  <Button
                    id="ssm230-type-submit"
                    size="sm"
                    className="h-7 text-xs bg-blue-600 hover:bg-blue-500"
                    onClick={handleTypeSelect}
                  >
                    Enter — Process A/P Detail Record
                  </Button>
                </div>
              </div>
            </div>
            <div className="px-4 py-2 border-t border-slate-700/30 bg-slate-900/40 flex items-center gap-6 text-xs text-slate-500">
              <span><kbd className="text-slate-400">Enter</kbd> — Process A/P Detail Record</span>
              <span><kbd className="text-slate-400">F3</kbd> — End Of Job</span>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            SCRN00: กรอก Company / Branch / Vendor
            ════════════════════════════════════════════════════════════════ */}
        {screenStep === "filter" && (
          <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-slate-700/50 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-semibold text-blue-300">Enter Company / Branch / Vendor</span>
              <span className="ml-2 text-xs text-slate-500">Document: {docTypeInfo?.docCode}</span>
              <span className="ml-1 text-xs text-slate-400">{docTypeInfo?.label}</span>
            </div>
            <div className="p-5">
              <div className="max-w-sm space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-400">Company Code (CIDC#0)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="ssm230-company"
                      value={company}
                      onChange={e => setCompany(e.target.value)}
                      maxLength={2}
                      className="w-20 h-8 text-sm font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-400">Branch Code (BRN#)</Label>
                  <Input
                    id="ssm230-branch"
                    value={branch}
                    onChange={e => setBranch(e.target.value)}
                    maxLength={2}
                    className="w-20 h-8 text-sm font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-400">Vendor No. (VEND#0)</Label>
                  <Input
                    id="ssm230-vendor"
                    value={vendNo}
                    onChange={e => setVendNo(e.target.value)}
                    maxLength={5}
                    onKeyDown={e => e.key === "Enter" && handleFilterSubmit()}
                    className="w-28 h-8 text-sm font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                    placeholder="(all)"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    id="ssm230-filter-submit"
                    size="sm"
                    className="h-7 text-xs bg-blue-600 hover:bg-blue-500"
                    onClick={handleFilterSubmit}
                  >
                    Enter — Accept And Continue
                  </Button>
                  <Button
                    variant="ghost" size="sm"
                    className="h-7 text-xs text-slate-400"
                    onClick={() => { setError(null); setScreenStep("type-select") }}
                  >
                    F12 — Return
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            SCRN02: รายการ AP Invoice (SCRSFL) + Payment Input
            ════════════════════════════════════════════════════════════════ */}
        {(screenStep === "invoice-list" || screenStep === "payment-input") && (
          <>
            {/* Company/Branch info bar */}
            <div className="bg-slate-800/40 border border-slate-700/30 rounded-lg px-4 py-2 flex items-center gap-4 text-xs">
              <span className="text-slate-400">Company:</span>
              <span className="text-yellow-300 font-mono">{company}</span>
              <span className="text-slate-400">Branch:</span>
              <span className="text-yellow-300 font-mono">{branch}</span>
              <span className="text-slate-400">Document:</span>
              <span className="text-blue-300 font-mono">{docTypeInfo?.docCode}</span>
              <span className="text-slate-300">{docTypeInfo?.label}</span>
              {vendNo && (
                <>
                  <span className="text-slate-400">Vendor:</span>
                  <span className="text-yellow-300 font-mono">{vendNo}</span>
                </>
              )}
            </div>

            {/* Invoice list (SCRSFL subfile) */}
            <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl">
              <div className="px-4 py-2.5 border-b border-slate-700/50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-blue-400" />
                  <span className="text-sm font-semibold text-slate-300">
                    รายการยอดค้างชำระ — BIKYM1
                    <span className="ml-2 text-slate-500 text-xs">({totalInv} รายการ)</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost" size="sm"
                    className="h-6 w-6 p-0 text-slate-400"
                    onClick={() => fetchInvoices(pageInv)}
                    disabled={loadingInv}
                  >
                    {loadingInv ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                  </Button>
                </div>
              </div>

              {/* SCRSFL header */}
              <div className="sticky top-0 bg-slate-900/80 backdrop-blur-sm z-10">
                <div className="grid grid-cols-[40px_50px_140px_70px_60px_70px_110px_110px] gap-1 px-3 py-1.5 text-xs text-slate-500 border-b border-slate-700/30">
                  <div>Rc No</div>
                  <div>Dept</div>
                  <div>Tax Invoice Number</div>
                  <div>Date</div>
                  <div>Vend</div>
                  <div>Due Date</div>
                  <div className="text-right">Invoice Amt</div>
                  <div className="text-right">Balance</div>
                </div>
              </div>

              <div className="divide-y divide-slate-700/20">
                {loadingInv && (
                  <div className="flex items-center justify-center py-8 text-slate-500 text-sm gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    กำลังโหลด...
                  </div>
                )}
                {!loadingInv && invoices.length === 0 && (
                  <div className="py-8 text-center text-slate-500 text-sm">
                    ไม่พบรายการยอดค้างชำระ
                  </div>
                )}
                {invoices.map((inv, i) => (
                  <div
                    key={`${inv.year_as400}-${inv.vend_no}-${inv.doc_no}-${inv.seq}`}
                    className="grid grid-cols-[40px_50px_140px_70px_60px_70px_110px_110px] gap-1 px-3 py-2 text-xs hover:bg-slate-700/30 transition-colors"
                  >
                    <div className="text-slate-400 font-mono">{(pageInv - 1) * PAGE_SIZE + i + 1}</div>
                    <div className="text-yellow-300 font-mono">{inv.dep_code?.trim() || "—"}</div>
                    <div className="text-slate-200 font-mono">{inv.doc_no.trim()}</div>
                    <div className="text-slate-300">{fmtDateCell(inv.doc_date)}</div>
                    <div className="text-cyan-300 font-mono">{inv.vend_no.trim()}</div>
                    <div className="text-slate-300">{fmtDateCell(inv.due_date)}</div>
                    <div className="text-right text-slate-200 font-mono">{fmtAmt(inv.orig_amt)}</div>
                    <div className={cn("text-right font-mono font-semibold", inv.balance > 0 ? "text-amber-400" : "text-emerald-400")}>
                      {fmtAmt(inv.balance)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 px-4 py-2 border-t border-slate-700/30">
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-slate-400"
                    disabled={pageInv <= 1} onClick={() => setPageInv(p => p - 1)}>
                    <ChevronLeft className="h-3 w-3" />
                  </Button>
                  <span className="text-xs text-slate-500">{pageInv} / {totalPages}</span>
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-slate-400"
                    disabled={pageInv >= totalPages} onClick={() => setPageInv(p => p + 1)}>
                    <ChevronRight className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>

            {/* SCRN02 Payment Input Panel */}
            <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl">
              <div className="px-4 py-2.5 border-b border-slate-700/50 flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-semibold text-emerald-300">กรอกรายละเอียดการจ่ายชำระ (SCRN02)</span>
              </div>
              <div className="p-4">
                <div className="grid grid-cols-2 gap-4">
                  {/* Left column */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <Label className="text-xs text-slate-400 w-32 text-right">Document No.</Label>
                      <Input
                        id="ssm230-doc-no"
                        value={docNoInput}
                        onChange={e => setDocNoInput(e.target.value)}
                        maxLength={6}
                        className="w-28 h-7 text-xs font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <Label className="text-xs text-slate-400 w-32 text-right">Date (DMY)</Label>
                      <Input
                        id="ssm230-date"
                        value={dateInput}
                        onChange={e => setDateInput(e.target.value)}
                        maxLength={8}
                        placeholder="dd/mm/yy"
                        className="w-28 h-7 text-xs font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <Label className="text-xs text-slate-400 w-32 text-right">Document Amount</Label>
                      <Input
                        id="ssm230-amount"
                        value={amtInput}
                        onChange={e => setAmtInput(e.target.value)}
                        className="w-36 h-7 text-xs font-mono text-right bg-slate-700/50 border-slate-600 text-emerald-300"
                        placeholder="0.00"
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <Label className="text-xs text-slate-400 w-32 text-right">Payment Type</Label>
                      <div className="flex gap-1">
                        {[{ v: "1", l: "Cash" }, { v: "2", l: "Draft" }, { v: "3", l: "Cheque" }].map(pt => (
                          <button
                            key={pt.v}
                            onClick={() => setPayType(pt.v)}
                            className={cn(
                              "px-2 py-1 text-xs rounded border transition-all",
                              payType === pt.v
                                ? "bg-blue-600/40 border-blue-500/60 text-blue-200"
                                : "border-slate-600 text-slate-400 hover:bg-slate-700/50"
                            )}
                          >
                            {pt.v}={pt.l}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right column — Cheque details (visible for Draft/Cheque) */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <Label className="text-xs text-slate-400 w-24 text-right">Payin Type</Label>
                      <div className="flex gap-1">
                        {[{ v: "L", l: "Local" }, { v: "U", l: "Upcountry" }].map(pt => (
                          <button
                            key={pt.v}
                            onClick={() => setPinType(pt.v)}
                            className={cn(
                              "px-2 py-1 text-xs rounded border transition-all",
                              pinType === pt.v
                                ? "bg-slate-600/60 border-slate-500/60 text-slate-200"
                                : "border-slate-600 text-slate-400 hover:bg-slate-700/50"
                            )}
                          >
                            {pt.v}={pt.l}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={cn("flex items-center gap-3 transition-opacity", payType === "1" && "opacity-30")}>
                      <Label className="text-xs text-slate-400 w-24 text-right">Bank Code</Label>
                      <Input
                        id="ssm230-bank"
                        value={bankCode}
                        onChange={e => setBankCode(e.target.value)}
                        maxLength={3}
                        disabled={payType === "1"}
                        className="w-20 h-7 text-xs font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                      />
                    </div>
                    <div className={cn("flex items-center gap-3 transition-opacity", payType === "1" && "opacity-30")}>
                      <Label className="text-xs text-slate-400 w-24 text-right">Cheque No.</Label>
                      <Input
                        id="ssm230-cheque-no"
                        value={chequeNo}
                        onChange={e => setChequeNo(e.target.value)}
                        maxLength={8}
                        disabled={payType === "1"}
                        className="w-28 h-7 text-xs font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                      />
                    </div>
                    <div className={cn("flex items-center gap-3 transition-opacity", payType === "1" && "opacity-30")}>
                      <Label className="text-xs text-slate-400 w-24 text-right">Cheque Date</Label>
                      <Input
                        id="ssm230-cheque-date"
                        value={chequeDateInput}
                        onChange={e => setChequeDateInput(e.target.value)}
                        maxLength={8}
                        placeholder="dd/mm/yy"
                        disabled={payType === "1"}
                        className="w-28 h-7 text-xs font-mono text-center bg-slate-700/50 border-slate-600 text-yellow-300"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 mt-4 pt-3 border-t border-slate-700/30">
                  <Button
                    id="ssm230-payment-submit"
                    size="sm"
                    className="h-7 text-xs bg-emerald-600 hover:bg-emerald-500"
                    onClick={handlePaymentInput}
                  >
                    Enter — Edit Input Data
                  </Button>
                  <Button
                    variant="ghost" size="sm"
                    className="h-7 text-xs text-slate-400"
                    onClick={() => { setError(null); setScreenStep("filter") }}
                  >
                    F12 — Return To Company Code
                  </Button>
                </div>
              </div>
              <div className="px-4 py-1.5 border-t border-slate-700/30 bg-slate-900/40 flex items-center gap-6 text-xs text-slate-500">
                <span><kbd className="text-slate-400">Page</kbd> — Roll Up/Down</span>
                <span><kbd className="text-slate-400">F4</kbd> — Cancel Document No.</span>
              </div>
            </div>
          </>
        )}

        {/* ════════════════════════════════════════════════════════════════
            SCRN03: เลือก Invoice แล้วป้อน Adjust Amount
            ════════════════════════════════════════════════════════════════ */}
        {screenStep === "apply" && (
          <div className="space-y-4">
            {/* Document Balance remaining */}
            <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Banknote className="h-5 w-5 text-amber-400" />
                  <div>
                    <div className="text-xs text-slate-400">Document Balance Left (AMTA@3)</div>
                    <div className="text-2xl font-mono font-bold text-amber-400">{fmtAmt(docBalance)}</div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-400">Seq: {seqCounter}</div>
                  <div className="text-xs text-slate-400">Doc No: {docNoInput}</div>
                </div>
              </div>
            </div>

            {/* Invoice list to apply against */}
            <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl">
              <div className="px-4 py-2.5 border-b border-slate-700/50">
                <span className="text-sm font-semibold text-blue-300">เลือก Invoice ที่ต้องการจ่าย (SCRN03)</span>
                <p className="text-xs text-slate-500 mt-0.5">คลิกที่แถวเพื่อเลือก invoice</p>
              </div>
              <div className="sticky top-0 bg-slate-900/80 backdrop-blur-sm z-10">
                <div className="grid grid-cols-[40px_50px_140px_70px_60px_70px_110px_110px] gap-1 px-3 py-1.5 text-xs text-slate-500 border-b border-slate-700/30">
                  <div>Rc No</div>
                  <div>Dept</div>
                  <div>Tax Invoice Number</div>
                  <div>Date</div>
                  <div>Vend</div>
                  <div>Due Date</div>
                  <div className="text-right">Invoice Amt</div>
                  <div className="text-right">Balance</div>
                </div>
              </div>
              <div className="divide-y divide-slate-700/20">
                {invoices.filter(inv => inv.balance > 0).map((inv, i) => (
                  <button
                    key={`apply-${inv.year_as400}-${inv.doc_no}-${inv.seq}`}
                    onClick={() => handleApplyToInvoice(inv)}
                    className={cn(
                      "w-full grid grid-cols-[40px_50px_140px_70px_60px_70px_110px_110px] gap-1 px-3 py-2 text-xs text-left transition-all",
                      "hover:bg-blue-900/30 hover:border-l-2 hover:border-blue-500 cursor-pointer"
                    )}
                  >
                    <div className="text-slate-400 font-mono">{i + 1}</div>
                    <div className="text-yellow-300 font-mono">{inv.dep_code?.trim() || "—"}</div>
                    <div className="text-slate-200 font-mono">{inv.doc_no.trim()}</div>
                    <div className="text-slate-300">{fmtDateCell(inv.doc_date)}</div>
                    <div className="text-cyan-300 font-mono">{inv.vend_no.trim()}</div>
                    <div className="text-slate-300">{fmtDateCell(inv.due_date)}</div>
                    <div className="text-right text-slate-200 font-mono">{fmtAmt(inv.orig_amt)}</div>
                    <div className="text-right font-mono font-semibold text-amber-400">{fmtAmt(inv.balance)}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="ghost" size="sm" className="h-7 text-xs text-slate-400"
                onClick={() => { setError(null); setScreenStep("invoice-list") }}>
                F12 — Return
              </Button>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            SCRN04: Confirm — Tax Invoice Before / After Balance
            ════════════════════════════════════════════════════════════════ */}
        {screenStep === "confirm" && selectedInv && (
          <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl overflow-hidden shadow-2xl max-w-xl mx-auto">
            <div className="px-4 py-3 border-b border-slate-700/50 flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-emerald-400" />
              <span className="text-sm font-semibold text-emerald-300">ยืนยันการชำระ (SCRN04)</span>
            </div>
            <div className="p-6 space-y-5">
              {/* Invoice reference */}
              <div className="text-xs text-slate-400 space-y-1 border border-slate-700/30 rounded-lg p-3 bg-slate-900/30">
                <div className="flex justify-between">
                  <span>Invoice No.</span>
                  <span className="text-slate-200 font-mono">{selectedInv.doc_no.trim()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Vendor</span>
                  <span className="text-cyan-300 font-mono">{selectedInv.vend_no.trim()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Doc Date</span>
                  <span className="text-slate-200">{fmtDateCell(selectedInv.doc_date)}</span>
                </div>
              </div>

              {/* Before / After */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-4 py-3 bg-slate-900/40 rounded-lg">
                  <span className="text-sm text-slate-400">Tax Invoice Before Balance</span>
                  <span className="text-xl font-mono font-bold text-amber-400">{fmtAmt(balBefore)}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3 bg-emerald-900/20 rounded-lg border border-emerald-800/40">
                  <div>
                    <div className="text-sm text-slate-400">After Balance</div>
                    <div className="text-xs text-slate-500 mt-0.5">Adjust Amount: {adjustAmt}</div>
                  </div>
                  <span className={cn("text-xl font-mono font-bold", balAfter <= 0 ? "text-emerald-400" : "text-blue-400")}>
                    {fmtAmt(balAfter)}
                    {balAfter <= 0 && <span className="text-xs ml-2 text-emerald-500">✓ Paid</span>}
                  </span>
                </div>
              </div>

              {/* Payment summary */}
              <div className="text-xs text-slate-400 space-y-1 border border-slate-700/30 rounded-lg p-3 bg-slate-900/30">
                <div className="flex justify-between">
                  <span>Payment Type</span>
                  <span className="text-slate-200">
                    {payType === "1" ? "Cash" : payType === "2" ? "Draft" : "Cheque"}
                  </span>
                </div>
                {payType !== "1" && (
                  <>
                    <div className="flex justify-between">
                      <span>Bank Code</span>
                      <span className="text-slate-200 font-mono">{bankCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Cheque No.</span>
                      <span className="text-slate-200 font-mono">{chequeNo}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Cheque Date</span>
                      <span className="text-slate-200">{chequeDateInput}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between">
                  <span>Payin Type</span>
                  <span className="text-slate-200">{pinType === "L" ? "Local" : "Upcountry"}</span>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  id="ssm230-confirm-save"
                  size="sm"
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 flex-1"
                  onClick={handleConfirmSave}
                  disabled={saving}
                >
                  {saving ? (
                    <><Loader2 className="h-3 w-3 mr-1.5 animate-spin" />กำลังบันทึก...</>
                  ) : (
                    "Enter — Accept And Continue To Process"
                  )}
                </Button>
                <Button
                  variant="ghost" size="sm"
                  className="h-8 text-xs text-slate-400"
                  onClick={() => { setError(null); setScreenStep("apply") }}
                  disabled={saving}
                >
                  F12 — Return
                </Button>
              </div>
            </div>
            <div className="px-4 py-1.5 border-t border-slate-700/30 bg-slate-900/40 flex items-center gap-6 text-xs text-slate-500">
              <span><kbd className="text-slate-400">Enter</kbd> — Accept And Continue To Process</span>
              <span><kbd className="text-slate-400">F12</kbd> — Return To Select New Option</span>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}
