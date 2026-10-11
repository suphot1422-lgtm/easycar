"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  RotateCcw, FileText, Trash2, Calendar
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

interface DebitCreditNoteItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  process_date: number
  process_date_formatted: string
  vendor_code: string
  vendor_name: string
  department_code: string
  note_type: string // 'C' = Credit Note, 'D' = Debit Note
  note_type_label: string
  amount: number
  vat_rate: number
  vat_amount: number
  net_amount: number
  ref_doc_no: string
  ref_doc_date?: number
  ref_doc_date_formatted?: string
  narrative: string
}

export default function APM150Page() {
  const router = useRouter()

  // ─── STATE MANAGEMENT ───────────────────────────────────────────────
  const [viewMode, setViewMode] = useState<"list" | "detail">("list")
  const [loading, setLoading] = useState(false)
  const [notes, setNotes] = useState<DebitCreditNoteItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [selectedDocNo, setSelectedDocNo] = useState<number | null>(null)
  const [selectedNoteItem, setSelectedNoteItem] = useState<DebitCreditNoteItem | null>(null)

  // Filters (AS/400 Standard)
  const [filterNoteType, setFilterNoteType] = useState<string>("ALL")
  const [filterDocCode, setFilterDocCode] = useState<string>("ALL")
  const [filterCompany, setFilterCompany] = useState<string>("99")
  const [filterBranch, setFilterBranch] = useState<string>("00")
  const [filterDepartment, setFilterDepartment] = useState<string>("ALL")
  const [filterStatus, setFilterStatus] = useState<string>("ALL")
  const [filterDateFrom, setFilterDateFrom] = useState<string>("")
  const [filterDateTo, setFilterDateTo] = useState<string>("")
  const [filterSearch, setFilterSearch] = useState<string>("")

  // Pagination (Rule 12 Standard: 10 rows per page)
  const [page, setPage] = useState<number>(1)
  const pageSize = 10

  // Form State (Screen 2: Create / View Debit-Credit Note)
  const [isEditMode, setIsEditMode] = useState(false)
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formDocCode, setFormDocCode] = useState("171")
  const [formNoteType, setFormNoteType] = useState<"C" | "D">("C") // C=Credit, D=Debit
  const [formDocNo, setFormDocNo] = useState<number | null>(null)
  const [formProcessDate, setFormProcessDate] = useState("")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formRefDocNo, setFormRefDocNo] = useState("")
  const [formRefDocDate, setFormRefDocDate] = useState("")
  const [formActionType, setFormActionType] = useState("1") // 1=Adj.Cost, 3=Goods Return, 4=Cancel
  const [formPaymentType, setFormPaymentType] = useState("C") // C=Credit, S=Cash
  const [formVatFlag, setFormVatFlag] = useState("Y")
  const [formVatRate, setFormVatRate] = useState(7.0)
  const [formAmount, setFormAmount] = useState<number>(0)
  const [formNarrative, setFormNarrative] = useState("")

  // Modals
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // ─── DATA FETCHING (BIKRT1 + BIKVM1) ──────────────────────────────
  const fetchNotes = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (filterNoteType !== "ALL") params.append("note_type", filterNoteType)
      if (filterDocCode !== "ALL") params.append("doc_code", filterDocCode)
      if (filterCompany !== "ALL") params.append("company_code", filterCompany)
      if (filterBranch !== "ALL") params.append("branch_code", filterBranch)
      if (filterDepartment !== "ALL") params.append("department", filterDepartment)
      if (filterStatus !== "ALL") params.append("status", filterStatus)
      if (filterDateFrom) params.append("date_from", filterDateFrom)
      if (filterDateTo) params.append("date_to", filterDateTo)
      if (filterSearch) params.append("search", filterSearch)
      params.append("limit", "1000") // Fetch enough for client pagination & search

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && Array.isArray(json.notes)) {
          setNotes(json.notes)
          setTotalCount(json.total_count || json.notes.length)
          setTotalAmountSum(json.total_amount_sum || json.notes.reduce((s: number, r: any) => s + (r.amount || 0), 0))
          if (json.notes.length > 0) {
            setSelectedDocNo(json.notes[0].doc_no)
            setSelectedNoteItem(json.notes[0])
          }
        }
      }
    } catch (err) {
      console.error("Error fetching APM150 notes:", err)
    } finally {
      setLoading(false)
    }
  }, [
    filterNoteType, filterDocCode, filterCompany, filterBranch,
    filterDepartment, filterStatus, filterDateFrom, filterDateTo, filterSearch
  ])

  useEffect(() => {
    fetchNotes()
  }, [fetchNotes])

  // Client-side pagination (10 rows per page per Rule 12)
  const paginatedNotes = useMemo(() => {
    const start = (page - 1) * pageSize
    return notes.slice(start, start + pageSize)
  }, [notes, page, pageSize])

  const totalPages = Math.max(1, Math.ceil(notes.length / pageSize))

  // ─── FORM HANDLERS ──────────────────────────────────────────────────
  const handleOpenCreate = () => {
    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    const todayStr = `${dd}/${mm}/${yy}`

    setIsEditMode(false)
    setFormCompany(filterCompany === "ALL" ? "99" : filterCompany)
    setFormBranch(filterBranch === "ALL" ? "00" : filterBranch)
    setFormDocCode("171")
    setFormNoteType("C")
    setFormDocNo(null)
    setFormProcessDate(todayStr)
    setFormVendorCode("")
    setFormVendorName("")
    setFormDeptCode("01")
    setFormRefDocNo("")
    setFormRefDocDate("")
    setFormActionType("1")
    setFormPaymentType("C")
    setFormVatFlag("Y")
    setFormVatRate(7.0)
    setFormAmount(0)
    setFormNarrative("")
    setFeedbackMsg(null)
    setViewMode("detail")
  }

  const handleOpenDetail = (note: DebitCreditNoteItem) => {
    setSelectedDocNo(note.doc_no)
    setSelectedNoteItem(note)
    setIsEditMode(true)
    setFormCompany(note.company_code)
    setFormBranch(note.branch_code)
    setFormDocCode(note.doc_code)
    setFormNoteType(note.note_type === "D" ? "D" : "C")
    setFormDocNo(note.doc_no)
    setFormProcessDate(note.process_date_formatted)
    setFormVendorCode(note.vendor_code)
    setFormVendorName(note.vendor_name)
    setFormDeptCode(note.department_code || "01")
    setFormRefDocNo(note.ref_doc_no !== "-" ? note.ref_doc_no : "")
    setFormRefDocDate(note.ref_doc_date_formatted || "")
    setFormVatFlag(note.vat_rate > 0 ? "Y" : "N")
    setFormVatRate(note.vat_rate)
    setFormAmount(note.amount)
    setFormNarrative(note.narrative !== "-" ? note.narrative : "")
    setFeedbackMsg(null)
    setViewMode("detail")
  }

  // Vendor Lookup Auto-fill
  const handleVendorCodeBlur = async () => {
    const code = formVendorCode.trim()
    if (!code) return
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/vendors/search?q=${encodeURIComponent(code)}`)
      if (res.ok) {
        const json = await res.json()
        const found = json.vendors?.find((v: any) => v.vendor_code.trim() === code)
        if (found) {
          setFormVendorName(found.vendor_name)
        } else if (json.vendors && json.vendors.length > 0) {
          setFormVendorName(json.vendors[0].vendor_name)
        } else {
          setFormVendorName(`ผู้จำหน่าย ${code}`)
        }
      }
    } catch {
      setFormVendorName(`ผู้จำหน่าย ${code}`)
    }
  }

  // Calculations
  const calculatedVatAmount = useMemo(() => {
    if (formVatFlag !== "Y") return 0
    return Math.round(formAmount * (formVatRate / 100) * 100) / 100
  }, [formAmount, formVatFlag, formVatRate])

  const calculatedTotalAmount = useMemo(() => {
    return formAmount + calculatedVatAmount
  }, [formAmount, calculatedVatAmount])

  // Submit Create Note
  const handleSaveNote = async () => {
    if (!formVendorCode.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุรหัสผู้ขาย/เจ้าหนี้" })
      return
    }
    if (!formProcessDate.trim()) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุวันที่ทำรายการ (DD/MM/YY)" })
      return
    }
    if (formAmount <= 0) {
      setFeedbackMsg({ type: "error", text: "กรุณาระบุยอดเงินปรับปรุงที่ถูกต้องมากกว่า 0" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        doc_code: formDocCode,
        note_type: formNoteType,
        action_type: formActionType,
        process_date: formProcessDate,
        vendor_code: formVendorCode.trim(),
        department_code: formDeptCode,
        ref_doc_no: formRefDocNo.trim(),
        ref_doc_date: formRefDocDate.trim(),
        amount: Number(formAmount),
        vat_flag: formVatFlag,
        vat_rate: Number(formVatRate) || 7.0,
        narrative: formNarrative.trim(),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const json = await res.json()
      if (res.ok && json.success) {
        setFeedbackMsg({ type: "success", text: `บันทึกเอกสาร #${json.doc_no} เรียบร้อยแล้ว` })
        setFormDocNo(json.doc_no)
        setIsEditMode(true)
        fetchNotes()
      } else {
        setFeedbackMsg({ type: "error", text: json.detail || "เกิดข้อผิดพลาดในการบันทึกเอกสาร" })
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์" })
    } finally {
      setSubmitting(false)
    }
  }

  // Cancel Note
  const handleCancelNote = async () => {
    if (!formDocNo) return
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes/${formDocNo}/cancel?company_code=${formCompany}`, {
        method: "POST"
      })
      const json = await res.json()
      if (res.ok && json.success) {
        setFeedbackMsg({ type: "success", text: `ยกเลิกเอกสาร #${formDocNo} สำเร็จแล้ว` })
        setIsCancelModalOpen(false)
        fetchNotes()
        setViewMode("list")
      } else {
        setFeedbackMsg({ type: "error", text: json.detail || "ไม่สามารถยกเลิกเอกสารได้" })
      }
    } catch (err: any) {
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ" })
    } finally {
      setSubmitting(false)
    }
  }

  // Export Excel
  const handleExportCsv = () => {
    const headers = [
      "สถานะ",
      "ประเภท",
      "เลขที่เอกสาร",
      "วันที่ทำรายการ",
      "รหัสผู้ขาย",
      "ชื่อผู้จำหน่าย / เจ้าหนี้",
      "แผนก",
      "เลขที่ใบกำกับ/ใบรับเดิม",
      "วันที่เอกสารเดิม",
      "ยอดเงินปรับปรุง",
      "ภาษี VAT",
      "ยอดสุทธิ",
      "คำอธิบาย / เหตุผล"
    ]

    const rows = notes.map(r => [
      r.status === "A" ? "ปกติ" : "ยกเลิก",
      r.note_type === "C" ? "ใบลดหนี้ (Credit Note)" : "ใบเพิ่มหนี้ (Debit Note)",
      r.doc_no,
      r.process_date_formatted,
      r.vendor_code,
      r.vendor_name,
      r.department_code,
      r.ref_doc_no,
      r.ref_doc_date_formatted || "-",
      r.amount,
      r.vat_amount,
      r.net_amount,
      r.narrative
    ])

    exportReportToExcel({
      reportCode: "APM150",
      reportTitle: "บันทึกปรับปรุงลดหนี้ / เพิ่มหนี้ (iszdta.BIKRT1)",
      params: {
        "ประเภท": filterNoteType,
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
        "สถานะ": filterStatus,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${notes.length} รายการ`,
        "ยอดเงินรวมทั้งสิ้น": `${formatCurrency(totalAmountSum)} บาท`,
      }
    })
  }

  return (
    <div className={`flex flex-col ${viewMode === "list" ? "h-full overflow-hidden" : "min-h-screen pb-24"} bg-slate-50 dark:bg-slate-950 font-sans`}>
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบลดหนี้/เพิ่มหนี้ (Bounded Viewport & Locked Footer per Rule 12)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ใบลดหนี้ / ใบเพิ่มหนี้จากการรับสินค้า (APM150 — Debit / Credit Notes)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM150
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount.toLocaleString()}</strong> รายการ · ยอดเงินปรับปรุงรวมทั้งสิ้น <strong className="font-mono text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5 shadow-xs text-xs h-7"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ เพิ่มรายการ (F1)</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={fetchNotes}
                disabled={loading}
                className="flex items-center gap-1 text-slate-600 dark:text-slate-300 text-xs h-7"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
                <span>รีเฟรช (F5)</span>
              </Button>
            </div>
          </div>

          {/* Filter Panel (shrink-0) */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* ประเภทเอกสาร */}
              <div className="flex items-center gap-2">
                <span className="w-20 font-medium text-muted-foreground text-right shrink-0">ประเภท</span>
                <select
                  value={filterNoteType}
                  onChange={(e) => { setFilterNoteType(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="C">ใบลดหนี้ (Credit Note)</option>
                  <option value="D">ใบเพิ่มหนี้ (Debit Note)</option>
                </select>
              </div>

              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={filterCompany}
                  onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                  <option value="88">88 — อีซูซุอันดามันเซลส์</option>
                  <option value="ALL">ทุกบริษัท (ALL)</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={filterBranch}
                  onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="ALL">ทุกสาขา (ALL)</option>
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-12 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={filterDepartment}
                  onChange={(e) => { setFilterDepartment(e.target.value); setPage(1) }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  <option value="01">01 — แผนกทั่วไป</option>
                  <option value="10">10 — แผนกขาย</option>
                  <option value="20">20 — แผนกบริการ</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงวันที่, สถานะ, และ ค้นหา */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">วันที่ทำรายการ</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateFrom}
                    onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                    placeholder="จาก วันที่"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-32">
                  <AS400DatePicker
                    value={filterDateTo}
                    onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                    placeholder="ถึง วันที่"
                  />
                </div>
                <div className="flex items-center gap-1.5 ml-2">
                  <span className="font-medium text-muted-foreground shrink-0">สถานะ</span>
                  <select
                    value={filterStatus}
                    onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
                    className="bg-background border border-border rounded px-2 py-1 text-xs text-foreground"
                  >
                    <option value="ALL">ทั้งหมด</option>
                    <option value="A">ปกติ (Active)</option>
                    <option value="I">ยกเลิก (Inactive)</option>
                  </select>
                </div>
              </div>

              <div className="md:col-span-6 flex items-center gap-2">
                <span className="w-28 font-medium text-muted-foreground text-right shrink-0">ค้นหาในตาราง</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={filterSearch}
                    onChange={(e) => { setFilterSearch(e.target.value); setPage(1) }}
                    placeholder="เลขที่เอกสาร, ผู้ขาย, ใบกำกับ, คำอธิบาย..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                </div>
                {(filterNoteType !== "ALL" || filterStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setFilterNoteType("ALL")
                      setFilterStatus("ALL")
                      setFilterDateFrom("")
                      setFilterDateTo("")
                      setFilterSearch("")
                      setPage(1)
                    }}
                    className="h-7 text-xs text-rose-600 hover:text-rose-700 px-2"
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Main Data Table (flex-1 overflow-auto) */}
          <div className="flex-1 overflow-auto border-b border-border bg-card shadow-inner">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur shadow-xs border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-14 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-bold">ประเภทเอกสาร</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">วันที่ทำรายการ</TableHead>
                  <TableHead className="w-20 text-center font-bold font-mono">รหัสผู้ขาย</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อผู้จำหน่าย / เจ้าหนี้</TableHead>
                  <TableHead className="w-28 font-bold font-mono">เลขที่ใบกำกับ/ใบรับ</TableHead>
                  <TableHead className="w-24 text-center font-bold font-mono">วันที่เอกสารเดิม</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono">ยอดเงินปรับปรุง</TableHead>
                  <TableHead className="w-24 text-right font-bold font-mono">ภาษี VAT</TableHead>
                  <TableHead className="w-28 text-right font-bold font-mono text-emerald-600 dark:text-emerald-400">ยอดเงินสุทธิ</TableHead>
                  <TableHead className="min-w-[160px] font-bold">คำอธิบาย / เหตุผล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-16 text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-500" />
                        <span>กำลังดึงข้อมูลใบลดหนี้ / ใบเพิ่มหนี้...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedNotes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-12 text-muted-foreground">
                      ไม่พบข้อมูลใบลดหนี้ / ใบเพิ่มหนี้ตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedNotes.map((item, idx) => {
                    const isSelected = selectedDocNo === item.doc_no && selectedNoteItem?.seq_no === item.seq_no
                    return (
                      <TableRow
                        key={`rt1-${item.doc_no}-${item.seq_no}`}
                        onClick={() => {
                          setSelectedDocNo(item.doc_no)
                          setSelectedNoteItem(item)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
                        className={`h-8 cursor-pointer transition-colors border-b border-border/50 ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        {/* Row Number */}
                        <TableCell className="text-center text-muted-foreground font-mono py-1">
                          {isSelected ? <span className="text-blue-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                        </TableCell>

                        {/* Status */}
                        <TableCell className="text-center py-1">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold px-1.5 py-0 ${
                              item.status === "A"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40"
                                : "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40"
                            }`}
                          >
                            {item.status === "A" ? "A" : "I"}
                          </Badge>
                        </TableCell>

                        {/* Note Type */}
                        <TableCell className="text-center py-1">
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-bold px-2 py-0.5 ${
                              item.note_type === "C"
                                ? "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40 dark:text-purple-300"
                                : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300"
                            }`}
                          >
                            {item.note_type === "C" ? "ใบลดหนี้ (CN)" : "ใบเพิ่มหนี้ (DN)"}
                          </Badge>
                        </TableCell>

                        {/* Doc No */}
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                          {item.doc_no}
                        </TableCell>

                        {/* Process Date */}
                        <TableCell className="text-center font-mono py-1">
                          {item.process_date_formatted || "-"}
                        </TableCell>

                        {/* Vendor Code */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.vendor_code}
                        </TableCell>

                        {/* Vendor Name */}
                        <TableCell className="py-1 text-foreground truncate max-w-[180px]">
                          {item.vendor_name}
                        </TableCell>

                        {/* Ref Doc No */}
                        <TableCell className="font-mono text-foreground py-1 truncate max-w-[120px]">
                          {item.ref_doc_no || "-"}
                        </TableCell>

                        {/* Ref Doc Date */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {item.ref_doc_date_formatted || "-"}
                        </TableCell>

                        {/* Amount */}
                        <TableCell className="text-right font-mono py-1">
                          {formatCurrency(item.amount)}
                        </TableCell>

                        {/* VAT Amount */}
                        <TableCell className="text-right font-mono py-1 text-muted-foreground">
                          {formatCurrency(item.vat_amount)}
                        </TableCell>

                        {/* Net Amount */}
                        <TableCell className="text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 py-1">
                          {formatCurrency(item.net_amount)}
                        </TableCell>

                        {/* Narrative */}
                        <TableCell className="py-1 text-muted-foreground truncate max-w-[160px]">
                          {item.narrative || "-"}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (shrink-0 per Rule 12) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{notes.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {pageSize} แถว)
                  {totalAmountSum > 0 && (
                    <span className="ml-2 text-muted-foreground font-mono">
                      · ยอดเงินปรับปรุงรวมทั้งสิ้น <strong className="text-foreground">{formatCurrency(totalAmountSum)}</strong> บาท
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Function Keys Row */}
            <div className="flex items-center gap-2 px-3 py-2">
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs"
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> + เพิ่มรายการ (F1)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!selectedNoteItem}
                onClick={() => selectedNoteItem && handleOpenDetail(selectedNoteItem)}
                className="h-7 text-[11px] px-2.5"
              >
                <Eye className="mr-1 h-3 w-3 text-slate-500" /> แก้ไข/ดูรายละเอียด (F5)
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!selectedNoteItem}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-7 text-[11px] px-2.5 text-indigo-700 dark:text-indigo-400 border-indigo-200 hover:bg-indigo-50"
              >
                <Printer className="mr-1 h-3 w-3 text-indigo-500" /> พิมพ์เอกสาร (PDF)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="h-7 text-[11px] px-2.5 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50"
              >
                <Download className="mr-1 h-3 w-3" /> ส่งออก Excel (.csv)
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={fetchNotes}
                className="h-7 text-[11px] px-2.5"
              >
                <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} /> รีเฟรช (F5)
              </Button>

              <span className="text-[11px] text-muted-foreground ml-2 hidden lg:inline">
                (ดับเบิลคลิกแถวในตารางเพื่อดูรายละเอียด)
              </span>

              <div className="flex-1" />

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => router.push("/purchasing")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึก / ดูรายละเอียดใบลดหนี้-เพิ่มหนี้ (Detail & Entry View)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "detail" && (
        <div className="flex-1 p-4 max-w-[1400px] w-full mx-auto space-y-4">
          
          {/* Top Bar with Return Action */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                ย้อนกลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                  {isEditMode ? `ใบลดหนี้ / ใบเพิ่มหนี้ #${formDocNo}` : "บันทึกใบลดหนี้ / ใบเพิ่มหนี้ใหม่ (APM150)"}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono text-rose-600 bg-rose-500/10 border-rose-500/30">
                  APM150
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && selectedNoteItem?.status === "A" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="h-8 text-xs text-rose-600 border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1.5"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  ยกเลิกเอกสารนี้ (F4)
                </Button>
              )}
              {isEditMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์เอกสาร (PDF)
                </Button>
              )}
            </div>
          </div>

          {feedbackMsg && (
            <div className={`p-3 rounded-md text-xs flex items-center gap-2 ${
              feedbackMsg.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
                : "bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300"
            }`}>
              {feedbackMsg.type === "success" ? <Check className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />}
              <span>{feedbackMsg.text}</span>
            </div>
          )}

          {/* Form Header Box */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-4 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
              <FileText className="h-4 w-4 text-rose-600" />
              ข้อมูลส่วนหัวใบลดหนี้ / ใบเพิ่มหนี้
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Company */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">บริษัท:</label>
                <Input
                  disabled
                  value="99 — บ.ระยองอีซูซุเซลส์ จก."
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60 font-semibold"
                />
              </div>

              {/* Branch */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">สาขา:</label>
                <Input
                  disabled
                  value="00 — สำนักงานใหญ่"
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60 font-semibold"
                />
              </div>

              {/* Note Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ประเภทเอกสาร:</label>
                <select
                  disabled={isEditMode}
                  value={formNoteType}
                  onChange={(e) => setFormNoteType(e.target.value as "C" | "D")}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 disabled:bg-slate-100 dark:disabled:bg-slate-800 font-medium"
                >
                  <option value="C">ใบลดหนี้ (Credit Note - 620)</option>
                  <option value="D">ใบเพิ่มหนี้ (Debit Note - 621)</option>
                </select>
              </div>

              {/* Department */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">แผนก:</label>
                <select
                  disabled={isEditMode}
                  value={formDeptCode}
                  onChange={(e) => setFormDeptCode(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="01">01 — แผนกทั่วไป</option>
                  <option value="10">10 — แผนกขาย</option>
                  <option value="20">20 — แผนกบริการ</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Process Date with AS400DatePicker */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่ทำรายการ:</label>
                <AS400DatePicker
                  disabled={isEditMode}
                  value={formProcessDate}
                  onChange={setFormProcessDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Doc No (Receipt / Note No) */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่เอกสาร:</label>
                <Input
                  disabled
                  value={formDocNo ? String(formDocNo) : "(ระบบออกให้อัตโนมัติ)"}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              {/* Vendor Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสผู้ขาย/เจ้าหนี้:</label>
                <Input
                  disabled={isEditMode}
                  maxLength={5}
                  value={formVendorCode}
                  onChange={(e) => setFormVendorCode(e.target.value)}
                  onBlur={handleVendorCodeBlur}
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Vendor Name */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ชื่อผู้จำหน่าย/เจ้าหนี้:</label>
                <Input
                  disabled
                  value={formVendorName}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Reference Document No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">อ้างอิงเลขที่ใบกำกับ/ใบรับเดิม:</label>
                <Input
                  disabled={isEditMode}
                  maxLength={15}
                  value={formRefDocNo}
                  onChange={(e) => setFormRefDocNo(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Reference Document Date */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่เอกสารเดิม:</label>
                <AS400DatePicker
                  disabled={isEditMode}
                  value={formRefDocDate}
                  onChange={setFormRefDocDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Action Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ลักษณะการปรับปรุง:</label>
                <select
                  disabled={isEditMode}
                  value={formActionType}
                  onChange={(e) => setFormActionType(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="1">1 — ปรับปรุงราคา/ต้นทุนสินค้า</option>
                  <option value="3">3 — ส่งคืนสินค้า / ลดจำนวน</option>
                  <option value="4">4 — ยกเลิกรายการใบรับเดิม</option>
                </select>
              </div>

              {/* Payment Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ประเภทการชำระ:</label>
                <select
                  disabled={isEditMode}
                  value={formPaymentType}
                  onChange={(e) => setFormPaymentType(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="C">C — เงินเชื่อ (Credit Payment)</option>
                  <option value="S">S — เงินสด (Cash Payment)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* VAT Flag */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ภาษีมูลค่าเพิ่ม:</label>
                <select
                  disabled={isEditMode}
                  value={formVatFlag}
                  onChange={(e) => setFormVatFlag(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="Y">Y — มีภาษีมูลค่าเพิ่ม</option>
                  <option value="N">N — ไม่มีภาษี (Non-VAT)</option>
                </select>
              </div>

              {/* VAT Rate */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">อัตราภาษี (%):</label>
                <Input
                  type="number"
                  disabled={isEditMode || formVatFlag !== "Y"}
                  value={formVatRate}
                  onChange={(e) => setFormVatRate(Number(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 text-xs font-mono text-right"
                />
              </div>

              {/* Adjustment Amount */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ยอดเงินปรับปรุง (ก่อนภาษี):</label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={isEditMode}
                  value={formAmount}
                  onChange={(e) => setFormAmount(Number(e.target.value) || 0)}
                  onFocus={(e) => e.target.select()}
                  className="h-8 text-xs font-mono text-right font-bold text-blue-700 dark:text-blue-400"
                />
              </div>

              {/* Narrative */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">คำอธิบาย / สาเหตุการปรับปรุง:</label>
                <Input
                  disabled={isEditMode}
                  maxLength={40}
                  value={formNarrative}
                  onChange={(e) => setFormNarrative(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Financial Summary Card */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-xs text-xs">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="text-slate-600 dark:text-slate-400">
                จำนวนเงินตัวอักษร: <strong className="text-slate-900 dark:text-slate-100">{calculatedTotalAmount > 0 ? thaiBahtText(calculatedTotalAmount) : "ศูนย์บาทถ้วน"}</strong>
              </div>

              <div className="flex items-center gap-6 text-xs">
                <div className="text-right">
                  <div className="text-slate-500">ยอดเงินปรับปรุง:</div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formatCurrency(formAmount)} บาท</div>
                </div>

                <div className="text-right">
                  <div className="text-slate-500">ภาษีมูลค่าเพิ่ม ({formVatRate}%):</div>
                  <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">{formatCurrency(calculatedVatAmount)} บาท</div>
                </div>

                <div className="text-right border-l pl-6 border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500 font-medium">ยอดสุทธิทั้งสิ้น:</div>
                  <div className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(calculatedTotalAmount)} บาท
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 text-xs gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              ย้อนกลับ (F12)
            </Button>

            <div className="flex items-center gap-2">
              {!isEditMode && (
                <Button
                  size="sm"
                  onClick={handleSaveNote}
                  disabled={submitting}
                  className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
                </Button>
              )}
              {isEditMode && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์เอกสาร (PDF)
                </Button>
              )}
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          MODAL 1: พิมพ์ใบลดหนี้ / ใบเพิ่มหนี้ (Print Preview Modal per Rule 9: showClose={false})
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent showClose={false} className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-900 dark:text-slate-100">
          <DialogHeader className="border-b pb-3 mb-4 flex flex-row items-center justify-between">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <Printer className="w-4 h-4 text-indigo-600" />
              <span>พิมพ์{formNoteType === "C" ? "ใบลดหนี้ (CREDIT NOTE)" : "ใบเพิ่มหนี้ (DEBIT NOTE)"} — APM150</span>
            </DialogTitle>
          </DialogHeader>

          {/* Printable Voucher Paper */}
          <div className="border border-slate-300 dark:border-slate-700 p-6 rounded bg-slate-50/50 dark:bg-slate-950/50 space-y-4">
            {/* Company & Voucher Header */}
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                <p className="text-slate-500 text-[11px]">99 หมู่ 1 ถ.สุขุมวิท ต.เนินพระ อ.เมืองระยอง จ.ระยอง 21000</p>
                <p className="text-slate-500 text-[11px]">เลขประจำตัวผู้เสียภาษี: 0105536000123</p>
              </div>
              <div className="text-right">
                <span className="inline-block px-3 py-1 bg-slate-800 text-white font-bold rounded text-xs tracking-wider">
                  {formNoteType === "C" ? "ใบลดหนี้ (CREDIT NOTE)" : "ใบเพิ่มหนี้ (DEBIT NOTE)"}
                </span>
                <p className="text-slate-500 text-[11px] mt-1 font-mono">รหัสเอกสาร: {formDocCode}</p>
              </div>
            </div>

            {/* Document Info Grid */}
            <div className="grid grid-cols-2 gap-4 bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 text-[11px]">
              <div>
                <p><span className="text-slate-500">เลขที่เอกสาร:</span> <strong className="font-mono text-blue-600">{formDocNo || "-"}</strong></p>
                <p><span className="text-slate-500">วันที่ทำรายการ:</span> <strong className="font-mono">{formProcessDate}</strong></p>
                <p><span className="text-slate-500">ผู้จำหน่าย:</span> <strong>{formVendorCode} — {formVendorName}</strong></p>
              </div>
              <div>
                <p><span className="text-slate-500">อ้างอิงใบกำกับ/ใบรับ:</span> <strong className="font-mono">{formRefDocNo || "-"}</strong></p>
                <p><span className="text-slate-500">วันที่เอกสารเดิม:</span> <strong className="font-mono">{formRefDocDate || "-"}</strong></p>
                <p><span className="text-slate-500">แผนก:</span> <strong className="font-mono">{formDeptCode}</strong></p>
              </div>
            </div>

            {/* Adjustment Details */}
            <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-100 dark:bg-slate-800 font-bold border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-2 w-10 text-center">#</th>
                    <th className="p-2">รายการปรับปรุง / สาเหตุ</th>
                    <th className="p-2 text-right">ยอดเงินปรับปรุง</th>
                    <th className="p-2 text-right">ภาษี VAT ({formVatRate}%)</th>
                    <th className="p-2 text-right">ยอดสุทธิ (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100 dark:border-slate-800">
                    <td className="p-2 text-center font-mono">1</td>
                    <td className="p-2">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {formActionType === "1" ? "ปรับปรุงราคา/ต้นทุนสินค้า" : formActionType === "3" ? "ส่งคืนสินค้า / ลดจำนวน" : "ยกเลิกรายการเดิม"}
                      </div>
                      <div className="text-slate-500 text-[10px]">{formNarrative || "ไม่มีหมายเหตุเพิ่มเติม"}</div>
                    </td>
                    <td className="p-2 text-right font-mono">{formatCurrency(formAmount)}</td>
                    <td className="p-2 text-right font-mono">{formatCurrency(calculatedVatAmount)}</td>
                    <td className="p-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100">{formatCurrency(calculatedTotalAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Total Summary */}
            <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-3 rounded border border-slate-200 dark:border-slate-800 text-[11px]">
              <div>
                <span className="text-slate-500">จำนวนเงินตัวอักษร:</span>
                <span className="ml-2 font-bold text-slate-800 dark:text-slate-200">({calculatedTotalAmount > 0 ? thaiBahtText(calculatedTotalAmount) : "ศูนย์บาทถ้วน"})</span>
              </div>
              <div className="text-right">
                <span className="text-slate-500">ยอดรวมทั้งสิ้น:</span>
                <span className="ml-2 font-mono font-bold text-sm text-slate-900 dark:text-slate-100">{formatCurrency(calculatedTotalAmount)} บาท</span>
              </div>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] text-slate-600 dark:text-slate-400">
              <div>
                <div className="border-b border-dotted border-slate-400 pb-8"></div>
                <p className="mt-2">ลงชื่อ ............................................................</p>
                <p className="text-[10px] text-slate-500">ผู้จัดทำ / ผู้มีอำนาจลงนาม</p>
              </div>
              <div>
                <div className="border-b border-dotted border-slate-400 pb-8"></div>
                <p className="mt-2">ลงชื่อ ............................................................</p>
                <p className="text-[10px] text-slate-500">ผู้รับเอกสาร / ผู้จำหน่าย</p>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-4 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">กด Ctrl+P เพื่อพิมพ์ออกเครื่องพิมพ์</span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsPrintModalOpen(false)}
                className="h-8 text-xs"
              >
                ปิดหน้าต่าง
              </Button>
              <Button
                size="sm"
                onClick={() => window.print()}
                className="h-8 text-xs gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Printer className="w-3.5 h-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL 2: ยืนยันยกเลิกเอกสาร (Cancel Confirmation Modal per Rule 9)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent showClose={false} className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-xs text-slate-900 dark:text-slate-100">
          <DialogHeader className="border-b pb-3 mb-4">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-rose-600">
              <AlertTriangle className="w-4 h-4" />
              <span>ยืนยันยกเลิกใบลดหนี้ / ใบเพิ่มหนี้</span>
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <p className="text-slate-600 dark:text-slate-300">
              คุณต้องการยกเลิกเอกสาร <strong className="font-mono text-slate-900 dark:text-slate-100">#{formDocNo}</strong> ({formNoteType === "C" ? "ใบลดหนี้" : "ใบเพิ่มหนี้"}) ใช่หรือไม่?
            </p>
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded text-[11px] text-amber-800 dark:text-amber-300">
              เมื่อยกเลิกแล้ว สถานะเอกสารจะเปลี่ยนเป็น <strong>I (Inactive)</strong> ตามระเบียบบัญชี AS/400 และไม่สามารถแก้ไขได้อีก
            </div>
          </div>

          <DialogFooter className="mt-4 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => setIsCancelModalOpen(false)}
              className="h-8 text-xs"
            >
              ไม่ยกเลิก
            </Button>
            <Button
              size="sm"
              disabled={submitting}
              onClick={handleCancelNote}
              className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร (F4)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
