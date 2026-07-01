"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// AS/400 A/R Detail Record Types (เธ•เธฒเธก DSPF SSM210)
const DOC_TYPES = [
  { code: "01", label: "Debit Note Adjust Unit Price" },
  { code: "02", label: "Debit Note Adjust A/R Amount" },
  { code: "03", label: "Debit Note Adjust C/N Goods Return" },
  { code: "04", label: "เธฃเธฑเธเน€เธเธดเธเธเธฒเธเธเธฒเธฃเธเธฒเธข" },
  { code: "05", label: "Credit Note Adjust A/R Amount" },
  { code: "06", label: "Credit Note Goods Return" },
]

interface ArPayment {
  id: string
  company: string
  branch: string
  cust_no: string | null
  doc_no: string          // เน€เธฅเธเธ—เธตเนเน€เธญเธเธชเธฒเธฃ (Number เนเธ AS/400)
  pay_date: string | null
  pay_method: string | null
  pay_amt: number
  adj_amt: number
  bank_code: string | null
  cheque_no: string | null
  note: string | null
  status: string
}

// Extract year from id format: "99-26-115-010001-0"
const extractYear = (id: string) => id.split("-")[1] || "00"
// Extract doc_type from id format
const extractDocType = (id: string) => id.split("-")[2] || "โ€”"

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "โ€”"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

type ScreenStep = "type-select" | "filter" | "main"
type FormStep = "docno" | "date" | "amount" | "adjust"

const PAGE_SIZE = 10

