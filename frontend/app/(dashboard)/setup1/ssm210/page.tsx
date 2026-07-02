"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// AS/400 A/R Detail Record Types (ตาม DSPF SSM210)
const DOC_TYPES = [
  { code: "01", label: "Debit Note Adjust Unit Price" },
  { code: "02", label: "Debit Note Adjust A/R Amount" },
  { code: "03", label: "Debit Note Adjust C/N Goods Return" },
  { code: "04", label: "รับเงินจากการขาย" },
  { code: "05", label: "Credit Note Adjust A/R Amount" },
  { code: "06", label: "Credit Note Goods Return" },
]

interface ArPayment {
  id: string
  company: string
  branch: string
  year_as400: number          // YARAM2 — ปี (2-digit)
  pay_doc_type: string        // DCDAM2 — ประเภทเอกสารชำระ
  pay_doc_no: string          // DNOAM2 — เลขที่เอกสารชำระ
  seq: number                 // SEQAM2
  cust_no: string | null      // CNOAM2
  pay_date: string | null     // IDTAM2 → ISO date
  pay_amt: number             // AMTAM2
  adj_amt: number             // ACYAM2
  status: string
  // Invoice reference (from RDCAM2/RDNAM2/RSQAM2 — ชี้กลับ BIKAM1)
  inv_doc_type: string | null // RDCAM2
  inv_doc_no: string | null   // RDNAM2
  inv_seq: number | null      // RSQAM2
  // Legacy aliases (kept for display)
  doc_no: string              // alias for pay_doc_no
  doc_type: string            // alias for pay_doc_type
  pay_method: string | null
  bank_code: string | null
  cheque_no: string | null
  note: string | null
}


// Extract year from id format: "99-26-115-010001-0"
const extractYear = (id: string) => id.split("-")[1] || "00"
// Extract doc_type from id format
const extractDocType = (id: string) => id.split("-")[2] || "—"

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

type ScreenStep = "type-select" | "filter" | "main"
type FormStep = "docno" | "date" | "amount" | "adjust"

const PAGE_SIZE = 10

