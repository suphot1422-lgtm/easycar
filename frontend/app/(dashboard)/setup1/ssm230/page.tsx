"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// AS/400 A/P Detail Record Types (ตาม DSPF SSM230)
const DOC_TYPES = [
  { code: "01", label: "Debit Note Adjust Unit Price",       docCode: "131" },
  { code: "02", label: "Debit Note Adjust A/P Amount",       docCode: "132" },
  { code: "03", label: "Debit Note Adjust C/N Goods Return", docCode: "133" },
  { code: "04", label: "Payment Tax Invoice",                docCode: "171" },
  { code: "05", label: "Credit Note Adjust A/P Amount",      docCode: "152" },
  { code: "06", label: "Credit Note Adjust Goods Return",    docCode: "153" },
]

// ── AP Outstanding row (BIKYM1) ──────────────────────────────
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

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

const toDateN = (dmy: string): number | null => {
  const parts = dmy.replace(/-/g, "/").split("/")
  if (parts.length !== 3) return null
  const [d, m, y] = parts.map(Number)
  const yy = y > 99 ? y - 2000 : y
  if (isNaN(d) || isNaN(m) || isNaN(yy)) return null
  return yy * 10000 + m * 100 + d
}

type ScreenStep = "type-select" | "filter" | "main"
type FormStep = "docno" | "date" | "amount" | "refno" | "adjust"

const PAGE_SIZE = 10

