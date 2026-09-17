"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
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

// ── SSM210 แสดงข้อมูลจาก BIKAM1 (ใบหนี้ค้างชำระ) ──
// ตาม AS/400 SFLDSP subroutine — READ RAM1 (= BIKAM101) และกรอง BALAM1 > 1
interface ArOutstanding {
  company: string        // CMPAM1
  branch: string         // BRNAM1
  year_as400: number     // YARAM1
  cust_no: string        // CNOAM1
  doc_no: string         // DNOAM1
  doc_type: string | null // DCDAM1
  doc_date: string | null // IDTAM1 → ISO date
  due_date: string | null
  orig_amt: number       // AMTAM1
  balance: number        // BALAM1 — ยอดค้างชำระ
  cust_name: string | null
  status: string | null
}

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

type ScreenStep = "type-select" | "filter" | "main"
type FormStep = "input" | "adjust" | "confirm"

const PAGE_SIZE = 10

export default function SSM210Page() {
  const router = useRouter()

  // ─── Screen Step ──────────────────────────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("type-select")

  // ─── Step 1: Doc Type Selection ───────────────────────────
  const [selectedDocType, setSelectedDocType] = useState<typeof DOC_TYPES[0] | null>(null)
  const [typeError, setTypeError] = useState("")

  // ─── Step 2: Filter ───────────────────────────────────────
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterCust, setFilterCust] = useState("")
  const [filterYear, setFilterYear] = useState("")
  const [filterDept, setFilterDept] = useState("")
  const companyRef = useRef<HTMLInputElement>(null)

  // ─── Step 3: Main Split Screen — Table ────────────────────
  // ข้อมูลมาจาก BIKAM1 (ar-outstanding) ตามต้นฉบับ AS/400
  const [items, setItems] = useState<ArOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ArOutstanding | null>(null)

  // ─── Step 3: Main Split Screen — Bottom Form ──────────────
  const [formStep, setFormStep] = useState<FormStep>("input")
  const [docNo, setDocNo] = useState("")
  const [dateStr, setDateStr] = useState("")
  const [docAmt, setDocAmt] = useState("")
  const [docBalanceLeft, setDocBalanceLeft] = useState<number | null>(null)
  const [adjAmt, setAdjAmt] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  const docNoRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const referRecNoRef = useRef<HTMLInputElement>(null)
  const adjRef = useRef<HTMLInputElement>(null)
  const [referRecNo, setReferRecNo] = useState("")

  // ─── Fetch Data จาก BIKAM1 (ar-outstanding) ───────────────
  // ตาม AS/400 SFLDSP: READ RAM1 กรองด้วย BRNAM1, DCDAM1 ∈ {112,115}, BALAM1 > 1
  const fetchData = useCallback(async () => {
    if (screenStep !== "main") return
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
        company: filterCompany,
        branch: filterBranch,
        doc_type: "112,115,125,127",
        non_zero_balance: "true",
      })
      if (filterCust) params.set("search", filterCust)
      if (filterYear) params.set("year", filterYear)
      const res = await fetch(`${API}/api/v1/setup1/ar-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items as ArOutstanding[])
      setTotal(data.total)
    } catch {
      setSaveError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [screenStep, page, filterCompany, filterBranch, filterCust, filterYear])

  useEffect(() => { fetchData() }, [fetchData])

  // ─── Focus Management ─────────────────────────────────────
  useEffect(() => {
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "main") {
      if (formStep === "input") setTimeout(() => docNoRef.current?.focus(), 100)
      else if (formStep === "adjust") setTimeout(() => referRecNoRef.current?.focus(), 100)
    }
  }, [screenStep, formStep])

  // ─── Step 1 Handler ───────────────────────────────────────
  const handleTypeEnter = () => {
    if (selectedDocType) {
      setTypeError("")
      setScreenStep("filter")
    } else {
      setTypeError("กรุณาเลือกรายการที่ต้องการ")
    }
  }

  // ─── Step 2 Handler ───────────────────────────────────────
  const handleFilterEnter = () => {
    setScreenStep("main")
    setFormStep("input")
    setSaveError("")
  }

  // ─── Bottom Form Validation & Submit (ตรงกับ AS/400 SCRN02 -> SCRN03) ──
  const validateAndProceed = () => {
    setSaveError("")
    setSuccessMsg("")
    if (!docNo.trim()) {
      setSaveError("กรุณาระบุ Document No.")
      docNoRef.current?.focus()
      return
    }
    const cleanDate = dateStr.trim()
    const parsed = parseAS400Date(cleanDate)
    if (!parsed || parsed.day < 1 || parsed.day > 31 || parsed.month < 1 || parsed.month > 12) {
      setSaveError("รูปแบบ Date (DMY) ไม่ถูกต้อง (วัน 01-31, เดือน 01-12, ปี 2 หลัก เช่น 17/09/26)")
      dateRef.current?.focus()
      return
    }
    if (!docAmt.trim()) {
      setSaveError("กรุณาระบุ Document Amount")
      amountRef.current?.focus()
      return
    }
    const amt = parseFloat(docAmt.replace(/,/g, ""))
    if (isNaN(amt) || amt <= 0) {
      setSaveError("Document Amount ต้องเป็นตัวเลขมากกว่า 0")
      amountRef.current?.focus()
      return
    }
    setDocAmt(fmtAmt(amt))
    setDocBalanceLeft(amt)

    // ค้นหา invoice จาก doc_no ถ้าตรงกับในตาราง
    const matched = items.find(
      i => i.doc_no.trim() === docNo.trim() || i.doc_no.trim().endsWith(docNo.trim())
    )
    if (matched) {
      setSelectedRow(matched)
      const rcNo = String(items.indexOf(matched) + 1 + (page - 1) * PAGE_SIZE).padStart(3, "0")
      setReferRecNo(rcNo)
      if (!adjAmt.trim()) {
        setAdjAmt(fmtAmt(Math.min(amt, Math.abs(matched.balance))))
      }
    } else {
      setSelectedRow(null)
      setReferRecNo("")
      setAdjAmt("")
    }

    setFormStep("adjust")
    setTimeout(() => referRecNoRef.current?.focus(), 50)
  }

  const resolveReferRec = (val: string): ArOutstanding | null => {
    const num = parseInt(val, 10)
    if (!isNaN(num) && num > 0) {
      const idx = num - 1 - (page - 1) * PAGE_SIZE
      if (idx >= 0 && idx < items.length) {
        const matched = items[idx]
        setSelectedRow(matched)
        const curBal = docBalanceLeft ?? (parseFloat(docAmt.replace(/,/g, "")) || 0)
        setAdjAmt(fmtAmt(Math.min(curBal, Math.abs(matched.balance))))
        return matched
      }
    }
    return null
  }

  const handleAdjustEnter = async () => {
    if (document.activeElement === referRecNoRef.current) {
      // กด Enter ที่ Refer Record No. → เลือก invoice จากหมายเลขแถว
      const matched = resolveReferRec(referRecNo)
      if (matched) {
        setSaveError("")
        setTimeout(() => adjRef.current?.focus(), 50)
      } else {
        setSaveError("Invalid Refer Record No.")
      }
    } else if (document.activeElement === adjRef.current) {
      // กด Enter ที่ Adjust Amount → ตรวจสอบความถูกต้องและเข้าสู่หน้ายืนยัน Confirm (ตรงกับ SCRN04)
      const amt = parseFloat(adjAmt.replace(/,/g, ""))
      if (isNaN(amt) || amt <= 0) {
        setSaveError("Adjust Amount ต้องเป็นตัวเลขมากกว่า 0")
        adjRef.current?.focus()
        return
      }
      const curBalLeft = docBalanceLeft ?? (parseFloat(docAmt.replace(/,/g, "")) || 0)
      if (amt > curBalLeft + 0.005) {
        setSaveError(`Adjust Amount (${fmtAmt(amt)}) เกิน Document Balance Left (${fmtAmt(curBalLeft)})`)
        adjRef.current?.focus()
        return
      }
      let targetRow = selectedRow
      if (!targetRow && referRecNo.trim()) {
        targetRow = resolveReferRec(referRecNo)
      }
      if (!targetRow) {
        setSaveError("กรุณาระบุ Refer Record No. ให้ถูกต้อง")
        referRecNoRef.current?.focus()
        return
      }
      if (amt > Math.abs(targetRow.balance) + 0.005) {
        setSaveError(`Adjust Amount (${fmtAmt(amt)}) เกินยอดค้างชำระของใบกำกับ (${fmtAmt(targetRow.balance)})`)
        adjRef.current?.focus()
        return
      }
      setSaveError("")
      setFormStep("confirm")
    } else if (formStep === "confirm") {
      await handleSave()
    }
  }

  const handleSave = async () => {
    setSaving(true)
    setSaveError("")
    setSuccessMsg("")
    try {
      let targetRow = selectedRow
      if (!targetRow && referRecNo.trim()) {
        targetRow = resolveReferRec(referRecNo)
      }
      if (!targetRow) {
        setSaveError("กรุณาเลือกรายการใบกำกับภาษีที่ต้องการตัดยอด (ระบุ Refer Record No. หรือคลิกแถวในตาราง)")
        referRecNoRef.current?.focus()
        setSaving(false)
        return
      }

      // แปลง dateStr (DD/MM/YY หรือ DDMMYY) → ISO date YYYY-MM-DD
      const parsed = parseAS400Date(dateStr)
      const dd = parsed ? String(parsed.day).padStart(2, "0") : "01"
      const mm = parsed ? String(parsed.month).padStart(2, "0") : "01"
      const fullYear = parsed ? parsed.year : 2026
      const payDate = `${fullYear}-${mm}-${dd}`

      const payAmt = parseFloat(adjAmt.replace(/,/g, "")) || 0
      if (payAmt <= 0) {
        setSaveError("Adjust Amount ต้องเป็นตัวเลขมากกว่า 0")
        setSaving(false)
        return
      }

      const curBalLeft = docBalanceLeft ?? (parseFloat(docAmt.replace(/,/g, "")) || 0)
      if (payAmt > curBalLeft + 0.005) {
        setSaveError(`Adjust Amount (${fmtAmt(payAmt)}) เกิน Document Balance Left (${fmtAmt(curBalLeft)})`)
        setSaving(false)
        return
      }

      // ── Payload ถูกต้องตาม AS/400 Business Logic ──
      // WRTAM2 ต้องการ RDCAM2/RDNAM2/RSQAM2 = ประเภท/เลขที่/ลำดับใบกำกับภาษี (จาก BIKAM1)
      const payload = {
        company:          filterCompany,
        branch:           filterBranch,
        // Payment document identity (BIKAM2 PK fields)
        pay_doc_type:     "171",   // รับเงิน = 171 ใน ISZDTA
        pay_doc_no:       docNo.trim(),
        seq:              0,
        doc_detail_type:  selectedDocType?.code || "04",
        // Customer — ดึงจาก invoice ที่เลือก
        cust_no:          targetRow.cust_no ?? filterCust ?? null,
        // Payment date
        pay_date:         payDate,
        // pay_amt = จำนวนที่ตัดยอด
        pay_amt:          payAmt,
        // Invoice reference — ส่งข้อมูลจาก BIKAM1 (targetRow) ให้หลังบ้านหาตัดยอดได้ถูกต้อง
        inv_company:      targetRow.company || filterCompany,
        inv_branch:       targetRow.branch || filterBranch,
        inv_year:         targetRow.year_as400,
        inv_cust_no:      targetRow.cust_no,
        inv_doc_type:     targetRow.doc_type,
        inv_doc_no:       targetRow.doc_no,
        inv_seq:          0,
        status:           "A",
      }

      const res = await fetch(`${API}/api/v1/setup1/ar-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        let errorMsg = "บันทึกล้มเหลว"
        try {
          const e = await res.json()
          errorMsg = typeof e.detail === "string"
            ? e.detail
            : Array.isArray(e.detail)
              ? e.detail.map((d: { loc: string[]; msg: string }) => `${d.loc.join('.')}: ${d.msg}`).join(", ")
              : JSON.stringify(e.detail) || "บันทึกล้มเหลว"
        } catch {
          const rawText = await res.text().catch(() => "")
          errorMsg = rawText || `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (HTTP ${res.status})`
        }
        throw new Error(errorMsg)
      }

      // คำนวณยอดเงินคงเหลือของเอกสารหลังตัดยอด (ตาม AS/400 RPG SSM210.src บรรทัด 1203-1215)
      const newBalLeft = Math.max(0, Math.round((curBalLeft - payAmt) * 100) / 100)

      // รีเฟรชตาราง Subfile ใบหนี้ค้างชำระทันที
      await fetchData()

      if (newBalLeft > 0.005) {
        // ยอดยังไม่หมด: รักษา Document No., Date, Document Amount ไว้
        // อัปเดต Document Balance Left และล้าง Refer Record No. / Adjust Amount เพื่อเตรียมตัดยอดรายการถัดไป (RPG STS 03)
        setDocBalanceLeft(newBalLeft)
        setReferRecNo("")
        setAdjAmt("")
        setSelectedRow(null)
        setFormStep("adjust")
        setSuccessMsg(`บันทึกตัดยอด ${fmtAmt(payAmt)} สำเร็จ! ยอดคงเหลือเอกสารคือ ${fmtAmt(newBalLeft)} (ระบุ Refer Record No. เพื่อตัดยอดรายการถัดไป)`)
        setTimeout(() => referRecNoRef.current?.focus(), 100)
      } else {
        // ยอดเงินเอกสารถูกตัดหมดพอดี (0.00): เสร็จสิ้นการตัดยอดเอกสารนี้ รีเซ็ตเพื่อรอเอกสารใบใหม่ (RPG STS 02)
        resetForm()
        setSuccessMsg(`บันทึกตัดยอด ${fmtAmt(payAmt)} สำเร็จ! ตัดยอดครบถ้วนตามยอดเงินเอกสารเรียบร้อยแล้ว`)
      }
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  // ─── Row Click → เลือก Invoice ────────────────────────────
  const handleRowClick = (t: ArOutstanding, idx: number) => {
    setSelectedRow(t)
    const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
    setReferRecNo(rcNo)
    if (formStep === "adjust" || formStep === "confirm") {
      const curBal = docBalanceLeft ?? (parseFloat(docAmt.replace(/,/g, "")) || 0)
      setAdjAmt(fmtAmt(Math.min(curBal, Math.abs(t.balance))))
      setFormStep("adjust")
      setTimeout(() => adjRef.current?.focus(), 100)
    }
  }

  const resetForm = () => {
    setDocNo("")
    setDateStr("")
    setDocAmt("")
    setAdjAmt("")
    setReferRecNo("")
    setSelectedRow(null)
    setDocBalanceLeft(null)
    setSaveError("")
    setFormStep("input")
    setTimeout(() => docNoRef.current?.focus(), 50)
  }

  // ─── Global Keyboard ──────────────────────────────────────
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
        if (e.key === "F12") {
          e.preventDefault()
          if (formStep === "confirm") {
            setFormStep("adjust")
            setTimeout(() => adjRef.current?.focus(), 50)
          } else if (formStep === "adjust") {
            setFormStep("input")
            setTimeout(() => docNoRef.current?.focus(), 50)
          } else {
            setScreenStep("filter")
          }
        }
        if (e.key === "F4") {
          e.preventDefault()
          resetForm()
        }
        if (e.key === "F1") {
          e.preventDefault()
          if (formStep === "confirm" || formStep === "adjust") handleSave()
        }
        if (e.key === "Enter") {
          if (formStep === "confirm" && document.activeElement?.tagName !== "INPUT") {
            e.preventDefault()
            handleSave()
          }
        }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, formStep, docNo, dateStr, docAmt, docBalanceLeft, adjAmt, selectedDocType, selectedRow, referRecNo])

  const totalPages = Math.ceil(total / PAGE_SIZE)

  // ══════════════════════════════════════════════════════════
  // SCREEN 1 — Doc Type Selection
  // ══════════════════════════════════════════════════════════
  if (screenStep === "type-select") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center p-4">
        <div className="w-[640px] max-w-full border border-border rounded-lg bg-card shadow-lg overflow-hidden flex flex-col">
          {/* Title bar */}
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-muted-foreground">Post A/R Detail Record To Master File</span>
            <span className="text-xs font-bold text-primary font-mono">SSM210</span>
          </div>

          <div className="p-8 space-y-6">
            {/* Doc type list */}
            <div>
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm font-bold text-foreground">A/R Detail Record Description :</span>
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

      {/* ── Table (Top Half) — แสดงใบหนี้ค้างชำระจาก BIKAM1 ── */}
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
                const isSelected = selectedRow?.doc_no === t.doc_no && selectedRow?.cust_no === t.cust_no
                const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
                return (
                  <tr
                    key={`${t.company}-${t.branch}-${t.year_as400}-${t.cust_no}-${t.doc_no}`}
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
                    <td className="px-1 text-center font-mono font-bold text-primary">{t.doc_type || "—"}</td>
                    <td className="px-1 text-center font-mono">
                      {t.year_as400 ? String(t.year_as400).slice(-2) : "—"}
                    </td>
                    <td className={cn("px-2 font-mono font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.doc_date)}</td>
                    <td className="px-1 font-mono">{t.cust_no || "—"}</td>
                    <td className={cn("px-2 text-right font-mono font-bold", isSelected ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.orig_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono font-semibold", isSelected ? "text-primary-foreground" : t.balance < 0 ? "text-rose-600 font-bold" : "text-amber-600")}>
                      {fmtAmt(t.balance)}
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
          แสดง {items.length} จาก {total.toLocaleString()} รายการ (ประเภท 112, 115, 125, 127 — ยอดคงเหลือ ≠ 0)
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
        {successMsg && (
          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mb-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 rounded px-2.5 py-1.5 font-medium flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {saveError && (
          <div className="text-[11px] text-rose-700 dark:text-rose-300 mb-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded px-2.5 py-1.5 font-medium flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="grid grid-cols-[180px_220px_1fr] gap-x-6 gap-y-2 items-center text-[11px]">

          {/* Row 1: Document No. */}
          <span className="text-right font-semibold font-mono">Document No.</span>
          <Input
            ref={docNoRef}
            className={cn(
              "h-7 text-xs font-mono",
              formStep === "input"
                ? "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
                : "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            )}
            value={docNo}
            onChange={e => { setDocNo(e.target.value); setSaveError(""); setSuccessMsg("") }}
            onKeyDown={e => {
              if (e.key === "Enter") {
                if (!dateStr.trim()) dateRef.current?.focus()
                else if (!docAmt.trim()) amountRef.current?.focus()
                else validateAndProceed()
              }
            }}
            disabled={formStep !== "input"}
            maxLength={6}
          />
          <div className="flex items-center gap-4" />

          {/* Row 2: Date (DMY) */}
          <span className="text-right font-semibold font-mono">
            <span className="block">Date (DMY)</span>
          </span>
          <AS400DatePicker
            ref={dateRef}
            inputClassName={cn(
              "h-7 text-xs font-mono",
              formStep === "input"
                ? "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
                : "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            )}
            value={dateStr}
            onChange={val => { setDateStr(val); setSaveError(""); setSuccessMsg("") }}
            onKeyDown={e => {
              if (e.key === "Enter") {
                if (!docAmt.trim()) amountRef.current?.focus()
                else validateAndProceed()
              }
            }}
            disabled={formStep !== "input"}
            maxLength={8}
          />
          <div className="flex items-center gap-4" />

          {/* Row 3: Document Amount */}
          <span className="text-right font-semibold font-mono">Document Amount</span>
          <Input
            ref={amountRef}
            className={cn(
              "h-7 text-xs text-right font-mono",
              formStep === "input"
                ? "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
                : "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
            )}
            value={docAmt}
            onChange={e => { setDocAmt(e.target.value); setSaveError(""); setSuccessMsg("") }}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              if (docAmt.trim()) {
                const val = parseFloat(docAmt.replace(/,/g, ""))
                if (!isNaN(val)) setDocAmt(fmtAmt(val))
              }
            }}
            onKeyDown={e => {
              if (e.key === "Enter") {
                validateAndProceed()
              }
            }}
            disabled={formStep !== "input"}
          />
          <div className="flex items-center gap-3 text-[10px]" />

          {/* Row 4: Document Balance Left */}
          {formStep !== "input" && (
            <>
              <span className="text-right font-semibold font-mono text-muted-foreground">Document Balance Left</span>
              <div className="h-7 flex items-center">
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm">
                  {fmtAmt(docBalanceLeft ?? (parseFloat(docAmt.replace(/,/g, "")) || 0))}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[10px]" />
            </>
          )}

          {/* Row 5: Refer Record No. */}
          {formStep !== "input" && (
            <>
              <span className="text-right font-semibold font-mono">Refer Record No.</span>
              <Input
                ref={referRecNoRef}
                className={cn(
                  "h-7 text-xs font-mono",
                  formStep === "confirm"
                    ? "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    : "border-primary ring-1 ring-primary bg-primary/5"
                )}
                value={referRecNo}
                onChange={e => {
                  const val = e.target.value
                  setReferRecNo(val)
                  setSaveError("")
                  setSuccessMsg("")
                  resolveReferRec(val)
                }}
                onKeyDown={e => e.key === "Enter" && handleAdjustEnter()}
                disabled={formStep === "confirm"}
                maxLength={3}
              />
              <div className="flex items-center gap-3 text-[10px]">
                {selectedRow && (
                  <>
                    <span className="text-muted-foreground font-mono">Invoice Balance:</span>
                    <span className={cn("font-mono font-bold", selectedRow.balance < 0 ? "text-rose-600" : "text-amber-600")}>
                      {fmtAmt(selectedRow.balance)}
                    </span>
                  </>
                )}
              </div>
            </>
          )}

          {/* Row 6: Adjust Amount */}
          {formStep !== "input" && (
            <>
              <span className="text-right font-semibold font-mono">Adjust Amount</span>
              <Input
                ref={adjRef}
                className={cn(
                  "h-7 text-xs text-right font-mono",
                  formStep === "confirm"
                    ? "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    : "border-primary ring-1 ring-primary bg-primary/5"
                )}
                value={adjAmt}
                onChange={e => { setAdjAmt(e.target.value); setSaveError(""); setSuccessMsg("") }}
                onFocus={(e) => e.target.select()}
                onBlur={() => {
                  if (adjAmt.trim()) {
                    const val = parseFloat(adjAmt.replace(/,/g, ""))
                    if (!isNaN(val)) setAdjAmt(fmtAmt(val))
                  }
                }}
                onKeyDown={e => e.key === "Enter" && handleAdjustEnter()}
                disabled={formStep === "confirm"}
              />
              <div className="flex items-center gap-3 text-[10px]" />
            </>
          )}

          {/* Row 7: Sales Invoice Befor Balance (ตามต้นฉบับ AS/400 Image 1 & 2) */}
          {formStep !== "input" && selectedRow && (
            <>
              <span className="text-right font-semibold font-mono text-muted-foreground">Sales Invoice Befor Balance</span>
              <div className="h-7 flex items-center">
                <span className="font-mono font-bold text-foreground">
                  {fmtAmt(selectedRow.balance)}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[10px]" />
            </>
          )}

          {/* Row 8: Sales Invoice After Balance (ตามต้นฉบับ AS/400 Image 1 & 2) */}
          {formStep !== "input" && selectedRow && (
            <>
              <span className="text-right font-semibold font-mono text-muted-foreground">Sales Invoice After Balance</span>
              <div className="h-7 flex items-center">
                <span className="font-mono font-bold text-foreground">
                  {fmtAmt(Math.max(0, Math.round((Math.abs(selectedRow.balance) - (parseFloat(adjAmt.replace(/,/g, "")) || 0)) * 100) / 100))}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[10px]" />
            </>
          )}

          {/* Prompt Banner when in Confirm Step (ตรงกับ AS/400 SCRN04 Image 2) */}
          {formStep === "confirm" && (
            <div className="col-span-3 py-1.5 px-4 text-center font-bold font-mono text-xs text-primary bg-primary/10 rounded border border-primary/30 animate-pulse my-1">
              Press Enter to Record A/R Detail Data (กด Enter หรือคลิกปุ่มบันทึกเพื่อตัดยอด)
            </div>
          )}

        </div>
      </div>

      {/* ── Footer: Function Keys ── */}
      <div className="border-t bg-muted/5 px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 text-[10px]">
          {formStep === "input" ? (
            <Button
              size="sm"
              className="h-6 text-[10px] px-3"
              onClick={validateAndProceed}
            >
              Enter — Edit Input Data
            </Button>
          ) : formStep === "adjust" ? (
            <Button
              size="sm"
              className="h-6 text-[10px] px-3"
              onClick={handleAdjustEnter}
            >
              ยืนยันยอดตัด (Enter)
            </Button>
          ) : (
            <Button
              size="sm"
              className="h-6 text-[10px] px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              onClick={handleSave}
              disabled={saving}
            >
              {saving
                ? <><Loader2 className="h-3 w-3 animate-spin mr-1" />กำลังบันทึก...</>
                : "บันทึกตัดยอด (Enter / F1)"
              }
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => {
              if (formStep === "adjust" || formStep === "confirm") {
                resetForm()
              } else {
                resetForm()
              }
            }}
          >
            Cancel Document Bal. Left (F4)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => {
              if (formStep === "confirm") {
                setFormStep("adjust")
                setTimeout(() => adjRef.current?.focus(), 50)
              } else if (formStep === "adjust") {
                setFormStep("input")
                setTimeout(() => docNoRef.current?.focus(), 50)
              } else {
                setScreenStep("filter")
              }
            }}
          >
            {formStep === "confirm" ? "แก้ไขยอดตัด (F12)" : formStep === "adjust" ? "แก้ไขหัวเอกสาร (F12)" : "กลับตั้งค่า (F12)"}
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
