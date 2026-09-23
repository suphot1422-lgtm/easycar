"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  Play,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  Database,
  ArrowRight,
  SlidersHorizontal,
  Layers,
  Filter,
  CheckSquare,
  Square,
  FileCheck2,
  TrendingUp,
  PackageCheck,
  Building2,
  GitBranch,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { as400SortCompare } from "@/lib/utils"

// ─────────────────────────────────────────────────────────────
// Interfaces (ตรงตาม schema BIKPT1 & BIKMP3 ใน PostgreSQL iszdta)
// ─────────────────────────────────────────────────────────────
interface ReceiptItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  vendor_code: string
  vendor_name: string
  item_code: string
  item_name: string
  received_qty: number
  unit_price: number
  total_amount: number
  transfer_status: string
  key: string
}

interface BatchStatus {
  pending_count: number
  pending_amount: number
  processed_count: number
  processed_amount: number
  total_receipts: number
  master_analysis_count: number
  master_analysis_amount: number
  last_processed_date: string
  status_code: string
  status_text: string
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 10

export default function APP110CPage() {
  const router = useRouter()

  // ── Filters & Parameters ──
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [fiscalYear, setFiscalYear] = useState("26")
  const [cutoffDate, setCutoffDate] = useState("")

  // ── Active Tab: "pending" | "processed" ──
  const [activeTab, setActiveTab] = useState<"pending" | "processed">("pending")

  // ── Data States ──
  const [status, setStatus] = useState<BatchStatus>({
    pending_count: 0,
    pending_amount: 0,
    processed_count: 0,
    processed_amount: 0,
    total_receipts: 0,
    master_analysis_count: 0,
    master_analysis_amount: 0,
    last_processed_date: "",
    status_code: "READY",
    status_text: "กำลังตรวจสอบสถานะ...",
  })

  const [pendingItems, setPendingItems] = useState<ReceiptItem[]>([])
  const [processedItems, setProcessedItems] = useState<ReceiptItem[]>([])
  const [processedTotal, setProcessedTotal] = useState(0)
  const [processedTotalAmount, setProcessedTotalAmount] = useState(0)

  // ── Selection State for Pending Items ──
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())

  // ── UI States ──
  const [loading, setLoading] = useState(false)
  const [pendingSearch, setPendingSearch] = useState("")
  const [processedSearch, setProcessedSearch] = useState("")
  const [docFilter, setDocFilter] = useState("ALL")

  // ── Pagination States (Rule 12: 10 rows per page) ──
  const [pendingPage, setPendingPage] = useState(1)
  const [processedPage, setProcessedPage] = useState(1)

  // ── Batch Process Dialog & Execution ──
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [processStep, setProcessStep] = useState("")
  const [processProgress, setProcessProgress] = useState(0)
  const [resultMessage, setResultMessage] = useState<string | null>(null)
  const [resultSuccess, setResultSuccess] = useState(true)

