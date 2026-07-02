"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// AS/400 A/P Detail Record Types (ตาม DSPF SSM230)
const DOC_TYPES = [
  { code: "01", label: "Debit Note Adjust Unit Price" },
  { code: "02", label: "Debit Note Adjust A/P Amount" },
  { code: "03", label: "Debit Note Adjust C/N Goods Return" },
  { code: "04", label: "Payment Tax Invoice" },
  { code: "05", label: "Credit Note Adjust A/P Amount" },
  { code: "06", label: "Credit Note Goods Return" },
]

interface ApPayment {
  id: string
  company: string
  branch: string
  year_as400: number
  pay_doc_type: string
  pay_doc_no: string
  seq: number
  vend_no: string | null
  pay_date: string | null
  pay_amt: number
  pay_method: string | null
  bank_code: string | null
  cheque_no: string | null
  cheque_date: string | null
  note: string | null
  status: string
  inv_doc_type: string | null
  inv_doc_no: string | null
  inv_seq: number | null
}

interface ApOutstanding {
  company: string
  branch: string
  year_as400: number
  vend_no: string
  doc_type: string
  doc_no: string
  seq: number
  orig_amt: number
  balance: number
  doc_date: string | null
  due_date: string | null
  dep_code: string | null
}

const extractYear = (id: string) => id.split("-")[1] || "00"
const extractDocType = (id: string) => id.split("-")[2] || "—"

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

type ScreenStep = "type-select" | "filter" | "main"
type FormStep = "docno" | "date" | "amount" | "payment-details" | "adjust"

const PAGE_SIZE = 8

