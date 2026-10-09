"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, ArrowRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker, parseAS400Date } from "@/components/ui/as400-date-picker"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// AS/400 A/P Detail Record Types (ตาม DSPF SSM230 — ภาษาไทย 100%)
const DOC_TYPES = [
  { code: "01", label: "ใบเพิ่มหนี้ปรับปรุงราคาต่อหน่วย",       asLabel: "Debit Note Adjust Unit Price",       docCode: "131" },
  { code: "02", label: "ใบเพิ่มหนี้ปรับปรุงยอดเจ้าหนี้",       asLabel: "Debit Note Adjust A/P Amount",       docCode: "132" },
  { code: "03", label: "ใบเพิ่มหนี้ปรับปรุงใบลดหนี้รับคืนสินค้า", asLabel: "Debit Note Adjust C/N Goods Return", docCode: "133" },
  { code: "04", label: "ชำระเงินตามใบกำกับภาษี",            asLabel: "Payment Tax Invoice",                docCode: "171" },
  { code: "05", label: "ใบลดหนี้ปรับปรุงยอดเจ้าหนี้",          asLabel: "Credit Note Adjust A/P Amount",      docCode: "152" },
  { code: "06", label: "ใบลดหนี้รับคืนสินค้า",                asLabel: "Credit Note Adjust Goods Return",    docCode: "153" },
]

// ── AP Outstanding row (BIKYM1) ──────────────────────────────
interface ApOutstanding {
  company: string
  branch: string
  year_as400: number
  vend_no: string    // VNOYM1 (5A)
  doc_type: string   // DCDYM1 (3A)
  doc_no: string     // DNOYM1 (15A)
  seq: number        // SEQYM1 (3Y 0)
  dep_code: string | null // DEP@ (2A)
  doc_date_n: number | null
  due_date_n: number | null
  doc_date: string | null // DTEIN@
  due_date: string | null // DTEDU@
  orig_amt: number   // INVA@ / AMTYM1
  balance: number    // INVB@ / BALYM1
}

interface BankItem {
  code: string
  name: string
}

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