  // ─────────────────────────────────────────────────────────────
  // Fetch Status
  // ─────────────────────────────────────────────────────────────
  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/purchasing/app110c/status`)
      if (res.ok) {
        const data = await res.json()
        setStatus(data)
      }
    } catch (err) {
      console.error("Failed to fetch APP110C status:", err)
    }
  }, [])

  // ─────────────────────────────────────────────────────────────
  // Fetch Pending Receipts (BIKPT1)
  // ─────────────────────────────────────────────────────────────
  const fetchPending = useCallback(async () => {
    try {
      setLoading(true)
      const queryParams = new URLSearchParams()
      if (companyCode.trim()) queryParams.set("company_code", companyCode.trim())
      if (branchCode.trim()) queryParams.set("branch_code", branchCode.trim())
      if (pendingSearch.trim()) queryParams.set("search", pendingSearch.trim())

      const res = await fetch(`${API_BASE}/api/purchasing/app110c/pending?${queryParams.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPendingItems(data.items || [])
        // Default select all pending items
        const allK = new Set<string>((data.items || []).map((x: ReceiptItem) => x.key))
        setSelectedKeys(allK)
      }
    } catch (err) {
      console.error("Failed to fetch pending items:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, pendingSearch])

  // ─────────────────────────────────────────────────────────────
  // Fetch Processed Master History (BIKMP3)
  // ─────────────────────────────────────────────────────────────
  const fetchProcessed = useCallback(async () => {
    try {
      setLoading(true)
      const queryParams = new URLSearchParams()
      queryParams.set("limit", "100")
      queryParams.set("offset", String((processedPage - 1) * 100))
      if (companyCode.trim()) queryParams.set("company_code", companyCode.trim())
      if (branchCode.trim()) queryParams.set("branch_code", branchCode.trim())
      if (processedSearch.trim()) queryParams.set("search", processedSearch.trim())
      if (docFilter !== "ALL") queryParams.set("doc_code", docFilter)

      const res = await fetch(`${API_BASE}/api/purchasing/app110c/processed?${queryParams.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setProcessedItems(data.items || [])
        setProcessedTotal(data.total || 0)
        setProcessedTotalAmount(data.total_amount || 0)
      }
    } catch (err) {
      console.error("Failed to fetch processed items:", err)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, processedSearch, docFilter, processedPage])

  // Initial Load
  useEffect(() => {
    fetchStatus()
    fetchPending()
    fetchProcessed()
  }, [fetchStatus, fetchPending, fetchProcessed])

  // ─────────────────────────────────────────────────────────────
  // Keyboard Shortcuts (F10=Process, F5=Refresh, F9=Reset, F3=Exit)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F10" || (e.key === "Enter" && e.ctrlKey)) {
        e.preventDefault()
        if (pendingItems.length > 0 && !processing) {
          setConfirmModalOpen(true)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchStatus()
        fetchPending()
        fetchProcessed()
      } else if (e.key === "F9") {
        e.preventDefault()
        setResetModalOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/purchasing")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [pendingItems.length, processing, fetchStatus, fetchPending, fetchProcessed, router])

  // ─────────────────────────────────────────────────────────────
  // Execute Batch Transfer (APP110C)
  // ─────────────────────────────────────────────────────────────
  const handleExecuteBatch = async () => {
    try {
      setProcessing(true)
      setProcessStep("กำลังเตรียมความพร้อมแฟ้มข้อมูลวิเคราะห์จัดซื้อ (APP11A)...")
      setProcessProgress(20)

      await new Promise((r) => setTimeout(r, 600))
      setProcessStep("กำลังประมวลผลโอนรายการรับสินค้าเข้าสู่ BIKMP3 (APP110)...")
      setProcessProgress(50)

      let numericCutoff: number | null = null
      if (cutoffDate.trim()) {
        const digits = cutoffDate.replace(/[^0-9]/g, "")
        if (digits.length === 6) {
          // DDMMYY -> YYMMDD
          const dd = digits.substring(0, 2)
          const mm = digits.substring(2, 4)
          const yy = digits.substring(4, 6)
          numericCutoff = parseInt(`${yy}${mm}${dd}`, 10)
        }
      }

      const payload = {
        company_code: companyCode.trim(),
        branch_code: branchCode.trim(),
        fiscal_year: fiscalYear ? parseInt(fiscalYear, 10) : 26,
        cutoff_date: numericCutoff,
        selected_keys: Array.from(selectedKeys),
      }

      const res = await fetch(`${API_BASE}/api/purchasing/app110c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      setProcessStep("กำลังปรับปรุงสรุปยอดรายเดือนและแฟ้มสถิติ (APP111-APP118)...")
      setProcessProgress(80)
      await new Promise((r) => setTimeout(r, 500))

      const data = await res.json()
      setProcessProgress(100)
      setProcessing(false)
      setConfirmModalOpen(false)

      if (data.success) {
        setResultSuccess(true)
        setResultMessage(data.message || "ประมวลผลโอนข้อมูลสำเร็จ")
        // Refresh all data
        fetchStatus()
        fetchPending()
        fetchProcessed()
        setActiveTab("processed")
      } else {
        setResultSuccess(false)
        setResultMessage(data.detail || "เกิดข้อผิดพลาดในการประมวลผล")
      }
    } catch (err: any) {
      setProcessing(false)
      setConfirmModalOpen(false)
      setResultSuccess(false)
      setResultMessage(`เกิดข้อผิดพลาด: ${err.message}`)
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Reset Status Action (F9)
  // ─────────────────────────────────────────────────────────────
  const handleResetStatus = async () => {
    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/purchasing/app110c/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      setProcessing(false)
      setResetModalOpen(false)

      if (data.success) {
        setResultSuccess(true)
        setResultMessage(data.message || "รีเซ็ตสถานะสำเร็จ")
        fetchStatus()
        fetchPending()
        fetchProcessed()
        setActiveTab("pending")
      } else {
        setResultSuccess(false)
        setResultMessage(data.detail || "เกิดข้อผิดพลาดในการรีเซ็ต")
      }
    } catch (err: any) {
      setProcessing(false)
      setResetModalOpen(false)
      setResultSuccess(false)
      setResultMessage(`เกิดข้อผิดพลาด: ${err.message}`)
    }
  }

  // ─────────────────────────────────────────────────────────────
  // Filter & Sort: Pending Items (Rule 6 EBCDIC)
  // ─────────────────────────────────────────────────────────────
  const filteredPending = useMemo(() => {
    let list = [...pendingItems]
    if (docFilter !== "ALL") {
      list = list.filter((x) => x.doc_code === docFilter)
    }
    return list.sort((a, b) => {
      const cmpA = `${a.doc_code}|${a.doc_no}`
      const cmpB = `${b.doc_code}|${b.doc_no}`
      return as400SortCompare(cmpA, cmpB)
    })
  }, [pendingItems, docFilter])

  // Pagination for Pending (Rule 12: 10 rows per page)
  const pendingTotalPages = Math.max(1, Math.ceil(filteredPending.length / PAGE_SIZE))
  const paginatedPending = useMemo(() => {
    const start = (pendingPage - 1) * PAGE_SIZE
    return filteredPending.slice(start, start + PAGE_SIZE)
  }, [filteredPending, pendingPage])

  // ─────────────────────────────────────────────────────────────
  // Filter & Sort: Processed Items (Rule 6 EBCDIC)
  // ─────────────────────────────────────────────────────────────
  const filteredProcessed = useMemo(() => {
    let list = [...processedItems]
    return list.sort((a, b) => {
      const cmpA = `${a.doc_code}|${a.doc_no}`
      const cmpB = `${b.doc_code}|${b.doc_no}`
      return as400SortCompare(cmpA, cmpB)
    })
  }, [processedItems])

  // Pagination for Processed (Rule 12: 10 rows per page)
  const processedTotalPages = Math.max(1, Math.ceil(filteredProcessed.length / PAGE_SIZE))
  const paginatedProcessed = useMemo(() => {
    const start = (processedPage - 1) * PAGE_SIZE
    return filteredProcessed.slice(start, start + PAGE_SIZE)
  }, [filteredProcessed, processedPage])

  // Selection toggle
  const toggleSelectAllPending = () => {
    if (selectedKeys.size === filteredPending.length) {
      setSelectedKeys(new Set())
    } else {
      setSelectedKeys(new Set(filteredPending.map((x) => x.key)))
    }
  }

  const toggleSelectPendingItem = (key: string) => {
    const next = new Set(selectedKeys)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    setSelectedKeys(next)
  }

  const selectedCount = selectedKeys.size
  const selectedAmount = useMemo(() => {
    return filteredPending
      .filter((x) => selectedKeys.has(x.key))
      .reduce((sum, x) => sum + x.total_amount, 0)
  }, [filteredPending, selectedKeys])

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 flex flex-col pb-24">
      {/* ─────────────────────────────────────────────────────────────
          1. Header Section
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-blue-600 dark:text-blue-400 uppercase mb-1">
              <span>ระบบจัดซื้อและรับสินค้า</span>
              <span>/</span>
              <span>หมวด 2: ประมวลผล</span>
              <span>/</span>
              <span className="text-slate-500 dark:text-slate-400">APP110C</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
              <span>รายการรับสินค้าเข้าแฟ้มข้อมูลระบบวิเคราะห์จัดซื้อ</span>
              <Badge variant="outline" className="text-xs font-mono font-medium border-blue-300 text-blue-700 bg-blue-50 dark:bg-blue-950/50 dark:text-blue-300">
                CLP Batch
              </Badge>
              <Badge variant="outline" className="text-xs font-mono border-slate-300 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800">
                BIKPT1 → BIKMP3
              </Badge>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              โอนรายการรับสินค้าและอะไหล่เข้าสู่ระบบวิเคราะห์จัดซื้อ พร้อมปรับปรุงสถานะเอกสารตาม Blueprint AS/400 (RECSRC/APP110C)
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                fetchStatus()
                fetchPending()
                fetchProcessed()
              }}
              disabled={loading}
              className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช (F5)
            </Button>
            <Button
              size="sm"
              onClick={() => setConfirmModalOpen(true)}
              disabled={pendingItems.length === 0 || processing}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-sm"
            >
              <Play className="w-3.5 h-3.5 mr-1.5 fill-current" />
              เริ่มประมวลผล (F10)
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-6 py-5 flex-1 flex flex-col gap-5">
        {/* ─────────────────────────────────────────────────────────────
            2. Result Alert Message (if any)
            ───────────────────────────────────────────────────────────── */}
        {resultMessage && (
          <div
            className={`p-3.5 rounded-lg border flex items-center justify-between text-sm shadow-xs ${
              resultSuccess
                ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
                : "bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {resultSuccess ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
              )}
              <span className="font-medium">{resultMessage}</span>
            </div>
            <button
              onClick={() => setResultMessage(null)}
              className="text-xs underline hover:opacity-80 ml-4 cursor-pointer"
            >
              ปิด
            </button>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            3. Run Parameters Card
            ───────────────────────────────────────────────────────────── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300">
            <SlidersHorizontal className="w-4 h-4 text-blue-600" />
            <span>พารามิเตอร์เงื่อนไขการประมวลผล (Processing Parameters)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-end">
            {/* บริษัท */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                รหัสบริษัท
              </label>
              <div className="relative">
                <Input
                  value={companyCode}
                  maxLength={2}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="bg-slate-50 dark:bg-slate-800 font-mono text-sm border-slate-300 dark:border-slate-700 h-9"
                />
                <span className="absolute right-2.5 top-2 text-[10px] text-slate-400 uppercase">
                  99
                </span>
              </div>
            </div>

            {/* สาขา */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                รหัสสาขา
              </label>
              <div className="relative">
                <Input
                  value={branchCode}
                  maxLength={2}
                  onChange={(e) => setBranchCode(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className="bg-slate-50 dark:bg-slate-800 font-mono text-sm border-slate-300 dark:border-slate-700 h-9"
                />
                <span className="absolute right-2.5 top-2 text-[10px] text-slate-400 uppercase">
                  00
                </span>
              </div>
            </div>

            {/* ปีงบประมาณ */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ปี พ.ศ. (2 หลัก)
              </label>
              <Input
                value={fiscalYear}
                maxLength={2}
                onChange={(e) => setFiscalYear(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="bg-slate-50 dark:bg-slate-800 font-mono text-sm border-slate-300 dark:border-slate-700 h-9"
              />
            </div>

            {/* วันที่ตัดรอบ */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                วันที่ตัดรอบรับสินค้า
              </label>
              <AS400DatePicker
                value={cutoffDate}
                onChange={(val) => setCutoffDate(val)}
                className="w-full h-9 text-sm"
              />
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            4. Status Metric Cards (ภาพรวมข้อมูล)
            ───────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: รอประมวลผล */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4.5 shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide flex items-center gap-1.5">
                <PackageCheck className="w-4 h-4 text-amber-500" />
                รายการที่รอประมวลผล (BIKPT1)
              </span>
              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 font-mono text-xs">
                รอโอน
              </Badge>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <div>
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                  {status.pending_count}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">รายการ</span>
              </div>
              <div className="text-right">
                <div className="text-base font-bold text-amber-700 dark:text-amber-400 font-mono">
                  ฿{status.pending_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[11px] text-slate-400">มูลค่ารวมที่รอโอน</span>
              </div>
            </div>
          </div>

          {/* Card 2: โอนเข้าแฟ้มวิเคราะห์แล้ว */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4.5 shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-500" />
                โอนเข้าแฟ้มวิเคราะห์แล้ว (BIKMP3)
              </span>
              <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 font-mono text-xs">
                โอนแล้ว
              </Badge>
            </div>
            <div className="mt-3 flex items-baseline justify-between">
              <div>
                <span className="text-3xl font-extrabold text-slate-900 dark:text-white font-mono">
                  {status.processed_count}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 ml-1.5">รายการ</span>
              </div>
              <div className="text-right">
                <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 font-mono">
                  ฿{status.processed_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </div>
                <span className="text-[11px] text-slate-400">มูลค่ารวมในแฟ้มวิเคราะห์</span>
              </div>
            </div>
          </div>

          {/* Card 3: สถานะ Batch */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4.5 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wide flex items-center gap-1.5">
                <Database className="w-4 h-4 text-blue-500" />
                สถานะระบบ Batch (Job Status)
              </span>
              <Badge
                variant="outline"
                className={`text-xs font-medium ${
                  status.pending_count > 0
                    ? "border-amber-400 text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-emerald-400 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300"
                }`}
              >
                {status.pending_count > 0 ? "พร้อมประมวลผล" : "เป็นปัจจุบัน"}
              </Badge>
            </div>
            <div className="mt-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {status.status_text}
              </p>
              <div className="mt-2 text-[11px] text-slate-400 flex items-center justify-between">
                <span>บันทึกล่าสุด: {status.last_processed_date || "-"}</span>
                <span>รวมทั้งสิ้น: {status.total_receipts} รายการ</span>
              </div>
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            5. Dual Tabs: รายการรอโอน vs รายการโอนแล้ว
            ───────────────────────────────────────────────────────────── */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden flex-1 flex flex-col">
          {/* Tab Headers */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 pt-3 bg-slate-50/50 dark:bg-slate-900/50">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab("pending")}
                className={`pb-3 px-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                  activeTab === "pending"
                    ? "border-blue-600 text-blue-600 dark:text-blue-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <span>รายการรับสินค้าที่รอประมวลผล</span>
                <Badge
                  variant="secondary"
                  className={`text-xs font-mono ${
                    activeTab === "pending"
                      ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {filteredPending.length}
                </Badge>
              </button>

              <button
                onClick={() => setActiveTab("processed")}
                className={`pb-3 px-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                  activeTab === "processed"
                    ? "border-blue-600 text-blue-600 dark:text-blue-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <span>แฟ้มข้อมูลวิเคราะห์จัดซื้อ (ประวัติที่โอนแล้ว)</span>
                <Badge
                  variant="secondary"
                  className={`text-xs font-mono ${
                    activeTab === "processed"
                      ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                      : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {processedTotal}
                </Badge>
              </button>
            </div>

            {/* Quick Filter: Doc Type */}
            <div className="flex items-center gap-2 pb-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Filter className="w-3 h-3" />
                ประเภทเอกสาร:
              </span>
              <select
                value={docFilter}
                onChange={(e) => {
                  setDocFilter(e.target.value)
                  setPendingPage(1)
                  setProcessedPage(1)
                }}
                className="h-7 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0 font-medium"
              >
                <option value="ALL">ทั้งหมด (All)</option>
                <option value="611">611: รับสินค้าเข้าคลัง/ตัวถัง</option>
                <option value="614">614: รับอะไหล่/อุปกรณ์</option>
              </select>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              TAB 1 CONTENT: รายการรอประมวลผล (BIKPT1)
              ───────────────────────────────────────────────────────────── */}
          {activeTab === "pending" && (
            <div className="p-4 flex-1 flex flex-col gap-3">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={toggleSelectAllPending}
                    className="h-8 text-xs border-slate-300 dark:border-slate-700"
                  >
                    {selectedKeys.size === filteredPending.length && filteredPending.length > 0 ? (
                      <CheckSquare className="w-3.5 h-3.5 mr-1 text-blue-600" />
                    ) : (
                      <Square className="w-3.5 h-3.5 mr-1" />
                    )}
                    เลือกทั้งหมด
                  </Button>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    เลือก <strong className="text-blue-600 font-mono">{selectedCount}</strong> จาก{" "}
                    <span className="font-mono">{filteredPending.length}</span> รายการ
                  </span>
                  {selectedCount > 0 && (
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      (ยอดเงินที่เลือก:{" "}
                      <strong className="text-amber-700 dark:text-amber-400 font-mono">
                        ฿{selectedAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                      </strong>
                      )
                    </span>
                  )}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <Input
                    value={pendingSearch}
                    onChange={(e) => {
                      setPendingSearch(e.target.value)
                      setPendingPage(1)
                    }}
                    className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Bounded Table Container (Rule 12: 10 rows per page, bounded scroll) */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 max-h-[440px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-xs">
                    <TableRow className="border-b border-slate-200 dark:border-slate-700">
                      <TableHead className="w-10 text-center py-2 px-3">
                        <input
                          type="checkbox"
                          checked={selectedKeys.size === filteredPending.length && filteredPending.length > 0}
                          onChange={toggleSelectAllPending}
                          className="rounded border-slate-300 cursor-pointer"
                        />
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-16 text-center">
                        ประเภท
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28">
                        เลขที่เอกสาร
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-12 text-center">
                        ลำดับ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center">
                        วันที่รับ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-44">
                        ผู้จำหน่าย/เจ้าหนี้
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        สินค้า/วัตถุดิบ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-20 text-right">
                        จำนวน
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28 text-right">
                        ยอดเงินรวม
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center">
                        สถานะ
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedPending.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-10 text-xs text-slate-400">
                          {loading ? "กำลังโหลดข้อมูล..." : "ไม่มีรายการรับสินค้าที่รอประมวลผล"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedPending.map((item) => {
                        const isChecked = selectedKeys.has(item.key)
                        return (
                          <TableRow
                            key={item.key}
                            className={`border-b border-slate-100 dark:border-slate-800 transition-colors ${
                              isChecked
                                ? "bg-blue-50/40 dark:bg-blue-950/20"
                                : "hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                            }`}
                          >
                            <TableCell className="text-center py-2 px-3">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectPendingItem(item.key)}
                                className="rounded border-slate-300 cursor-pointer"
                              />
                            </TableCell>
                            <TableCell className="text-center font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                              <Badge variant="outline" className="text-[11px] px-1.5 py-0 border-slate-300">
                                {item.doc_code}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                              {item.doc_no}
                            </TableCell>
                            <TableCell className="text-center font-mono text-xs text-slate-500">
                              {item.seq_no}
                            </TableCell>
                            <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                              {item.doc_date_formatted}
                            </TableCell>
                            <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[180px] truncate" title={`${item.vendor_code} ${item.vendor_name}`}>
                              <span className="font-mono text-slate-500 mr-1">{item.vendor_code}</span>
                              <span>{item.vendor_name}</span>
                            </TableCell>
                            <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[220px] truncate" title={`${item.item_code} ${item.item_name}`}>
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mr-1.5">
                                {item.item_code}
                              </span>
                              {item.item_name && (
                                <span className="text-slate-500 text-[11px]">({item.item_name})</span>
                              )}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {item.received_qty.toLocaleString()}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-bold text-red-700 dark:text-red-400">
                              ฿{item.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-300 text-[10px] px-1.5 py-0 font-medium">
                                รอโอน
                              </Badge>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination Bar (Rule 12: Directly under table, above footer) */}
              <div className="flex items-center justify-between pt-1 px-1 text-xs text-slate-500 dark:text-slate-400">
                <div>
                  แสดง {filteredPending.length > 0 ? (pendingPage - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
                  {Math.min(pendingPage * PAGE_SIZE, filteredPending.length)} จาก {filteredPending.length} รายการ
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPendingPage((p) => Math.max(1, p - 1))}
                    disabled={pendingPage === 1}
                    className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
                    ก่อนหน้า
                  </Button>
                  <span className="font-mono px-2 py-0.5 font-medium">
                    หน้า {pendingPage} / {pendingTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPendingPage((p) => Math.min(pendingTotalPages, p + 1))}
                    disabled={pendingPage >= pendingTotalPages}
                    className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* ─────────────────────────────────────────────────────────────
              TAB 2 CONTENT: รายการที่โอนแล้ว (BIKMP3)
              ───────────────────────────────────────────────────────────── */}
          {activeTab === "processed" && (
            <div className="p-4 flex-1 flex flex-col gap-3">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-lg border border-slate-200/60 dark:border-slate-800">
                <div className="text-xs text-slate-600 dark:text-slate-300">
                  รายการสะสมในแฟ้มวิเคราะห์: <strong className="font-mono text-emerald-600">{processedTotal}</strong> รายการ | มูลค่าสะสม:{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    ฿{processedTotalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </strong>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                  <Input
                    value={processedSearch}
                    onChange={(e) => {
                      setProcessedSearch(e.target.value)
                      setProcessedPage(1)
                    }}
                    className="h-8 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                  />
                </div>
              </div>

              {/* Bounded Table Container (Rule 12: 10 rows per page, bounded scroll) */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 max-h-[440px] overflow-y-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-xs">
                    <TableRow className="border-b border-slate-200 dark:border-slate-700">
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-16 text-center">
                        ประเภท
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28">
                        เลขที่เอกสาร
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-12 text-center">
                        ลำดับ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center">
                        วันที่รับ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-44">
                        ผู้จำหน่าย/เจ้าหนี้
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        สินค้า/วัตถุดิบ
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-20 text-right">
                        จำนวน
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28 text-right">
                        ยอดเงินรวม
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center">
                        สถานะ
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedProcessed.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-10 text-xs text-slate-400">
                          {loading ? "กำลังโหลดข้อมูล..." : "ไม่มีข้อมูลในแฟ้มวิเคราะห์จัดซื้อ"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedProcessed.map((item) => (
                        <TableRow
                          key={item.key}
                          className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                        >
                          <TableCell className="text-center font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                            <Badge variant="outline" className="text-[11px] px-1.5 py-0 border-slate-300">
                              {item.doc_code}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400">
                            {item.doc_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-slate-500">
                            {item.seq_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                            {item.doc_date_formatted}
                          </TableCell>
                          <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[180px] truncate" title={`${item.vendor_code} ${item.vendor_name}`}>
                            <span className="font-mono text-slate-500 mr-1">{item.vendor_code}</span>
                            <span>{item.vendor_name}</span>
                          </TableCell>
                          <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[220px] truncate" title={`${item.item_code} ${item.item_name}`}>
                            <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mr-1.5">
                              {item.item_code}
                            </span>
                            {item.item_name && (
                              <span className="text-slate-500 text-[11px]">({item.item_name})</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {item.received_qty.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-bold text-red-700 dark:text-red-400">
                            ฿{item.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px] px-1.5 py-0 font-medium">
                              โอนแล้ว (P)
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination Bar (Rule 12: Directly under table, above footer) */}
              <div className="flex items-center justify-between pt-1 px-1 text-xs text-slate-500 dark:text-slate-400">
                <div>
                  แสดง {filteredProcessed.length > 0 ? (processedPage - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
                  {Math.min(processedPage * PAGE_SIZE, filteredProcessed.length)} จาก {filteredProcessed.length} รายการ
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setProcessedPage((p) => Math.max(1, p - 1))}
                    disabled={processedPage === 1}
                    className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
                    ก่อนหน้า
                  </Button>
                  <span className="font-mono px-2 py-0.5 font-medium">
                    หน้า {processedPage} / {processedTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setProcessedPage((p) => Math.min(processedTotalPages, p + 1))}
                    disabled={processedPage >= processedTotalPages}
                    className="h-7 px-2 text-xs border-slate-300 dark:border-slate-700"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          6. Batch Confirmation Modal (ยืนยันเริ่มประมวลผล)
          ───────────────────────────────────────────────────────────── */}
      <Dialog open={confirmModalOpen} onOpenChange={setConfirmModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Play className="w-5 h-5 text-blue-600 fill-current" />
              ยืนยันการประมวลผลโอนข้อมูล (APP110C)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              โอนรายการรับสินค้าจากแฟ้มข้อมูลตรวจรับเข้าสู่ระบบวิเคราะห์จัดซื้อ
            </DialogDescription>
          </DialogHeader>

          <div className="py-3 flex flex-col gap-3">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs flex flex-col gap-2">
              <div className="flex justify-between">
                <span className="text-slate-500">แฟ้มข้อมูลต้นทาง:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  iszdta.BIKPT1 (รายการรับสินค้า)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">แฟ้มข้อมูลปลายทาง:</span>
                <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                  iszdta.BIKMP3 (ประวัติวิเคราะห์จัดซื้อ)
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
                <span className="text-slate-500">จำนวนที่จะประมวลผล:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {selectedCount} รายการ
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ยอดเงินรวมทั้งสิ้น:</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400">
                  ฿{selectedAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Processing Progress Bar */}
            {processing && (
              <div className="flex flex-col gap-2 pt-2">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-blue-600 animate-pulse">{processStep}</span>
                  <span className="font-mono">{processProgress}%</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-600 h-full transition-all duration-300 rounded-full"
                    style={{ width: `${processProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmModalOpen(false)}
              disabled={processing}
              className="border-slate-300 dark:border-slate-700"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteBatch}
              disabled={processing || selectedCount === 0}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              {processing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  กำลังประมวลผล...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 mr-1.5 fill-current" />
                  ยืนยันเริ่มประมวลผล (Enter)
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          7. Reset Dialog (F9)
          ───────────────────────────────────────────────────────────── */}
      <Dialog open={resetModalOpen} onOpenChange={setResetModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-amber-600" />
              รีเซ็ตสถานะการโอนข้อมูล (APP11A Option)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              รีเซ็ตสถานะ CNVPT1 = &apos;&apos; ในตาราง BIKPT1 เพื่อทดสอบหรือรันซ้ำตามกระบวนการ AS/400
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 text-xs text-slate-600 dark:text-slate-300">
            ต้องการรีเซ็ตสถานะรายการรับสินค้ากลับเป็น <strong>&quot;รอประมวลผล&quot;</strong> ใช่หรือไม่?
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetModalOpen(false)}
              disabled={processing}
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleResetStatus}
              disabled={processing}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium"
            >
              {processing ? "กำลังดำเนินการ..." : "ยืนยันรีเซ็ต (F9)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          8. Bottom Sticky Footer Bar (Rule 10)
          ───────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 py-2.5 px-6 shadow-md flex items-center justify-between">
        {/* Left Actions */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => setConfirmModalOpen(true)}
            disabled={pendingItems.length === 0 || processing}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
          >
            <Play className="w-3.5 h-3.5 mr-1.5 fill-current" />
            เริ่มประมวลผลข้อมูล (Enter / F10)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setResetModalOpen(true)}
            disabled={processing}
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
            รีเซ็ตสถานะข้อมูล (F9)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchStatus()
              fetchPending()
              fetchProcessed()
            }}
            disabled={loading}
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช (F5)
          </Button>
        </div>

        {/* Right Exit Action (Pinned to far right - Rule 10) */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push("/purchasing")}
          className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold"
        >
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
