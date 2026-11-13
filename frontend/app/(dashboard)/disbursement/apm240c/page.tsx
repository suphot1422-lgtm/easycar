"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Repeat,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Building2,
  Calendar,
  FileText,
  ArrowLeft,
  Download,
  RotateCcw,
  Check,
  X,
  CreditCard,
  Landmark,
  FileSpreadsheet,
  AlertTriangle,
  History
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 12

function getTodayAS400Date(): string {
  const now = new Date()
  const d = String(now.getDate()).padStart(2, "0")
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

function parseDMYToComparable(dmy: string): number {
  if (!dmy) return 0
  const parts = dmy.trim().split("/")
  if (parts.length === 3) {
    const dd = parts[0].padStart(2, "0")
    const mm = parts[1].padStart(2, "0")
    const yy = parts[2].length === 4 ? parts[2].slice(2) : parts[2].padStart(2, "0")
    return parseInt(`${yy}${mm}${dd}`, 10)
  }
  return 0
}

interface ReturnedChequeItem {
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_date: number
  cheque_date_formatted: string
  payee_code: string
  payee_name: string
  amount: number
  status: string
  status_label: string
  return_reason?: string
  ref_voucher_no?: number
  doc_ref?: string
  due_date_formatted?: string
}

export default function APM240CPage() {
  const router = useRouter()

  // ── Navigation Mode: "list" | "form" (APM260 Standard) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [activeFormTab, setActiveFormTab] = useState<"new_cheque" | "audit">("new_cheque")

  // ── List View States ──
  const [cheques, setCheques] = useState<ReturnedChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCheque, setSelectedCheque] = useState<ReturnedChequeItem | null>(null)
  const [selectedChequeNo, setSelectedChequeNo] = useState<string>("")
  const [page, setPage] = useState(1)

  // ── Filter States ──
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `01/${m}/${y}`
  })
  const [dateTo, setDateTo] = useState<string>(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })
  const [searchQuery, setSearchQuery] = useState("")

  // ── Form State (SCRN02 & SCRN04) ──
  const [processing, setProcessing] = useState(false)
  const [formData, setFormData] = useState({
    old_cheque_no: "",
    new_cheque_no: "",
    new_cheque_date: getTodayAS400Date(),
    new_bank_code: "CUT",
    payin_type: "L", // L - Local, U - Country
    return_reason: "เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่",
    bank_fee: 0,
    remark: ""
  })

  // ── Bank List for Dropdown ──
  const banksList = [
    { code: "CUT", name: "CU-ยูโอบี 050-1-00834-6" },
    { code: "SCB", name: "CU-ไทยพาณิชย์ 523-3-03824-6" },
    { code: "CSR", name: "CU-ไทยพาณิชย์ 523-3-03824-6" },
    { code: "CBR", name: "CU-กรุงเทพ 227-3-05411-5" },
    { code: "CBL", name: "CU-กรุงเทพ 129-3-15406-6" },
    { code: "CNR", name: "CU-ธนชาติ 631-300-0795" }
  ]

  // ── Fetch Returned Cheques ──
  const fetchReturnedCheques = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm240c/returned-cheques?page_size=500&limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเช็คได้")
      const data = await res.json()
      const items: ReturnedChequeItem[] = data.items || []
      setCheques(items)
      if (items.length > 0 && !selectedChequeNo) {
        setSelectedChequeNo(items[0].cheque_no)
        setSelectedCheque(items[0])
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [selectedChequeNo])

  useEffect(() => {
    fetchReturnedCheques()
  }, [fetchReturnedCheques])

  // ── Filtered Cheques Calculation ──
  const filteredCheques = useMemo(() => {
    let result = [...cheques]

    if (bankFilter !== "ALL") {
      result = result.filter(c => (c.bank_code || "").trim() === bankFilter)
    }

    if (statusFilter !== "ALL") {
      result = result.filter(c => (c.status || "A").trim().toUpperCase() === statusFilter)
    }

    if (dateFrom) {
      const fromVal = parseDMYToComparable(dateFrom)
      result = result.filter(c => parseDMYToComparable(c.cheque_date_formatted) >= fromVal)
    }

    if (dateTo) {
      const toVal = parseDMYToComparable(dateTo)
      result = result.filter(c => parseDMYToComparable(c.cheque_date_formatted) <= toVal)
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        c =>
          (c.cheque_no || "").toLowerCase().includes(q) ||
          (c.payee_name && c.payee_name.toLowerCase().includes(q)) ||
          (c.payee_code && c.payee_code.toLowerCase().includes(q)) ||
          (c.bank_name && c.bank_name.toLowerCase().includes(q)) ||
          (c.bank_code && c.bank_code.toLowerCase().includes(q))
      )
    }

    return result.sort((a, b) => (b.cheque_date || 0) - (a.cheque_date || 0))
  }, [cheques, bankFilter, statusFilter, dateFrom, dateTo, searchQuery])

  // ── Total Amount ──
  const totalAmount = useMemo(() => {
    return filteredCheques.reduce((s, c) => s + Number(c.amount || 0), 0)
  }, [filteredCheques])

  // ── Pagination Calculation ──
  const totalPages = Math.max(1, Math.ceil(filteredCheques.length / PAGE_SIZE))
  const paginatedCheques = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredCheques.slice(start, start + PAGE_SIZE)
  }, [filteredCheques, page])

  // ── Open Exchange Form ──
  const handleOpenExchange = useCallback((c: ReturnedChequeItem) => {
    setSelectedCheque(c)
    setSelectedChequeNo(c.cheque_no)
    setFormData({
      old_cheque_no: c.cheque_no,
      new_cheque_no: "",
      new_cheque_date: getTodayAS400Date(),
      new_bank_code: c.bank_code || "CUT",
      payin_type: "L",
      return_reason: c.return_reason || "เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่",
      bank_fee: 0,
      remark: ""
    })
    setActiveFormTab("new_cheque")
    setViewMode("form")
  }, [])

  // ── Reset Form ──
  const handleResetForm = useCallback(() => {
    if (!selectedCheque) return
    setFormData({
      old_cheque_no: selectedCheque.cheque_no,
      new_cheque_no: "",
      new_cheque_date: getTodayAS400Date(),
      new_bank_code: selectedCheque.bank_code || "CUT",
      payin_type: "L",
      return_reason: selectedCheque.return_reason || "เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่",
      bank_fee: 0,
      remark: ""
    })
  }, [selectedCheque])

  // ── Submit Exchange ──
  const handleSubmitExchange = async () => {
    if (!formData.new_cheque_no.trim()) {
      alert("กรุณาระบุเลขที่เช็คฉบับใหม่ (New Cheque No.)")
      return
    }

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm240c/replace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          original_cheque_no: formData.old_cheque_no,
          old_cheque_no: formData.old_cheque_no,
          new_cheque_no: formData.new_cheque_no.trim(),
          reason: formData.return_reason,
          return_reason: formData.return_reason,
          replace_date: formData.new_cheque_date,
          new_cheque_date: formData.new_cheque_date,
          bank_fee: formData.bank_fee
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกการเปลี่ยนเช็คไม่สำเร็จ")
      }

      alert(`บันทึกการเปลี่ยนเช็คเลขที่ ${formData.old_cheque_no} เป็น ${formData.new_cheque_no} เรียบร้อยแล้ว`)
      setViewMode("list")
      await fetchReturnedCheques()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Export CSV ──
  const handleExportExcel = () => {
    if (filteredCheques.length === 0) {
      alert("ไม่มีข้อมูลที่จะส่งออก")
      return
    }

    const headers = [
      "ลำดับ",
      "สถานะ",
      "เลขที่เช็คเดิม",
      "วันที่หน้าเช็ค",
      "รหัสธนาคาร",
      "ชื่อธนาคาร",
      "รหัสผู้รับ",
      "ชื่อผู้รับเงิน",
      "จำนวนเงิน"
    ]

    const rows = filteredCheques.map((c, i) => [
      i + 1,
      c.status === "A" ? "ปกติ" : "ยกเลิก",
      c.cheque_no,
      c.cheque_date_formatted || "-",
      c.bank_code || "-",
      c.bank_name || "-",
      c.payee_code || "-",
      c.payee_name || "-",
      c.amount
    ])

    exportReportToExcel({
      reportCode: "APM240C",
      reportTitle: "รายงานรายการเช็คเปลี่ยน/แลก (Cheque Exchange Audit)",
      params: {
        "บริษัท": `${companyCode} — บ.ระยองอีซูซุเซลส์ จก.`,
        "สาขา": branchCode,
        "ธนาคาร": bankFilter,
        "สถานะ": statusFilter === "A" ? "ปกติ" : statusFilter === "I" ? "ยกเลิก" : "ทั้งหมด",
        "ช่วงวันที่": dateFrom && dateTo ? `${dateFrom} ถึง ${dateTo}` : "ทั้งหมด"
      },
      headers,
      rows
    })
  }

  // ── Global Keyboard Shortcuts ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
        } else {
          fetchReturnedCheques()
        }
      } else if (e.key === "F1" || (e.key === "s" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault()
        if (viewMode === "form") {
          handleSubmitExchange()
        } else if (selectedCheque) {
          handleOpenExchange(selectedCheque)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "form") {
          handleResetForm()
        } else if (selectedCheque) {
          handleOpenExchange(selectedCheque)
        }
      } else if (e.key === "Enter" && viewMode === "list" && selectedCheque) {
        e.preventDefault()
        handleOpenExchange(selectedCheque)
      } else if (e.key === "Escape" && viewMode === "form") {
        e.preventDefault()
        setViewMode("list")
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, viewMode, selectedCheque, fetchReturnedCheques, handleOpenExchange, handleResetForm])

  // Net calculated amount for new cheque
  const netNewChequeAmount = useMemo(() => {
    if (!selectedCheque) return 0
    return Math.max(0, Number(selectedCheque.amount || 0) - Number(formData.bank_fee || 0))
  }, [selectedCheque, formData.bank_fee])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs font-sans">
      {/* ─────────────────────────────────────────────────────────────────
          VIEW MODE 1: LIST VIEW (มาตรฐานความสูงเต็มจอ & Pinned Footer)
      ───────────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <Repeat className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    ทำการเปลี่ยนหรือแลกเช็ค (APM240C — Debit Note Cheque Return / Exchange)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM240
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  เช็คที่สามารถเปลี่ยนได้ทั้งหมด <strong className="font-mono text-foreground">{filteredCheques.length}</strong> ฉบับ · ยอดเงินรวมหน้าเช็ค <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalAmount)}</strong> บาท
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchReturnedCheques}
                disabled={loading}
                className="h-7 gap-1.5 text-xs text-slate-700 dark:text-slate-300"
              >
                <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                รีเฟรช (F12)
              </Button>
            </div>
          </div>

          {/* Filter Panel (shrink-0) — Balanced 2-Row Layout */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            {/* Row 1: บริษัท, สาขา, ธนาคาร, สถานะ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={branchCode}
                  onChange={(e) => {
                    setBranchCode(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">-- ทุกสาขา --</option>
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                </select>
              </div>

              {/* ธนาคาร */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">ธนาคาร</span>
                <select
                  value={bankFilter}
                  onChange={(e) => {
                    setBankFilter(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทุกธนาคาร (ALL)</option>
                  {banksList.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* สถานะ */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สถานะ</span>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงวันที่, ค้นหาทั่วไป */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              {/* ช่วงวันที่ */}
              <div className="md:col-span-5 flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={dateFrom}
                    onChange={(v) => {
                      setDateFrom(v)
                      setPage(1)
                    }}
                    placeholder="จาก วันที่"
                    className="w-full text-xs"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={dateTo}
                    onChange={(v) => {
                      setDateTo(v)
                      setPage(1)
                    }}
                    placeholder="ถึง วันที่"
                    className="w-full text-xs"
                  />
                </div>
                {(dateFrom || dateTo) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDateFrom("")
                      setDateTo("")
                      setPage(1)
                    }}
                    className="h-7 px-1.5 text-xs text-slate-500 hover:text-slate-700"
                  >
                    ล้าง
                  </Button>
                )}
              </div>

              {/* ค้นหาทั่วไป */}
              <div className="md:col-span-7 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPage(1)
                    }}
                    placeholder="ค้นหาเลขที่เช็ค / ชื่อผู้รับเงิน / ธนาคาร..."
                    className="pl-8 text-xs bg-background border-border h-7"
                    maxLength={50}
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Table (flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner) */}
          <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่เช็คเดิม</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่หน้าเช็ค</TableHead>
                  <TableHead className="w-36 font-semibold text-[11px]">ธนาคาร</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">รหัสผู้รับ</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-[11px] font-mono">ยอดเงินหน้าเช็ค</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px]">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-600" />
                        <span>กำลังโหลดข้อมูลเช็ค...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedCheques.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบรายการเช็คที่ต้องการเปลี่ยนตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedCheques.map((c, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelected = selectedChequeNo === c.cheque_no
                    return (
                      <TableRow
                        key={`${c.cheque_no}-${idx}`}
                        onClick={() => {
                          setSelectedChequeNo(c.cheque_no)
                          setSelectedCheque(c)
                        }}
                        onDoubleClick={() => handleOpenExchange(c)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-rose-500/10 hover:bg-rose-500/15 font-medium"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isSelected && "bg-muted/15"
                        )}
                        title="ดับเบิลคลิกเพื่อทำการเปลี่ยนเช็ค (Enter / F1)"
                      >
                        <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                          {isSelected ? (
                            <span className="text-blue-600 font-bold">►</span>
                          ) : (
                            globalIdx + 1
                          )}
                        </TableCell>

                        {/* Status Column #2 (Rule 39) */}
                        <TableCell className="text-center py-1">
                          {c.status === "A" ? (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                              ปกติ
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                              ยกเลิก
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="font-mono text-center font-bold text-slate-800 dark:text-slate-100 py-1">
                          {c.cheque_no}
                        </TableCell>

                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {c.cheque_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="py-1">
                          <div className="truncate max-w-[140px] text-foreground font-medium">
                            {c.bank_name || c.bank_code || "-"}
                          </div>
                        </TableCell>

                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {c.payee_code || "-"}
                        </TableCell>

                        <TableCell className="py-1">
                          <div className="truncate max-w-xs text-foreground font-medium">
                            {c.payee_name || "-"}
                          </div>
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                          {formatCurrency(c.amount)}
                        </TableCell>

                        <TableCell className="text-center py-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenExchange(c)
                            }}
                            className="h-6 px-2 text-[11px] text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 gap-1 font-medium"
                            title="ทำการเปลี่ยนเช็ค (Enter)"
                          >
                            <Repeat className="w-3 h-3" />
                            <span>เปลี่ยนเช็ค</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (shrink-0) */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredCheques.length.toLocaleString()}</strong> ฉบับ (แสดงหน้าละ {PAGE_SIZE} แถว)
                  {totalAmount > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดเงินรวมหน้าเช็ค <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalAmount)}</strong> บาท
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
            <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  disabled={!selectedCheque}
                  onClick={() => selectedCheque && handleOpenExchange(selectedCheque)}
                  className="h-7 text-[11px] px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Repeat className="mr-1 h-3.5 w-3.5" /> ทำการเปลี่ยนเช็ค (Enter / F1)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedCheque}
                  onClick={() => selectedCheque && handleOpenExchange(selectedCheque)}
                  className="h-7 text-[11px] px-2.5 shrink-0 text-slate-700 dark:text-slate-300"
                >
                  <FileText className="mr-1 h-3 w-3 text-blue-600" /> ดูรายละเอียดเช็ค (F5)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  className="h-7 text-[11px] px-2.5 shrink-0 text-slate-700 dark:text-slate-300"
                >
                  <Download className="mr-1 h-3 w-3 text-slate-600" /> ส่งออก Excel (.csv)
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchReturnedCheques}
                  className="h-7 text-[11px] px-2.5 shrink-0 text-slate-700 dark:text-slate-300"
                >
                  <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F12)
                </Button>

                <span className="text-[11px] text-muted-foreground ml-2 hidden lg:inline shrink-0">
                  (ดับเบิลคลิกแถวในตารางเพื่อทำการเปลี่ยนเช็ค)
                </span>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 font-medium ml-auto"
                onClick={() => router.push("/disbursement")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          VIEW MODE 2: FORM VIEW (Master-Detail Screen-Fit & Pinned Footer)
      ───────────────────────────────────────────────────────────────── */}
      {viewMode === "form" && selectedCheque && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Form Header / Breadcrumbs (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 px-2.5 text-xs text-slate-700 dark:text-slate-300 gap-1.5 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  ทำการเปลี่ยนหรือแลกเช็ค (Process Debit Note Cheque Return)
                </h2>
                <Badge variant="outline" className="text-[10px] font-mono text-rose-600 bg-rose-50 border-rose-300">
                  APM240
                </Badge>
              </div>
            </div>
          </div>

          {/* Section 1: ข้อมูลเช็คฉบับเดิม (Original Cheque Header Card) (shrink-0) */}
          <div className="bg-card border-b border-border p-3 shrink-0">
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-slate-800 p-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-rose-600" />
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                    ข้อมูลเช็คฉบับเดิม (AS/400 SCRN02 - Original Cheque Info)
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground font-mono">
                  บริษัท 99 — บ.ระยองอีซูซุเซลส์ จก. | สาขา 00 — สำนักงานใหญ่
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
                <div>
                  <div className="text-[11px] text-muted-foreground mb-0.5">เลขที่เช็คเดิม (PK)</div>
                  <div className="font-mono font-bold text-red-700 dark:text-red-400 bg-red-50/60 dark:bg-red-950/30 px-2 py-1 rounded border border-red-200 dark:border-red-900/50">
                    {selectedCheque.cheque_no}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground mb-0.5">วันที่หน้าเช็คเดิม</div>
                  <div className="font-mono text-foreground font-medium bg-background px-2 py-1 rounded border border-border">
                    {selectedCheque.cheque_date_formatted || "-"}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground mb-0.5">ธนาคารเดิม</div>
                  <div className="text-foreground font-medium bg-background px-2 py-1 rounded border border-border truncate" title={selectedCheque.bank_name}>
                    {selectedCheque.bank_name || selectedCheque.bank_code || "-"}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground mb-0.5">รหัสผู้รับ / เจ้าหนี้</div>
                  <div className="font-mono text-foreground font-medium bg-background px-2 py-1 rounded border border-border">
                    {selectedCheque.payee_code || "-"}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <div className="text-[11px] text-muted-foreground mb-0.5">ชื่อผู้รับเงิน / เจ้าหนี้</div>
                  <div className="text-foreground font-bold bg-background px-2 py-1 rounded border border-border truncate" title={selectedCheque.payee_name}>
                    {selectedCheque.payee_name || "-"}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground mb-0.5">ยอดเงินหน้าเช็คเดิม</div>
                  <div className="font-mono font-bold text-right text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20 px-2 py-1 rounded border border-emerald-200 dark:border-emerald-900/50">
                    {formatCurrency(selectedCheque.amount)}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-muted-foreground mb-0.5">สถานะเอกสาร</div>
                  <div className="text-center font-medium bg-background px-2 py-0.5 rounded border border-border">
                    {selectedCheque.status === "A" ? (
                      <span className="text-emerald-700 dark:text-emerald-400">ปกติ (Active)</span>
                    ) : (
                      <span className="text-rose-700 dark:text-rose-400">ยกเลิก (Cancelled)</span>
                    )}
                  </div>
                </div>

                {selectedCheque.ref_voucher_no && (
                  <div>
                    <div className="text-[11px] text-muted-foreground mb-0.5">เลขที่ใบสำคัญเดิม</div>
                    <div className="font-mono text-foreground font-medium bg-background px-2 py-1 rounded border border-border">
                      {selectedCheque.ref_voucher_no}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Tabbed Detail Area (flex-1 min-h-0 overflow-auto) */}
          <div className="flex-1 min-h-0 overflow-auto p-4 bg-muted/10 space-y-4">
            <div className="max-w-4xl mx-auto space-y-4">
              {/* Tab Navigation */}
              <div className="flex items-center gap-2 border-b border-border pb-1">
                <Button
                  type="button"
                  variant={activeFormTab === "new_cheque" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setActiveFormTab("new_cheque")}
                  className={cn(
                    "h-7 text-xs gap-1.5 font-medium",
                    activeFormTab === "new_cheque"
                      ? "bg-rose-600 hover:bg-rose-700 text-white"
                      : "text-slate-700 dark:text-slate-300"
                  )}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>ข้อมูลเช็คฉบับใหม่ (SCRN04)</span>
                </Button>

                <Button
                  type="button"
                  variant={activeFormTab === "audit" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setActiveFormTab("audit")}
                  className={cn(
                    "h-7 text-xs gap-1.5 font-medium",
                    activeFormTab === "audit"
                      ? "bg-rose-600 hover:bg-rose-700 text-white"
                      : "text-slate-700 dark:text-slate-300"
                  )}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>บันทึกบัญชีและการตรวจสอบ (Audit & GL)</span>
                </Button>
              </div>

              {/* Tab 1 Content: New Cheque Inputs */}
              {activeFormTab === "new_cheque" && (
                <div className="bg-card rounded-lg border border-border shadow-xs p-4 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-border">
                    <CreditCard className="w-4 h-4 text-blue-600" />
                    <h3 className="font-bold text-foreground text-sm">
                      ระบุข้อมูลเช็คฉบับใหม่ (New Cheque Specification)
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* เลขที่เช็คฉบับใหม่ */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        เลขที่เช็คฉบับใหม่ <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        value={formData.new_cheque_no}
                        onChange={(e) => setFormData(p => ({ ...p, new_cheque_no: e.target.value }))}
                        className="h-8 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 bg-background"
                        maxLength={10}
                        autoFocus
                      />
                    </div>

                    {/* วันที่หน้าเช็คฉบับใหม่ */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        วันที่หน้าเช็คฉบับใหม่ (Cheque Due Date)
                      </label>
                      <AS400DatePicker
                        value={formData.new_cheque_date}
                        onChange={(val) => setFormData(p => ({ ...p, new_cheque_date: val }))}
                      />
                    </div>

                    {/* ธนาคารเช็คฉบับใหม่ */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        ธนาคาร / บัญชีกระแสรายวัน
                      </label>
                      <select
                        value={formData.new_bank_code}
                        onChange={(e) => setFormData(p => ({ ...p, new_bank_code: e.target.value }))}
                        className="w-full bg-background border border-border rounded px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                      >
                        {banksList.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Payin Type */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        ประเภทการนำฝาก (Pay-In Type)
                      </label>
                      <select
                        value={formData.payin_type}
                        onChange={(e) => setFormData(p => ({ ...p, payin_type: e.target.value }))}
                        className="w-full bg-background border border-border rounded px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                      >
                        <option value="L">L — ในเขตสำนักหักบัญชี (Local Clearing)</option>
                        <option value="U">U — ต่างจังหวัด (Upcountry Clearing)</option>
                      </select>
                    </div>

                    {/* เหตุผลในการเปลี่ยนเช็ค */}
                    <div className="md:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        เหตุผลในการเปลี่ยนเช็ค (Return Reason)
                      </label>
                      <div className="flex gap-2">
                        <select
                          value={formData.return_reason}
                          onChange={(e) => setFormData(p => ({ ...p, return_reason: e.target.value }))}
                          className="bg-background border border-border rounded px-2.5 py-1.5 text-xs text-foreground shrink-0 focus:outline-none focus:ring-1 focus:ring-rose-500"
                        >
                          <option value="เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่">เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่</option>
                          <option value="ตัวเลข/ข้อความหน้าเช็คไม่ชัดเจน">ตัวเลข/ข้อความหน้าเช็คไม่ชัดเจน</option>
                          <option value="ผู้รับเงินขอเลื่อนกำหนดจ่าย">ผู้รับเงินขอเลื่อนกำหนดจ่าย</option>
                          <option value="แก้ไขยอดเงินหรือเงื่อนไขการจ่าย">แก้ไขยอดเงินหรือเงื่อนไขการจ่าย</option>
                          <option value="เช็คชำรุดเสียหาย">เช็คชำรุดเสียหาย</option>
                          <option value="อื่นๆ">อื่นๆ (ระบุเอง)</option>
                        </select>
                        <Input
                          value={formData.return_reason}
                          onChange={(e) => setFormData(p => ({ ...p, return_reason: e.target.value }))}
                          className="h-8 text-xs flex-1"
                          maxLength={60}
                        />
                      </div>
                    </div>

                    {/* ค่าธรรมเนียมธนาคาร / หักปรับ */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        ค่าธรรมเนียมธนาคาร / หักปรับ
                      </label>
                      <Input
                        type="number"
                        value={formData.bank_fee}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value) || 0
                          setFormData(p => ({ ...p, bank_fee: Math.max(0, val) }))
                        }}
                        onFocus={(e) => e.target.select()}
                        className="h-8 text-xs font-mono text-right bg-background"
                      />
                    </div>

                    {/* ยอดเงินเช็คใหม่สุทธิ */}
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        ยอดเงินเช็คฉบับใหม่สุทธิ
                      </label>
                      <div className="h-8 flex items-center justify-end px-3 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 font-mono font-bold text-sm">
                        {formatCurrency(netNewChequeAmount)} บาท
                      </div>
                    </div>

                    {/* หมายเหตุเพิ่มเติม */}
                    <div className="md:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 block">
                        หมายเหตุเพิ่มเติม
                      </label>
                      <Input
                        value={formData.remark}
                        onChange={(e) => setFormData(p => ({ ...p, remark: e.target.value }))}
                        className="h-8 text-xs bg-background"
                        maxLength={100}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2 Content: Audit & GL Summary */}
              {activeFormTab === "audit" && (
                <div className="bg-card rounded-lg border border-border shadow-xs p-4 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-border">
                    <History className="w-4 h-4 text-amber-600" />
                    <h3 className="font-bold text-foreground text-sm">
                      การบันทึกบัญชีและการตรวจสอบ (General Ledger & Audit Trail)
                    </h3>
                  </div>

                  <div className="rounded border border-border overflow-hidden">
                    <Table>
                      <TableHeader className="bg-muted/80">
                        <TableRow className="h-7 hover:bg-transparent">
                          <TableHead className="w-12 text-center text-[11px] font-semibold">รายการ</TableHead>
                          <TableHead className="w-28 font-mono text-[11px] font-semibold">รหัสบัญชี</TableHead>
                          <TableHead className="text-[11px] font-semibold">ชื่อบัญชี</TableHead>
                          <TableHead className="w-32 text-right font-mono text-[11px] font-semibold">เดบิต (บาท)</TableHead>
                          <TableHead className="w-32 text-right font-mono text-[11px] font-semibold">เครดิต (บาท)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs">
                        <TableRow className="h-8 hover:bg-transparent">
                          <TableCell className="text-center font-mono text-[11px]">1</TableCell>
                          <TableCell className="font-mono font-semibold text-blue-600">1112-00</TableCell>
                          <TableCell>เช็คจ่ายรอนำไปขึ้นเงิน (ฉบับเดิม: {selectedCheque.cheque_no})</TableCell>
                          <TableCell className="text-right font-mono font-bold text-emerald-600">
                            {formatCurrency(selectedCheque.amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-muted-foreground">0.00</TableCell>
                        </TableRow>

                        <TableRow className="h-8 hover:bg-transparent">
                          <TableCell className="text-center font-mono text-[11px]">2</TableCell>
                          <TableCell className="font-mono font-semibold text-blue-600">1112-00</TableCell>
                          <TableCell>เช็คจ่ายรอนำไปขึ้นเงิน (ฉบับใหม่: {formData.new_cheque_no || "รอระบุ"})</TableCell>
                          <TableCell className="text-right font-mono text-muted-foreground">0.00</TableCell>
                          <TableCell className="text-right font-mono font-bold text-rose-600">
                            {formatCurrency(netNewChequeAmount)}
                          </TableCell>
                        </TableRow>

                        {formData.bank_fee > 0 && (
                          <TableRow className="h-8 hover:bg-transparent">
                            <TableCell className="text-center font-mono text-[11px]">3</TableCell>
                            <TableCell className="font-mono font-semibold text-blue-600">5310-00</TableCell>
                            <TableCell>ค่าธรรมเนียมธนาคาร / หักปรับการเปลี่ยนเช็ค</TableCell>
                            <TableCell className="text-right font-mono text-muted-foreground">0.00</TableCell>
                            <TableCell className="text-right font-mono font-bold text-amber-600">
                              {formatCurrency(formData.bank_fee)}
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded border border-border text-xs text-muted-foreground">
                    <div>
                      <strong className="text-foreground">คำอธิบายตรรกะ AS/400 (APM240 / BIKYM2):</strong> ระบบจะทำการยกเลิกเช็คเดิม และสร้างเช็คฉบับใหม่ทดแทน พร้อมอ้างอิงเลขที่เอกสารขออนุมัติการจ่ายเดิมเพื่อให้สายการตรวจสอบทางบัญชีสมบูรณ์
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Bar (shrink-0) */}
          <div className="border-t bg-muted/5 p-2 px-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleSubmitExchange}
                disabled={processing}
                className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white font-medium gap-1.5 shadow-sm"
              >
                {processing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>บันทึกการเปลี่ยนเช็ค (F1 / Enter)</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleResetForm}
                className="h-8 text-xs text-slate-700 dark:text-slate-300 gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>คืนค่าเริ่มต้น (F5)</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs text-slate-700 dark:text-slate-300 gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>ยกเลิก / ย้อนกลับ (F12)</span>
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/disbursement")}
              className="h-8 text-xs text-rose-700 hover:bg-rose-50 border-rose-200 ml-auto"
            >
              ออก (F3)
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
