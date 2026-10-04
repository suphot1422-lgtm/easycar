"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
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
  Play,
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Building2,
  PackageCheck,
  FileCheck2,
  SlidersHorizontal,
  Terminal,
  X,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"

// AGENTS.md Rule 12: Default 10 rows per page according to AS/400 screen standard
const PAGE_SIZE = 10

interface PendingSaleItem {
  company_code: string
  branch_code: string
  fiscal_year: number
  doc_no: number
  doc_code: string
  seq_no: number
  doc_date_raw: number
  doc_date_formatted: string
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  chassis_no: string
  qty: number
  unit_price: number
  total_amount: number
  unit_cost: number
  total_cost: number
  transfer_status: string
  key: string
}

interface ProcessedAnalysisItem {
  company_code: string
  branch_code: string
  fiscal_year: number
  latest_month: number
  customer_code: string
  customer_name: string
  product_code: string
  product_name: string
  chassis_no: string
  total_qty: number
  total_sales: number
  total_cost: number
  gross_profit: number
  status: string
}

interface BatchStatus {
  pending_count: number
  pending_amount: number
  processed_count: number
  processed_amount: number
  last_processed_date: string
  company_code: string
  company_name: string
  branch_code: string
  branch_name: string
  status_code: string
  status_text: string
}