export default function SSM230Page() {
  const router = useRouter()

  // ─── Screen Step ──────────────────────────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("type-select")

  // ─── Step 1: Doc Type Selection ───────────────────────────
  const [typeInput, setTypeInput] = useState("")
  const [typeError, setTypeError] = useState("")
  const [selectedDocType, setSelectedDocType] = useState<typeof DOC_TYPES[0] | null>(null)
  const typeInputRef = useRef<HTMLInputElement>(null)

  // ─── Step 2: Filter ───────────────────────────────────────
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterVend, setFilterVend] = useState("")
  const [filterYear, setFilterYear] = useState("")
  const [filterDept, setFilterDept] = useState("")
  const companyRef = useRef<HTMLInputElement>(null)

  // ─── Step 3: Main Split Screen — Invoices (Top Half) ──────
  const [invoices, setInvoices] = useState<ApOutstanding[]>([])
  const [totalInvoices, setTotalInvoices] = useState(0)
  const [invoicePage, setInvoicePage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ApOutstanding | null>(null)

  // ─── Step 3: Main Split Screen — Bottom Form ──────────────
  const [formStep, setFormStep] = useState<FormStep>("docno")
  const [docNo, setDocNo] = useState("")
  const [dateStr, setDateStr] = useState("")
  const [docAmt, setDocAmt] = useState("")
  const [docBalance, setDocBalance] = useState<number | null>(null)
  const [referRecNo, setReferRecNo] = useState("")
  const [adjAmt, setAdjAmt] = useState("")
  
  // Payment Details Form
  const [payMethod, setPayMethod] = useState("1") // 1-Cash, 2-Draft, 3-Cheque
  const [payinType, setPayinType] = useState("L") // L-Local, U-Upcountry
  const [bankCode, setBankCode] = useState("")
  const [chequeNo, setChequeNo] = useState("")
  const [chequeDateStr, setChequeDateStr] = useState("")

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")

  const docNoRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const payMethodRef = useRef<HTMLSelectElement>(null)
  const payinTypeRef = useRef<HTMLSelectElement>(null)
  const bankCodeRef = useRef<HTMLInputElement>(null)
  const chequeNoRef = useRef<HTMLInputElement>(null)
  const chequeDateRef = useRef<HTMLInputElement>(null)
  const adjRef = useRef<HTMLInputElement>(null)

  // ─── Fetch Outstanding Invoices ───────────────────────────
  const fetchInvoices = useCallback(async () => {
    if (screenStep !== "main") return
    setLoading(true)
    try {
      const params = new URLSearchParams({
        company: filterCompany,
        branch: filterBranch,
        page: String(invoicePage),
        page_size: String(PAGE_SIZE),
      })
      if (filterVend) params.set("vend_no", filterVend)
      if (filterYear) params.set("year", filterYear)
      
      const res = await fetch(`${API}/api/v1/setup1/ap-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      // Filter out invoices that have 0 or negative balance (only unpaid invoices)
      const unpaid = data.items.filter((i: ApOutstanding) => i.balance > 0)
      setInvoices(unpaid)
      setTotalInvoices(unpaid.length)
    } catch {
      setSaveError("โหลดข้อมูลหนี้คงเหลือล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [screenStep, invoicePage, filterCompany, filterBranch, filterVend, filterYear])

  useEffect(() => { fetchInvoices() }, [fetchInvoices])

  // ─── Focus Management ─────────────────────────────────────
  useEffect(() => {
    if (screenStep === "type-select") setTimeout(() => typeInputRef.current?.focus(), 100)
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "main") setTimeout(() => docNoRef.current?.focus(), 100)
  }, [screenStep])

  useEffect(() => {
    if (formStep === "date") setTimeout(() => dateRef.current?.focus(), 50)
    if (formStep === "amount") setTimeout(() => amountRef.current?.focus(), 50)
    if (formStep === "payment-details") setTimeout(() => payMethodRef.current?.focus(), 50)
    if (formStep === "adjust") setTimeout(() => adjRef.current?.focus(), 50)
  }, [formStep])

  // ─── Step 1 Handler ───────────────────────────────────────
  const handleTypeEnter = () => {
    const code = typeInput.trim().padStart(2, "0")
    const found = DOC_TYPES.find(t => t.code === code)
    if (found) {
      setSelectedDocType(found)
      setTypeError("")
      setScreenStep("filter")
    } else {
      setTypeError("กรุณากรอกตัวเลข 01 — 06")
    }
  }

  // ─── Step 2 Handler ───────────────────────────────────────
  const handleFilterEnter = () => {
    if (!filterVend.trim()) {
      setSaveError("กรุณากรอกรหัสเจ้าหนี้")
      return
    }
    setScreenStep("main")
    setFormStep("docno")
    setSaveError("")
  }

  // ─── Bottom Form Handlers ─────────────────────────────────
  const handleFormEnter = async () => {
    if (formStep === "docno") {
      if (!docNo.trim()) return
      setFormStep("date")
    } else if (formStep === "date") {
      if (!dateStr.trim() || dateStr.length !== 6) return
      setFormStep("amount")
    } else if (formStep === "amount") {
      if (!docAmt.trim()) return
      setFormStep("payment-details")
    } else if (formStep === "payment-details") {
      if (payMethod === "3" && !chequeNo.trim()) return // Cheque No required if method is Cheque
      setFormStep("adjust")
    } else if (formStep === "adjust") {
      await handleSave()
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError("")
    try {
      const amt = parseFloat(docAmt.replace(/,/g, "")) || 0
      const adj = parseFloat(adjAmt.replace(/,/g, "")) || 0

      // Parse DDMMYY pay_date
      let payDate: string | null = null
      if (dateStr.length === 6) {
        const dd = dateStr.slice(0, 2)
        const mm = dateStr.slice(2, 4)
        const yy = parseInt(dateStr.slice(4, 6))
        payDate = `20${String(yy).padStart(2, "0")}-${mm}-${dd}`
      }

      // Parse DDMMYY cheque_date
      let chequeDate: string | null = null
      if (chequeDateStr.length === 6) {
        const cdd = chequeDateStr.slice(0, 2)
        const cmm = chequeDateStr.slice(2, 4)
        const cyy = parseInt(chequeDateStr.slice(4, 6))
        chequeDate = `20${String(cyy).padStart(2, "0")}-${cmm}-${cdd}`
      }

      const payAmt = adj > 0 ? adj : amt

      const payload = {
        company:          filterCompany,
        branch:           filterBranch,
        pay_doc_type:     selectedDocType?.code === "04" ? "171" : selectedDocType?.code || "171",
        pay_doc_no:       docNo.trim(),
        seq:              0,
        doc_detail_type:  selectedDocType?.code || "04",
        vend_no:          filterVend || (selectedRow?.vend_no ?? null),
        pay_date:         payDate,
        pay_amt:          payAmt,
        pay_method:       payMethod,
        bank_code:        bankCode.trim() || null,
        cheque_no:        chequeNo.trim() || null,
        cheque_date:      chequeDate,
        note:             null,
        status:           "A",
        // Invoice reference
        inv_company:      selectedRow ? filterCompany : null,
        inv_branch:       selectedRow ? filterBranch : null,
        inv_year:         selectedRow?.year_as400 ?? null,
        inv_vend_no:      selectedRow?.vend_no ?? null,
        inv_doc_type:     selectedRow?.doc_type ?? null,
        inv_doc_no:       selectedRow?.doc_no ?? null,
        inv_seq:          selectedRow?.seq ?? null,
      }

      const res = await fetch(`${API}/api/v1/setup1/ap-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || "บันทึกล้มเหลว")
      }
      resetForm()
      fetchInvoices()
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  const handleRowClick = (t: ApOutstanding, idx: number) => {
    setSelectedRow(t)
    setDocNo("")
    setDateStr("")
    setDocAmt("")
    setAdjAmt("")
    setDocBalance(t.balance)
    const rcNo = String((invoicePage - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
    setReferRecNo(rcNo)
    setFormStep("docno")
    setTimeout(() => docNoRef.current?.focus(), 100)
  }

  const resetForm = () => {
    setDocNo(""); setDateStr(""); setDocAmt(""); setAdjAmt("")
    setPayMethod("1"); setPayinType("L"); setBankCode(""); setChequeNo(""); setChequeDateStr("")
    setDocBalance(null); setReferRecNo(""); setSelectedRow(null)
    setFormStep("docno")
    setTimeout(() => docNoRef.current?.focus(), 50)
  }

  // ─── Global Keyboard Shortcuts ───────────────────────────
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (screenStep === "type-select") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
      } else if (screenStep === "filter") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("type-select") }
      } else if (screenStep === "main") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("filter") }
        if (e.key === "F4") { e.preventDefault(); resetForm() }
        if (e.key === "F1") { e.preventDefault(); if (formStep === "adjust" || formStep === "payment-details") handleSave() }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, formStep, docNo, dateStr, docAmt, adjAmt, payMethod, chequeNo, bankCode])

  const totalPages = Math.ceil(totalInvoices / PAGE_SIZE)

  // ══════════════════════════════════════════════════════════
  // SCREEN 1 — Doc Type Selection
  // ══════════════════════════════════════════════════════════
  if (screenStep === "type-select") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[640px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Post A/P Detail Record To Master File</span>
            <span className="text-xs font-bold text-primary">SSM230</span>
          </div>

          <div className="p-8 space-y-6">
            <div>
              <div className="text-sm font-bold mb-4">A/P Detail Record Description :</div>
              <div className="space-y-1.5 font-mono text-[13px] pl-6">
                {DOC_TYPES.map(t => (
                  <div
                    key={t.code}
                    onClick={() => { setTypeInput(t.code); setTypeError("") }}
                    className={cn(
                      "flex gap-3 cursor-pointer px-2 py-0.5 rounded transition-colors",
                      typeInput.padStart(2, "0") === t.code
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted"
                    )}
                  >
                    <span className="w-4">{t.code}</span>
                    <span>—</span>
                    <span>{t.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold whitespace-nowrap">Enter  Number of A/P Detail</span>
              <Input
                ref={typeInputRef}
                className="w-20 h-8 font-mono text-center text-sm"
                maxLength={2}
                value={typeInput}
                onChange={e => { setTypeInput(e.target.value); setTypeError("") }}
                onKeyDown={e => e.key === "Enter" && handleTypeEnter()}
                placeholder="01-06"
              />
              <Button size="sm" className="h-8 text-xs" onClick={handleTypeEnter}>
                Enter
              </Button>
            </div>

            {typeError && <p className="text-[11px] text-rose-500">{typeError}</p>}

            <div className="border-t pt-4 text-[11px] text-muted-foreground grid grid-cols-2 gap-1">
              <div>
                <span className="text-primary font-bold mr-2">Press Enter</span>
                : Process A/P Detail Record
              </div>
              <div>
                <span className="text-rose-500 font-bold mr-2">F3</span>
                : End Of Job
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════════════
  // SCREEN 2 — Filter
  // ══════════════════════════════════════════════════════════
  if (screenStep === "filter") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[600px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold">Post A/P Detail Record To Master File</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Document&nbsp;
                <span className="text-primary font-semibold">{selectedDocType?.code}</span>
                &nbsp;{selectedDocType?.label}
              </div>
            </div>
            <span className="text-xs font-bold text-primary">SSM230</span>
          </div>

          <div className="p-8 space-y-4">
            {[
              { label: "Enter  Company Code", hint: "", value: filterCompany, ref: companyRef, onChange: setFilterCompany, maxLen: 2 },
              { label: "Branch Code", hint: "", value: filterBranch, ref: undefined, onChange: setFilterBranch, maxLen: 2 },
              { label: "Vendor No.", hint: "(Required)", value: filterVend, ref: undefined, onChange: setFilterVend, maxLen: 5 },
              { label: "Year / Invoice", hint: "(Blank — All)", value: filterYear, ref: undefined, onChange: setFilterYear, maxLen: 2 },
              { label: "Department Code", hint: "(Blank For All)", value: filterDept, ref: undefined, onChange: setFilterDept, maxLen: 3 },
            ].map(({ label, hint, value, ref, onChange, maxLen }) => (
              <div key={label} className="flex items-center gap-4">
                <span className="text-sm w-44 text-right shrink-0">{label}</span>
                <Input
                  ref={ref as React.RefObject<HTMLInputElement> | undefined}
                  className="w-36 h-8 text-sm font-mono"
                  maxLength={maxLen}
                  value={value}
                  onChange={e => onChange(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleFilterEnter()}
                  placeholder={hint || undefined}
                />
                {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
              </div>
            ))}

            <div className="flex gap-3 pt-2">
              <Button className="flex-1 h-8 text-xs" onClick={handleFilterEnter}>
                Enter — Accept And Continue To Process
              </Button>
            </div>

            <div className="border-t pt-3 text-[11px] text-muted-foreground grid grid-cols-2 gap-1">
              <div><span className="text-rose-500 font-bold mr-2">F3</span>: End Of Job</div>
              <div><span className="text-amber-500 font-bold mr-2">F12</span>: Return To Select New Option</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ══════════════════════════════════════════════════════════
  // SCREEN 3 — Main Split Screen
  // ══════════════════════════════════════════════════════════
  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* ── Header ── */}
      <div className="border-b bg-card px-4 py-1.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold">SSM230</span>
            <div className="h-3 w-px bg-border" />
            <span className="text-xs font-semibold">บันทึก/แก้ไข การชำระยอดค้างชำระเจ้าหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden lg:inline">
              (Post A/P Detail Record To Master File)
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>Company: <strong className="text-foreground">{filterCompany}</strong></span>
            <span>สาขา: <strong className="text-foreground">{filterBranch}</strong></span>
            <span>เจ้าหนี้: <strong className="text-foreground">{filterVend}</strong></span>
            <Badge variant="outline" className="text-[9px] h-4 px-1.5 border-primary/30 text-primary">
              {selectedDocType?.code} — {selectedDocType?.label}
            </Badge>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchInvoices}>
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Table (Top Half) ── */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[10px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted/95 backdrop-blur-sm border-b h-7">
              <th className="font-semibold px-2 text-left w-10">ลำดับ</th>
              <th className="font-semibold px-1 text-center w-14">ประเภท</th>
              <th className="font-semibold px-1 text-center w-8">ปี</th>
              <th className="font-semibold px-2 text-left w-32">เลขที่ใบกำกับภาษี</th>
              <th className="font-semibold px-1 text-center w-20">วันที่เอกสาร</th>
              <th className="font-semibold px-1 text-center w-20">วันครบกำหนด</th>
              <th className="font-semibold px-2 text-right w-32">ยอดเงิน</th>
              <th className="font-semibold px-2 text-right w-28">ยอดคงเหลือ</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="h-32 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลหนี้ค้างชำระของเจ้าหนี้รายนี้
                </td>
              </tr>
            ) : (
              invoices.map((t, idx) => {
                const isSelected = selectedRow && selectedRow.doc_no === t.doc_no && selectedRow.seq === t.seq
                const rcNo = String((invoicePage - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
                return (
                  <tr
                    key={`${t.doc_no}-${t.seq}`}
                    onClick={() => handleRowClick(t, idx)}
                    className={cn(
                      "cursor-pointer border-b h-7 transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted/40"
                    )}
                  >
                    <td className={cn("px-2 font-mono", isSelected ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {rcNo}
                    </td>
                    <td className="px-1 text-center font-mono">{t.doc_type}</td>
                    <td className="px-1 text-center font-mono">{t.year_as400}</td>
                    <td className={cn("px-2 font-mono font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.doc_date)}</td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.due_date)}</td>
                    <td className={cn("px-2 text-right font-mono font-bold", isSelected ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.orig_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono", isSelected ? "text-primary-foreground" : "text-amber-600")}>
                      {fmtAmt(t.balance)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ── Divider + Pagination ── */}
      <div className="border-t-2 border-border/70 bg-muted/20 shrink-0 px-3 py-0.5 flex items-center justify-between">
        <span className="text-[9px] text-muted-foreground font-mono">
          แสดง {invoices.length} จาก {totalInvoices} รายการค้างชำระ
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
            <Button variant="ghost" size="icon" className="h-4 w-4" disabled={invoicePage <= 1} onClick={() => setInvoicePage(p => p - 1)}>
              <ChevronLeft className="h-2.5 w-2.5" />
            </Button>
            <span className="font-mono px-1">{invoicePage} / {totalPages}</span>
            <Button variant="ghost" size="icon" className="h-4 w-4" disabled={invoicePage >= totalPages} onClick={() => setInvoicePage(p => p + 1)}>
              <ChevronRight className="h-2.5 w-2.5" />
            </Button>
          </div>
        )}
      </div>

      {/* ── Bottom Inline Form (Voucher details & allocation) ── */}
      <div className="border-t bg-card shrink-0 px-8 py-3">
        {saveError && (
          <p className="text-[10px] text-rose-500 mb-2 bg-rose-50 border border-rose-200 rounded px-2 py-1">
            {saveError}
          </p>
        )}

        <div className="grid grid-cols-[160px_220px_1fr] gap-x-6 gap-y-2 items-center text-[11px]">

          {/* Row 1: เลขที่เอกสาร (Voucher No) */}
          <span className="text-right font-semibold font-mono">เลขที่เอกสารชำระ</span>
          <Input
            ref={docNoRef}
            className={cn(
              "h-7 text-xs font-mono",
              formStep === "docno" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
            )}
            value={docNo}
            onChange={e => setDocNo(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleFormEnter()}
            disabled={formStep !== "docno"}
            placeholder="เลขที่เอกสารชำระ"
            maxLength={6}
          />
          <div className="flex items-center gap-4">
            {docBalance !== null && formStep !== "docno" && (
              <>
                <span className="text-[10px] text-muted-foreground font-mono whitespace-nowrap">ยอดหนี้คงเหลือ</span>
                <span className="font-mono text-emerald-600 font-bold text-xs">{fmtAmt(docBalance)}</span>
              </>
            )}
          </div>

          {/* Row 2: วันที่ชำระ (DDMMYY) */}
          <span className="text-right font-semibold font-mono">
            <span className="block">วันที่ชำระเงิน</span>
            <span className="block text-[9px] font-normal text-muted-foreground">(DDMMYY)</span>
          </span>
          <Input
            ref={dateRef}
            className={cn(
              "h-7 text-xs font-mono",
              formStep === "date" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
            )}
            value={dateStr}
            onChange={e => setDateStr(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleFormEnter()}
            disabled={formStep !== "date"}
            placeholder="DDMMYY"
            maxLength={6}
          />
          <div className="flex items-center gap-4">
            {referRecNo && formStep !== "docno" && (
              <>
                <span className="text-[10px] text-muted-foreground font-mono whitespace-nowrap">อ้างอิงลำดับที่</span>
                <span className="font-mono font-bold text-xs text-primary">{referRecNo}</span>
              </>
            )}
          </div>

          {/* Row 3: ยอดเงินชำระ (AMTA#2) */}
          <span className="text-right font-semibold font-mono">
            <span className="block">ยอดเงินจ่ายชำระ</span>
            <span className="block text-[9px] font-normal text-muted-foreground">(AMTA#2)</span>
          </span>
          <Input
            ref={amountRef}
            className={cn(
              "h-7 text-xs text-right font-mono",
              formStep === "amount" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
            )}
            value={docAmt}
            onChange={e => setDocAmt(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleFormEnter()}
            disabled={formStep !== "amount"}
            placeholder="กรอกยอดเงินจ่าย"
          />
          <div className="flex items-center gap-3 text-[10px]" />

          {/* Row 4: วิธีชำระ & Cheque/Draft details */}
          <span className="text-right font-semibold font-mono">วิธีจ่าย / รายละเอียด</span>
          <div className="flex gap-2 items-center">
            <select
              ref={payMethodRef}
              className={cn(
                "h-7 w-28 text-[11px] font-mono border rounded px-2 bg-background focus:ring-1 focus:ring-primary",
                formStep === "payment-details" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
              )}
              value={payMethod}
              onChange={e => setPayMethod(e.target.value)}
              disabled={formStep !== "payment-details"}
            >
              <option value="1">1 — Cash</option>
              <option value="2">2 — Draft</option>
              <option value="3">3 — Cheque</option>
            </select>

            <select
              ref={payinTypeRef}
              className="h-7 w-20 text-[11px] font-mono border rounded px-1 bg-background focus:ring-1 focus:ring-primary"
              value={payinType}
              onChange={e => setPayinType(e.target.value)}
              disabled={formStep !== "payment-details"}
            >
              <option value="L">L - Local</option>
              <option value="U">U - Upcountry</option>
            </select>
          </div>

          <div className="flex gap-3 items-center">
            {(payMethod === "3" || payMethod === "2") && (
              <>
                <Input
                  ref={bankCodeRef}
                  className="h-7 w-16 text-xs font-mono"
                  placeholder="ธนาคาร"
                  maxLength={3}
                  value={bankCode}
                  onChange={e => setBankCode(e.target.value.toUpperCase())}
                  disabled={formStep !== "payment-details"}
                />
                <Input
                  ref={chequeNoRef}
                  className="h-7 w-24 text-xs font-mono"
                  placeholder="เลขที่เช็ค"
                  maxLength={8}
                  value={chequeNo}
                  onChange={e => setChequeNo(e.target.value)}
                  disabled={formStep !== "payment-details"}
                />
                <Input
                  ref={chequeDateRef}
                  className="h-7 w-24 text-xs font-mono"
                  placeholder="เช็ค DDMMYY"
                  maxLength={6}
                  value={chequeDateStr}
                  onChange={e => setChequeDateStr(e.target.value)}
                  disabled={formStep !== "payment-details"}
                  onKeyDown={e => e.key === "Enter" && handleFormEnter()}
                />
              </>
            )}
            {formStep === "payment-details" && (
              <Button size="sm" className="h-6 text-[10px]" onClick={handleFormEnter}>ถัดไป</Button>
            )}
          </div>

          {/* Row 5: ADJA#3 — ยอดชำระ Invoice นี้ */}
          {formStep === "adjust" && (
            <>
              <span className="text-right font-semibold font-mono">
                <span className="block">ยอดชำระ Invoice นี้</span>
                <span className="block text-[9px] font-normal text-muted-foreground">(ADJA#3)</span>
              </span>
              <Input
                ref={adjRef}
                className="h-7 text-xs text-right font-mono border-primary ring-1 ring-primary bg-primary/5"
                value={adjAmt}
                onChange={e => setAdjAmt(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleFormEnter()}
                placeholder="ยอดที่ตัดให้ invoice นี้"
              />
              <div className="flex items-center gap-3 text-[10px]">
                {docAmt && (
                  <>
                    <span className="text-muted-foreground font-mono whitespace-nowrap">ยอดเงินชำระคงเหลือ:</span>
                    <span className="font-mono font-bold text-emerald-600">
                      {fmtAmt(Math.max(0, (parseFloat(docAmt.replace(/,/g,"")) || 0) - (parseFloat(adjAmt.replace(/,/g,"")) || 0)))}
                    </span>
                  </>
                )}
              </div>
            </>
          )}

        </div>
      </div>

      {/* ── Footer ── */}
      <div className="border-t bg-muted/5 px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 text-[10px]">
          <Button
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={handleFormEnter}
            disabled={saving}
          >
            {saving
              ? <><Loader2 className="h-3 w-3 animate-spin mr-1" />กำลังบันทึก...</>
              : `Enter — ${formStep === "adjust" ? "บันทึก (Save)" : "Edit Input Data"}`
            }
          </Button>

          {formStep === "adjust" && (
            <Button
              variant="outline"
              size="sm"
              className="h-6 text-[10px] px-3"
              onClick={handleSave}
              disabled={saving}
            >
              F1 — Process Advance Amt.Bal
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={resetForm}
          >
            F4 — Cancel Document No.
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => setScreenStep("filter")}
          >
            F12 — Return To Company Code
          </Button>

          <div className="flex-1" />

          <span className="text-[9px] text-muted-foreground font-mono hidden md:inline">
            Page — Paging Information
          </span>

          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-[10px] px-3 text-muted-foreground"
            onClick={() => router.push("/setup1")}
          >
            F3 — End Of Job
          </Button>
        </div>
      </div>

    </div>
  )
}
