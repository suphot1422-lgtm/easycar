"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Eye,
  X,
  CreditCard,
  Building2,
  Check,
  Calendar,
} from "lucide-react"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { printElement } from "@/lib/print-utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule: PAGE_SIZE = 10 according to AS/400 screen standard
const PAGE_SIZE = 10

// Dynamic current AS/400 date helper (DD/MM/YY) - No hardcoded dates
const getTodayAS400Date = () => {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

interface ChequeRow {
  company_code: string
  branch_code: string
  cheque_no: string
  cheque_date: string
  bank_code: string
  bank_name: string
  customer_code: string
  customer_name: string
  amount: number
  receipt_no: string
  receipt_date: string
  pay_in_type: string
  status: string
  raw_status: string
}

interface BankLookup {
  bank_code: string
  bank_name: string
}

const COMMON_DEPOSIT_REMARKS = [
  "นำฝากเช็คเข้าบัญชี บมจ.ระยองอีซูซุ",
  "เช็คผ่านบัญชีเรียบร้อย",
  "นำฝากเช็ครอบบ่าย",
  "เช็คเคลียริ่งต่างจังหวัด",
]

export default function ARM220CPage() {
  const router = useRouter()
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Filters
  const [searchTerm, setSearchTerm] = useState("")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [selectedBank, setSelectedBank] = useState("ALL")
  const [selectedStatus, setSelectedStatus] = useState("all")
  const [selectedBranch, setSelectedBranch] = useState("ALL")

  // Data State
  const [cheques, setCheques] = useState<ChequeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState(0)

  // Modals
  const [openDepositModal, setOpenDepositModal] = useState(false)
  const [openPreviewModal, setOpenPreviewModal] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<ChequeRow | null>(null)

  // Deposit Form State
  const [depositDate, setDepositDate] = useState(getTodayAS400Date())
  const [depositBank, setDepositBank] = useState("CBL") // Default company bank
  const [depositBankName, setDepositBankName] = useState("CU-กรุงเทพ 129-3-15406-6")
  const [depositPayInType, setDepositPayInType] = useState("L")
  const [depositNotes, setDepositNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)

  // Bank Lookup Dialog (F4)
  const [openBankLookup, setOpenBankLookup] = useState(false)
  const [bankLookupSearch, setBankLookupSearch] = useState("")
  const [bankLookupList, setBankLookupList] = useState<BankLookup[]>([])

  // Fetch Cheques
  const fetchCheques = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (searchTerm.trim()) params.append("search", searchTerm.trim())
      if (fromDate.trim()) params.append("from_date", fromDate.trim())
      if (toDate.trim()) params.append("to_date", toDate.trim())
      if (selectedBank !== "ALL") params.append("bank_code", selectedBank)
      if (selectedStatus !== "all") params.append("status", selectedStatus)
      if (selectedBranch !== "ALL") params.append("branch_code", selectedBranch)
      params.append("limit", "1000")

      const res = await fetch(`/api/v1/receipts/cheques?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setCheques(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmount(data.total_amount || 0)
        setCurrentPage(1)
        setSelectedRowIndex(0)
      }
    } catch (e) {
      console.error("Failed to fetch cheques:", e)
    } finally {
      setLoading(false)
    }
  }, [searchTerm, fromDate, toDate, selectedBank, selectedStatus, selectedBranch])

  useEffect(() => {
    fetchCheques()
  }, [fetchCheques])

  // Fetch Banks Lookup
  useEffect(() => {
    fetch("/api/v1/receipts/banks/lookup?limit=100")
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data) => {
        setBankLookupList(data.items || [])
      })
      .catch(console.error)
  }, [])

  // Pagination (10 rows per page AS/400 standard)
  const totalPages = Math.max(1, Math.ceil(cheques.length / PAGE_SIZE))
  const displayedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return cheques.slice(start, start + PAGE_SIZE)
  }, [cheques, currentPage])

  // Active selected row
  const activeCheque = displayedRows[selectedRowIndex] || null

  // Open Deposit Modal
  const handleOpenDepositModal = (row: ChequeRow) => {
    setSelectedCheque(row)
    setDepositDate(getTodayAS400Date())
    setDepositPayInType(row.pay_in_type.includes("ต่าง") ? "U" : "L")
    setDepositNotes("")
    setOpenDepositModal(true)
  }

  // Open Voucher / Preview Modal
  const handleOpenPreviewModal = (row: ChequeRow) => {
    setSelectedCheque(row)
    setOpenPreviewModal(true)
  }

  // Submit Deposit
  const handleSubmitDeposit = async () => {
    if (!selectedCheque) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/receipts/cheques/deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_no: selectedCheque.cheque_no,
          clear_date: depositDate.trim() || undefined,
          bank_code: depositBank.trim(),
          pay_in_type: depositPayInType,
          notes: depositNotes.trim() || undefined,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        alert(data.message || "นำฝากเช็คเข้าบัญชีเรียบร้อยแล้ว")
        setOpenDepositModal(false)
        fetchCheques()
      } else {
        const err = await res.json()
        alert(`เกิดข้อผิดพลาด: ${err.detail || "ไม่สามารถบันทึกนำฝากได้"}`)
      }
    } catch (e) {
      console.error(e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // Print Deposit Slip
  const handlePrintSlip = () => {
    printElement("cheque-deposit-slip", `ใบนำฝากเช็ค_${selectedCheque?.cheque_no || "ARM220"}`)
  }

  // Export Excel
  const handleExportExcel = () => {
    if (cheques.length === 0) return
    exportReportToExcel({
      reportCode: "ARM220C",
      reportTitle: "รายงานทะเบียนเช็ครับและสถานะนำฝาก (Customer Cheques & Deposit Status)",
      params: {
        ธนาคาร: selectedBank,
        สถานะ: selectedStatus === "all" ? "ทั้งหมด" : selectedStatus === "pending" ? "รอครบกำหนดนำฝาก" : "นำฝากแล้ว",
        ช่วงวันที่หน้าเช็ค: fromDate && toDate ? `${fromDate} - ${toDate}` : "ทั้งหมด",
      },
      headers: [
        "เลขที่เช็ค",
        "วันที่หน้าเช็ค",
        "รหัสธนาคาร",
        "ชื่อธนาคาร",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "เลขที่ใบเสร็จ",
        "วันที่รับเงิน",
        "ประเภทนำฝาก",
        "ยอดเงินหน้าเช็ค (บาท)",
        "สถานะ",
      ],
      rows: cheques.map((r) => [
        r.cheque_no,
        r.cheque_date,
        r.bank_code,
        r.bank_name,
        r.customer_code,
        r.customer_name,
        r.receipt_no,
        r.receipt_date,
        r.pay_in_type,
        r.amount,
        r.status,
      ]),
      summary: {
        จำนวนเช็คทั้งหมด: `${cheques.length} ฉบับ`,
        ยอดรวมหน้าเช็คสุทธิ: totalAmount,
      },
    })
  }

  // Hotkey listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // F1: Deposit Cheque
      if (e.key === "F1") {
        e.preventDefault()
        if (openDepositModal && !submitting) {
          handleSubmitDeposit()
        } else if (activeCheque) {
          handleOpenDepositModal(activeCheque)
        }
      }

      // F2: View Detail / Slip
      if (e.key === "F2") {
        e.preventDefault()
        if (activeCheque) {
          handleOpenPreviewModal(activeCheque)
        }
      }

      // F3: Exit
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      }

      // F5: Refresh
      if (e.key === "F5") {
        e.preventDefault()
        fetchCheques()
      }

      // F8: Print Slip
      if (e.key === "F8") {
        e.preventDefault()
        if (openPreviewModal) {
          handlePrintSlip()
        } else if (activeCheque) {
          handleOpenPreviewModal(activeCheque)
        }
      }

      // F9: Export Excel
      if (e.key === "F9") {
        e.preventDefault()
        handleExportExcel()
      }

      // F12 / Escape: Close dialogs
      if (e.key === "F12" || e.key === "Escape") {
        if (openBankLookup) {
          e.preventDefault()
          setOpenBankLookup(false)
        } else if (openDepositModal) {
          e.preventDefault()
          setOpenDepositModal(false)
        } else if (openPreviewModal) {
          e.preventDefault()
          setOpenPreviewModal(false)
        }
      }

      // Table Navigation
      if (!openDepositModal && !openPreviewModal && !openBankLookup) {
        if (e.key === "ArrowDown") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.min(displayedRows.length - 1, prev + 1))
        } else if (e.key === "ArrowUp") {
          e.preventDefault()
          setSelectedRowIndex((prev) => Math.max(0, prev - 1))
        } else if (e.key === "PageDown") {
          e.preventDefault()
          setCurrentPage((prev) => Math.min(totalPages, prev + 1))
          setSelectedRowIndex(0)
        } else if (e.key === "PageUp") {
          e.preventDefault()
          setCurrentPage((prev) => Math.max(1, prev - 1))
          setSelectedRowIndex(0)
        } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
          if (activeCheque && document.activeElement !== searchInputRef.current) {
            e.preventDefault()
            handleOpenDepositModal(activeCheque)
          }
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    openDepositModal,
    openPreviewModal,
    openBankLookup,
    activeCheque,
    displayedRows.length,
    totalPages,
    submitting,
    fetchCheques,
    router,
  ])

  // Filtered bank lookup
  const filteredBankLookupList = useMemo(() => {
    if (!bankLookupSearch.trim()) return bankLookupList
    const q = bankLookupSearch.trim().toLowerCase()
    return bankLookupList.filter(
      (b) => b.bank_code.toLowerCase().includes(q) || b.bank_name.toLowerCase().includes(q)
    )
  }, [bankLookupList, bankLookupSearch])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50/50 dark:bg-slate-950 pb-16">
      {/* ─── Standard AS/400 Header ────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              ARM220C
            </span>
            <div>
              <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                นำฝากเช็คเข้าบัญชีเมื่อครบกำหนด (Process Deposit & Clear Customer Cheques)
              </h1>
              <p className="text-[11px] text-muted-foreground font-mono">
                [AS/400: BIKAM2 / BIKAM1 / BIKCDE / CUSSRC/ARM220]
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right text-[11px] text-slate-600 dark:text-slate-400 font-medium">
              <span className="text-slate-900 dark:text-slate-200 font-semibold">99 — บ.ระยองอีซูซุเซลส์ จก.</span>
              <span className="mx-1.5 text-slate-300 dark:text-slate-700">|</span>
              <span className="text-slate-700 dark:text-slate-300">00 — สำนักงานใหญ่</span>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Standard 2-Row Filter Bar ──────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 space-y-2">
        {/* Row 1: Search & Date Range */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchInputRef}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") fetchCheques()
              }}
              placeholder="ค้นหาเลขที่เช็ค, รหัส/ชื่อลูกค้า, เลขที่ใบเสร็จ, หรือธนาคาร..."
              className="h-8 pl-8 pr-3 text-xs bg-slate-50/50 dark:bg-slate-950"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-[11px] whitespace-nowrap">วันที่หน้าเช็ค:</span>
            <div className="w-32">
              <AS400DatePicker
                value={fromDate}
                onChange={setFromDate}
                className="h-8 text-xs font-mono"
              />
            </div>
            <span className="text-muted-foreground text-xs">-</span>
            <div className="w-32">
              <AS400DatePicker
                value={toDate}
                onChange={setToDate}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          <Button
            size="sm"
            onClick={fetchCheques}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1 px-3 shadow-sm"
          >
            <Search className="w-3.5 h-3.5" />
            ค้นหา (Enter)
          </Button>

          {(searchTerm || fromDate || toDate || selectedBank !== "ALL" || selectedStatus !== "all" || selectedBranch !== "ALL") && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setSearchTerm("")
                setFromDate("")
                setToDate("")
                setSelectedBank("ALL")
                setSelectedStatus("all")
                setSelectedBranch("ALL")
              }}
              className="h-8 text-xs text-muted-foreground hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5 mr-1" />
              ล้างตัวกรอง
            </Button>
          )}
        </div>

        {/* Row 2: Dropdowns & Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-slate-100 dark:border-slate-800/60">
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground text-[11px]">สถานะเช็ค:</span>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-mono"
              >
                <option value="all">ทั้งหมด (All Status)</option>
                <option value="pending">รอครบกำหนดนำฝาก (Pending)</option>
                <option value="cleared">นำฝากแล้ว (Cleared / Deposited)</option>
                <option value="returned">แลก/คืนเช็ค (Returned)</option>
              </select>
            </div>

            {/* Bank Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground text-[11px]">ธนาคารเช็ค:</span>
              <select
                value={selectedBank}
                onChange={(e) => setSelectedBank(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-mono"
              >
                <option value="ALL">ทั้งหมด</option>
                {bankLookupList.slice(0, 30).map((b) => (
                  <option key={b.bank_code} value={b.bank_code}>
                    {b.bank_code} — {b.bank_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Branch Dropdown */}
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground text-[11px]">สาขา:</span>
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="h-7 px-2 text-xs rounded border border-input bg-background font-mono"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="00">00 — สำนักงานใหญ่</option>
                <option value="01">01 — สาขาปลวกแดง</option>
                <option value="02">02 — ศูนย์ซ่อมสี</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={fetchCheques}
              className="h-7 text-xs gap-1"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              รีเฟรช (F5)
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleExportExcel}
              className="h-7 text-xs gap-1 text-emerald-700 dark:text-emerald-400 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950"
              title="ส่งออกรายงาน Excel (F9)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel (F9)
            </Button>
          </div>
        </div>
      </div>

      {/* ─── Helper Action Hint Banner ───────────────────────────────────────── */}
      <div className="bg-blue-50/80 dark:bg-blue-950/40 border-b border-blue-100 dark:border-blue-900/50 px-4 py-1.5 flex items-center justify-between text-[11px] text-blue-900 dark:text-blue-300">
        <div className="flex items-center gap-2">
          <span>💡 ดับเบิลคลิกแถวเพื่อนำฝาก/ดูรายละเอียด • F1: นำฝากเช็คเข้าธนาคาร • F2: ดูรายละเอียด • F8: พิมพ์ใบนำฝาก • ↑/↓: นำทางแถว</span>
        </div>
        <div className="font-mono text-muted-foreground text-[10px]">
          แสดง 10 รายการต่อหน้า (Subfile SFLPAG 10)
        </div>
      </div>

      {/* ─── Table Data Grid (Subfile 10 Rows Standard) ─────────────────────── */}
      <div className="flex-1 px-4 py-2">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/80 dark:bg-slate-800/80 sticky top-0 z-10">
              <TableRow className="text-[11px] hover:bg-transparent">
                <TableHead className="w-12 text-center">#</TableHead>
                <TableHead className="w-28 text-center font-bold">เลขที่เช็ค</TableHead>
                <TableHead className="w-24 text-center font-bold">วันที่หน้าเช็ค</TableHead>
                <TableHead className="w-36 text-center">ธนาคารเจ้าของเช็ค</TableHead>
                <TableHead className="w-24 text-center">รหัสลูกค้า</TableHead>
                <TableHead className="min-w-[180px]">ชื่อลูกค้า</TableHead>
                <TableHead className="w-24 text-center">เลขที่ใบเสร็จ</TableHead>
                <TableHead className="w-20 text-center">วันที่รับเงิน</TableHead>
                <TableHead className="w-28 text-center">ประเภทนำฝาก</TableHead>
                <TableHead className="w-32 text-right font-bold">ยอดเงินหน้าเช็ค (บาท)</TableHead>
                <TableHead className="w-28 text-center">สถานะ</TableHead>
                <TableHead className="w-16 text-center">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-48 text-center text-muted-foreground text-xs">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                      กำลังโหลดข้อมูลเช็ครับ...
                    </div>
                  </TableCell>
                </TableRow>
              ) : displayedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-48 text-center text-muted-foreground text-xs">
                    ไม่พบข้อมูลเช็คตามเงื่อนไขที่เลือก
                  </TableCell>
                </TableRow>
              ) : (
                displayedRows.map((row, idx) => {
                  const isSelected = idx === selectedRowIndex
                  const isCleared = row.raw_status === "D"
                  const isReturned = row.raw_status === "R"

                  return (
                    <TableRow
                      key={`${row.cheque_no}-${row.receipt_no}-${idx}`}
                      onClick={() => setSelectedRowIndex(idx)}
                      onDoubleClick={() => handleOpenDepositModal(row)}
                      className={cn(
                        "h-8 text-xs cursor-pointer transition-colors border-b border-slate-100 dark:border-slate-800",
                        isSelected
                          ? "bg-blue-100/70 dark:bg-blue-900/40 hover:bg-blue-100/90 font-medium"
                          : idx % 2 === 0
                          ? "bg-white dark:bg-slate-900 hover:bg-slate-50/80"
                          : "bg-slate-50/50 dark:bg-slate-950/50 hover:bg-slate-50/80"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-muted-foreground">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        {row.cheque_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                        {row.cheque_date || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px]" title={row.bank_name}>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 mr-1">{row.bank_code}</span>
                        {row.bank_name && (
                          <span className="text-muted-foreground text-[10px] truncate max-w-[120px] inline-block align-bottom">
                            ({row.bank_name})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-800 dark:text-slate-200">
                        {row.customer_code}
                      </TableCell>
                      <TableCell className="truncate max-w-[200px]" title={row.customer_name}>
                        {row.customer_name}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                        #{row.receipt_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                        {row.receipt_date || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px]">
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded text-[10px] border",
                            row.pay_in_type.includes("ในเขต")
                              ? "bg-slate-100 text-slate-700 border-slate-200"
                              : "bg-amber-50 text-amber-800 border-amber-200"
                          )}
                        >
                          {row.pay_in_type}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(row.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0 font-normal",
                            isCleared
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : isReturned
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          )}
                        >
                          {row.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDepositModal(row)
                          }}
                          className="h-6 w-6 text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                          title="นำฝากเช็คเข้าบัญชี (F1)"
                        >
                          <Landmark className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* ─── Standard Sticky Footer Bar (ARM110C Standard) ───────────────────── */}
      <footer className="fixed bottom-0 left-0 right-0 h-10 bg-slate-100 dark:bg-slate-900 border-t border-slate-300 dark:border-slate-800 px-4 flex items-center justify-between z-30 shadow-lg text-xs">
        {/* Left: Summary and selection info */}
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-slate-600 dark:text-slate-400">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{cheques.length}</strong> ฉบับ
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            ยอดรวมหน้าเช็ค:{" "}
            <strong className="text-emerald-700 dark:text-emerald-400 font-semibold text-xs">
              {formatCurrency(totalAmount)}
            </strong>{" "}
            บาท
          </span>
          {activeCheque && (
            <>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="text-blue-700 dark:text-blue-400 font-sans truncate max-w-xs">
                เลือก: <strong>เช็ค #{activeCheque.cheque_no}</strong> ({formatCurrency(activeCheque.amount)} บาท)
              </span>
            </>
          )}
        </div>

        {/* Center: AS/400 Subfile Pagination Control */}
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            disabled={currentPage <= 1}
            onClick={() => {
              setCurrentPage((p) => Math.max(1, p - 1))
              setSelectedRowIndex(0)
            }}
            className="h-6 w-6 p-0"
            title="หน้าก่อนหน้า (PageUp)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="font-mono text-[11px] px-2 text-slate-700 dark:text-slate-300">
            {currentPage} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            disabled={currentPage >= totalPages}
            onClick={() => {
              setCurrentPage((p) => Math.min(totalPages, p + 1))
              setSelectedRowIndex(0)
            }}
            className="h-6 w-6 p-0"
            title="หน้าถัดไป (PageDown)"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {/* Right: AS/400 Hotkey Actions */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={!activeCheque}
            onClick={() => activeCheque && handleOpenPreviewModal(activeCheque)}
            className="h-7 text-xs border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950 font-normal px-2.5"
          >
            ✎ ดูข้อมูล (F2)
          </Button>

          <Button
            size="sm"
            disabled={!activeCheque}
            onClick={() => activeCheque && handleOpenDepositModal(activeCheque)}
            className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-normal px-2.5 shadow-sm"
          >
            + นำฝากเช็ค (F1)
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={!activeCheque}
            onClick={() => activeCheque && handleOpenPreviewModal(activeCheque)}
            className="h-7 text-xs border-slate-300 dark:border-slate-700 font-normal px-2.5"
          >
            🖨 พิมพ์ (F8)
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => router.push("/receipts")}
            className="h-7 text-xs text-slate-600 hover:text-slate-900 font-normal px-2"
          >
            ⎋ ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ─── Modal 1: นำฝากเช็คเข้าบัญชีธนาคาร (Deposit Cheque - F1) ────────── */}
      <Dialog open={openDepositModal} onOpenChange={setOpenDepositModal}>
        <DialogContent className="max-w-lg p-0 overflow-hidden">
          <DialogHeader className="px-5 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-semibold flex items-center gap-2">
              <span className="font-mono text-xs bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-200">
                ARM220
              </span>
              นำฝากเช็คเข้าบัญชีธนาคาร (Deposit Cheque to Bank Account)
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="p-5 space-y-4 text-xs">
              {/* Cheque Info Card */}
              <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between border-b pb-2 border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="text-[11px] text-muted-foreground">เลขที่เช็ค:</span>
                    <span className="font-mono text-base font-bold text-blue-700 dark:text-blue-400 ml-2">
                      #{selectedCheque.cheque_no}
                    </span>
                  </div>
                  <div>
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 text-[10px]">
                      {selectedCheque.pay_in_type}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    ลูกค้า: <strong className="font-medium text-slate-800 dark:text-slate-200">{selectedCheque.customer_name}</strong>
                  </div>
                  <div>
                    รหัส: <span className="font-mono font-semibold">{selectedCheque.customer_code}</span>
                  </div>
                  <div>
                    ธนาคารเช็ค: <strong className="font-mono">{selectedCheque.bank_code}</strong> ({selectedCheque.bank_name || "-"})
                  </div>
                  <div>
                    วันที่หน้าเช็ค: <span className="font-mono font-semibold">{selectedCheque.cheque_date || "-"}</span>
                  </div>
                  <div>
                    ใบเสร็จอ้างอิง: <span className="font-mono">#{selectedCheque.receipt_no}</span>
                  </div>
                  <div>
                    วันที่รับเงิน: <span className="font-mono">{selectedCheque.receipt_date || "-"}</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">ยอดเงินหน้าเช็ค:</span>
                  <div className="text-right">
                    <span className="text-base font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(selectedCheque.amount)}
                    </span>{" "}
                    <span>บาท</span>
                  </div>
                </div>
                <div className="text-[10px] text-emerald-800 dark:text-emerald-400 italic text-right">
                  ({thaiBahtText(selectedCheque.amount)})
                </div>
              </div>

              {/* Deposit Inputs */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      วันที่นำฝาก / วันที่ตัดยอด <span className="text-red-500">*</span>
                    </label>
                    <AS400DatePicker
                      value={depositDate}
                      onChange={setDepositDate}
                      className="h-8 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-muted-foreground">ประเภทนำฝาก</label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDepositPayInType("L")}
                        className={cn(
                          "flex-1 h-8 text-xs rounded border transition-all",
                          depositPayInType === "L"
                            ? "bg-blue-600 text-white border-blue-600 font-medium"
                            : "bg-white dark:bg-slate-900 text-slate-700 border-slate-200"
                        )}
                      >
                        ในเขต (Local)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDepositPayInType("U")}
                        className={cn(
                          "flex-1 h-8 text-xs rounded border transition-all",
                          depositPayInType === "U"
                            ? "bg-blue-600 text-white border-blue-600 font-medium"
                            : "bg-white dark:bg-slate-900 text-slate-700 border-slate-200"
                        )}
                      >
                        ต่างจังหวัด
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      เข้าบัญชีธนาคารของบริษัท <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setBankLookupSearch("")
                        setOpenBankLookup(true)
                      }}
                      className="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5"
                    >
                      <Search className="w-2.5 h-2.5" /> เลือกบัญชีธนาคาร (F4)
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      value={depositBank}
                      onChange={(e) => setDepositBank(e.target.value.toUpperCase())}
                      maxLength={5}
                      placeholder="เช่น CBL"
                      className="h-8 w-24 text-xs font-mono uppercase font-bold text-blue-700"
                    />
                    <Input
                      readOnly
                      value={depositBankName}
                      placeholder=""
                      className="h-8 flex-1 text-xs bg-slate-50 dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">บันทึกช่วยจำ (หมายเหตุ)</label>
                  <Input
                    value={depositNotes}
                    onChange={(e) => setDepositNotes(e.target.value)}
                    maxLength={60}
                    placeholder=""
                    className="h-8 text-xs"
                  />
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {COMMON_DEPOSIT_REMARKS.map((txt) => (
                      <button
                        key={txt}
                        type="button"
                        onClick={() => setDepositNotes(txt)}
                        className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                      >
                        + {txt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="px-5 py-3 border-t bg-slate-50 dark:bg-slate-900 gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpenDepositModal(false)}
              className="h-8 text-xs"
            >
              ยกเลิก (F12 / Esc)
            </Button>
            <Button
              size="sm"
              disabled={submitting}
              onClick={handleSubmitDeposit}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-sm"
            >
              <Check className="w-3.5 h-3.5" />
              {submitting ? "กำลังบันทึก..." : "ยืนยันนำฝากเช็ค (F1 / Enter)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Modal 2: พิมพ์ / ดูตัวอย่างใบนำฝากเช็ค (Deposit Slip - F8) ──────── */}
      <Dialog open={openPreviewModal} onOpenChange={setOpenPreviewModal}>
        <DialogContent className="max-w-2xl p-0 overflow-hidden">
          <DialogHeader className="px-5 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="font-mono text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded border border-blue-200">
                  ARM220P
                </span>
                ใบนำฝากเช็คเข้าบัญชีธนาคาร (Cheque Deposit Slip)
              </span>
              {selectedCheque && (
                <span className="font-mono text-xs text-blue-700 font-bold mr-6">
                  เช็ค #{selectedCheque.cheque_no}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="p-5 overflow-y-auto max-h-[75vh]">
              <div
                id="cheque-deposit-slip"
                className="bg-amber-50/20 dark:bg-slate-950 font-mono text-slate-800 dark:text-slate-200 border-2 border-slate-700 dark:border-slate-600 p-6 rounded shadow-md text-xs space-y-4"
              >
                {/* Header */}
                <div className="text-center border-b pb-3 border-slate-400">
                  <h2 className="text-base font-bold tracking-wide">บริษัท ระยองอีซูซุเซลส์ จำกัด</h2>
                  <p className="text-[11px] text-muted-foreground">
                    สำนักงานใหญ่: 99 หมู่ 1 ต.เชิงเนิน อ.เมือง จ.ระยอง 21000
                  </p>
                  <h3 className="text-sm font-bold mt-2 text-slate-900 dark:text-slate-100">
                    ใบนำฝากเช็คเข้าบัญชีธนาคาร (CHEQUE DEPOSIT SLIP)
                  </h3>
                  <p className="text-[10px] text-muted-foreground font-mono">
                    [ต้นแบบ AS/400: ARM220P — BIKAM2 / CUSSRC]
                  </p>
                </div>

                {/* Slip Meta Info */}
                <div className="grid grid-cols-2 gap-3 text-[11px] bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded border border-slate-300 dark:border-slate-700">
                  <div className="space-y-1">
                    <div>
                      เลขที่เช็ค: <strong className="text-blue-700 text-sm">#{selectedCheque.cheque_no}</strong>
                    </div>
                    <div>
                      วันที่หน้าเช็ค: <strong>{selectedCheque.cheque_date || "-"}</strong>
                    </div>
                    <div>
                      ธนาคารเจ้าของเช็ค: <strong>{selectedCheque.bank_code}</strong> ({selectedCheque.bank_name || "-"})
                    </div>
                    <div>
                      ประเภทนำฝาก: <strong>{selectedCheque.pay_in_type}</strong>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div>
                      ลูกค้าผู้สั่งจ่าย: <strong>{selectedCheque.customer_code}</strong> — {selectedCheque.customer_name}
                    </div>
                    <div>
                      ใบเสร็จรับเงินอ้างอิง: <strong>#{selectedCheque.receipt_no}</strong> (ลงวันที่ {selectedCheque.receipt_date})
                    </div>
                    <div>
                      สถานะปัจจุบัน: <strong className="text-emerald-700">{selectedCheque.status}</strong>
                    </div>
                  </div>
                </div>

                {/* Deposit Account & Amount Table */}
                <table className="w-full text-left border-collapse text-xs border border-slate-400">
                  <thead className="bg-slate-100 dark:bg-slate-800 text-[11px] border-b border-slate-400">
                    <tr className="h-7">
                      <th className="px-2 border-r border-slate-300">เข้าบัญชีธนาคารของบริษัท</th>
                      <th className="w-32 px-2 text-center border-r border-slate-300">สาขา</th>
                      <th className="w-40 px-2 text-right font-bold">จำนวนเงินหน้าเช็ค (บาท)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200 dark:border-slate-800 h-8">
                      <td className="px-2 font-mono font-medium border-r border-slate-300">
                        {depositBank} — {depositBankName}
                      </td>
                      <td className="px-2 text-center font-mono border-r border-slate-300">
                        00 — สำนักงานใหญ่
                      </td>
                      <td className="px-2 text-right font-mono font-bold text-emerald-700 text-sm">
                        {formatCurrency(selectedCheque.amount)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 dark:bg-slate-800/80 font-bold border-t border-slate-400 h-8">
                      <td colSpan={2} className="px-3 border-r border-slate-300">
                        จำนวนเงินตัวอักษร:{" "}
                        <span className="italic font-normal text-[11px] text-slate-700 dark:text-slate-300">
                          ({thaiBahtText(selectedCheque.amount)})
                        </span>
                      </td>
                      <td className="px-2 text-right font-mono text-emerald-700 text-sm font-bold">
                        {formatCurrency(selectedCheque.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {/* Signatures */}
                <div className="grid grid-cols-3 gap-6 pt-6 text-center text-xs">
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <div>ผู้นำฝาก / เจ้าหน้าที่การเงิน</div>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <div>ผู้ตรวจสอบบัญชี</div>
                  </div>
                  <div className="space-y-8">
                    <div className="border-b border-dotted border-slate-400 w-3/4 mx-auto" />
                    <div>ผู้จัดการฝ่ายการเงินและบัญชี</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="px-5 py-3 border-t bg-slate-50 dark:bg-slate-900 gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setOpenPreviewModal(false)}
              className="h-8 text-xs"
            >
              ปิดหน้าต่าง (F12 / Esc)
            </Button>
            <Button
              size="sm"
              onClick={handlePrintSlip}
              className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              สั่งพิมพ์ใบนำฝาก (Print / F8)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Modal 3: Bank Lookup (SFLBNK - F4) ──────────────────────────────── */}
      <Dialog open={openBankLookup} onOpenChange={setOpenBankLookup}>
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col p-0">
          <DialogHeader className="px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
            <DialogTitle className="text-xs font-semibold flex items-center gap-2">
              <span className="font-mono bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[10px]">SFLBNK</span>
              เลือกบัญชีธนาคารของบริษัท (Bank Account Prompt - F4)
            </DialogTitle>
          </DialogHeader>

          <div className="p-3 border-b bg-white dark:bg-slate-900">
            <Input
              value={bankLookupSearch}
              onChange={(e) => setBankLookupSearch(e.target.value)}
              placeholder="ค้นหารหัส หรือชื่อธนาคาร/เลขที่บัญชี..."
              className="h-7 text-xs font-mono"
            />
          </div>

          <div className="flex-1 overflow-y-auto max-h-72 p-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] text-muted-foreground">
                <tr className="border-b h-7">
                  <th className="px-2 w-20">รหัส</th>
                  <th className="px-2">ชื่อธนาคาร / บัญชี</th>
                  <th className="w-16 px-2 text-center">เลือก</th>
                </tr>
              </thead>
              <tbody>
                {filteredBankLookupList.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-muted-foreground">
                      ไม่พบรหัสธนาคาร
                    </td>
                  </tr>
                ) : (
                  filteredBankLookupList.map((b) => (
                    <tr
                      key={b.bank_code}
                      onClick={() => {
                        setDepositBank(b.bank_code)
                        setDepositBankName(b.bank_name)
                        setOpenBankLookup(false)
                      }}
                      className="border-b hover:bg-blue-50/70 dark:hover:bg-blue-950/40 cursor-pointer h-7"
                    >
                      <td className="px-2 font-mono font-semibold text-blue-700">{b.bank_code}</td>
                      <td className="px-2 truncate max-w-xs">{b.bank_name}</td>
                      <td className="px-2 text-center">
                        <Button size="sm" variant="ghost" className="h-5 px-2 text-[10px] text-blue-600">
                          เลือก
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <DialogFooter className="px-4 py-2 border-t bg-slate-50 dark:bg-slate-900">
            <Button size="sm" variant="outline" onClick={() => setOpenBankLookup(false)} className="h-7 text-xs">
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