export default function SSM210Page() {
  const router = useRouter()

  // โ”€โ”€โ”€ Screen Step โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const [screenStep, setScreenStep] = useState<ScreenStep>("type-select")

  // โ”€โ”€โ”€ Step 1: Doc Type Selection โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const [typeInput, setTypeInput] = useState("")
  const [typeError, setTypeError] = useState("")
  const [selectedDocType, setSelectedDocType] = useState<typeof DOC_TYPES[0] | null>(null)
  const typeInputRef = useRef<HTMLInputElement>(null)

  // โ”€โ”€โ”€ Step 2: Filter โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterCust, setFilterCust] = useState("")
  const [filterYear, setFilterYear] = useState("")
  const [filterDept, setFilterDept] = useState("")
  const companyRef = useRef<HTMLInputElement>(null)

  // โ”€โ”€โ”€ Step 3: Main Split Screen โ€” Table โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const [items, setItems] = useState<ArPayment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ArPayment | null>(null)

  // โ”€โ”€โ”€ Step 3: Main Split Screen โ€” Bottom Form โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const [formStep, setFormStep] = useState<FormStep>("docno")
  const [docNo, setDocNo] = useState("")
  const [dateStr, setDateStr] = useState("")
  const [docAmt, setDocAmt] = useState("")
  const [docBalance, setDocBalance] = useState<number | null>(null)
  const [referRecNo, setReferRecNo] = useState("")
  const [adjAmt, setAdjAmt] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")

  const docNoRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const adjRef = useRef<HTMLInputElement>(null)

  // โ”€โ”€โ”€ Fetch Data โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const fetchData = useCallback(async () => {
    if (screenStep !== "main") return
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
      })
      if (filterCust) params.set("search", filterCust)
      const res = await fetch(`${API}/api/v1/setup1/ar-payments?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
    } catch {
      setSaveError("เนเธซเธฅเธ”เธเนเธญเธกเธนเธฅเธฅเนเธกเน€เธซเธฅเธง")
    } finally {
      setLoading(false)
    }
  }, [screenStep, page, filterCust])

  useEffect(() => { fetchData() }, [fetchData])

  // โ”€โ”€โ”€ Focus Management โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  useEffect(() => {
    if (screenStep === "type-select") setTimeout(() => typeInputRef.current?.focus(), 100)
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "main") setTimeout(() => docNoRef.current?.focus(), 100)
  }, [screenStep])

  useEffect(() => {
    if (formStep === "date") setTimeout(() => dateRef.current?.focus(), 50)
    if (formStep === "amount") setTimeout(() => amountRef.current?.focus(), 50)
    if (formStep === "adjust") setTimeout(() => adjRef.current?.focus(), 50)
  }, [formStep])

  // โ”€โ”€โ”€ Step 1 Handler โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const handleTypeEnter = () => {
    const code = typeInput.trim().padStart(2, "0")
    const found = DOC_TYPES.find(t => t.code === code)
    if (found) {
      setSelectedDocType(found)
      setTypeError("")
      setScreenStep("filter")
    } else {
      setTypeError("เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธ•เธฑเธงเน€เธฅเธ 01 โ€” 06")
    }
  }

  // โ”€โ”€โ”€ Step 2 Handler โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const handleFilterEnter = () => {
    setScreenStep("main")
    setFormStep("docno")
    setSaveError("")
  }

  // โ”€โ”€โ”€ Bottom Form Handlers โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const handleFormEnter = async () => {
    if (formStep === "docno") {
      if (!docNo.trim()) return
      // Try to match against existing records in table
      const matched = items.find(
        i => i.pay_doc_no === docNo.trim() || String(i.orig_doc_no_n) === docNo.trim()
      )
      if (matched) {
        setSelectedRow(matched)
        setReferRecNo(String(matched.seq).padStart(3, "0"))
        // Auto-fill date if available
        if (matched.pay_date) {
          const d = new Date(matched.pay_date)
          const dd = String(d.getDate()).padStart(2, "0")
          const mm = String(d.getMonth() + 1).padStart(2, "0")
          const yy = String(d.getFullYear()).slice(-2)
          setDateStr(`${dd}${mm}${yy}`)
        }
        setDocBalance(matched.pay_amt)
      }
      setFormStep("date")
    } else if (formStep === "date") {
      setFormStep("amount")
    } else if (formStep === "amount") {
      const amt = parseFloat(docAmt.replace(/,/g, "")) || 0
      setDocBalance(amt)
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

      // Parse DDMMYY date
      let payDate: string | null = null
      if (dateStr.length === 6) {
        const dd = dateStr.slice(0, 2)
        const mm = dateStr.slice(2, 4)
        const yy = parseInt(dateStr.slice(4, 6))
        payDate = `20${String(yy).padStart(2, "0")}-${mm}-${dd}`
      }

      const payload = {
        company: filterCompany,
        branch: filterBranch,
        doc_no: docNo.trim(),
        cust_no: filterCust || null,
        pay_date: payDate,
        pay_method: "L",
        pay_amt: amt,
        adj_amt: adj,
        bank_code: null,
        cheque_no: null,
        note: docNo.trim(),
        status: "A",
      }

      const res = await fetch(`${API}/api/v1/setup1/ar-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || "เธเธฑเธเธ—เธถเธเธฅเนเธกเน€เธซเธฅเธง")
      }
      resetForm()
      fetchData()
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "เธเธฑเธเธ—เธถเธเธฅเนเธกเน€เธซเธฅเธง")
    } finally {
      setSaving(false)
    }
  }

  // โ”€โ”€โ”€ Row Click โ’ Auto-fill bottom form โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
  const handleRowClick = (t: ArPayment, idx: number) => {
    setSelectedRow(t)
    // Fill Document No (เนเธเน doc_no เธเธฒเธ API)
    setDocNo(t.doc_no?.trim() || "")
    // Date เธงเธฑเธเธ—เธตเนเธฃเธฑเธเน€เธเธดเธ โ’ เธ•เนเธญเธเธเธฃเธญเธเน€เธญเธเน€เธชเธกเธญ (เนเธกเน auto-fill เธเธฒเธ invoice)
    setDateStr("") // clear เน€เธชเธกเธญ เนเธซเนเธเธฃเธญเธเธงเธฑเธเธ—เธตเนเธฃเธฑเธเน€เธเธดเธเนเธซเธกเน
    // Fill Amount from invoice
    setDocAmt(String(t.pay_amt))
    setDocBalance(t.pay_amt)
    // Fill Refer Record No
    const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
    setReferRecNo(rcNo)
    // Jump to date step first (user must enter payment date)
    setFormStep("date")
    setTimeout(() => dateRef.current?.focus(), 100)
  }

  const resetForm = () => {
    setDocNo(""); setDateStr(""); setDocAmt(""); setAdjAmt("")
    setDocBalance(null); setReferRecNo(""); setSelectedRow(null)
    setFormStep("docno")
    setTimeout(() => docNoRef.current?.focus(), 50)
  }

  // โ”€โ”€โ”€ Global Keyboard โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€โ”€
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
        if (e.key === "F1") { e.preventDefault(); if (formStep === "adjust") handleSave() }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, formStep, docNo, dateStr, docAmt, adjAmt])

  const totalPages = Math.ceil(total / PAGE_SIZE)

  // โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•
  // SCREEN 1 โ€” Doc Type Selection
  // โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•
  if (screenStep === "type-select") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[640px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          {/* Title bar */}
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground">Post A/R Detail Record To Master File</span>
            <span className="text-xs font-bold text-primary">SSM210</span>
          </div>

          <div className="p-8 space-y-6">
            {/* Doc type list */}
            <div>
              <div className="text-sm font-bold mb-4">A/R Detail Record Description :</div>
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
                    <span>โ€”</span>
                    <span>{t.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Input */}
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold whitespace-nowrap">Enter  Number of A/R Detail</span>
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

            {/* Function keys */}
            <div className="border-t pt-4 text-[11px] text-muted-foreground grid grid-cols-2 gap-1">
              <div>
                <span className="text-primary font-bold mr-2">Press Enter</span>
                : Process A/R Detail Record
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

  // โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•
  // SCREEN 2 โ€” Filter
  // โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•
  if (screenStep === "filter") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[600px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          {/* Title */}
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold">Post A/R Detail Record To Master File</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                Document&nbsp;
                <span className="text-primary font-semibold">{selectedDocType?.code}</span>
                &nbsp;{selectedDocType?.label}
              </div>
            </div>
            <span className="text-xs font-bold text-primary">SSM210</span>
          </div>

          <div className="p-8 space-y-4">
            {/* Filter fields โ€” เธ•เธฒเธก AS/400 layout */}
            {[
              { label: "Enter  Company Code", hint: "", value: filterCompany, ref: companyRef, onChange: setFilterCompany, maxLen: 2 },
              { label: "Branch Code", hint: "", value: filterBranch, ref: undefined, onChange: setFilterBranch, maxLen: 2 },
              { label: "Customer Code", hint: "(Blank For All)", value: filterCust, ref: undefined, onChange: setFilterCust, maxLen: 7 },
              { label: "Year / Invoice", hint: "(Blank โ€” All)", value: filterYear, ref: undefined, onChange: setFilterYear, maxLen: 2 },
              { label: "Department Code", hint: "(Blank Fo All)", value: filterDept, ref: undefined, onChange: setFilterDept, maxLen: 3 },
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
                Enter โ€” Accept And Continue To Process
              </Button>
            </div>

            {/* Function keys */}
            <div className="border-t pt-3 text-[11px] text-muted-foreground grid grid-cols-2 gap-1">
              <div><span className="text-rose-500 font-bold mr-2">F3</span>: End Of Job</div>
              <div><span className="text-amber-500 font-bold mr-2">F12</span>: Return To Select New Option</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•
  // SCREEN 3 โ€” Main Split Screen
  // โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•โ•
  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* โ”€โ”€ Header โ”€โ”€ */}
      <div className="border-b bg-card px-4 py-1.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold">SSM210</span>
            <div className="h-3 w-px bg-border" />
            <span className="text-xs font-semibold">เธเธฑเธเธ—เธถเธ/เนเธเนเนเธ เธเธฒเธฃเธเธณเธฃเธฐเธขเธญเธ”เธเนเธฒเธเธเธณเธฃเธฐเธฅเธนเธเธซเธเธตเน</span>
            <span className="text-[10px] text-muted-foreground hidden lg:inline">
              (Post A/R Detail Record To Master File)
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>Company: <strong className="text-foreground">{filterCompany}</strong></span>
            <span>เธชเธฒเธเธฒ: <strong className="text-foreground">{filterBranch}</strong></span>
            {filterCust && <span>เธฅเธนเธเธเนเธฒ: <strong className="text-foreground">{filterCust}</strong></span>}
            <Badge variant="outline" className="text-[9px] h-4 px-1.5 border-primary/30 text-primary">
              {selectedDocType?.code} โ€” {selectedDocType?.label}
            </Badge>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchData}>
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* โ”€โ”€ Table (Top Half) โ”€โ”€ */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[10px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted/95 backdrop-blur-sm border-b h-7">
              <th className="font-semibold px-2 text-left w-10">เธฅเธณเธ”เธฑเธ</th>
              <th className="font-semibold px-1 text-center w-14">เธเธฃเธฐเน€เธ เธ—</th>
              <th className="font-semibold px-1 text-center w-8">เธเธต</th>
              <th className="font-semibold px-2 text-left w-32">เน€เธฅเธเธ—เธตเนเน€เธญเธเธชเธฒเธฃ</th>
              <th className="font-semibold px-1 text-center w-20">เธงเธฑเธเธ—เธตเน Invoice</th>
              <th className="font-semibold px-1 text-left w-24">เธฃเธซเธฑเธชเธฅเธนเธเธเนเธฒ</th>
              <th className="font-semibold px-2 text-right w-32">เธขเธญเธ”เน€เธเธดเธ</th>
              <th className="font-semibold px-2 text-right w-28">เธขเธญเธ”เธเธเน€เธซเธฅเธทเธญ</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="h-32 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">เธเธณเธฅเธฑเธเนเธซเธฅเธ”...</span>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  เนเธกเนเธเธเธเนเธญเธกเธนเธฅ
                </td>
              </tr>
            ) : (
              items.map((t, idx) => {
                const isSelected = selectedRow?.id === t.id
                const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
                return (
                  <tr
                    key={t.id}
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
                    <td className="px-1 text-center font-mono">{extractDocType(t.id)}</td>
                    <td className="px-1 text-center font-mono">
                      {extractYear(t.id)}
                    </td>
                    <td className={cn("px-2 font-mono font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "โ€”"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.pay_date)}</td>
                    <td className="px-1 font-mono">{t.cust_no || "โ€”"}</td>
                    <td className={cn("px-2 text-right font-mono font-bold", isSelected ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.pay_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono", isSelected ? "text-primary-foreground" : "text-amber-600")}>
                      {fmtAmt(t.adj_amt)}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* โ”€โ”€ Divider + Pagination (AS/400 style separator) โ”€โ”€ */}
      <div className="border-t-2 border-border/70 bg-muted/20 shrink-0 px-3 py-0.5 flex items-center justify-between">
        <span className="text-[9px] text-muted-foreground font-mono">
          เนเธชเธ”เธ {items.length} เธเธฒเธ {total.toLocaleString()} เธฃเธฒเธขเธเธฒเธฃ
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
            <Button variant="ghost" size="icon" className="h-4 w-4" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-2.5 w-2.5" />
            </Button>
            <span className="font-mono px-1">{page} / {totalPages}</span>
            <Button variant="ghost" size="icon" className="h-4 w-4" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="h-2.5 w-2.5" />
            </Button>
          </div>
        )}
      </div>

      {/* โ”€โ”€ Bottom Inline Form (เนเธกเนเนเธเน Dialog โ€” เธญเธขเธนเนเธ—เธตเนเธซเธเนเธฒเน€เธ”เธตเธขเธงเธเธฑเธ) โ”€โ”€ */}
      <div className="border-t bg-card shrink-0 px-8 py-3">
        {saveError && (
          <p className="text-[10px] text-rose-500 mb-2 bg-rose-50 border border-rose-200 rounded px-2 py-1">
            {saveError}
          </p>
        )}

        <div className="grid grid-cols-[160px_220px_1fr] gap-x-6 gap-y-2 items-center text-[11px]">

          {/* Row 1: Document No. + Document Balance Left */}
          <span className="text-right font-semibold font-mono">Enter  Document No.</span>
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
            placeholder="เน€เธฅเธเธ—เธตเนเน€เธญเธเธชเธฒเธฃ"
          />
          <div className="flex items-center gap-4">
            {docBalance !== null && formStep !== "docno" && (
              <>
                <span className="text-[10px] text-muted-foreground font-mono whitespace-nowrap">เธขเธญเธ”เธเธเน€เธซเธฅเธทเธญ</span>
                <span className="font-mono text-emerald-600 font-bold text-xs">{fmtAmt(docBalance)}</span>
              </>
            )}
          </div>

          {/* Row 2: เธงเธฑเธเธ—เธตเนเธฃเธฑเธเน€เธเธดเธ + เธญเนเธฒเธเธญเธดเธเธฅเธณเธ”เธฑเธ */}
          <span className="text-right font-semibold font-mono">
            <span className="block">เธงเธฑเธเธ—เธตเนเธฃเธฑเธเน€เธเธดเธ</span>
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
            disabled={formStep === "docno"}
            placeholder="DDMMYY โ€” เธเธฃเธญเธเธงเธฑเธเธ—เธตเนเธฃเธฑเธเน€เธเธดเธ"
            maxLength={6}
          />
          <div className="flex items-center gap-4">
            {referRecNo && formStep !== "docno" && (
              <>
                <span className="text-[10px] text-muted-foreground font-mono whitespace-nowrap">เธญเนเธฒเธเธญเธดเธเธฅเธณเธ”เธฑเธเธ—เธตเน</span>
                <span className="font-mono font-bold text-xs text-primary">{referRecNo}</span>
              </>
            )}
          </div>

          {/* Row 3: เธขเธญเธ”เน€เธเธดเธ Invoice + เธขเธญเธ”เธฃเธฑเธเธเธณเธฃเธฐ */}
          <span className="text-right font-semibold font-mono">เธขเธญเธ”เน€เธเธดเธ Invoice</span>
          <Input
            ref={amountRef}
            className={cn(
              "h-7 text-xs text-right font-mono",
              formStep === "amount" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
            )}
            value={docAmt}
            onChange={e => setDocAmt(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleFormEnter()}
            disabled={formStep !== "amount" && formStep !== "adjust"}
            placeholder="0.00"
          />
          <div className="flex items-center gap-4">
            {formStep === "adjust" && (
              <>
                <span className="text-[10px] font-semibold font-mono whitespace-nowrap">เธขเธญเธ”เธฃเธฑเธเธเธณเธฃเธฐ</span>
                <Input
                  ref={adjRef}
                  className="h-7 text-xs text-right font-mono w-40 border-primary ring-1 ring-primary bg-primary/5"
                  value={adjAmt}
                  onChange={e => setAdjAmt(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleFormEnter()}
                  placeholder="0.00"
                />
              </>
            )}
          </div>

        </div>
      </div>

      {/* โ”€โ”€ Footer: Function Keys โ”€โ”€ */}
      <div className="border-t bg-muted/5 px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 text-[10px]">
          <Button
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={handleFormEnter}
            disabled={saving}
          >
            {saving
              ? <><Loader2 className="h-3 w-3 animate-spin mr-1" />เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...</>
              : `Enter โ€” ${formStep === "adjust" ? "เธเธฑเธเธ—เธถเธ (Save)" : "Edit Input Data"}`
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
              F1 โ€” Process Advance Amt.Bal
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={resetForm}
          >
            F4 โ€” Cancel Document No.
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => setScreenStep("filter")}
          >
            F12 โ€” Return To Company Code
          </Button>

          <div className="flex-1" />

          <span className="text-[9px] text-muted-foreground font-mono hidden md:inline">
            Page โ€” Paging Information
          </span>

          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-[10px] px-3 text-muted-foreground"
            onClick={() => router.push("/setup1")}
          >
            F3 โ€” End Of Job
          </Button>
        </div>
      </div>

    </div>
  )
}