export default function SSM210Page() {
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
  const [filterCust, setFilterCust] = useState("")
  const [filterYear, setFilterYear] = useState("")
  const [filterDept, setFilterDept] = useState("")
  const companyRef = useRef<HTMLInputElement>(null)

  // ─── Step 3: Main Split Screen — Table ────────────────────
  const [items, setItems] = useState<ArPayment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ArPayment | null>(null)

  // ─── Step 3: Main Split Screen — Bottom Form ──────────────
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
  const referRecNoRef = useRef<HTMLInputElement>(null)
  const adjRef = useRef<HTMLInputElement>(null)

  // ─── Fetch Data ───────────────────────────────────────────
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
      setSaveError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [screenStep, page, filterCust])

  useEffect(() => { fetchData() }, [fetchData])

  // ─── Focus Management ─────────────────────────────────────
  useEffect(() => {
    if (screenStep === "type-select") setTimeout(() => typeInputRef.current?.focus(), 100)
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "main") setTimeout(() => docNoRef.current?.focus(), 100)
  }, [screenStep])

  useEffect(() => {
    if (formStep === "date") setTimeout(() => dateRef.current?.focus(), 50)
    if (formStep === "amount") setTimeout(() => amountRef.current?.focus(), 50)
    if (formStep === "adjust") setTimeout(() => referRecNoRef.current?.focus(), 50)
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
    setScreenStep("main")
    setFormStep("docno")
    setSaveError("")
  }

  // ─── Bottom Form Handlers ─────────────────────────────────
  const handleFormEnter = async () => {
    if (formStep === "docno") {
      if (!docNo.trim()) return
      const matched = items.find(
        i => i.pay_doc_no === docNo.trim() || i.inv_doc_no === docNo.trim()
      )
      if (matched) {
        setSelectedRow(matched)
        setReferRecNo(String(matched.seq).padStart(3, "0"))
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
      if (!dateStr.trim() || dateStr.length !== 6) return
      setFormStep("amount")
    } else if (formStep === "amount") {
      if (!docAmt.trim()) return
      const amt = parseFloat(docAmt.replace(/,/g, "")) || 0
      setDocBalance(amt)
      setFormStep("adjust")
      setTimeout(() => referRecNoRef.current?.focus(), 50)
    } else if (formStep === "adjust") {
      if (document.activeElement === referRecNoRef.current) {
        const idx = parseInt(referRecNo) - 1
        if (idx >= 0 && idx < items.length) {
          const matched = items[idx]
          setSelectedRow(matched)
          if (!adjAmt.trim()) {
            setAdjAmt(String(matched.pay_amt))
          }
          setTimeout(() => adjRef.current?.focus(), 50)
        } else {
          setSaveError("Invalid Refer Record No.")
        }
      } else {
        await handleSave()
      }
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

      // AMTA#2 = ยอดรวมในใบเสร็จ (receipt total — user พิมพ์เอง)
      // ADJA#3 = ยอดที่ตัดให้ invoice นี้ (adjust — อาจน้อยกว่า AMTA#2)
      // API pay_amt = ADJA#3 (ยอดที่ตัดจริง) — ใช้ adj ถ้ากรอก, fallback amt
      const payAmt = adj > 0 ? adj : amt

      const payload = {
        company:          filterCompany,
        branch:           filterBranch,
        // Payment document identity (BIKAM2 PK fields)
        pay_doc_type:     selectedDocType?.code === "04" ? "171" : selectedDocType?.code || "171",
        pay_doc_no:       docNo.trim(),
        seq:              0,
        doc_detail_type:  selectedDocType?.code || "04",
        // Customer
        cust_no:          filterCust || (selectedRow?.cust_no ?? null),
        // Payment date
        pay_date:         payDate,
        // pay_amt = ADJA#3 (amount applied to this invoice)
        pay_amt:          payAmt,
        // Invoice reference — ใช้ค้นหา BIKAM1 เพื่อ UPDATE balance
        inv_company:      selectedRow ? filterCompany : null,
        inv_branch:       selectedRow ? filterBranch : null,
        inv_year:         selectedRow?.year_as400 ?? null,
        inv_cust_no:      selectedRow?.cust_no ?? null,
        inv_doc_type:     selectedRow?.doc_type ?? null,
        inv_doc_no:       selectedRow?.pay_doc_no ?? null,
        inv_seq:          selectedRow?.seq ?? null,
        status:           "A",
      }

      const res = await fetch(`${API}/api/v1/setup1/ar-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const e = await res.json()
        const errorMsg = typeof e.detail === "string"
          ? e.detail
          : Array.isArray(e.detail)
            ? e.detail.map((d: any) => `${d.loc.join('.')}: ${d.msg}`).join(", ")
            : JSON.stringify(e.detail) || "บันทึกล้มเหลว"
        throw new Error(errorMsg)
      }
      resetForm()
      fetchData()
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  // ─── Row Click → เลือก Invoice — เก็บไว้เป็น reference ────────────────
  const handleRowClick = (t: ArPayment, idx: number) => {
    setSelectedRow(t)
    const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
    setReferRecNo(rcNo)
    setDocBalance(t.pay_amt)
    if (formStep === "docno") {
      setTimeout(() => docNoRef.current?.focus(), 100)
    } else if (formStep === "adjust") {
      setAdjAmt(String(t.pay_amt))
      setTimeout(() => adjRef.current?.focus(), 100)
    }
  }

  const resetForm = () => {
    setDocNo(""); setDateStr(""); setDocAmt(""); setAdjAmt("")
    setDocBalance(null); setReferRecNo(""); setSelectedRow(null)
    setFormStep("docno")
    setTimeout(() => docNoRef.current?.focus(), 50)
  }

  // ─── Global Keyboard ──────────────────────────────────────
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

  // ══════════════════════════════════════════════════════════
  // SCREEN 1 — Doc Type Selection
  // ══════════════════════════════════════════════════════════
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
                    <span>—</span>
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

  // ══════════════════════════════════════════════════════════
  // SCREEN 2 — Filter
  // ══════════════════════════════════════════════════════════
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
            {/* Filter fields — ตาม AS/400 layout */}
            {[
              { label: "Enter  Company Code", hint: "", value: filterCompany, ref: companyRef, onChange: setFilterCompany, maxLen: 2 },
              { label: "Branch Code", hint: "", value: filterBranch, ref: undefined, onChange: setFilterBranch, maxLen: 2 },
              { label: "Customer Code", hint: "(Blank For All)", value: filterCust, ref: undefined, onChange: setFilterCust, maxLen: 7 },
              { label: "Year / Invoice", hint: "(Blank — All)", value: filterYear, ref: undefined, onChange: setFilterYear, maxLen: 2 },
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
                Enter — Accept And Continue To Process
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

  // ══════════════════════════════════════════════════════════
  // SCREEN 3 — Main Split Screen
  // ══════════════════════════════════════════════════════════
  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* ── Header ── */}
      <div className="border-b bg-card px-4 py-1.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold">SSM210</span>
            <div className="h-3 w-px bg-border" />
            <span className="text-xs font-semibold">บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden lg:inline">
              (Post A/R Detail Record To Master File)
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>Company: <strong className="text-foreground">{filterCompany}</strong></span>
            <span>สาขา: <strong className="text-foreground">{filterBranch}</strong></span>
            {filterCust && <span>ลูกค้า: <strong className="text-foreground">{filterCust}</strong></span>}
            <Badge variant="outline" className="text-[9px] h-4 px-1.5 border-primary/30 text-primary">
              {selectedDocType?.code} — {selectedDocType?.label}
            </Badge>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchData}>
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
              <th className="font-semibold px-1 text-center w-20">วันที่ Invoice</th>
              <th className="font-semibold px-1 text-left w-24">รหัสลูกค้า</th>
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
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล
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
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.pay_date)}</td>
                    <td className="px-1 font-mono">{t.cust_no || "—"}</td>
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

      {/* ── Divider + Pagination (AS/400 style separator) ── */}
      <div className="border-t-2 border-border/70 bg-muted/20 shrink-0 px-3 py-0.5 flex items-center justify-between">
        <span className="text-[9px] text-muted-foreground font-mono">
          แสดง {items.length} จาก {total.toLocaleString()} รายการ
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

      {/* ── Bottom Inline Form (ไม่ใช่ Dialog — อยู่ที่หน้าเดียวกัน) ── */}
      <div className="border-t bg-card shrink-0 px-8 py-3">
        {saveError && (
          <p className="text-[10px] text-rose-500 mb-2 bg-rose-50 border border-rose-200 rounded px-2 py-1">
            {saveError}
          </p>
        )}

        <div className="grid grid-cols-[180px_220px_1fr] gap-x-6 gap-y-2 items-center text-[11px]">

          {/* Row 1: Document No. */}
          <span className="text-right font-semibold font-mono">Document No.</span>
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
            placeholder="Document No."
          />
          <div className="flex items-center gap-4" />

          {/* Row 2: Date (DMY) */}
          <span className="text-right font-semibold font-mono">
            <span className="block">Date (DMY)</span>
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
            placeholder="DDMMYY"
            disabled={formStep !== "date"}
            maxLength={6}
          />
          <div className="flex items-center gap-4" />

          {/* Row 3: Document Amount */}
          <span className="text-right font-semibold font-mono">Document Amount</span>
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
            placeholder="Document Amount"
          />
          <div className="flex items-center gap-3 text-[10px]" />

          {/* Row 4: Document Balance Left (only shown in adjust step) */}
          {formStep === "adjust" && (
            <>
              <span className="text-right font-semibold font-mono text-muted-foreground">Document Balance Left</span>
              <div className="h-7 flex items-center">
                <span className="font-mono font-bold text-amber-600 text-sm">
                  {fmtAmt(Math.max(0, (parseFloat(docAmt.replace(/,/g,"")) || 0) - (parseFloat(adjAmt.replace(/,/g,"")) || 0)))}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[10px]" />
            </>
          )}

          {/* Row 5: Refer Record No. (only shown in adjust step) */}
          {formStep === "adjust" && (
            <>
              <span className="text-right font-semibold font-mono">Refer Record No.</span>
              <Input
                ref={referRecNoRef}
                className="h-7 text-xs font-mono border-primary ring-1 ring-primary bg-primary/5"
                value={referRecNo}
                onChange={e => setReferRecNo(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleFormEnter()}
                placeholder="000"
                maxLength={3}
              />
              <div className="flex items-center gap-3 text-[10px]">
                {selectedRow && (
                  <>
                    <span className="text-muted-foreground font-mono">Invoice Balance:</span>
                    <span className="font-mono font-bold text-rose-600">{fmtAmt(selectedRow.pay_amt)}</span>
                  </>
                )}
              </div>
            </>
          )}

          {/* Row 6: Adjust Amount (only shown in adjust step) */}
          {formStep === "adjust" && (
            <>
              <span className="text-right font-semibold font-mono">Adjust Amount</span>
              <Input
                ref={adjRef}
                className="h-7 text-xs text-right font-mono border-primary ring-1 ring-primary bg-primary/5"
                value={adjAmt}
                onChange={e => setAdjAmt(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleFormEnter()}
                placeholder="Adjust Amount"
              />
              <div className="flex items-center gap-3 text-[10px]" />
            </>
          )}

        </div>
      </div>

      {/* ── Footer: Function Keys ── */}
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