const getTodayAS400Date = () => {
  const now = new Date()
  const d = String(now.getDate()).padStart(2, "0")
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

const toDateN = (dmy: string): number | null => {
  const parsed = parseAS400Date(dmy)
  if (!parsed) return null
  const yy = parsed.year > 99 ? parsed.year % 100 : parsed.year
  return yy * 10000 + parsed.month * 100 + parsed.day
}

type ScreenStep = "type-select" | "filter" | "main"
type FormStep = "input" | "adjust"

const PAGE_SIZE = 10

export default function SSM230Page() {
  const router = useRouter()
  const { setActiveProgram, clearGuard } = useNavigationGuard()

  // ─── Screen Step ─────────────────────────────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("type-select")

  // ─── Step 1: Doc Type Selection ──────────────────────────────
  const [selectedDocType, setSelectedDocType] = useState<typeof DOC_TYPES[0] | null>(DOC_TYPES[3])
  const [typeError, setTypeError] = useState("")

  // ─── Step 2: Filter ──────────────────────────────────────────
  const [filterCompany, setFilterCompany] = useState("99")
  const [companyName, setCompanyName] = useState("บ.ระยองอีซูซุเซลส์ จก.")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterVend, setFilterVend] = useState("")
  const companyRef = useRef<HTMLInputElement>(null)

  // ─── Step 3: Main — Table ─────────────────────────────────────
  const [items, setItems] = useState<ApOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedRow, setSelectedRow] = useState<ApOutstanding | null>(null)

  // ─── Step 3: Main — Bottom Form (SCRN02: 8 fields from AS/400) ───
  const [formStep, setFormStep] = useState<FormStep>("input")
  const [docNo, setDocNo] = useState("")
  const [dateStr, setDateStr] = useState("")
  const [docAmt, setDocAmt] = useState("")
  const [payType, setPayType] = useState("1")         // 1=Cash 2=Draft 3=Cheque
  const [pinType, setPinType] = useState("L")         // L=Local U=Upcountry
  const [bankCode, setBankCode] = useState("")
  const [bankName, setBankName] = useState("")
  const [chequeNo, setChequeNo] = useState("")
  const [chequeDateStr, setChequeDateStr] = useState("")

  // ─── Step 3: Main — SCRN03: Adjustment & Loop ────────────────
  const [docBalance, setDocBalance] = useState(0)
  const [referRecNo, setReferRecNo] = useState("")
  const [adjAmt, setAdjAmt] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [successMsg, setSuccessMsg] = useState("")
  const [seqCounter, setSeqCounter] = useState(1)

  // Banks dictionary cache
  const [banks, setBanks] = useState<BankItem[]>([])

  const docNoRef = useRef<HTMLInputElement>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const payTypeRef = useRef<HTMLInputElement>(null)
  const pinTypeRef = useRef<HTMLInputElement>(null)
  const bankCodeRef = useRef<HTMLInputElement>(null)
  const chequeNoRef = useRef<HTMLInputElement>(null)
  const chequeDateRef = useRef<HTMLInputElement>(null)

  const referRecNoRef = useRef<HTMLInputElement>(null)
  const adjRef = useRef<HTMLInputElement>(null)

  // วันที่เริ่มต้นเป็นวันที่ปัจจุบันตามรูปแบบ AS/400 (DD/MM/YY)
  useEffect(() => {
    setDateStr(getTodayAS400Date())
  }, [])

  // โหลดรายชื่อธนาคารจาก backend
  useEffect(() => {
    fetch(`${API}/api/v1/setup1/lookup/banks?limit=100`)
      .then(res => res.json())
      .then(data => {
        if (data && data.items) setBanks(data.items)
      })
      .catch(() => {})
  }, [])

  // ─── AS/400 In-Program Session & Navigation Guard (Rule 34) ───
  useEffect(() => {
    const hasData = docNo.trim() !== "" || docAmt.trim() !== "" || formStep === "adjust" || referRecNo.trim() !== ""
    const isInProgram = screenStep === "main" || (screenStep === "filter" && hasData)

    setActiveProgram({
      code: "SSM230",
      title: "บันทึกรายละเอียดการจ่ายเงินของเจ้าหนี้ต้นงวด",
      isDirty: isInProgram
    })

    return () => {
      clearGuard()
    }
  }, [screenStep, formStep, docNo, docAmt, referRecNo, setActiveProgram, clearGuard])

  // อัปเดตชื่อธนาคารเมื่อ bankCode เปลี่ยน
  useEffect(() => {
    if (!bankCode.trim()) {
      setBankName("")
      return
    }
    const found = banks.find(b => b.code.trim().toUpperCase() === bankCode.trim().toUpperCase())
    if (found) {
      setBankName(found.name)
    } else {
      setBankName("")
    }
  }, [bankCode, banks])

  // โหลดชื่อบริษัท
  useEffect(() => {
    if (!filterCompany.trim()) return
    fetch(`${API}/api/v1/setup1/lookup/companies?search=${filterCompany.trim()}&limit=1`)
      .then(res => res.json())
      .then(data => {
        if (data && data.items && data.items.length > 0) {
          setCompanyName(data.items[0].name)
        } else if (filterCompany === "99") {
          setCompanyName("บ.ระยองอีซูซุเซลส์ จก.")
        }
      })
      .catch(() => {})
  }, [filterCompany])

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
    if (screenStep === "main") {
      if (formStep === "input") setTimeout(() => docNoRef.current?.focus(), 100)
      else if (formStep === "adjust") setTimeout(() => referRecNoRef.current?.focus(), 100)
    }
  }, [screenStep, formStep])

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
    setFormStep("input")
    setSaveError("")
    setSuccessMsg("")
    setTimeout(() => docNoRef.current?.focus(), 100)
  }

  // ─── ตรวจสอบความถูกต้องของ SCRN02 ตาม RPG CHK02 และกด Enter ครั้งเดียว ──
  const validateAndProceed = () => {
    setSaveError("")
    setSuccessMsg("")

    // 1. Document No. (DNOA#2)
    if (!docNo.trim()) {
      setSaveError("กรุณาระบุเลขที่เอกสาร (Document No.)")
      docNoRef.current?.focus()
      return
    }

    // 2. Date DMY (IDTA#2)
    const cleanDate = dateStr.trim()
    const parsed = parseAS400Date(cleanDate)
    if (!parsed || parsed.day < 1 || parsed.day > 31 || parsed.month < 1 || parsed.month > 12) {
      setSaveError("รูปแบบวันที่ (วัน/เดือน/ปี) ไม่ถูกต้อง (เช่น 17/09/26)")
      dateRef.current?.focus()
      return
    }

    // 3. Document Amount (AMTA#2)
    if (!docAmt.trim()) {
      setSaveError("กรุณาระบุจำนวนเงินเอกสาร (Document Amount)")
      amountRef.current?.focus()
      return
    }
    const amt = parseFloat(docAmt.replace(/,/g, ""))
    if (isNaN(amt) || amt <= 0) {
      setSaveError("จำนวนเงินเอกสารต้องเป็นตัวเลขมากกว่า 0")
      amountRef.current?.focus()
      return
    }

    // 4. Payment Type (PTP#)
    const pType = payType.trim() || "1"
    if (!["1", "2", "3"].includes(pType)) {
      setSaveError("วิธีชำระ (Payment Type) ต้องเป็น 1=Cash, 2=Draft, 3=Cheque")
      payTypeRef.current?.focus()
      return
    }

    // กรณีเป็นเช็คหรือดราฟต์ (2 หรือ 3) ตรวจสอบเงื่อนไขเพิ่มเติมตาม CHK02
    if (pType === "2" || pType === "3") {
      const pIn = pinType.trim().toUpperCase() || "L"
      if (!["L", "U"].includes(pIn)) {
        setSaveError("ประเภทการชำระ (Payin Type) ต้องเป็น L=Local หรือ U=Upcountry")
        pinTypeRef.current?.focus()
        return
      }
      if (!bankCode.trim()) {
        setSaveError("กรุณาระบุรหัสธนาคาร (Bank Code)")
        bankCodeRef.current?.focus()
        return
      }
      if (!chequeNo.trim()) {
        setSaveError("กรุณาระบุเลขที่เช็ค (Cheque No.)")
        chequeNoRef.current?.focus()
        return
      }
      const parsedChequeDate = parseAS400Date(chequeDateStr.trim())
      if (!parsedChequeDate) {
        setSaveError("กรุณาระบุวันที่เช็คในรูปแบบที่ถูกต้อง (วัน/เดือน/ปี)")
        chequeDateRef.current?.focus()
        return
      }
    }

    // ผ่านการตรวจสอบทั้งหมด -> เตรียมเข้าสู่ SCRN03 (ตัดยอด)
    setDocAmt(fmtAmt(amt))
    setDocBalance(amt)
    setFormStep("adjust")
    setSeqCounter(1)

    // ตรวจหา invoice ที่ตรงกับเลขที่เอกสารในตาราง
    const matched = items.find(
      i => i.doc_no.trim() === docNo.trim() || i.doc_no.trim().endsWith(docNo.trim())
    )
    if (matched) {
      setSelectedRow(matched)
      const rcNo = String(items.indexOf(matched) + 1 + (page - 1) * PAGE_SIZE).padStart(3, "0")
      setReferRecNo(rcNo)
      setAdjAmt(fmtAmt(Math.min(amt, Math.abs(matched.balance))))
      setTimeout(() => adjRef.current?.focus(), 100)
    } else {
      setSelectedRow(null)
      setReferRecNo("")
      setAdjAmt("")
      setTimeout(() => referRecNoRef.current?.focus(), 100)
    }
  }

  // ค้นหาแถวจากอ้างอิงลำดับที่ (RCN#3)
  const resolveReferRec = (val: string): ApOutstanding | null => {
    const num = parseInt(val, 10)
    if (!isNaN(num) && num > 0) {
      const idx = num - 1 - (page - 1) * PAGE_SIZE
      if (idx >= 0 && idx < items.length) {
        const matched = items[idx]
        setSelectedRow(matched)
        setAdjAmt(fmtAmt(Math.min(docBalance, Math.abs(matched.balance))))
        return matched
      }
    }
    return null
  }

  // ─── Row Click → เลือก Invoice ───────────────────────────────
  const handleRowClick = (t: ApOutstanding, idx: number) => {
    setSelectedRow(t)
    const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
    setReferRecNo(rcNo)
    if (formStep === "adjust") {
      setAdjAmt(fmtAmt(Math.min(docBalance, Math.abs(t.balance))))
      setTimeout(() => adjRef.current?.focus(), 100)
    }
  }

  // ─── จัดการ Enter ในขั้นตอนตัดยอด (Adjust Mode — SCRN03) ────────
  const handleAdjustEnter = async () => {
    if (document.activeElement === referRecNoRef.current) {
      const matched = resolveReferRec(referRecNo)
      if (matched) {
        setSaveError("")
        setTimeout(() => adjRef.current?.focus(), 50)
      } else {
        setSaveError("ไม่พบลำดับรายการที่ระบุ (ลำดับแถวไม่ถูกต้อง)")
      }
    } else {
      await handleSave()
    }
  }

  // ─── บันทึกตัดยอดและวนลูปตัดยอด ─────────────────────────────────
  const handleSave = async () => {
    let targetRow = selectedRow
    if (!targetRow && referRecNo.trim()) {
      targetRow = resolveReferRec(referRecNo)
    }
    if (!targetRow) {
      setSaveError("กรุณาเลือกลำดับรายการใบกำกับภาษีที่ต้องการตัดยอด (ระบุอ้างอิงลำดับที่ หรือคลิกเลือกแถวในตาราง)")
      referRecNoRef.current?.focus()
      return
    }

    let payAmt = parseFloat(adjAmt.replace(/,/g, "")) || 0
    if (payAmt <= 0) {
      payAmt = Math.min(docBalance, Math.abs(targetRow.balance))
      setAdjAmt(fmtAmt(payAmt))
    }
    if (payAmt <= 0) {
      setSaveError("จำนวนเงินตัดยอดต้องเป็นตัวเลขมากกว่า 0")
      adjRef.current?.focus()
      return
    }

    if (payAmt > docBalance + 0.005) {
      setSaveError(`จำนวนเงินตัดยอด (${fmtAmt(payAmt)}) เกินยอดเงินเอกสารคงเหลือ (${fmtAmt(docBalance)})`)
      adjRef.current?.focus()
      return
    }
    if (payAmt > Math.abs(targetRow.balance) + 0.005) {
      setSaveError(`จำนวนเงินตัดยอด (${fmtAmt(payAmt)}) เกินยอดคงเหลือของใบกำกับ (${fmtAmt(targetRow.balance)})`)
      adjRef.current?.focus()
      return
    }

    setSaving(true)
    setSaveError("")
    setSuccessMsg("")
    try {
      const payDateN = toDateN(dateStr) || 0
      const cheqDateN = chequeDateStr ? toDateN(chequeDateStr) || 0 : 0
      const docTypeCode = selectedDocType?.docCode || "171"
      const docNoInt = parseInt(docNo.replace(/\D/g, ""), 10) || parseInt(docNo, 10) || 0

      const payload = {
        company:        filterCompany,
        branch:         filterBranch,
        vend_no:        targetRow.vend_no || filterVend,
        doc_type:       docTypeCode,
        doc_no_n:       docNoInt,
        pay_date_n:     payDateN,
        pay_amt:        parseFloat(docAmt.replace(/,/g, "")),
        adjust_amt:     payAmt,
        seq:            seqCounter,
        detail_type:    selectedDocType?.code || "04",
        pay_type:       payType,
        pin_type:       payType === "1" ? "" : pinType,
        bank_code:      payType === "1" ? null : (bankCode || null),
        cheque_no:      payType === "1" ? null : (chequeNo || null),
        cheque_date_n:  payType === "1" ? null : cheqDateN,
        inv_year_as400: targetRow.year_as400,
        inv_doc_type:   targetRow.doc_type,
        inv_doc_no:     targetRow.doc_no,
        inv_seq:        targetRow.seq,
      }

      const res = await fetch(`${API}/api/v1/setup1/ap-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        let errorMsg = "บันทึกล้มเหลว"
        try {
          const e = await res.json()
          errorMsg = typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail) || "บันทึกล้มเหลว"
        } catch {
          const rawText = await res.text().catch(() => "")
          errorMsg = rawText || `เกิดข้อผิดพลาดจากเซิร์ฟเวอร์ (HTTP ${res.status})`
        }
        throw new Error(errorMsg)
      }

      // คำนวณยอดเงินคงเหลือของเอกสาร
      const newBal = Math.max(0, Math.round((docBalance - payAmt) * 100) / 100)
      await fetchData()

      if (newBal > 0.005) {
        // ยอดเงินเอกสารยังเหลือ: วนลูปตัดยอดรายการถัดไปทันที
        setDocBalance(newBal)
        setSeqCounter(s => s + 1)
        setSelectedRow(null)
        setReferRecNo("")
        setAdjAmt("")
        setSuccessMsg(`บันทึกตัดยอด ${fmtAmt(payAmt)} สำเร็จ! ยอดเงินเอกสารคงเหลือ ${fmtAmt(newBal)} (ระบุอ้างอิงลำดับที่เพื่อตัดยอดรายการถัดไป)`)
        setTimeout(() => referRecNoRef.current?.focus(), 100)
      } else {
        // ยอดเงินถูกตัดหมดแล้ว: รีเซ็ตฟอร์มกลับสู่โหมดเริ่มต้นเพื่อรอเอกสารใบใหม่
        resetForm()
        setSuccessMsg(`บันทึกตัดยอด ${fmtAmt(payAmt)} สำเร็จ! ตัดยอดครบถ้วนตามยอดเงินเอกสารเรียบร้อยแล้ว`)
      }
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  const handleF12Back = () => {
    // F12 ย้อนกลับ 1 ขั้น โดยไม่ต้องเคลียร์ตัวเลขที่เคยกรอกออก
    if (formStep === "adjust") {
      setFormStep("input")
      setAdjAmt("")
      setReferRecNo("")
      setSelectedRow(null)
      setSaveError("")
      setSuccessMsg("")
      setTimeout(() => {
        docNoRef.current?.focus()
        docNoRef.current?.select()
      }, 50)
    } else {
      setScreenStep("filter")
    }
  }

  const resetForm = () => {
    setDocNo("")
    setDateStr(getTodayAS400Date())
    setDocAmt("")
    setPayType("1")
    setPinType("L")
    setBankCode("")
    setBankName("")
    setChequeNo("")
    setChequeDateStr("")
    setAdjAmt("")
    setReferRecNo("")
    setSelectedRow(null)
    setDocBalance(0)
    setSeqCounter(1)
    setFormStep("input")
    setTimeout(() => docNoRef.current?.focus(), 50)
    fetchData()
  }

  // ─── Global Keyboard ──────────────────────────────────────────
  const handleExitF3 = useCallback(() => {
    clearGuard()
    router.push("/setup1")
  }, [clearGuard, router])

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (screenStep === "type-select") {
        if (e.key === "F3") { e.preventDefault(); handleExitF3() }
        if (e.key === "Enter") {
          e.preventDefault()
          handleTypeEnter()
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
        if (e.key === "F3") { e.preventDefault(); handleExitF3() }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("type-select") }
      } else if (screenStep === "main") {
        if (e.key === "F3") { e.preventDefault(); handleExitF3() }
        if (e.key === "F12") { e.preventDefault(); handleF12Back() }
        if (e.key === "F4") { e.preventDefault(); resetForm() }
        if (e.key === "F1" && formStep === "adjust") { e.preventDefault(); handleSave() }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, selectedDocType, formStep, docBalance, selectedRow, adjAmt, docNo, dateStr, docAmt, referRecNo, payType, pinType, bankCode, chequeNo, chequeDateStr, handleExitF3])

  const totalPages = Math.ceil(total / PAGE_SIZE)

  // ════════════════════════════════════════════════════════════
  // ภาพที่ 1: SCREEN 1 — เลือกประเภทรายการ (Doc Type Selection)
  // ════════════════════════════════════════════════════════════
  if (screenStep === "type-select") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center p-4">
        <div className="w-[660px] max-w-full border border-border rounded-lg bg-card shadow-lg overflow-hidden flex flex-col">
          {/* Title bar */}
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between shrink-0">
            <span className="text-xs font-semibold text-muted-foreground">
              บันทึกรายละเอียดการจ่ายชำระเจ้าหนี้เข้าแฟ้มหลัก
            </span>
            <span className="text-xs font-bold text-primary font-mono">SSM230</span>
          </div>

          <div className="p-8 space-y-6">
            {/* Doc type list */}
            <div>
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm font-bold text-foreground">คำอธิบายประเภทรายการจ่ายชำระเจ้าหนี้ :</span>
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
                      <span className="text-xs sm:text-sm font-sans font-medium">{t.label}</span>
                      <span className="text-[11px] opacity-70 ml-auto font-mono hidden sm:inline">({t.asLabel})</span>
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
                ดำเนินการต่อ (Enter)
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
  // ภาพที่ 2: SCREEN 2 — กำหนดเงื่อนไขดึงข้อมูล (Filter)
  // ════════════════════════════════════════════════════════════
  if (screenStep === "filter") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[600px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          {/* Title */}
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold">บันทึกรายละเอียดการจ่ายชำระเจ้าหนี้เข้าแฟ้มหลัก</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">
                ประเภทเอกสาร :&nbsp;
                <span className="text-primary font-semibold">{selectedDocType?.code}</span>
                &nbsp;{selectedDocType?.label}
              </div>
            </div>
            <span className="text-xs font-bold text-primary font-mono">SSM230</span>
          </div>

          <div className="p-8 space-y-4">
            {[
              { label: "รหัสบริษัท", hint: companyName ? `(${companyName})` : "", value: filterCompany, ref: companyRef, onChange: setFilterCompany, maxLen: 2 },
              { label: "รหัสสาขา",   hint: "", value: filterBranch, ref: undefined, onChange: setFilterBranch, maxLen: 2 },
              { label: "รหัสเจ้าหนี้", hint: "(เว้นว่าง = ทั้งหมด)", value: filterVend, ref: undefined, onChange: setFilterVend, maxLen: 5 },
            ].map(({ label, hint, value, ref, onChange, maxLen }) => (
              <div key={label} className="flex items-center gap-4">
                <span className="text-sm w-36 text-right shrink-0 font-medium">{label}</span>
                <Input
                  ref={ref as React.RefObject<HTMLInputElement> | undefined}
                  className="w-28 h-8 text-sm font-mono"
                  maxLength={maxLen}
                  value={value}
                  onChange={e => onChange(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleFilterEnter()}
                />
                {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
              </div>
            ))}

            <div className="flex gap-3 pt-2">
              <Button className="flex-1 h-8 text-xs font-medium" onClick={handleFilterEnter}>
                ตกลงและดำเนินการต่อ (Enter)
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
  // ภาพที่ 3: SCREEN 3 — หน้าจอหลักตามต้นฉบับ IBM AS/400 (Triple-Check 100%)
  // ════════════════════════════════════════════════════════════
  const curBalBefore = selectedRow ? Math.abs(selectedRow.balance) : 0
  const curAdjVal = parseFloat(adjAmt.replace(/,/g, "")) || 0
  const curBalAfter = Math.max(0, curBalBefore - curAdjVal)

  const isCash = payType.trim() === "1"

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden font-sans">

      {/* ── Top AS/400 Status Bar (ตามหน้าจอ IBM AS/400 Image 2) ── */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-mono font-bold text-primary">SSM230</span>
            <div className="h-3 w-px bg-border" />
            <div className="flex items-center gap-1.5 font-semibold">
              <span>Company</span>
              <span className="font-mono text-primary font-bold">{filterCompany}</span>
              <span>{companyName}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Document</span>
              <span className="font-mono font-bold text-primary">{selectedDocType?.docCode || "171"}</span>
              <span className="font-medium text-foreground">{selectedDocType?.label}</span>
            </div>
            {filterVend && (
              <span className="font-mono text-muted-foreground">
                เจ้าหนี้: <strong className="text-foreground">{filterVend}</strong>
              </span>
            )}
            <Button variant="ghost" size="icon" className="h-6 w-6 ml-1" onClick={fetchData} title="รีเฟรชข้อมูล">
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* ── Table (Top Half) — แสดงใบหนี้ค้างชำระจาก BIKYM1 (ตรงตาม Image 2) ── */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[11px] border-collapse">
          <thead className="sticky top-0 z-10 font-mono text-[10px]">
            {/* Header Level 1 (AS/400 Grouped Headers) */}
            <tr className="bg-muted/95 border-b text-muted-foreground font-semibold">
              <th className="px-2 py-1 text-left w-12">ลำดับ</th>
              <th className="px-2 py-1 text-center w-14">รหัสแผนก</th>
              <th colSpan={2} className="px-2 py-1 text-center border-x border-border/60 bg-muted/70 text-foreground">
                &lt;==== ใบกำกับภาษี =====&gt;
              </th>
              <th className="px-2 py-1 text-center w-20">รหัสเจ้าหนี้</th>
              <th className="px-2 py-1 text-center w-24">วันครบกำหนด</th>
              <th colSpan={2} className="px-2 py-1 text-center border-l border-border/60 bg-muted/70 text-foreground">
                &lt;== ใบสำคัญจ่าย/ตัดยอด ====&gt;
              </th>
            </tr>
            {/* Header Level 2 (Column Names) */}
            <tr className="bg-muted/90 border-b text-foreground font-semibold">
              <th className="px-2 py-1 text-left">ลำดับ</th>
              <th className="px-2 py-1 text-center">แผนก</th>
              <th className="px-2 py-1 text-left border-l border-border/60">เลขที่</th>
              <th className="px-2 py-1 text-center border-r border-border/60">วันที่</th>
              <th className="px-2 py-1 text-center">เจ้าหนี้</th>
              <th className="px-2 py-1 text-center">ครบกำหนด</th>
              <th className="px-2 py-1 text-right border-l border-border/60">จำนวนเงิน</th>
              <th className="px-2 py-1 text-right">ยอดคงเหลือ</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[11px]">
            {loading ? (
              <tr>
                <td colSpan={8} className="h-32 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground font-sans">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลดข้อมูล...</span>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="h-32 text-center text-xs text-muted-foreground font-sans">
                  ไม่พบข้อมูลยอดค้างชำระเจ้าหนี้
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
                      "cursor-pointer border-b h-7.5 transition-colors select-none",
                      isSelected
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "hover:bg-muted/40"
                    )}
                  >
                    <td className={cn("px-2", isSelected ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {rcNo}
                    </td>
                    <td className="px-2 text-center">{t.dep_code?.trim() || "01"}</td>
                    <td className={cn("px-2 font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-2 text-center">{fmtDateCell(t.doc_date)}</td>
                    <td className="px-2 text-center">{t.vend_no?.trim() || "—"}</td>
                    <td className="px-2 text-center">{fmtDateCell(t.due_date)}</td>
                    <td className={cn("px-2 text-right font-semibold", isSelected ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.orig_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-bold", isSelected ? "text-primary-foreground" : "text-amber-600")}>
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
      <div className="border-t bg-muted/30 shrink-0 px-3 py-1 flex items-center justify-between text-[10px]">
        <span className="text-muted-foreground">
          เลื่อนหน้าขึ้น/ลง | แสดง {items.length} จาก {total.toLocaleString()} รายการ
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1 font-mono text-muted-foreground">
            <Button variant="ghost" size="icon" className="h-5 w-5" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-3 w-3" />
            </Button>
            <span className="px-1.5">{page} / {totalPages}</span>
            <Button variant="ghost" size="icon" className="h-5 w-5" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="h-3 w-3" />
            </Button>
          </div>
        )}
      </div>

      {/* ── AS/400 Green Divider Line (ตรงตามภาพ AS/400 Image 2) ── */}
      <div className="h-0.5 bg-emerald-600/70 w-full shrink-0" />

      {/* ── Bottom Form (SCRN02 & SCRN03 — 2-Column Compact Layout ไม่ล้นจอ) ── */}
      <div className="border-t bg-card shrink-0 px-6 py-2.5">
        {saveError && (
          <div className="flex items-center gap-2 text-[11px] text-rose-600 mb-1.5 bg-rose-50 border border-rose-200 rounded px-2.5 py-1">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-center gap-2 text-[11px] text-emerald-600 mb-1.5 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-1">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ── 2 Columns: เอกสาร (ซ้าย) & เช็ค/ธนาคาร (ขวา) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-1 text-[11px]">

          {/* ════ ฝั่งซ้าย: ข้อมูลเอกสารหลัก ════ */}
          <div className="space-y-1">
            {/* 1. เลขที่เอกสาร */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">เลขที่เอกสาร :</span>
              <Input
                ref={docNoRef}
                className={cn(
                  "h-7 text-xs font-mono",
                  formStep === "input"
                    ? "border-primary ring-1 ring-primary bg-primary/5"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                value={docNo}
                onChange={e => setDocNo(e.target.value)}
                onFocus={(e) => e.target.select()}
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    if (docAmt.trim()) validateAndProceed()
                    else amountRef.current?.focus()
                  }
                }}
                disabled={formStep !== "input"}
                maxLength={6}
              />
              <span className="text-[10px] text-muted-foreground">
                (6 หลัก)
              </span>
            </div>

            {/* 2. วันที่เอกสาร */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">วันที่เอกสาร :</span>
              <AS400DatePicker
                ref={dateRef}
                inputClassName={cn(
                  "h-7 text-xs font-mono",
                  formStep === "input"
                    ? "border-primary ring-1 ring-primary bg-primary/5"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                value={dateStr}
                onChange={val => setDateStr(val)}
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    if (docAmt.trim()) validateAndProceed()
                    else amountRef.current?.focus()
                  }
                }}
                disabled={formStep !== "input"}
                maxLength={8}
              />
              <span className="text-[10px] text-muted-foreground font-mono">
                (วว/ดด/ปป)
              </span>
            </div>

            {/* 3. จำนวนเงินเอกสาร */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">จำนวนเงินเอกสาร :</span>
              <Input
                ref={amountRef}
                className={cn(
                  "h-7 text-xs text-right font-mono",
                  formStep === "input"
                    ? "border-primary ring-1 ring-primary bg-primary/5"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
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
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    validateAndProceed()
                  }
                }}
                disabled={formStep !== "input"}
              />
              <span className="text-[10px] text-muted-foreground">
                (กด Enter ได้ทันที)
              </span>
            </div>

            {/* 4. วิธีชำระ */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">วิธีชำระ :</span>
              <Input
                ref={payTypeRef}
                className={cn(
                  "h-7 text-xs text-center font-mono w-16",
                  formStep === "input"
                    ? "border-primary/60 bg-background"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                value={payType}
                onChange={e => {
                  const val = e.target.value.slice(-1)
                  if (["1", "2", "3", ""].includes(val)) setPayType(val || "1")
                }}
                onFocus={(e) => e.target.select()}
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    if (payType === "1") validateAndProceed()
                    else pinTypeRef.current?.focus()
                  }
                }}
                disabled={formStep !== "input"}
                maxLength={1}
              />
              <span className="text-[10px] text-muted-foreground">
                (1-เงินสด, 2-ดราฟต์, 3-เช็ค)
              </span>
            </div>
          </div>

          {/* ════ ฝั่งขวา: ข้อมูลเช็คและธนาคาร ════ */}
          <div className="space-y-1">
            {/* 5. ประเภทการชำระ */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">ประเภทการชำระ :</span>
              <Input
                ref={pinTypeRef}
                className={cn(
                  "h-7 text-xs text-center font-mono w-16",
                  formStep === "input"
                    ? "border-primary/60 bg-background"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                value={pinType}
                onChange={e => {
                  const val = e.target.value.toUpperCase().slice(-1)
                  if (["L", "U", ""].includes(val)) setPinType(val || "L")
                }}
                onFocus={(e) => e.target.select()}
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    bankCodeRef.current?.focus()
                  }
                }}
                disabled={formStep !== "input"}
                maxLength={1}
              />
              <span className="text-[10px] text-muted-foreground">
                (L-ในเขต, U-ต่างจังหวัด)
              </span>
            </div>

            {/* 6. รหัสธนาคาร */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">รหัสธนาคาร :</span>
              <div className="flex items-center gap-2">
                <Input
                  ref={bankCodeRef}
                  className={cn(
                    "h-7 text-xs font-mono w-20 uppercase",
                    formStep === "input"
                      ? "border-primary/60 bg-background"
                      : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                  value={bankCode}
                  onChange={e => {
                    const val = e.target.value.toUpperCase()
                    setBankCode(val)
                    if (val && payType === "1") setPayType("3")
                  }}
                  onKeyDown={e => {
                    if (e.key === "Enter" && formStep === "input") {
                      chequeNoRef.current?.focus()
                    }
                  }}
                  disabled={formStep !== "input"}
                  maxLength={3}
                />
              </div>
              <span className="text-[10px] text-muted-foreground truncate">
                {bankName ? bankName : "(เช่น CBR, CSB)"}
              </span>
            </div>

            {/* 7. เลขที่เช็ค */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">เลขที่เช็ค :</span>
              <Input
                ref={chequeNoRef}
                className={cn(
                  "h-7 text-xs font-mono w-28",
                  formStep === "input"
                    ? "border-primary/60 bg-background"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                value={chequeNo}
                onChange={e => {
                  const val = e.target.value
                  setChequeNo(val)
                  if (val && payType === "1") setPayType("3")
                }}
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    chequeDateRef.current?.focus()
                  }
                }}
                disabled={formStep !== "input"}
                maxLength={8}
              />
              <span className="text-[10px] text-muted-foreground">
                (เลขที่เช็ค 8 หลัก)
              </span>
            </div>

            {/* 8. วันที่เช็ค */}
            <div className="grid grid-cols-[130px_160px_1fr] items-center gap-2">
              <span className="text-right font-semibold">วันที่เช็ค :</span>
              <AS400DatePicker
                ref={chequeDateRef}
                inputClassName={cn(
                  "h-7 text-xs font-mono w-28",
                  formStep === "input"
                    ? "border-primary/60 bg-background"
                    : "bg-muted/40 text-red-700 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
                value={chequeDateStr}
                onChange={val => {
                  setChequeDateStr(val)
                  if (val && payType === "1") setPayType("3")
                }}
                onKeyDown={e => {
                  if (e.key === "Enter" && formStep === "input") {
                    validateAndProceed()
                  }
                }}
                disabled={formStep !== "input"}
                maxLength={8}
              />
              <span className="text-[10px] text-muted-foreground font-mono">
                (วว/ดด/ปป)
              </span>
            </div>
          </div>

        </div>

        {/* ════════ SCRN03: แถบตัดยอดแนวนอน (จองพื้นที่ความสูงคงที่ตั้งแต่เริ่มต้น เพื่อไม่ให้ตำแหน่งด้านบนขยับหรือกระพริบ) ════════ */}
        <div
          className={cn(
            "mt-2.5 pt-2 border-t rounded-md px-3 py-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px] min-h-[44px]",
            formStep === "adjust"
              ? "border-amber-500/30 bg-amber-500/5 opacity-100"
              : "border-transparent bg-transparent opacity-0 pointer-events-none select-none"
          )}
        >
          {/* กล่อง 1: ยอดเงินเอกสารคงเหลือ */}
          <div className="flex items-center gap-2">
            <span className="font-semibold text-amber-700 dark:text-amber-400">ยอดเงินคงเหลือ :</span>
            <span className="font-mono font-bold text-amber-600 text-sm bg-background border px-2 py-0.5 rounded shadow-xs">
              {fmtAmt(docBalance - curAdjVal)}
            </span>
          </div>

          {/* กล่อง 2: อ้างอิงลำดับที่ */}
          <div className="flex items-center gap-2">
            <span className="font-semibold">อ้างอิงลำดับที่ :</span>
            <Input
              ref={referRecNoRef}
              className="h-7 text-xs font-mono w-16 text-center border-primary ring-1 ring-primary bg-background font-bold"
              value={referRecNo}
              onChange={e => {
                const v = e.target.value
                setReferRecNo(v)
                if (v.trim()) resolveReferRec(v)
              }}
              onKeyDown={e => e.key === "Enter" && handleAdjustEnter()}
              maxLength={3}
              tabIndex={formStep === "adjust" ? 0 : -1}
            />
          </div>

          {/* กล่อง 3: จำนวนเงินตัดยอด */}
          <div className="flex items-center gap-2">
            <span className="font-semibold">จำนวนเงินตัดยอด :</span>
            <Input
              ref={adjRef}
              className="h-7 text-xs text-right font-mono w-28 border-primary ring-1 ring-primary bg-background font-bold text-foreground"
              value={adjAmt}
              onChange={e => setAdjAmt(e.target.value)}
              onFocus={(e) => e.target.select()}
              onBlur={() => {
                if (adjAmt.trim()) {
                  const val = parseFloat(adjAmt.replace(/,/g, ""))
                  if (!isNaN(val)) setAdjAmt(fmtAmt(val))
                }
              }}
              onKeyDown={e => e.key === "Enter" && handleAdjustEnter()}
              tabIndex={formStep === "adjust" ? 0 : -1}
            />
          </div>

          {/* กล่อง 4: ยอดก่อนตัด / หลังตัด (Flow Arrow Style) */}
          {selectedRow ? (
            <div className="flex items-center gap-2 bg-background border rounded-md px-2.5 py-1 shadow-2xs font-mono">
              <span className="text-xs font-sans text-muted-foreground font-medium">ก่อนตัด:</span>
              <span className="font-bold text-xs sm:text-[13px] text-rose-600 dark:text-rose-400">
                {fmtAmt(curBalBefore)}
              </span>

              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0 mx-0.5" />

              <span className="text-xs font-sans text-muted-foreground font-medium">ยกไป:</span>
              <span className="font-bold text-xs sm:text-[13px] text-emerald-600 dark:text-emerald-400">
                {fmtAmt(curBalAfter)}
              </span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground font-medium">
              (ระบุลำดับ หรือคลิกเลือกแถวในตารางด้านบน)
            </span>
          )}
        </div>
      </div>

      {/* ── Footer: AS/400 Function Keys (ตรงตาม Image 2 เป๊ะ) ── */}
      <div className="border-t bg-muted/10 px-4 py-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            {formStep === "input" ? (
              <Button
                size="sm"
                className="h-7 text-xs px-4 font-medium"
                onClick={validateAndProceed}
              >
                กด Enter — บันทึกข้อมูลเอกสาร
              </Button>
            ) : (
              <Button
                size="sm"
                className="h-7 text-xs px-4 font-medium bg-emerald-600 hover:bg-emerald-700 text-white"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    กำลังบันทึก...
                  </>
                ) : (
                  "Enter / F1 — บันทึกตัดยอด"
                )}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-3"
              onClick={resetForm}
            >
              F4 — ยกเลิกเลขที่เอกสาร
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-3"
              onClick={handleF12Back}
            >
              {formStep === "adjust" ? "F12 — ย้อนกลับ 1 ขั้น" : "F12 — กลับหน้ารหัสบริษัท"}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground mr-2">Page- เลื่อนหน้าขึ้น/ลง</span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-3"
              onClick={handleExitF3}
            >
              F3 — ออกจากโปรแกรม
            </Button>
          </div>
        </div>
      </div>


    </div>
  )
}
