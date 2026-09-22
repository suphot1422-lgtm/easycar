"use client"

import React, { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft,
  ChevronLeft, ChevronRight, Check, XCircle,
  Printer, AlertTriangle, Eye, Plus, Download,
  FileSpreadsheet, FileText, Trash2, ArrowUpDown
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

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
  note_type: string  // 'C' or 'D'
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
  const [totalAmountSum, setTotalAmountSum] = useState<number>(0)
  const [selectedDocNo, setSelectedDocNo] = useState<number | null>(null)
  const [selectedNoteItem, setSelectedNoteItem] = useState<DebitCreditNoteItem | null>(null)

  // Filters (AS/400 Standard)
  const [filterNoteType, setFilterNoteType] = useState<string>("ALL") // ALL, C, D
  const [filterDocCode, setFilterDocCode] = useState<string>("ALL")   // ALL, 171, 176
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

  // Form State (Screen 2: Create / Edit Debit/Credit Note — SCRN02)
  const [isEditMode, setIsEditMode] = useState(false)
  const [formDocCode, setFormDocCode] = useState("171")
  const [formNoteType, setFormNoteType] = useState("C") // C = Credit Note, D = Debit Note
  const [formActionType, setFormActionType] = useState("1") // 1=Adj.Cost, 3=Goods Ret, 4=Cancel RV
  const [formDocNo, setFormDocNo] = useState<number | null>(null)
  const [formProcessDate, setFormProcessDate] = useState("")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formDeptCode, setFormDeptCode] = useState("01")
  const [formRefDocNo, setFormRefDocNo] = useState("")
  const [formRefDocDate, setFormRefDocDate] = useState("")
  const [formAmount, setFormAmount] = useState<number>(0)
  const [formVatFlag, setFormVatFlag] = useState("Y")
  const [formVatRate, setFormVatRate] = useState(7.0)
  const [formNarrative, setFormNarrative] = useState("")

  // Modals
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // ─── DATA FETCHING (BIKRT1 + BIKVM1) ───────────────────────────────
  const fetchNotes = async () => {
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
      params.append("limit", "500")

      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดข้อมูลจาก AS/400 iszdta.BIKRT1 ได้")
      const json = await res.json()
      if (json.success) {
        setNotes(json.notes || [])
        setTotalAmountSum(json.total_amount_sum || 0)
      }
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchNotes()
  }, [filterNoteType, filterDocCode, filterCompany, filterBranch, filterDepartment, filterStatus, filterDateFrom, filterDateTo])

  // Reset page to 1 when filters or search change
  useEffect(() => {
    setPage(1)
  }, [filterSearch, filterNoteType, filterDocCode, filterStatus])

  // Filtered Notes & Client-side Pagination (Rule 12)
  const filteredNotes = useMemo(() => {
    return notes.filter(n => {
      if (!filterSearch) return true
      const q = filterSearch.toLowerCase().trim()
      return (
        String(n.doc_no).includes(q) ||
        (n.vendor_code && n.vendor_code.toLowerCase().includes(q)) ||
        (n.vendor_name && n.vendor_name.toLowerCase().includes(q)) ||
        (n.ref_doc_no && n.ref_doc_no.toLowerCase().includes(q)) ||
        (n.narrative && n.narrative.toLowerCase().includes(q))
      )
    })
  }, [notes, filterSearch])

  const totalPages = Math.ceil(filteredNotes.length / pageSize) || 1
  const paginatedNotes = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredNotes.slice(start, start + pageSize)
  }, [filteredNotes, page, pageSize])

  // ─── KEYBOARD SHORTCUTS ─────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        } else {
          router.push("/purchasing")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") {
          fetchNotes()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "detail") {
          setViewMode("list")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedDocNo])

  // ─── HANDLERS ───────────────────────────────────────────────────────
  const handleOpenCreate = () => {
    setIsEditMode(false)
    setFormDocCode("171")
    setFormNoteType("C")
    setFormActionType("1")
    setFormDocNo(null)
    const today = new Date()
    const yy = String(today.getFullYear()).slice(-2)
    const mm = String(today.getMonth() + 1).padStart(2, "0")
    const dd = String(today.getDate()).padStart(2, "0")
    setFormProcessDate(`${dd}/${mm}/${yy}`)
    setFormVendorCode("")
    setFormVendorName("")
    setFormDeptCode("01")
    setFormRefDocNo("")
    setFormRefDocDate(`${dd}/${mm}/${yy}`)
    setFormAmount(0)
    setFormVatFlag("Y")
    setFormVatRate(7.0)
    setFormNarrative("")
    setViewMode("detail")
  }

  const handleOpenDetail = (item: DebitCreditNoteItem) => {
    setSelectedDocNo(item.doc_no)
    setSelectedNoteItem(item)
    setIsEditMode(true)
    setFormDocCode(item.doc_code)
    setFormNoteType(item.note_type)
    setFormDocNo(item.doc_no)
    setFormProcessDate(item.process_date_formatted)
    setFormVendorCode(item.vendor_code)
    setFormVendorName(item.vendor_name)
    setFormDeptCode(item.department_code || "01")
    setFormRefDocNo(item.ref_doc_no !== "-" ? item.ref_doc_no : "")
    setFormRefDocDate(item.ref_doc_date_formatted || "")
    setFormAmount(item.amount)
    setFormVatFlag(item.vat_amount > 0 ? "Y" : "N")
    setFormVatRate(item.vat_rate || 7.0)
    setFormNarrative(item.narrative !== "-" ? item.narrative : "")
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

  // Calculated VAT and Net Total
  const calculatedVatAmount = useMemo(() => {
    if (formVatFlag !== "Y") return 0
    return Math.round(formAmount * (formVatRate / 100) * 100) / 100
  }, [formAmount, formVatFlag, formVatRate])

  const calculatedNetAmount = useMemo(() => {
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
      setFeedbackMsg({ type: "error", text: "กรุณาระบุยอดเงินปรับปรุงที่ถูกต้อง (มากกว่า 0)" })
      return
    }

    setSubmitting(true)
    setFeedbackMsg(null)

    try {
      const payload = {
        company_code: filterCompany === "ALL" ? "99" : filterCompany,
        branch_code: filterBranch === "ALL" ? "00" : filterBranch,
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
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "เกิดข้อผิดพลาดในการบันทึกเอกสาร")
      }

      setFeedbackMsg({
        type: "success",
        text: json.message || "บันทึกเอกสารเรียบร้อยแล้ว"
      })
      await fetchNotes()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message || "เกิดข้อผิดพลาดในการบันทึก" })
    } finally {
      setSubmitting(false)
    }
  }

  // Cancel Note (AS/400 F4 Cancel)
  const handleCancelNote = async () => {
    if (!selectedDocNo) return
    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/apm150/notes/${selectedDocNo}/cancel`, {
        method: "POST",
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.detail || "ไม่สามารถยกเลิกเอกสารได้")
      }
      setIsCancelModalOpen(false)
      setFeedbackMsg({ type: "success", text: json.message })
      await fetchNotes()
      setViewMode("list")
    } catch (err: any) {
      console.error(err)
      setFeedbackMsg({ type: "error", text: err.message })
    } finally {
      setSubmitting(false)
    }
  }

  // Export Excel CSV Report (Standard APM150)
  const handleExportCsv = () => {
    const headers = [
      "สถานะ",
      "ประเภท (ATPRT1)",
      "เลขที่เอกสาร (DNORT1)",
      "ลำดับ (SEQRT1)",
      "วันที่ทำรายการ (IDTRT1)",
      "รหัสเจ้าหนี้ (VNORT1)",
      "ชื่อผู้จำหน่าย/เจ้าหนี้",
      "อ้างถึงเอกสาร (RDNRT1)",
      "คำอธิบายรายการ (NARRT1)",
      "ยอดเงินปรับปรุง (AMTRT1)",
      "ภาษี 7%",
      "ยอดเงินสุทธิ"
    ]

    const rows = notes.map(n => [
      n.status === "A" ? "Active" : "Inactive",
      n.note_type === "C" ? "Credit Note (C)" : "Debit Note (D)",
      n.doc_no,
      n.seq_no,
      n.process_date_formatted,
      n.vendor_code,
      n.vendor_name,
      n.ref_doc_no,
      n.narrative,
      n.amount,
      n.vat_amount,
      n.net_amount
    ])

    exportReportToExcel({
      reportCode: "APM150",
      reportTitle: "บันทึก/แก้ไข ใบเดบิตโน้ต/ใบเครดิตโน้ต (iszdta.BIKRT1)",
      params: {
        "ประเภทโน้ต": filterNoteType,
        "รหัสเอกสาร": filterDocCode,
        "บริษัท": filterCompany,
        "สาขา": filterBranch,
        "สถานะ": filterStatus,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการทั้งหมด": `${notes.length} รายการ`,
        "ยอดเงินปรับปรุงรวมทั้งสิ้น": `${formatCurrency(totalAmountSum)} บาท`,
      }
    })
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: ผังรายการใบเดบิตโน้ต/ใบเครดิตโน้ต (Subfile APM150S)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">
          
          {/* Breadcrumb & Header Title */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-slate-500 text-sm">ระบบจัดซื้อและรับสินค้า</span>
              <span className="text-slate-400">/</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 text-base flex items-center gap-1.5">
                <ArrowUpDown className="h-4 w-4 text-purple-600" />
                APM150
              </span>
              <span className="text-slate-700 dark:text-slate-300 font-medium text-sm">
                บันทึก/แก้ไข ใบเดบิตโน้ต/ใบเครดิตโน้ต
              </span>
              <Badge variant="outline" className="text-xs bg-slate-100 dark:bg-slate-800 font-mono">
                iszdta.BIKRT1
              </Badge>
              <Badge className="bg-blue-600 text-white text-xs">
                DSPF
              </Badge>
            </div>

            {/* Quick Search */}
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="ค้นหาเลขที่, ผู้ขาย, ใบกำกับ, คำอธิบาย..."
                value={filterSearch}
                onChange={(e) => {
                  setFilterSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-9 bg-white dark:bg-slate-900 text-sm h-9"
              />
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-3 text-xs">
            {/* Note Type Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">ประเภทโน้ต:</span>
              <select
                value={filterNoteType}
                onChange={(e) => { setFilterNoteType(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด (All Types)</option>
                <option value="C">C — ใบเครดิตโน้ต (Credit Note)</option>
                <option value="D">D — ใบเดบิตโน้ต (Debit Note)</option>
              </select>
            </div>

            {/* Document Code Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">รหัสเอกสาร:</span>
              <select
                value={filterDocCode}
                onChange={(e) => { setFilterDocCode(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="171">171 — เอกสารจ่ายใบส่งสินค้า</option>
                <option value="176">176 — ปรับปรุงลด/เพิ่มหนี้</option>
              </select>
            </div>

            {/* Company Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <select
                value={filterCompany}
                onChange={(e) => { setFilterCompany(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="99">99 — สำนักงานใหญ่</option>
                <option value="ALL">ทั้งหมด</option>
              </select>
            </div>

            {/* Branch Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <select
                value={filterBranch}
                onChange={(e) => { setFilterBranch(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขา 1</option>
                <option value="ALL">ทั้งหมด</option>
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สถานะ:</span>
              <select
                value={filterStatus}
                onChange={(e) => { setFilterStatus(e.target.value); setPage(1) }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="A">A — ปกติ (Active)</option>
                <option value="I">I — ยกเลิก (Inactive)</option>
              </select>
            </div>

            {/* Date Range with AS400DatePicker */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">วันที่ทำรายการ:</span>
              <div className="w-32">
                <AS400DatePicker
                  value={filterDateFrom}
                  onChange={(v) => { setFilterDateFrom(v); setPage(1) }}
                  placeholder="จาก วันที่"
                />
              </div>
              <span className="text-slate-400">-</span>
              <div className="w-32">
                <AS400DatePicker
                  value={filterDateTo}
                  onChange={(v) => { setFilterDateTo(v); setPage(1) }}
                  placeholder="ถึง วันที่"
                />
              </div>
            </div>

            {/* Reset Filter Button */}
            {(filterNoteType !== "ALL" || filterDocCode !== "ALL" || filterStatus !== "ALL" || filterDateFrom || filterDateTo || filterSearch) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterNoteType("ALL")
                  setFilterDocCode("ALL")
                  setFilterStatus("ALL")
                  setFilterDateFrom("")
                  setFilterDateTo("")
                  setFilterSearch("")
                  setPage(1)
                }}
                className="h-8 text-xs text-rose-600 hover:text-rose-700"
              >
                ล้างตัวกรอง
              </Button>
            )}
          </div>

          {/* Table Header Info */}
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 px-1">
            <div className="flex items-center gap-2 font-medium">
              <span className="text-purple-600">■</span>
              <span>ตาราง AS/400: <strong className="text-slate-800 dark:text-slate-200">iszdta.BIKRT1</strong></span>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px] py-0">
                Active & Schema-Ready ({notes.length} รายการ)
              </Badge>
            </div>
            <div>
              ยอดเงินปรับปรุงรวมทั้งสิ้น: <strong className="text-slate-900 dark:text-white font-bold text-sm">{formatCurrency(totalAmountSum)}</strong> บาท
            </div>
          </div>

          {/* Main Data Table (Rule 12 Standard: Viewport Bounding & Inner Scrollbar) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
            <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
              <Table className="text-xs w-full border-collapse">
                <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 shadow-sm border-b border-slate-200 dark:border-slate-700">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-12 text-center font-bold">#</TableHead>
                    <TableHead className="w-16 text-center font-bold">สถานะ</TableHead>
                    <TableHead className="w-24 text-center font-bold">ประเภท</TableHead>
                    <TableHead className="w-28 font-bold">เลขที่เอกสาร<div className="text-[10px] text-slate-400 font-normal">DNORT1</div></TableHead>
                    <TableHead className="w-14 text-center font-bold">ลำดับ<div className="text-[10px] text-slate-400 font-normal">SEQRT1</div></TableHead>
                    <TableHead className="w-24 text-center font-bold">วันที่ทำรายการ<div className="text-[10px] text-slate-400 font-normal">IDTRT1</div></TableHead>
                    <TableHead className="w-24 font-bold">รหัสเจ้าหนี้<div className="text-[10px] text-slate-400 font-normal">VNORT1</div></TableHead>
                    <TableHead className="min-w-[180px] font-bold">ชื่อผู้จำหน่าย/เจ้าหนี้</TableHead>
                    <TableHead className="w-36 font-bold">อ้างถึงเอกสาร<div className="text-[10px] text-slate-400 font-normal">RDNRT1</div></TableHead>
                    <TableHead className="min-w-[200px] font-bold">คำอธิบายรายการ / สาเหตุการปรับปรุง<div className="text-[10px] text-slate-400 font-normal">NARRT1</div></TableHead>
                    <TableHead className="w-28 text-right font-bold">ยอดเงินปรับปรุง (บาท)<div className="text-[10px] text-slate-400 font-normal">AMTRT1</div></TableHead>
                    <TableHead className="w-24 text-right font-bold">ภาษี 7%<div className="text-[10px] text-slate-400 font-normal">VPCRT1</div></TableHead>
                    <TableHead className="w-28 text-right font-bold text-slate-900 dark:text-white">ยอดสุทธิ (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-16 text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="h-6 w-6 animate-spin text-purple-600" />
                          <span>กำลังดึงข้อมูลใบเดบิต/เครดิตโน้ตจาก AS/400 (iszdta.BIKRT1)...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedNotes.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={13} className="text-center py-12 text-slate-400">
                        ไม่พบข้อมูลใบเดบิต/เครดิตโน้ตตามเงื่อนไขที่ระบุ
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
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-purple-50 dark:bg-purple-950/40 border-l-4 border-l-purple-600"
                              : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          {/* Row Number */}
                          <TableCell className="text-center text-slate-400 font-mono py-2">
                            {isSelected ? <span className="text-purple-600 font-bold">▶</span> : (page - 1) * pageSize + idx + 1}
                          </TableCell>

                          {/* Status */}
                          <TableCell className="text-center py-2">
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
                          <TableCell className="text-center py-2">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold px-1.5 py-0 ${
                                item.note_type === "C"
                                  ? "bg-purple-50 text-purple-700 border-purple-300 dark:bg-purple-950/40"
                                  : "bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40"
                              }`}
                            >
                              {item.note_type === "C" ? "เครดิตโน้ต (C)" : "เดบิตโน้ต (D)"}
                            </Badge>
                          </TableCell>

                          {/* Document Number */}
                          <TableCell className="font-mono font-bold text-purple-600 dark:text-purple-400 py-2">
                            {item.doc_no}
                          </TableCell>

                          {/* Seq No */}
                          <TableCell className="text-center font-mono py-2 text-slate-500">
                            {item.seq_no}
                          </TableCell>

                          {/* Process Date */}
                          <TableCell className="text-center font-mono py-2">
                            {item.process_date_formatted || "-"}
                          </TableCell>

                          {/* Vendor Code */}
                          <TableCell className="font-mono text-slate-600 dark:text-slate-400 py-2">
                            {item.vendor_code}
                          </TableCell>

                          {/* Vendor Name */}
                          <TableCell className="py-2 text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                            {item.vendor_name}
                          </TableCell>

                          {/* Ref Doc No */}
                          <TableCell className="font-mono text-slate-700 dark:text-slate-300 py-2 truncate max-w-[140px]">
                            {item.ref_doc_no}
                          </TableCell>

                          {/* Narrative / Description */}
                          <TableCell className="py-2 text-slate-600 dark:text-slate-300 truncate max-w-[220px]">
                            {item.narrative}
                          </TableCell>

                          {/* Amount */}
                          <TableCell className="text-right font-mono font-bold py-2">
                            {formatCurrency(item.amount)}
                          </TableCell>

                          {/* VAT Amount */}
                          <TableCell className="text-right font-mono py-2 text-slate-500">
                            {formatCurrency(item.vat_amount)}
                          </TableCell>

                          {/* Net Amount */}
                          <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-white py-2">
                            {formatCurrency(item.net_amount)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls (Rule 12 Standard: 10 rows per page, completely visible above sticky footer) */}
            <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
              <div>
                แสดง {filteredNotes.length > 0 ? (page - 1) * pageSize + 1 : 0} ถึง {Math.min(page * pageSize, filteredNotes.length)} จากทั้งหมด {filteredNotes.length} รายการ (หน้าละ {pageSize} แถว)
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ก่อนหน้า
                </Button>
                <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                >
                  ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึก/แก้ไข ใบเดบิตโน้ต/เครดิตโน้ต (SCRN02)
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
                  {isEditMode ? `เอกสารเลขที่ #${formDocNo}` : "บันทึกใบเดบิตโน้ต/ใบเครดิตโน้ตใหม่ (Process Debit/Credit Note)"}
                </span>
                <Badge variant="outline" className="text-[11px] font-mono">
                  DSPF: APM150S / DB: BIKRT1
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

          {/* Form Box (SCRN02 Blueprint) */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-5 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-purple-600" />
              ข้อมูลเอกสารเดบิตโน้ต/เครดิตโน้ต (Debit/Credit Note Header — SCRN02)
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Note Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ประเภทเอกสาร:</label>
                <select
                  disabled={isEditMode}
                  value={formNoteType}
                  onChange={(e) => setFormNoteType(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 disabled:bg-slate-100 dark:disabled:bg-slate-800 font-semibold"
                >
                  <option value="C">25 — ใบเครดิตโน้ต (Credit Note : ลดหนี้)</option>
                  <option value="D">23 — ใบเดบิตโน้ต (Debit Note : เพิ่มหนี้)</option>
                </select>
              </div>

              {/* Action Type */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">ลักษณะการปรับปรุง (Action):</label>
                <select
                  disabled={isEditMode}
                  value={formActionType}
                  onChange={(e) => setFormActionType(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 disabled:bg-slate-100 dark:disabled:bg-slate-800"
                >
                  <option value="1">1 — ปรับปรุงราคา (Adj.Cost)</option>
                  <option value="3">3 — ส่งคืนสินค้า (Goods Return)</option>
                  <option value="4">4 — ยกเลิกใบรับสินค้า (Cancel RV)</option>
                </select>
              </div>

              {/* Process Date with AS400DatePicker */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่ทำรายการ (DD/MM/YY):</label>
                <AS400DatePicker
                  disabled={isEditMode}
                  value={formProcessDate}
                  onChange={setFormProcessDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Document Number */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">เลขที่เอกสาร (DNORT1):</label>
                <Input
                  disabled
                  value={formDocNo ? String(formDocNo) : "(ระบบออกให้อัตโนมัติ)"}
                  className="h-8 text-xs font-mono font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {/* Vendor Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสเจ้าหนี้ (5 หลัก):</label>
                <Input
                  disabled={isEditMode}
                  maxLength={5}
                  value={formVendorCode}
                  onChange={(e) => setFormVendorCode(e.target.value)}
                  onBlur={handleVendorCodeBlur}
                  placeholder="เช่น 71196"
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Vendor Name */}
              <div className="md:col-span-2">
                <label className="text-slate-500 font-medium block mb-1">ชื่อผู้จำหน่าย/เจ้าหนี้:</label>
                <Input
                  disabled
                  value={formVendorName}
                  className="h-8 text-xs bg-slate-50 dark:bg-slate-800/60"
                />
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
              {/* Reference Document No */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">อ้างถึงเลขที่เอกสาร/ใบกำกับภาษี:</label>
                <Input
                  disabled={isEditMode}
                  maxLength={15}
                  value={formRefDocNo}
                  onChange={(e) => setFormRefDocNo(e.target.value)}
                  placeholder="เช่น CS10690107-0277"
                  className="h-8 text-xs font-mono"
                />
              </div>

              {/* Reference Document Date */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">วันที่เอกสารอ้างอิง:</label>
                <AS400DatePicker
                  disabled={isEditMode}
                  value={formRefDocDate}
                  onChange={setFormRefDocDate}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* Document Code */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">รหัสเอกสาร (DCDRT1):</label>
                <select
                  disabled={isEditMode}
                  value={formDocCode}
                  onChange={(e) => setFormDocCode(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="171">171 — เอกสารจ่ายใบส่งสินค้า</option>
                  <option value="176">176 — ปรับปรุงลด/เพิ่มหนี้</option>
                </select>
              </div>

              {/* VAT Flag */}
              <div>
                <label className="text-slate-500 font-medium block mb-1">คิดภาษีมูลค่าเพิ่ม (V.A.T.):</label>
                <select
                  disabled={isEditMode}
                  value={formVatFlag}
                  onChange={(e) => setFormVatFlag(e.target.value)}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                >
                  <option value="Y">Y — มีภาษีมูลค่าเพิ่ม 7%</option>
                  <option value="N">N — ไม่มีภาษี (Non-VAT)</option>
                </select>
              </div>
            </div>

            {/* Narrative / Description */}
            <div>
              <label className="text-slate-500 font-medium block mb-1">คำอธิบายรายการ / สาเหตุการปรับปรุง (NARRT1):</label>
              <Input
                disabled={isEditMode}
                maxLength={60}
                value={formNarrative}
                onChange={(e) => setFormNarrative(e.target.value)}
                placeholder="ระบุคำอธิบาย หรือเหตุผลในการออกใบเดบิตโน้ต/เครดิตโน้ต"
                className="h-8 text-xs"
              />
            </div>

            {/* Amounts Box */}
            <div className="p-4 bg-slate-50/90 dark:bg-slate-800/40 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="space-y-1">
                <span className="text-slate-500">จำนวนเงินตัวอักษร:</span>
                <p className="font-semibold text-slate-800 dark:text-slate-200 text-xs">
                  ( {thaiBahtText(calculatedNetAmount)} )
                </p>
              </div>

              <div className="space-y-2 text-right min-w-[320px]">
                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                  <span>ยอดเงินปรับปรุง (ก่อนภาษี):</span>
                  {isEditMode ? (
                    <span className="font-mono font-bold text-sm">{formatCurrency(formAmount)} บาท</span>
                  ) : (
                    <div className="w-40">
                      <Input
                        type="number"
                        step="0.01"
                        min={0}
                        value={formAmount}
                        onChange={(e) => setFormAmount(Number(e.target.value) || 0)}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right font-bold"
                      />
                    </div>
                  )}
                </div>

                {formVatFlag === "Y" && (
                  <div className="flex justify-between text-slate-500">
                    <span>ภาษีมูลค่าเพิ่ม ({formVatRate}%):</span>
                    <span className="font-mono font-semibold">{formatCurrency(calculatedVatAmount)} บาท</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-900 dark:text-white font-bold text-base border-t pt-2">
                  <span>ยอดสุทธิทั้งสิ้น:</span>
                  <span className="font-mono text-purple-600 dark:text-purple-400">{formatCurrency(calculatedNetAmount)} บาท</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* ─────────────────────────────────────────────────────────────
          STICKY FOOTER BAR (Rule 10 & Rule 12 Standard)
      ───────────────────────────────────────────────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
        {/* Left: Summary Info */}
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
          {viewMode === "list" ? (
            <span>
              แสดง <strong>{notes.length}</strong> รายการ จาก AS/400 (iszdta.BIKRT1)
            </span>
          ) : (
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {isEditMode ? `โหมดดูเอกสาร #${formDocNo}` : "โหมดบันทึกใบเดบิตโน้ต/ใบเครดิตโน้ต"}
            </span>
          )}
        </div>

        {/* Center: Action Buttons */}
        <div className="flex items-center gap-2">
          {viewMode === "list" ? (
            <>
              {/* + เพิ่มรายการ (F1) */}
              <Button
                size="sm"
                onClick={handleOpenCreate}
                className="h-8 bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                + เพิ่มรายการ (F1)
              </Button>

              {/* แก้ไข/ดูรายละเอียด (F5) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedNoteItem}
                onClick={() => selectedNoteItem && handleOpenDetail(selectedNoteItem)}
                className="h-8 text-xs gap-1.5"
              >
                <Eye className="h-3.5 w-3.5 text-slate-600" />
                แก้ไข/ดูรายละเอียด (F5)
              </Button>

              {/* พิมพ์เอกสาร (PDF) */}
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedNoteItem}
                onClick={() => setIsPrintModalOpen(true)}
                className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
              >
                <Printer className="h-3.5 w-3.5" />
                พิมพ์เอกสาร (PDF)
              </Button>

              {/* ส่งออก Excel (.csv) */}
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="h-8 text-xs gap-1.5 text-emerald-600 border-emerald-200 hover:bg-emerald-50"
              >
                <Download className="h-3.5 w-3.5" />
                ส่งออก Excel (.csv)
              </Button>

              {/* รีเฟรช (F5) */}
              <Button
                variant="outline"
                size="sm"
                onClick={fetchNotes}
                className="h-8 text-xs gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                รีเฟรช (F5)
              </Button>
            </>
          ) : (
            <>
              {!isEditMode ? (
                <Button
                  size="sm"
                  disabled={submitting}
                  onClick={handleSaveNote}
                  className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  {submitting ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10 / Enter)"}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsPrintModalOpen(true)}
                  className="h-8 text-xs gap-1.5 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  พิมพ์เอกสาร (F2)
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                ย้อนกลับ (F12)
              </Button>
            </>
          )}
        </div>

        {/* Far Right: ออก (F3) */}
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              if (viewMode === "detail") {
                setViewMode("list")
              } else {
                router.push("/purchasing")
              }
            }}
            className="h-8 text-xs text-slate-600 hover:text-rose-600 gap-1.5"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: พิมพ์ใบเดบิต/เครดิตโน้ต (Print Voucher APM150P)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isPrintModalOpen} onOpenChange={setIsPrintModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Printer className="h-4 w-4 text-indigo-600" />
              พิมพ์{selectedNoteItem?.note_type === "C" ? "ใบเครดิตโน้ต" : "ใบเดบิตโน้ต"} (APM150P)
            </DialogTitle>
          </DialogHeader>

          {/* Printable Layout */}
          <div className="p-6 bg-white dark:bg-slate-900 border rounded-lg shadow-sm text-xs font-sans space-y-4 print:p-0 print:border-none">
            {/* Header */}
            <div className="border-b pb-3 flex justify-between items-start">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  บริษัท โตโยต้า บิ๊ก จำกัด / บริษัท อีซูซุอันดามันเซลส์ จำกัด
                </h2>
                <p className="text-slate-500 text-[11px]">
                  99 หมู่ 1 ถ.เพชรเกษม ต.เขารูปช้าง อ.เมือง จ.สงขลา 90000
                </p>
                <p className="text-slate-500 text-[11px]">เลขประจำตัวผู้เสียภาษี: 0905536000123</p>
              </div>
              <div className="text-right">
                <Badge className="bg-purple-800 text-white font-mono text-sm px-3 py-1">
                  {selectedNoteItem?.note_type === "C" ? "ใบเครดิตโน้ต (CREDIT NOTE)" : "ใบเดบิตโน้ต (DEBIT NOTE)"}
                </Badge>
                <div className="mt-1 font-mono text-xs text-slate-600">
                  รหัสเอกสาร: <strong>{selectedNoteItem?.doc_code || formDocCode}</strong>
                </div>
              </div>
            </div>

            {/* Info Grid */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-800/50 p-3 rounded border text-xs">
              <div className="space-y-1">
                <div>
                  <span className="text-slate-500">เลขที่เอกสาร:</span>{" "}
                  <strong className="font-mono text-purple-600 text-sm">{selectedNoteItem?.doc_no || formDocNo}</strong>
                </div>
                <div>
                  <span className="text-slate-500">วันที่ทำรายการ:</span>{" "}
                  <strong className="font-mono">{selectedNoteItem?.process_date_formatted || formProcessDate}</strong>
                </div>
                <div>
                  <span className="text-slate-500">ผู้จำหน่าย/เจ้าหนี้:</span>{" "}
                  <strong>{selectedNoteItem?.vendor_code || formVendorCode}</strong> — {selectedNoteItem?.vendor_name || formVendorName}
                </div>
              </div>

              <div className="space-y-1 text-right md:text-left">
                <div>
                  <span className="text-slate-500">อ้างถึงเอกสาร/ใบกำกับ:</span>{" "}
                  <strong className="font-mono">{selectedNoteItem?.ref_doc_no || formRefDocNo || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">วันที่เอกสารอ้างอิง:</span>{" "}
                  <strong className="font-mono">{selectedNoteItem?.ref_doc_date_formatted || formRefDocDate || "-"}</strong>
                </div>
                <div>
                  <span className="text-slate-500">แผนก:</span>{" "}
                  <strong className="font-mono">{selectedNoteItem?.department_code || formDeptCode}</strong>
                </div>
              </div>
            </div>

            {/* Description & Amounts */}
            <div className="border rounded p-3 space-y-2">
              <div className="text-slate-500">คำอธิบายรายการ / เหตุผลการปรับปรุง:</div>
              <p className="font-medium text-slate-800 dark:text-slate-200 pl-2">
                {selectedNoteItem?.narrative || formNarrative || "-"}
              </p>
            </div>

            <div className="flex justify-between items-start pt-2">
              <div className="text-xs text-slate-500 pt-3">
                จำนวนเงินตัวอักษร: <strong>( {thaiBahtText(selectedNoteItem?.net_amount || calculatedNetAmount)} )</strong>
              </div>
              <div className="text-right space-y-1 font-mono text-xs min-w-[240px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">ยอดเงินปรับปรุง:</span>
                  <span>{formatCurrency(selectedNoteItem?.amount || formAmount)} บาท</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ภาษีมูลค่าเพิ่ม 7%:</span>
                  <span>{formatCurrency(selectedNoteItem?.vat_amount || calculatedVatAmount)} บาท</span>
                </div>
                <div className="flex justify-between font-bold text-sm border-t pt-1 text-purple-700">
                  <span>ยอดสุทธิทั้งสิ้น:</span>
                  <span>{formatCurrency(selectedNoteItem?.net_amount || calculatedNetAmount)} บาท</span>
                </div>
              </div>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-2 gap-8 pt-8 text-center text-xs">
              <div className="border-t pt-2">
                <p>ลงชื่อ ..............................................................</p>
                <p className="text-slate-500 mt-1">ผู้จัดทำเอกสาร</p>
              </div>
              <div className="border-t pt-2">
                <p>ลงชื่อ ..............................................................</p>
                <p className="text-slate-500 mt-1">ผู้มีอำนาจลงนาม / อนุมัติ</p>
              </div>
            </div>
          </div>

          <DialogFooter className="p-3 border-t bg-slate-50 dark:bg-slate-800/50 flex justify-between items-center">
            <span className="text-xs text-slate-500">กด Ctrl+P เพื่อพิมพ์ออกเครื่องพิมพ์</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsPrintModalOpen(false)}>
                ปิดหน้าต่าง
              </Button>
              <Button size="sm" onClick={() => window.print()} className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" />
                สั่งพิมพ์ (Print)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* ─────────────────────────────────────────────────────────────
          MODAL: ยืนยันยกเลิกเอกสาร (Cancel Confirmation)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              ยืนยันการยกเลิกเอกสาร #{selectedDocNo}
            </DialogTitle>
          </DialogHeader>

          <p className="text-xs text-slate-600 dark:text-slate-400">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกเอกสารนี้? เมื่อยกเลิกแล้ว:
            <br />• สถานะเอกสารจะเปลี่ยนเป็น <strong>&apos;I&apos; (Inactive)</strong> ใน AS/400 (iszdta.BIKRT1)
          </p>

          <DialogFooter className="gap-2 pt-3">
            <Button variant="outline" size="sm" onClick={() => setIsCancelModalOpen(false)}>
              ย้อนกลับ
            </Button>
            <Button
              size="sm"
              disabled={submitting}
              onClick={handleCancelNote}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