export default function SSM230Page() {
  const router = useRouter()

  // ─── Screen Step ─────────────────────────────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("type-select")

  // ─── Step 1: Doc Type Selection ──────────────────────────────
  const [selectedDocType, setSelectedDocType] = useState<typeof DOC_TYPES[0] | null>(null)
  const [typeError, setTypeError] = useState("")

  // ─── Step 2: Filter ──────────────────────────────────────────
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterVend, setFilterVend] = useState("")
  const companyRef = useRef<HTMLInputElement>(null)

  // ─── Step 3: Main — Table ─────────────────────────────────────
  const [items, setItems] = useState<ApOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ApOutstanding | null>(null)

  // ─── Step 3: Main — Bottom Form ──────────────────────────────
  const [formStep, setFormStep] = useState<FormStep>("docno")
  const [docNo, setDocNo] = useState("")
  const [dateStr, setDateStr] = useState("")
  const [docAmt, setDocAmt] = useState("")
  const [referRecNo, setReferRecNo] = useState("")
  const [adjAmt, setAdjAmt] = useState("")
  const [payType, setPayType] = useState("1")     // 1=Cash 2=Draft 3=Cheque
  const [pinType, setPinType] = useState("L")     // L=Local U=Upcountry
  const [bankCode, setBankCode] = useState("")
  const [chequeNo, setChequeNo] = useState("")
  const [chequeDateStr, setChequeDateStr] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [seqCounter, setSeqCounter] = useState(1)
  const [docBalance, setDocBalance] = useState(0)

  const docNoRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const referRecNoRef = useRef<HTMLInputElement>(null)
  const adjRef = useRef<HTMLInputElement>(null)

  // ─── Fetch Data จาก BIKYM1 (ap-outstanding) ──────────────────
  const fetchData = useCallback(async () => {
    if (screenStep !== "main") return
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
        company: filterCompany,
        branch: filterBranch,
      })
      if (filterVend) params.set("vend_no", filterVend)
      const res = await fetch(`${API}/api/v1/setup1/ap-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items || [])
      setTotal(data.total || 0)
    } catch {
      setSaveError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [screenStep, page, filterCompany, filterBranch, filterVend])

  useEffect(() => { fetchData() }, [fetchData])

  // ─── Focus Management ─────────────────────────────────────────
  useEffect(() => {
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "main") setTimeout(() => docNoRef.current?.focus(), 100)
  }, [screenStep])

  useEffect(() => {
    if (formStep === "date") setTimeout(() => dateRef.current?.focus(), 50)
    if (formStep === "amount") setTimeout(() => amountRef.current?.focus(), 50)
    if (formStep === "refno") setTimeout(() => referRecNoRef.current?.focus(), 50)
    if (formStep === "adjust") setTimeout(() => adjRef.current?.focus(), 50)
  }, [formStep])

  // ─── Step 1 Handler ───────────────────────────────────────────
  const handleTypeEnter = () => {
    if (selectedDocType) {
      setTypeError("")
      setScreenStep("filter")
    } else {
      setTypeError("กรุณาเลือกรายการที่ต้องการ")
    }
  }

  // ─── Step 2 Handler ───────────────────────────────────────────
  const handleFilterEnter = () => {
    setScreenStep("main")
    setFormStep("docno")
    setSaveError("")
  }

  // ─── Row Click → เลือก Invoice ───────────────────────────────
  const handleRowClick = (t: ApOutstanding, idx: number) => {
    setSelectedRow(t)
    const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
    setReferRecNo(rcNo)
    if (formStep === "adjust" || formStep === "refno") {
      setAdjAmt(fmtAmt(Math.min(docBalance, t.balance)))
      setTimeout(() => adjRef.current?.focus(), 100)
      setFormStep("adjust")
    }
  }

  // ─── Bottom Form Handlers ────────────────────────────────────
  const handleFormEnter = async () => {
    if (formStep === "docno") {
      if (!docNo.trim()) return
      setFormStep("date")
    } else if (formStep === "date") {
      const parsed = parseAS400Date(dateStr)
      if (!parsed) return
      setFormStep("amount")
    } else if (formStep === "amount") {
      if (!docAmt.trim()) return
      const amt = parseFloat(docAmt.replace(/,/g, ""))
      if (isNaN(amt) || amt <= 0) return
      setDocAmt(fmtAmt(amt))
      setDocBalance(amt)
      setFormStep("refno")
      setSeqCounter(1)
      setTimeout(() => referRecNoRef.current?.focus(), 50)
    } else if (formStep === "refno") {
      if (document.activeElement === referRecNoRef.current) {
        const idx = parseInt(referRecNo) - 1 - (page - 1) * PAGE_SIZE
        if (idx >= 0 && idx < items.length) {
          const matched = items[idx]
          setSelectedRow(matched)
          setAdjAmt(fmtAmt(Math.min(docBalance, matched.balance)))
          setTimeout(() => adjRef.current?.focus(), 50)
          setFormStep("adjust")
        } else {
          setSaveError("Invalid Refer Record No.")
        }
      }
    } else if (formStep === "adjust") {
      await handleSave()
    }
  }

  const handleSave = async () => {
    if (!selectedRow) return
    setSaving(true)
    setSaveError("")
    try {
      const adjAmtVal = parseFloat(adjAmt.replace(/,/g, "")) || 0
      const payDateN = toDateN(
        dateStr.length === 6
          ? `${dateStr.slice(0,2)}/${dateStr.slice(2,4)}/${dateStr.slice(4,6)}`
          : dateStr
      )
      const cheqDateN = chequeDateStr ? toDateN(chequeDateStr) || 0 : 0
      const docTypeCode = selectedDocType?.docCode || "171"

      const payload = {
        company: filterCompany,
        branch: filterBranch,
        vend_no: filterVend || selectedRow.vend_no,
        doc_type: docTypeCode,
        doc_no_n: parseInt(docNo, 10) || 0,
        pay_date_n: payDateN,
        pay_amt: parseFloat(docAmt.replace(/,/g, "")),
        adjust_amt: adjAmtVal,
        seq: seqCounter,
        detail_type: selectedDocType?.code || "04",
        pay_type: payType,
        pin_type: pinType,
        bank_code: bankCode || null,
        cheque_no: chequeNo || null,
        cheque_date_n: cheqDateN,
        inv_year_as400: selectedRow.year_as400,
        inv_doc_type: selectedRow.doc_type,
        inv_doc_no: selectedRow.doc_no,
        inv_seq: selectedRow.seq,
      }

      const res = await fetch(`${API}/api/v1/setup1/ap-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const e = await res.json()
        const msg = typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail) || "บันทึกล้มเหลว"
        throw new Error(msg)
      }

      const newBal = docBalance - adjAmtVal
      setDocBalance(newBal)
      setSeqCounter(s => s + 1)
      setSelectedRow(null)
      setReferRecNo("")
      setAdjAmt("")
      setSaveError("")

      if (newBal <= 0) {
        // จ่ายครบแล้ว — reset form ทั้งหมด
        resetForm()
      } else {
        // ยังเหลือยอด — กลับไปกรอก Refer Record No. ใหม่
        setFormStep("refno")
        fetchData()
        setTimeout(() => referRecNoRef.current?.focus(), 100)
      }
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  const resetForm = () => {
    setDocNo(""); setDateStr(""); setDocAmt(""); setAdjAmt("")
    setReferRecNo(""); setSelectedRow(null); setDocBalance(0)
    setSeqCounter(1); setFormStep("docno")
    setBankCode(""); setChequeNo(""); setChequeDateStr("")
    setTimeout(() => docNoRef.current?.focus(), 50)
    fetchData()
  }

  // ─── Global Keyboard ──────────────────────────────────────────
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (screenStep === "type-select") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "Enter") {
          e.preventDefault()
          if (selectedDocType) {
            setTypeError("")
            setScreenStep("filter")
          } else {
            setTypeError("กรุณาเลือกรายการที่ต้องการ")
          }
        }
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedDocType(prev => {
            const idx = DOC_TYPES.findIndex(t => t.code === prev?.code)
            return DOC_TYPES[idx < DOC_TYPES.length - 1 ? idx + 1 : 0]
          })
          setTypeError("")
        }
        if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedDocType(prev => {
            const idx = DOC_TYPES.findIndex(t => t.code === prev?.code)
            return DOC_TYPES[idx > 0 ? idx - 1 : DOC_TYPES.length - 1]
          })
          setTypeError("")
        }
      } else if (screenStep === "filter") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("type-select") }
      } else if (screenStep === "main") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("filter") }
        if (e.key === "F4") { e.preventDefault(); resetForm() }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, selectedDocType])

  const totalPages = Math.ceil(total / PAGE_SIZE)

  // ════════════════════════════════════════════════════════════
  // SCREEN 1 — Doc Type Selection
  // ════════════════════════════════════════════════════════════
  if (screenStep === "type-select") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center p-4">
        <div className="w-[640px] max-w-full border border-border rounded-lg bg-card shadow-lg overflow-hidden flex flex-col">
          {/* Title bar */}
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-muted-foreground">Post A/P Detail Record To Master File</span>
            <span className="text-xs font-bold text-primary font-mono">SSM230</span>
          </div>

          <div className="p-8 space-y-6">
            {/* Doc type list */}
            <div>
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm font-bold text-foreground">A/P Detail Record Description :</span>
                <span className="text-[11px] text-muted-foreground font-normal">
                  (ดับเบิลคลิกที่รายการเพื่อเข้าสู่หน้าถัดไป)
                </span>
              </div>
              <div className="space-y-1.5 font-mono text-[13px]">
                {DOC_TYPES.map(t => {
                  const isSelected = selectedDocType?.code === t.code
                  return (
                    <div
                      key={t.code}
                      onClick={() => {
                        setSelectedDocType(t)
                        setTypeError("")
                      }}
                      onDoubleClick={() => {
                        setSelectedDocType(t)
                        setTypeError("")
                        setScreenStep("filter")
                      }}
                      className={cn(
                        "flex items-center gap-3 cursor-pointer px-3 py-2 rounded-md transition-colors select-none border",
                        isSelected
                          ? "bg-primary text-primary-foreground border-primary font-semibold shadow-sm"
                          : "border-transparent hover:bg-muted/70 text-foreground"
                      )}
                    >
                      <span
                        className={cn(
                          "w-7 text-center font-mono font-bold text-xs px-1.5 py-0.5 rounded",
                          isSelected
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {t.code}
                      </span>
                      <span className="text-muted-foreground/60">—</span>
                      <span className="text-xs sm:text-sm font-sans">{t.label}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            {typeError && <p className="text-[11px] text-rose-500 font-medium">{typeError}</p>}

            {/* Function keys */}
            <div className="border-t pt-4 flex items-center justify-between">
              <Button
                className="h-8 text-xs px-4"
                disabled={!selectedDocType}
                onClick={handleTypeEnter}
              >
                Process (Enter)
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs px-4"
                onClick={() => router.push("/setup1")}
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // SCREEN 2 — Filter
  // ════════════════════════════════════════════════════════════
  if (screenStep === "filter") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[600px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          {/* Title */}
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
              { label: "Branch Code",         hint: "", value: filterBranch, ref: undefined, onChange: setFilterBranch, maxLen: 2 },
              { label: "Vendor Code",         hint: "(Blank For All)", value: filterVend, ref: undefined, onChange: setFilterVend, maxLen: 5 },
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
            <div className="border-t pt-3 flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/setup1")}>
                ออก (F3)
              </Button>
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => setScreenStep("type-select")}>
                เลือกใหม่ (F12)
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // SCREEN 3 — Main Split Screen
  // ════════════════════════════════════════════════════════════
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
            {filterVend && <span>Vendor: <strong className="text-foreground">{filterVend}</strong></span>}
            <Badge variant="outline" className="text-[9px] h-4 px-1.5 border-primary/30 text-primary">
              {selectedDocType?.code} — {selectedDocType?.label}
            </Badge>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchData}>
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Table (Top Half) — แสดงใบหนี้ค้างชำระจาก BIKYM1 ── */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[10px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted/95 backdrop-blur-sm border-b h-7">
              <th className="font-semibold px-2 text-left w-10">ลำดับ</th>
              <th className="font-semibold px-1 text-center w-10">Dept</th>
              <th className="font-semibold px-1 text-center w-8">ปี</th>
              <th className="font-semibold px-2 text-left w-40">Tax Invoice Number</th>
              <th className="font-semibold px-1 text-center w-20">วันที่ Invoice</th>
              <th className="font-semibold px-1 text-left w-16">Vendor</th>
              <th className="font-semibold px-1 text-center w-20">Due Date</th>
              <th className="font-semibold px-2 text-right w-28">Invoice Amt</th>
              <th className="font-semibold px-2 text-right w-28">Balance</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="h-32 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={9} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล
                </td>
              </tr>
            ) : (
              items.map((t, idx) => {
                const isSelected = selectedRow?.doc_no === t.doc_no && selectedRow?.vend_no === t.vend_no
                const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
                return (
                  <tr
                    key={`${t.company}-${t.branch}-${t.year_as400}-${t.vend_no}-${t.doc_no}-${t.seq}`}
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
                    <td className="px-1 text-center font-mono">{t.dep_code?.trim() || "—"}</td>
                    <td className="px-1 text-center font-mono">
                      {t.year_as400 ? String(t.year_as400).slice(-2) : "—"}
                    </td>
                    <td className={cn("px-2 font-mono font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.doc_date)}</td>
                    <td className="px-1 font-mono">{t.vend_no?.trim() || "—"}</td>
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

      {/* ── Bottom Inline Form ── */}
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
          />
          <div />

          {/* Row 2: Date (DMY) */}
          <span className="text-right font-semibold font-mono">Date (DMY)</span>
          <AS400DatePicker
            ref={dateRef}
            inputClassName={cn(
              "h-7 text-xs font-mono",
              formStep === "date" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
            )}
            value={dateStr}
            onChange={val => setDateStr(val)}
            onKeyDown={e => e.key === "Enter" && handleFormEnter()}
            disabled={formStep !== "date"}
            maxLength={8}
          />
          <div />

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
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              if (docAmt.trim()) {
                const val = parseFloat(docAmt.replace(/,/g, ""))
                if (!isNaN(val)) setDocAmt(fmtAmt(val))
              }
            }}
            onKeyDown={e => e.key === "Enter" && handleFormEnter()}
            disabled={formStep !== "amount"}
          />
          <div />

          {/* Row 4: Document Balance Left */}
          {(formStep === "refno" || formStep === "adjust") && (
            <>
              <span className="text-right font-semibold font-mono text-muted-foreground">Document Balance Left</span>
              <div className="h-7 flex items-center">
                <span className="font-mono font-bold text-amber-600 text-sm">
                  {fmtAmt(docBalance - (parseFloat(adjAmt.replace(/,/g, "")) || 0))}
                </span>
              </div>
              <div />
            </>
          )}

          {/* Row 5: Refer Record No. */}
          {(formStep === "refno" || formStep === "adjust") && (
            <>
              <span className="text-right font-semibold font-mono">Refer Record No.</span>
              <Input
                ref={referRecNoRef}
                className={cn(
                  "h-7 text-xs font-mono",
                  formStep === "refno" ? "border-primary ring-1 ring-primary bg-primary/5" : "bg-muted/30"
                )}
                value={referRecNo}
                onChange={e => setReferRecNo(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleFormEnter()}
                disabled={formStep !== "refno"}
                maxLength={3}
              />
              <div className="flex items-center gap-3 text-[10px]">
                {selectedRow && (
                  <>
                    <span className="text-muted-foreground font-mono">Invoice Balance:</span>
                    <span className="font-mono font-bold text-rose-600">{fmtAmt(selectedRow.balance)}</span>
                  </>
                )}
              </div>
            </>
          )}

          {/* Row 6: Adjust Amount */}
          {formStep === "adjust" && (
            <>
              <span className="text-right font-semibold font-mono">Adjust Amount</span>
              <Input
                ref={adjRef}
                className="h-7 text-xs text-right font-mono border-primary ring-1 ring-primary bg-primary/5"
                value={adjAmt}
                onChange={e => setAdjAmt(e.target.value)}
                onFocus={(e) => e.target.select()}
                onBlur={() => {
                  if (adjAmt.trim()) {
                    const val = parseFloat(adjAmt.replace(/,/g, ""))
                    if (!isNaN(val)) setAdjAmt(fmtAmt(val))
                  }
                }}
                onKeyDown={e => e.key === "Enter" && handleFormEnter()}
              />
              <div />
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

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={resetForm}
          >
            ยกเลิก (F4)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => setScreenStep("filter")}
          >
            กลับตั้งค่า (F12)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => router.push("/setup1")}
          >
            ออก (F3)
          </Button>
        </div>
      </div>

    </div>
  )
}