export default function ARP110CPage() {
  const router = useRouter()

  // Parameters
  const [processDate, setProcessDate] = useState("26/01/26")
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [fiscalYear, setFiscalYear] = useState("26")

  // Active Tab: "pending" (BIKST3) | "processed" (BIKSM1)
  const [activeTab, setActiveTab] = useState<"pending" | "processed">("pending")

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState("")

  // Pagination (Rule 12: 10 rows per page)
  const [pendingPage, setPendingPage] = useState(1)
  const [processedPage, setProcessedPage] = useState(1)

  // Status & Data States
  const [status, setStatus] = useState<BatchStatus>({
    pending_count: 0,
    pending_amount: 0,
    processed_count: 0,
    processed_amount: 0,
    last_processed_date: "26/01/26",
    company_code: "99",
    company_name: "บ.ระยองอีซูซุเซลส์ จก.",
    branch_code: "00",
    branch_name: "สำนักงานใหญ่",
    status_code: "READY",
    status_text: "กำลังตรวจสอบสถานะ...",
  })

  const [pendingItems, setPendingItems] = useState<PendingSaleItem[]>([])
  const [processedItems, setProcessedItems] = useState<ProcessedAnalysisItem[]>([])
  const [loading, setLoading] = useState(false)

  // Selected row for keyboard navigation
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  // Batch Execution Dialogs
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [consoleOpen, setConsoleOpen] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const [batchResult, setBatchResult] = useState<{ success: boolean; message: string } | null>(null)

  // Toast message
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "error" } | null>(null)
  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToastMessage({ text, type })
    setTimeout(() => setToastMessage(null), 4000)
  }

  // ─── Fetch Status ──────────────────────────────────────────────────────────
  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/general-sales/arp110c/status?company_code=${companyCode}&branch_code=${branchCode}`)
      if (res.ok) {
        const data = await res.json()
        setStatus(data)
      }
    } catch (err) {
      console.error("Failed to fetch ARP110C status:", err)
    }
  }, [companyCode, branchCode])

  // ─── Fetch Pending Sales (BIKST3) ──────────────────────────────────────────
  const fetchPending = useCallback(async () => {
    try {
      setLoading(true)
      const queryParams = new URLSearchParams()
      queryParams.set("company_code", companyCode)
      if (branchCode) queryParams.set("branch_code", branchCode)
      if (searchTerm.trim()) queryParams.set("search", searchTerm.trim())

      const res = await fetch(`/api/v1/general-sales/arp110c/pending?${queryParams.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPendingItems(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch pending sales items:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, searchTerm])

  // ─── Fetch Processed Master (BIKSM1) ───────────────────────────────────────
  const fetchProcessed = useCallback(async () => {
    try {
      setLoading(true)
      const queryParams = new URLSearchParams()
      queryParams.set("company_code", companyCode)
      if (branchCode) queryParams.set("branch_code", branchCode)
      if (searchTerm.trim()) queryParams.set("search", searchTerm.trim())
      queryParams.set("limit", "100")

      const res = await fetch(`/api/v1/general-sales/arp110c/processed?${queryParams.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setProcessedItems(data.items || [])
      }
    } catch (err) {
      console.error("Failed to fetch processed analysis items:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, searchTerm])

  // Refresh all
  const refreshAll = useCallback(() => {
    fetchStatus()
    fetchPending()
    fetchProcessed()
  }, [fetchStatus, fetchPending, fetchProcessed])

  useEffect(() => {
    refreshAll()
  }, [refreshAll])

  // Filtered views
  const filteredPending = useMemo(() => {
    if (!searchTerm.trim()) return pendingItems
    const q = searchTerm.toLowerCase()
    return pendingItems.filter(
      (it) =>
        it.doc_no.toString().includes(q) ||
        it.customer_code.toLowerCase().includes(q) ||
        it.customer_name.toLowerCase().includes(q) ||
        it.product_code.toLowerCase().includes(q) ||
        it.product_name.toLowerCase().includes(q) ||
        it.chassis_no.toLowerCase().includes(q)
    )
  }, [pendingItems, searchTerm])

  const filteredProcessed = useMemo(() => {
    if (!searchTerm.trim()) return processedItems
    const q = searchTerm.toLowerCase()
    return processedItems.filter(
      (it) =>
        it.customer_code.toLowerCase().includes(q) ||
        it.customer_name.toLowerCase().includes(q) ||
        it.product_code.toLowerCase().includes(q) ||
        it.product_name.toLowerCase().includes(q) ||
        it.chassis_no.toLowerCase().includes(q)
    )
  }, [processedItems, searchTerm])

  // Paginated Slices
  const pendingTotalPages = Math.max(1, Math.ceil(filteredPending.length / PAGE_SIZE))
  const paginatedPending = useMemo(() => {
    const start = (pendingPage - 1) * PAGE_SIZE
    return filteredPending.slice(start, start + PAGE_SIZE)
  }, [filteredPending, pendingPage])

  const processedTotalPages = Math.max(1, Math.ceil(filteredProcessed.length / PAGE_SIZE))
  const paginatedProcessed = useMemo(() => {
    const start = (processedPage - 1) * PAGE_SIZE
    return filteredProcessed.slice(start, start + PAGE_SIZE)
  }, [filteredProcessed, processedPage])

  // ─── Execute Batch Transfer (ARP110C) ──────────────────────────────────────
  const handleExecuteBatch = async () => {
    setConfirmModalOpen(false)
    setProcessing(true)
    setConsoleOpen(true)
    setBatchResult(null)

    const initialLogs = [
      "ARP110C: INITIALIZING BATCH SALES POSTING (SALSRC/ARP110C)...",
      `ARP110C: PARAMS COMPANY=${companyCode}, BRANCH=${branchCode}, DATE=${processDate}`,
      "ARP110C: CLEARING WORK FILES (BIKSM1, BIKSM2, BIKSM3, BIKSW1-3)...",
      "ARP110C: CALLING PGM(ARP11A)... UPDATING BIKST3 FLAGS... SUCCESS",
      "ARP110C: CALLING PGM(ARP110)... EXTRACTING BIKST3 SALES TRANSACTIONS...",
      "ARP110C: CALLING PGM(ARP111)... CALCULATING REVENUE BY PRODUCT...",
      "ARP110C: CALLING PGM(ARP112)... CALCULATING SALES BY CUSTOMER...",
      "ARP110C: CALLING PGM(ARP113)... UPDATING SALES MASTER BIKSM1-3...",
    ]
    setLogs(initialLogs)

    try {
      const res = await fetch("/api/v1/general-sales/arp110c/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          process_date: processDate,
          company_code: companyCode,
          branch_code: branchCode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "เกิดข้อผิดพลาดในการประมวลผล")

      setBatchResult({ success: true, message: data.message })
      setLogs((prev) => [
        ...prev,
        `ARP110C: PROCESSED ${data.processed_records} SALES RECORDS INTO BIKSM1 (TOTAL: ฿${Number(data.total_amount || 0).toLocaleString()}).`,
        "ARP110C: UPDATED BIKST3 CONVERSION STATUS (CNVST3='Y').",
        "ARP110C: BATCH COMPLETED WITH STATUS 0 (SUCCESS).",
      ])
      showToast(data.message, "success")
      refreshAll()
    } catch (err: any) {
      setBatchResult({ success: false, message: err.message })
      setLogs((prev) => [...prev, `ARP110C: ERROR: ${err.message}`])
      showToast(err.message, "error")
    } finally {
      setProcessing(false)
    }
  }

  // ─── Reset Batch (Testing Helper matching CLRPFM) ──────────────────────────
  const handleResetBatch = async () => {
    setResetModalOpen(false)
    setProcessing(true)
    try {
      const res = await fetch("/api/v1/general-sales/arp110c/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถรีเซ็ตได้")
      showToast(data.message, "success")
      setLogs([])
      setBatchResult(null)
      refreshAll()
    } catch (err: any) {
      showToast(err.message, "error")
    } finally {
      setProcessing(false)
    }
  }

  // ─── Export to Excel ───────────────────────────────────────────────────────
  const handleExportExcel = () => {
    if (activeTab === "pending") {
      if (!filteredPending.length) return
      exportReportToExcel({
        reportCode: "ARP110C",
        reportTitle: "รายงานรายการขายรอโอนเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (BIKST3 Pending)",
        params: {
          "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
          "สาขา": "00 — สำนักงานใหญ่",
          "วันที่ตัดรอบ": processDate,
        },
        headers: [
          "เลขที่เอกสาร",
          "วันที่",
          "รหัสลูกค้า",
          "ชื่อลูกค้า",
          "รหัสสินค้า",
          "ชื่อสินค้า / รุ่น",
          "เลขคัสซี / ตัวถัง",
          "จำนวน",
          "ราคา/หน่วย",
          "ยอดเงินรวม (บาท)",
          "ต้นทุนรวม (บาท)",
          "สถานะ",
        ],
        rows: filteredPending.map((it) => [
          it.doc_no,
          it.doc_date_formatted,
          it.customer_code,
          it.customer_name,
          it.product_code,
          it.product_name,
          it.chassis_no,
          it.qty,
          it.unit_price,
          it.total_amount,
          it.total_cost,
          "รอโอนเข้าวิเคราะห์",
        ]),
        summary: {
          "จำนวนรายการ": `${filteredPending.length} รายการ`,
          "ยอดเงินรวม (บาท)": status.pending_amount,
        },
      })
    } else {
      if (!filteredProcessed.length) return
      exportReportToExcel({
        reportCode: "ARP110C",
        reportTitle: "รายงานแฟ้มข้อมูลระบบวิเคราะห์ขาย (BIKSM1 Processed Master)",
        params: {
          "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
          "สาขา": "00 — สำนักงานใหญ่",
          "ปีงบประมาณ": fiscalYear,
        },
        headers: [
          "รหัสสินค้า",
          "ชื่อสินค้า / รุ่น",
          "รหัสลูกค้า",
          "ชื่อลูกค้า",
          "เลขคัสซี",
          "ปี (พ.ศ.)",
          "จำนวนสะสม",
          "ยอดขายสะสม (บาท)",
          "ต้นทุนสะสม (บาท)",
          "กำไรขั้นต้น (บาท)",
          "สถานะ",
        ],
        rows: filteredProcessed.map((it) => [
          it.product_code,
          it.product_name,
          it.customer_code,
          it.customer_name,
          it.chassis_no,
          it.fiscal_year,
          it.total_qty,
          it.total_sales,
          it.total_cost,
          it.gross_profit,
          "โอนเข้าวิเคราะห์แล้ว",
        ]),
        summary: {
          "จำนวนรายการ": `${filteredProcessed.length} รายการ`,
          "ยอดขายสะสมรวม (บาท)": status.processed_amount,
        },
      })
    }
  }

  // ─── Global Keyboard Shortcuts Listener ────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (confirmModalOpen || resetModalOpen) {
        if (e.key === "F12" || e.key === "Escape") {
          e.preventDefault()
          setConfirmModalOpen(false)
          setResetModalOpen(false)
        }
        return
      }

      if (e.key === "F10") {
        e.preventDefault()
        if (status.pending_count > 0 && !processing) {
          setConfirmModalOpen(true)
        } else if (status.pending_count === 0) {
          showToast("ไม่มีรายการขายรอโอนเข้าแฟ้มวิเคราะห์", "error")
        }
      } else if (e.key === "F9") {
        e.preventDefault()
        setResetModalOpen(true)
      } else if (e.key === "F5") {
        e.preventDefault()
        refreshAll()
      } else if (e.key === "F8") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/general-sales")
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [confirmModalOpen, resetModalOpen, status.pending_count, processing, refreshAll, router, handleExportExcel])

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={cn(
            "fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium transition-all duration-300 animate-in fade-in slide-in-from-top-2",
            toastMessage.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/80 border-emerald-300 text-emerald-800 dark:text-emerald-200"
              : "bg-red-50 dark:bg-red-950/80 border-red-300 text-red-800 dark:text-red-200"
          )}
        >
          {toastMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-red-600" />
          )}
          <span>{toastMessage.text}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ─── Top Header Banner (Exact AS/400 Standard - ARM120C / ARM150C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-900 text-white hover:bg-slate-800 shadow-sm">
            ARP110C
          </Badge>
          <span className="font-bold text-sm text-slate-800 dark:text-slate-200">
            รายการขายสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์ขาย (Post Sales Transactions)
          </span>
          <span className="text-xs text-muted-foreground hidden md:inline">
            [AS/400 CL: SALSRC/ARP110C • BIKST3 → BIKSM1-3]
          </span>
        </div>

        {/* Company & Branch Standard */}
        <div className="flex items-center gap-3 text-xs">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 text-slate-700 dark:text-slate-300">
            <Building2 className="h-3 w-3 text-slate-500" />
            <span>99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</span>
            <span className="font-mono text-[10px] text-slate-400">งวด 01/26 (ปี 2569)</span>
          </div>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 text-slate-600 gap-1 border-slate-300 cursor-pointer"
            onClick={refreshAll}
            disabled={loading}
            title="รีเฟรชข้อมูล (F5)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin text-blue-600")} />
            <span className="hidden sm:inline">รีเฟรช (F5)</span>
          </Button>
        </div>
      </div>

      {/* ─── Parameter Strip & Metrics (AS/400 Gold Standard - APP110C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs flex-wrap gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-muted-foreground font-semibold flex items-center gap-1 text-[11px]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
            เงื่อนไขประมวลผล:
          </span>

          {/* บริษัท / สาขา */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">บริษัท:</span>
            <div className="px-2 py-0.5 bg-background border border-border rounded font-mono font-bold text-red-700 dark:text-red-400 text-xs">
              99 <span className="text-[11px] font-normal text-muted-foreground ml-1">บ.ระยองอีซูซุเซลส์ จก.</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">สาขา:</span>
            <div className="px-2 py-0.5 bg-background border border-border rounded font-mono font-bold text-red-700 dark:text-red-400 text-xs">
              00 <span className="text-[11px] font-normal text-muted-foreground ml-1">สำนักงานใหญ่</span>
            </div>
          </div>

          {/* ปีงบประมาณ */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">ปี พ.ศ.:</span>
            <Input
              value={fiscalYear}
              maxLength={2}
              onChange={(e) => setFiscalYear(e.target.value)}
              onFocus={(e) => e.target.select()}
              className="w-12 h-7 text-xs font-mono bg-background border-border px-1 text-center font-bold"
            />
          </div>

          {/* วันที่ตัดรอบ */}
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground">วันที่ตัดรอบ:</span>
            <div className="w-28">
              <AS400DatePicker
                value={processDate}
                onChange={(val) => setProcessDate(val)}
                className="h-7 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Right: Summary Metric Badges */}
        <div className="flex items-center gap-2 text-xs">
          {/* Pill 1: รอโอน */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200">
            <PackageCheck className="w-3.5 h-3.5 text-amber-600" />
            <span>รอโอน:</span>
            <strong className="font-mono text-sm text-amber-700 dark:text-amber-400">{status.pending_count}</strong>
            <span className="text-[11px] text-amber-700/80">รายการ</span>
            <span className="font-mono font-bold text-amber-800 dark:text-amber-300 ml-1">
              (฿{status.pending_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })})
            </span>
          </div>

          {/* Pill 2: ในแฟ้มวิเคราะห์ */}
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200">
            <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>ในแฟ้มวิเคราะห์:</span>
            <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">{status.processed_count}</strong>
            <span className="text-[11px] text-emerald-700/80">รายการ</span>
          </div>

          {/* Pill 3: Batch Status */}
          <Badge
            variant="outline"
            className={cn(
              "h-6 text-[11px] px-2 font-medium",
              status.pending_count > 0
                ? "border-amber-300 text-amber-800 bg-amber-100/50 dark:bg-amber-950/40 dark:text-amber-300"
                : "border-emerald-300 text-emerald-800 bg-emerald-100/50 dark:bg-emerald-950/40 dark:text-emerald-300"
            )}
          >
            {status.status_text}
          </Badge>
        </div>
      </div>

      {/* ─── Dual Tabs Strip (APP110C Standard) ─────────────────────────────── */}
      <div className="flex items-center justify-between border-b border-border/60 px-3 pt-2 bg-muted/10 shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab("pending")}
            className={cn(
              "pb-2 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer",
              activeTab === "pending"
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <span>รายการขายสินค้าที่รอประมวลผล (BIKST3)</span>
            <Badge
              variant="secondary"
              className={cn(
                "text-xs font-mono py-0 h-4.5",
                activeTab === "pending"
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 font-bold"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {filteredPending.length}
            </Badge>
          </button>

          <button
            onClick={() => setActiveTab("processed")}
            className={cn(
              "pb-2 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer",
              activeTab === "processed"
                ? "border-blue-600 text-blue-600 dark:text-blue-400"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            <span>แฟ้มข้อมูลระบบวิเคราะห์ขาย (BIKSM1 Master)</span>
            <Badge
              variant="secondary"
              className={cn(
                "text-xs font-mono py-0 h-4.5",
                activeTab === "processed"
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 font-bold"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {filteredProcessed.length}
            </Badge>
          </button>
        </div>

        {/* Quick Filter: Search Input */}
        <div className="flex items-center gap-2 pb-1.5">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="ค้นหาเลขที่, ลูกค้า, สินค้า, คัสซี..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-7 pl-8 text-xs bg-background"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-2 top-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ─── Main Subfile Table Container ──────────────────────────────────── */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card shadow-sm">
          {activeTab === "pending" ? (
            /* Tab 1: Pending Sales Table (BIKST3) */
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border/80">
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                    #
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                    เลขที่เอกสาร
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">
                    วันที่
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[180px]">
                    ชื่อลูกค้า
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                    รหัสสินค้า
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[160px]">
                    ชื่อสินค้า / รุ่น
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-44 font-mono">
                    เลขคัสซี / ตัวถัง
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-16 text-center font-mono">
                    จำนวน
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                    ราคา/หน่วย
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                    ยอดเงินรวม (บาท)
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">
                    สถานะ
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span className="text-xs">กำลังโหลดรายการขายที่รอประมวลผล...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedPending.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                        <span className="text-sm font-medium">ไม่มีรายการขายรอประมวลผล</span>
                        <span className="text-xs text-muted-foreground">
                          ข้อมูลการขายใน BIKST3 ได้รับการโอนเข้าแฟ้มวิเคราะห์เรียบร้อยทั้งหมดแล้ว
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedPending.map((item, idx) => {
                    const isSelected = item.key === selectedKey
                    return (
                      <TableRow
                        key={item.key}
                        onClick={() => setSelectedKey(item.key)}
                        className={cn(
                          "h-8 py-1 px-2.5 text-xs border-b border-border/60 hover:bg-muted/50 cursor-pointer select-none transition-colors",
                          isSelected && "bg-blue-50 dark:bg-blue-950/40 ring-1 ring-blue-500/40 font-medium"
                        )}
                      >
                        <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-[11px] text-muted-foreground">
                          {(pendingPage - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {item.doc_no}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-muted-foreground">
                          {item.doc_date_formatted}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono text-muted-foreground">
                          {item.customer_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-medium truncate max-w-[200px]" title={item.customer_name}>
                          {item.customer_name}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono font-semibold">
                          {item.product_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 truncate max-w-[180px]" title={item.product_name}>
                          {item.product_name}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono text-[11px]">
                          {item.chassis_no || "-"}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-center font-mono font-bold">
                          {item.qty}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-right font-mono">
                          {formatCurrency(item.unit_price)}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(item.total_amount)}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-center">
                          <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 text-[10px] px-1.5 py-0.5 gap-1">
                            <Clock className="h-3 w-3" />
                            รอโอน
                          </Badge>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          ) : (
            /* Tab 2: Processed Sales Analysis Master (BIKSM1) */
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border/80">
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">
                    #
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">
                    รหัสสินค้า
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[180px]">
                    ชื่อสินค้า / รุ่น
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">
                    รหัสลูกค้า
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 min-w-[180px]">
                    ชื่อลูกค้า
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-44 font-mono">
                    เลขคัสซี / ตัวถัง
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center font-mono">
                    ปี (พ.ศ.)
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center font-mono">
                    จำนวนสะสม
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                    ยอดขายสะสม
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                    ต้นทุนสะสม
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">
                    กำไรขั้นต้น
                  </TableHead>
                  <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">
                    สถานะ
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span className="text-xs">กำลังโหลดข้อมูลแฟ้มวิเคราะห์ขาย...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedProcessed.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <SlidersHorizontal className="h-8 w-8 text-slate-300" />
                        <span className="text-sm font-medium">ยังไม่มีข้อมูลในแฟ้มวิเคราะห์ขาย (BIKSM1)</span>
                        <span className="text-xs text-muted-foreground">
                          กดปุ่ม &quot;ประมวลผล (F10)&quot; เพื่อนำส่งรายการขายเข้าสู่แฟ้มวิเคราะห์
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedProcessed.map((item, idx) => (
                    <TableRow
                      key={`${item.product_code}-${item.customer_code}-${item.chassis_no}`}
                      className="h-8 py-1 px-2.5 text-xs border-b border-border/60 hover:bg-muted/50 cursor-pointer select-none"
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-[11px] text-muted-foreground">
                        {(processedPage - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {item.product_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[200px]" title={item.product_name}>
                        {item.product_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-muted-foreground">
                        {item.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-medium truncate max-w-[200px]" title={item.customer_name}>
                        {item.customer_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-[11px]">
                        {item.chassis_no || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono font-semibold">
                        {item.fiscal_year}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono font-bold">
                        {item.total_qty}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(item.total_sales)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono text-muted-foreground">
                        {formatCurrency(item.total_cost)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-blue-700 dark:text-blue-400">
                        {formatCurrency(item.gross_profit)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0.5 gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          โอนแล้ว
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* ─── Execution Log Drawer / Console (Collapsible) ───────────────────── */}
      {logs.length > 0 && consoleOpen && (
        <div className="border-t border-border/80 bg-slate-950 text-slate-100 text-xs shrink-0 max-h-48 overflow-hidden flex flex-col">
          <div className="px-3 py-1 bg-slate-900 border-b border-slate-800 flex items-center justify-between font-mono text-[11px]">
            <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
              <Terminal className="h-3.5 w-3.5" />
              AS/400 Job Console Log: ARP110C (SALSRC)
            </span>
            <div className="flex items-center gap-2">
              {batchResult && (
                <Badge
                  className={cn(
                    "text-[10px] px-1.5 py-0 font-mono",
                    batchResult.success ? "bg-emerald-600" : "bg-red-600"
                  )}
                >
                  {batchResult.success ? "STATUS: SUCCESS (0)" : "STATUS: ERROR (1)"}
                </Badge>
              )}
              <button
                onClick={() => setConsoleOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                title="ปิดหน้าต่าง Console"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="p-2 font-mono text-[11px] space-y-0.5 overflow-y-auto max-h-40 leading-relaxed text-slate-300">
            {logs.map((log, i) => (
              <div key={i} className="flex gap-1.5">
                <span className="text-slate-600 select-none">&gt;</span>
                <span
                  className={cn(
                    log.includes("SUCCESS") || log.includes("COMPLETED")
                      ? "text-emerald-400 font-semibold"
                      : log.includes("ERROR")
                      ? "text-rose-400 font-semibold"
                      : ""
                  )}
                >
                  {log}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── Bottom Sticky Footer (Exact AS/400 Standard - ARM120C / ARM150C Blueprint) ─── */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        {/* Left: Summary Metrics */}
        <div className="flex items-center gap-3 text-muted-foreground flex-wrap">
          <span>
            รวมทั้งหมด: <strong className="text-foreground font-mono">{activeTab === "pending" ? filteredPending.length : filteredProcessed.length}</strong> รายการ
          </span>
          <span>•</span>
          <span className="text-amber-700">
            รอโอน: <strong className="font-mono">{status.pending_count}</strong>
          </span>
          <span>•</span>
          <span className="text-emerald-700">
            ในแฟ้มวิเคราะห์: <strong className="font-mono">{status.processed_count}</strong>
          </span>
          <span>•</span>
          <span>
            ยอดเงินสุทธิรวม:{" "}
            <strong className="text-emerald-800 font-mono font-semibold">
              {formatCurrency(activeTab === "pending" ? status.pending_amount : status.processed_amount)}
            </strong>{" "}
            บาท
          </span>
        </div>

        {/* Center: Pagination controls */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
            onClick={() => {
              if (activeTab === "pending") setPendingPage((p) => Math.max(1, p - 1))
              else setProcessedPage((p) => Math.max(1, p - 1))
            }}
            disabled={activeTab === "pending" ? pendingPage <= 1 : processedPage <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1">
            {activeTab === "pending" ? `${pendingPage} / ${pendingTotalPages}` : `${processedPage} / ${processedTotalPages}`}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground cursor-pointer"
            onClick={() => {
              if (activeTab === "pending") setPendingPage((p) => Math.min(pendingTotalPages, p + 1))
              else setProcessedPage((p) => Math.min(processedTotalPages, p + 1))
            }}
            disabled={activeTab === "pending" ? pendingPage >= pendingTotalPages : processedPage >= processedTotalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right: Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-7 text-xs px-2.5 gap-1 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            onClick={() => setConfirmModalOpen(true)}
            disabled={processing || status.pending_count === 0}
            title="เริ่มประมวลผลนำส่งข้อมูล (F10)"
          >
            {processing ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            ประมวลผล (F10)
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2 gap-1 border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
            onClick={() => setResetModalOpen(true)}
            title="รีเซ็ตสถานะการโอนข้อมูล (F9)"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            รีเซ็ต (F9)
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300 cursor-pointer"
            onClick={handleExportExcel}
            title="พิมพ์รายงานสรุป (F8)"
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์รายงาน (F8)
          </Button>

          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>

          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
            onClick={() => router.push("/general-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* ─── Confirm Execution Modal (F10) ─────────────────────────────────── */}
      <Dialog open={confirmModalOpen} onOpenChange={setConfirmModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Play className="h-5 w-5 text-emerald-600 fill-current" />
              ยืนยันการประมวลผลนำส่งข้อมูลการขาย (ARP110C)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-slate-600 dark:text-slate-400">
            <p>คุณต้องการเริ่มการประมวลผลนำส่งข้อมูลการขายเข้าแฟ้มข้อมูลระบบวิเคราะห์ขายใช่หรือไม่?</p>
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5 font-mono">
              <div className="flex justify-between">
                <span className="text-muted-foreground">บริษัท / สาขา:</span>
                <strong className="text-foreground">99 / 00 (สำนักงานใหญ่)</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">วันที่ตัดรอบ:</span>
                <strong className="text-foreground">{processDate}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">จำนวนรายการรอโอน:</span>
                <strong className="text-amber-700 dark:text-amber-400">{status.pending_count} รายการ</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">มูลค่ารวมทั้งสิ้น:</span>
                <strong className="text-emerald-700 dark:text-emerald-400">฿{formatCurrency(status.pending_amount)}</strong>
              </div>
              <div className="flex justify-between pt-1 border-t border-border/60">
                <span className="text-muted-foreground">แฟ้มข้อมูลปลายทาง:</span>
                <span className="text-blue-700 dark:text-blue-400 font-bold">BIKSM1, BIKSM2, BIKSM3</span>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground italic">
              * ระบบจะรวมยอดขายตามสินค้า, ลูกค้า, งวดเวลา และปรับปรุงสถานะการโอนใน BIKST3
            </p>
          </div>

          <DialogFooter className="pt-2 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmModalOpen(false)}
              disabled={processing}
              className="h-8 text-xs border-slate-300 cursor-pointer"
            >
              ยกเลิก (F12)
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteBatch}
              disabled={processing}
              className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
            >
              {processing && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
              ยืนยันเริ่มประมวลผล (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─── Reset Confirmation Modal (F9) ─────────────────────────────────── */}
      <Dialog open={resetModalOpen} onOpenChange={setResetModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              ยืนยันรีเซ็ตสถานะการประมวลผล (ARP110C)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs text-slate-600 dark:text-slate-400">
            <p>คุณต้องการรีเซ็ตสถานะการโอนข้อมูลของ BIKST3 และล้างแฟ้มวิเคราะห์ขาย (BIKSM1) ใช่หรือไม่?</p>
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-900/60 space-y-1">
              <div>• แฟ้มข้อมูล BIKST3 จะถูกเปลี่ยนสถานะเป็น &quot;รอโอน (P)&quot; ทั้งหมด</div>
              <div>• แฟ้มข้อมูลวิเคราะห์ขาย BIKSM1 จะถูกล้างข้อมูล (Clear Member ตามคำสั่ง CLRPFM)</div>
              <div>• ช่วยให้สามารถทดสอบการประมวลผลซ้ำได้ทุกเมื่อ</div>
            </div>
          </div>

          <DialogFooter className="pt-2 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetModalOpen(false)}
              disabled={processing}
              className="h-8 text-xs border-slate-300 cursor-pointer"
            >
              ยกเลิก (F12)
            </Button>
            <Button
              size="sm"
              onClick={handleResetBatch}
              disabled={processing}
              className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer"
            >
              {processing && <RefreshCw className="h-3 w-3 mr-1 animate-spin" />}
              ยืนยันรีเซ็ตข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
