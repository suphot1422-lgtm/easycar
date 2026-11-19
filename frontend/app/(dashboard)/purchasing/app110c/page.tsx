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
  PackageCheck,
  Building2,
  Clock,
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
import { as400SortCompare } from "@/lib/utils"

const THAI_MONTHS = [
  { value: "01", label: "01 - มกราคม" },
  { value: "02", label: "02 - กุมภาพันธ์" },
  { value: "03", label: "03 - มีนาคม" },
  { value: "04", label: "04 - เมษายน" },
  { value: "05", label: "05 - พฤษภาคม" },
  { value: "06", label: "06 - มิถุนายน" },
  { value: "07", label: "07 - กรกฎาคม" },
  { value: "08", label: "08 - สิงหาคม" },
  { value: "09", label: "09 - กันยายน" },
  { value: "10", label: "10 - ตุลาคม" },
  { value: "11", label: "11 - พฤศจิกายน" },
  { value: "12", label: "12 - ธันวาคม" },
]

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
  const [selectedMonth, setSelectedMonth] = useState(() =>
    String(new Date().getMonth() + 1).padStart(2, "0")
  )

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

  // ── Selection State for Pending & Processed Items ──
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [selectedProcessedKeys, setSelectedProcessedKeys] = useState<Set<string>>(new Set())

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
  const [revertModalOpen, setRevertModalOpen] = useState(false)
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
      const queryParams = new URLSearchParams()
      if (companyCode.trim()) queryParams.set("company_code", companyCode.trim())
      if (branchCode.trim()) queryParams.set("branch_code", branchCode.trim())
      if (fiscalYear.trim()) queryParams.set("fiscal_year", String(parseInt(fiscalYear, 10) || 26))
      if (selectedMonth !== "ALL") queryParams.set("month", String(parseInt(selectedMonth, 10)))
      const res = await fetch(`${API_BASE}/api/purchasing/app110c/status?${queryParams.toString()}`, {
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        setStatus(data)
      }
    } catch (err) {
      console.error("Failed to fetch APP110C status:", err)
    }
  }, [companyCode, branchCode, fiscalYear, selectedMonth])

  // ─────────────────────────────────────────────────────────────
  // Fetch Pending Receipts
  // ─────────────────────────────────────────────────────────────
  const fetchPending = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const queryParams = new URLSearchParams()
      if (companyCode.trim()) queryParams.set("company_code", companyCode.trim())
      if (branchCode.trim()) queryParams.set("branch_code", branchCode.trim())
      if (fiscalYear.trim()) queryParams.set("fiscal_year", String(parseInt(fiscalYear, 10) || 26))
      if (selectedMonth !== "ALL") queryParams.set("month", String(parseInt(selectedMonth, 10)))
      if (pendingSearch.trim()) queryParams.set("search", pendingSearch.trim())

      const res = await fetch(`${API_BASE}/api/purchasing/app110c/pending?${queryParams.toString()}`, {
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        const items: ReceiptItem[] = data.items || []
        const keySet = new Set<string>(items.map((x: ReceiptItem) => x.key))
        setPendingItems((prev) => {
          if (!silent || prev.length === 0) {
            setSelectedKeys(keySet)
          } else {
            const prevSet = new Set(prev.map((x) => x.key))
            setSelectedKeys((curr) => {
              const next = new Set<string>()
              items.forEach((x) => {
                if (curr.has(x.key) || !prevSet.has(x.key)) {
                  next.add(x.key)
                }
              })
              return next
            })
          }
          return items
        })
      }
    } catch (err) {
      console.error("Failed to fetch pending items:", err)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [companyCode, branchCode, fiscalYear, selectedMonth, pendingSearch])

  // ─────────────────────────────────────────────────────────────
  // Fetch Processed Master History (BIKMP3)
  // ─────────────────────────────────────────────────────────────
  const fetchProcessed = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true)
      const queryParams = new URLSearchParams()
      queryParams.set("limit", "500")
      queryParams.set("offset", "0")
      if (companyCode.trim()) queryParams.set("company_code", companyCode.trim())
      if (branchCode.trim()) queryParams.set("branch_code", branchCode.trim())
      if (fiscalYear.trim()) queryParams.set("fiscal_year", String(parseInt(fiscalYear, 10) || 26))
      if (selectedMonth !== "ALL") queryParams.set("month", String(parseInt(selectedMonth, 10)))
      if (processedSearch.trim()) queryParams.set("search", processedSearch.trim())
      if (docFilter !== "ALL") queryParams.set("doc_code", docFilter)

      const res = await fetch(`${API_BASE}/api/purchasing/app110c/processed?${queryParams.toString()}`, {
        cache: "no-store",
      })
      if (res.ok) {
        const data = await res.json()
        const items: ReceiptItem[] = data.items || []
        const keySet = new Set<string>(items.map((x) => x.key))
        setProcessedItems(items)
        setProcessedTotal(data.total || 0)
        setProcessedTotalAmount(data.total_amount || 0)
        if (!silent) {
          setSelectedProcessedKeys(new Set())
        } else {
          setSelectedProcessedKeys((curr) => new Set([...curr].filter((k) => keySet.has(k))))
        }
      }
    } catch (err) {
      console.error("Failed to fetch processed items:", err)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [companyCode, branchCode, fiscalYear, selectedMonth, processedSearch, docFilter])

  // Initial Load & Reset Pagination when filters change
  useEffect(() => {
    setPendingPage(1)
    setProcessedPage(1)
    fetchStatus()
    fetchPending()
    fetchProcessed()
  }, [fetchStatus, fetchPending, fetchProcessed])

  // Auto-sync across machines/tabs (on focus, visibilitychange, and 10s interval)
  useEffect(() => {
    const syncSilent = () => {
      if (processing || document.visibilityState !== "visible") return
      fetchStatus()
      fetchPending(true)
      fetchProcessed(true)
    }

    const intervalId = setInterval(syncSilent, 10000)
    window.addEventListener("focus", syncSilent)
    document.addEventListener("visibilitychange", syncSilent)

    return () => {
      clearInterval(intervalId)
      window.removeEventListener("focus", syncSilent)
      document.removeEventListener("visibilitychange", syncSilent)
    }
  }, [fetchStatus, fetchPending, fetchProcessed, processing])

  // ─────────────────────────────────────────────────────────────
  // Keyboard Shortcuts (F10=Process, F5=Refresh, F9=Reset, F3=Exit)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F10" || (e.key === "Enter" && e.ctrlKey)) {
        e.preventDefault()
        if (!processing) {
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
      setProcessStep("กำลังเตรียมความพร้อมแฟ้มข้อมูลวิเคราะห์จัดซื้อ...")
      setProcessProgress(20)

      await new Promise((r) => setTimeout(r, 600))
      setProcessStep("กำลังประมวลผลโอนรายการรับสินค้าเข้าสู่แฟ้มข้อมูลวิเคราะห์จัดซื้อ...")
      setProcessProgress(50)

      const yarNum = fiscalYear ? parseInt(fiscalYear, 10) : 26
      const monthNum = selectedMonth !== "ALL" ? parseInt(selectedMonth, 10) : null
      const numericCutoff = monthNum ? yarNum * 10000 + monthNum * 100 + 99 : null

      const isPartialSelection =
        pendingItems.length > 0 && selectedKeys.size > 0 && selectedKeys.size < pendingItems.length

      const payload = {
        company_code: companyCode.trim(),
        branch_code: branchCode.trim(),
        fiscal_year: yarNum,
        month: monthNum,
        cutoff_date: numericCutoff,
        selected_keys: isPartialSelection ? Array.from(selectedKeys) : [],
      }

      const res = await fetch(`${API_BASE}/api/purchasing/app110c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      setProcessStep("กำลังปรับปรุงสรุปยอดรายเดือนและจัดอันดับสถิติจัดซื้อ...")
      setProcessProgress(80)
      await new Promise((r) => setTimeout(r, 500))

      const data = await res.json()
      setProcessProgress(100)
      setProcessing(false)
      setConfirmModalOpen(false)

      if (data.success) {
        setResultSuccess(true)
        setResultMessage(data.message || "ประมวลผลโอนข้อมูลสำเร็จ")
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
      const yarNum = fiscalYear ? parseInt(fiscalYear, 10) : 26
      const monthNum = selectedMonth !== "ALL" ? parseInt(selectedMonth, 10) : null
      const res = await fetch(`${API_BASE}/api/purchasing/app110c/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode.trim(),
          branch_code: branchCode.trim(),
          fiscal_year: yarNum,
          month: monthNum,
        }),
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
  // Revert Selected Processed Items Back to Pending
  // ─────────────────────────────────────────────────────────────
  const handleRevertSelectedToPending = async () => {
    if (selectedProcessedKeys.size === 0) return
    try {
      setProcessing(true)
      const yarNum = fiscalYear ? parseInt(fiscalYear, 10) : 26
      const monthNum = selectedMonth !== "ALL" ? parseInt(selectedMonth, 10) : null
      const res = await fetch(`${API_BASE}/api/purchasing/app110c/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode.trim(),
          branch_code: branchCode.trim(),
          fiscal_year: yarNum,
          month: monthNum,
          selected_keys: Array.from(selectedProcessedKeys),
        }),
      })
      const data = await res.json()
      setProcessing(false)
      setRevertModalOpen(false)

      if (data.success) {
        setSelectedProcessedKeys(new Set())
        setResultSuccess(true)
        setResultMessage(data.message || "คืนค่ากลับไปรอประมวลผลสำเร็จ")
        fetchStatus()
        fetchPending()
        fetchProcessed()
        setActiveTab("pending")
      } else {
        setResultSuccess(false)
        setResultMessage(data.detail || "เกิดข้อผิดพลาดในการคืนค่าสถานะ")
      }
    } catch (err: any) {
      setProcessing(false)
      setRevertModalOpen(false)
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

  const toggleSelectAllProcessed = () => {
    if (selectedProcessedKeys.size === filteredProcessed.length) {
      setSelectedProcessedKeys(new Set())
    } else {
      setSelectedProcessedKeys(new Set(filteredProcessed.map((x) => x.key)))
    }
  }

  const toggleSelectProcessedItem = (key: string) => {
    const next = new Set(selectedProcessedKeys)
    if (next.has(key)) {
      next.delete(key)
    } else {
      next.add(key)
    }
    setSelectedProcessedKeys(next)
  }

  const selectedProcessedCount = selectedProcessedKeys.size
  const selectedProcessedAmount = useMemo(() => {
    return filteredProcessed
      .filter((x) => selectedProcessedKeys.has(x.key))
      .reduce((sum, x) => sum + x.total_amount, 0)
  }, [filteredProcessed, selectedProcessedKeys])

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-slate-50 dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 pb-20">
      {/* ─────────────────────────────────────────────────────────────
          1. Header Section: Sleek & Space-Efficient
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 shadow-xs mb-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
              ระบบจัดซื้อและรับสินค้า &gt; ประมวลผล &gt; APP110C
            </span>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>ข้อมูลระบบวิเคราะห์จัดซื้อ</span>
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                fetchStatus()
                fetchPending()
                fetchProcessed()
              }}
              disabled={loading}
              className="h-7 px-2.5 text-xs border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3 h-3 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช (F5)
            </Button>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. Result Alert Message (if any)
          ───────────────────────────────────────────────────────────── */}
      {resultMessage && (
        <div
          className={`p-2.5 mb-2.5 rounded-lg border flex items-center justify-between text-xs shadow-xs ${
            resultSuccess
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
              : "bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {resultSuccess ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            )}
            <span className="font-medium">{resultMessage}</span>
          </div>
          <button
            onClick={() => setResultMessage(null)}
            className="text-[11px] underline hover:opacity-80 ml-3 cursor-pointer"
          >
            ปิด
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          3. Unified Control Strip: Parameters & Metrics in ONE Compact Panel
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 shadow-xs mb-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Compact Parameter Inputs */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              เงื่อนไข:
            </span>

            {/* รหัสบริษัท */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <Input
                value={companyCode}
                maxLength={2}
                onChange={(e) => setCompanyCode(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="w-14 h-7.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 px-2 text-center"
              />
            </div>

            {/* รหัสสาขา */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <Input
                value={branchCode}
                maxLength={2}
                onChange={(e) => setBranchCode(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="w-14 h-7.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 px-2 text-center"
              />
            </div>

            {/* ปีงบประมาณ */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">ปี พ.ศ. (2 หลัก):</span>
              <Input
                value={fiscalYear}
                maxLength={2}
                onChange={(e) => setFiscalYear(e.target.value)}
                onFocus={(e) => e.target.select()}
                className="w-14 h-7.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 px-2 text-center"
              />
            </div>

            {/* เดือนประมวลผล */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 font-medium">เดือน:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-7.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="ALL">ทั้งหมด (ทั้งปี)</option>
                {THAI_MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Sleek Horizontal Metric Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Pill 1: รอโอน */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 shadow-2xs">
              <PackageCheck className="w-3.5 h-3.5 text-amber-600" />
              <span>รอโอน:</span>
              <strong className="font-mono text-sm text-amber-700 dark:text-amber-400">{status.pending_count}</strong>
              <span className="text-[11px] text-amber-700/80">รายการ</span>
              <span className="font-mono font-bold text-amber-800 dark:text-amber-300 ml-1">
                (฿{status.pending_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })})
              </span>
            </div>

            {/* Pill 2: โอนแล้ว */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200 shadow-2xs">
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>ในแฟ้มวิเคราะห์:</span>
              <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">{status.processed_count}</strong>
              <span className="text-[11px] text-emerald-700/80">รายการ</span>
            </div>

            {/* Pill 3: Batch Status */}
            <Badge
              variant="outline"
              className={`h-6 text-[11px] px-2 font-medium ${
                status.pending_count > 0
                  ? "border-amber-300 text-amber-800 bg-amber-100/50 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-emerald-300 text-emerald-800 bg-emerald-100/50 dark:bg-emerald-950/40 dark:text-emerald-300"
              }`}
            >
              {status.pending_count > 0 ? "พร้อมประมวลผล" : "เป็นปัจจุบัน"}
            </Badge>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. Main Card: Tabs & Large Viewport Data Table
          ───────────────────────────────────────────────────────────── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Tab Headers Strip */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-3 pt-2 bg-slate-50/70 dark:bg-slate-900/70">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab("pending")}
              className={`pb-2 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === "pending"
                  ? "border-blue-600 text-blue-600 dark:text-blue-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <span>รายการรับสินค้าที่รอประมวลผล</span>
              <Badge
                variant="secondary"
                className={`text-xs font-mono py-0 h-4.5 ${
                  activeTab === "pending"
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 font-bold"
                    : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {filteredPending.length}
              </Badge>
            </button>

            <button
              onClick={() => setActiveTab("processed")}
              className={`pb-2 px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 cursor-pointer ${
                activeTab === "processed"
                  ? "border-blue-600 text-blue-600 dark:text-blue-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <span>แฟ้มข้อมูลวิเคราะห์จัดซื้อ (ประวัติที่โอนแล้ว)</span>
              <Badge
                variant="secondary"
                className={`text-xs font-mono py-0 h-4.5 ${
                  activeTab === "processed"
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 font-bold"
                    : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {processedTotal}
              </Badge>
            </button>
          </div>

          {/* Quick Filter: Doc Type */}
          <div className="flex items-center gap-1.5 pb-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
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
              className="h-6.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0 font-medium cursor-pointer"
            >
              <option value="ALL">ทั้งหมด</option>
              <option value="611">611: รับสินค้าเข้าคลัง/ตัวถัง</option>
              <option value="614">614: รับอะไหล่/อุปกรณ์</option>
              <option value="231">231: ใบเพิ่มหนี้/ปรับปรุงต้นทุน</option>
              <option value="251">251: ส่งคืนสินค้า/ลดหนี้ (251)</option>
              <option value="253">253: ส่งคืนสินค้า/ลดหนี้ (253)</option>
              <option value="254">254: ส่งคืนสินค้า/ลดหนี้ (254)</option>
            </select>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            TAB 1: รายการรอประมวลผล (BIKPT1)
            ───────────────────────────────────────────────────────────── */}
        {activeTab === "pending" && (
          <div className="p-3 flex-1 flex flex-col min-h-0 gap-2.5">
            {/* Sub-toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/40 px-3 py-1.5 rounded-md border border-slate-200/70 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleSelectAllPending}
                  className="h-7 text-xs border-slate-300 dark:border-slate-700 px-2.5"
                >
                  {selectedKeys.size === filteredPending.length && filteredPending.length > 0 ? (
                    <CheckSquare className="w-3.5 h-3.5 mr-1 text-blue-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5 mr-1" />
                  )}
                  เลือกทั้งหมด
                </Button>
                <span className="text-slate-600 dark:text-slate-400">
                  เลือก <strong className="text-blue-600 font-mono">{selectedCount}</strong> จาก{" "}
                  <span className="font-mono">{filteredPending.length}</span> รายการ
                </span>
                {selectedCount > 0 && (
                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                    (ยอดเงินที่เลือก:{" "}
                    <strong className="text-red-700 dark:text-red-400 font-mono">
                      ฿{selectedAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </strong>
                    )
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3 h-3 absolute left-2.5 top-2.5 text-slate-400" />
                <Input
                  value={pendingSearch}
                  onChange={(e) => {
                    setPendingSearch(e.target.value)
                    setPendingPage(1)
                  }}
                  placeholder="ค้นหาเลขที่, ผู้ขาย, สินค้า..."
                  className="h-7.5 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>

            {/* Bounded Scrollable Table Container (Rule 12) */}
            <div className="flex-1 min-h-[260px] max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 shadow-2xs">
              <Table>
                <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-2xs">
                  <TableRow className="border-b border-slate-200 dark:border-slate-700 h-8">
                    <TableHead className="w-10 text-center py-1.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedKeys.size === filteredPending.length && filteredPending.length > 0}
                        onChange={toggleSelectAllPending}
                        className="rounded border-slate-300 cursor-pointer"
                      />
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-16 text-center py-1.5">
                      ประเภท
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28 py-1.5">
                      เลขที่เอกสาร
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-12 text-center py-1.5">
                      ลำดับ
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center py-1.5">
                      วันที่รับ
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-48 py-1.5">
                      ผู้จำหน่าย/เจ้าหนี้
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      สินค้า/วัตถุดิบ
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-20 text-right py-1.5">
                      จำนวน
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28 text-right py-1.5">
                      ยอดเงินรวม
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center py-1.5">
                      สถานะ
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedPending.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-12 text-xs text-slate-400">
                        {loading ? "กำลังโหลดข้อมูล..." : "ไม่มีรายการรับสินค้าที่รอประมวลผล"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedPending.map((item) => {
                      const isChecked = selectedKeys.has(item.key)
                      return (
                        <TableRow
                          key={item.key}
                          className={`border-b border-slate-100 dark:border-slate-800 transition-colors h-9 ${
                            isChecked
                              ? "bg-blue-50/40 dark:bg-blue-950/20"
                              : "hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                          }`}
                        >
                          <TableCell className="text-center py-1.5 px-3">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectPendingItem(item.key)}
                              className="rounded border-slate-300 cursor-pointer"
                            />
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs font-bold text-slate-700 dark:text-slate-300 py-1.5">
                            <Badge variant="outline" className="text-[11px] px-1.5 py-0 border-slate-300 font-mono">
                              {item.doc_code}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 py-1.5">
                            {item.doc_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-slate-500 py-1.5">
                            {item.seq_no}
                          </TableCell>
                          <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300 py-1.5">
                            {item.doc_date_formatted}
                          </TableCell>
                          <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[200px] truncate py-1.5" title={`${item.vendor_code} ${item.vendor_name}`}>
                            <span className="font-mono text-slate-500 mr-1">{item.vendor_code}</span>
                            <span>{item.vendor_name}</span>
                          </TableCell>
                          <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[240px] truncate py-1.5" title={`${item.item_code} ${item.item_name}`}>
                            <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mr-1.5">
                              {item.item_code}
                            </span>
                            {item.item_name && (
                              <span className="text-slate-500 text-[11px]">({item.item_name})</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 py-1.5">
                            {item.received_qty.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-bold text-red-700 dark:text-red-400 py-1.5">
                            ฿{item.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                          </TableCell>
                          <TableCell className="text-center py-1.5">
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

            {/* Pagination Bar (Rule 12) */}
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
            TAB 2: แฟ้มประวัติที่โอนแล้ว (BIKMP3)
            ───────────────────────────────────────────────────────────── */}
        {activeTab === "processed" && (
          <div className="p-3 flex-1 flex flex-col min-h-0 gap-2.5">
            {/* Sub-toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/40 px-3 py-1.5 rounded-md border border-slate-200/70 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-3 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleSelectAllProcessed}
                  className="h-7 text-xs border-slate-300 dark:border-slate-700 px-2.5"
                >
                  {selectedProcessedKeys.size === filteredProcessed.length && filteredProcessed.length > 0 ? (
                    <CheckSquare className="w-3.5 h-3.5 mr-1 text-rose-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5 mr-1" />
                  )}
                  เลือกทั้งหมด
                </Button>
                <span className="text-slate-600 dark:text-slate-300">
                  รายการสะสมในแฟ้มวิเคราะห์: <strong className="font-mono text-emerald-600">{processedTotal}</strong> รายการ | มูลค่าสะสม:{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    ฿{processedTotalAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </strong>
                </span>
                {selectedProcessedCount > 0 && (
                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                    (เลือกคืนค่า <strong className="text-rose-600 font-mono">{selectedProcessedCount}</strong> รายการ:{" "}
                    <strong className="text-rose-700 dark:text-rose-400 font-mono">
                      ฿{selectedProcessedAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </strong>
                    )
                  </span>
                )}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3 h-3 absolute left-2.5 top-2.5 text-slate-400" />
                <Input
                  value={processedSearch}
                  onChange={(e) => {
                    setProcessedSearch(e.target.value)
                    setProcessedPage(1)
                  }}
                  placeholder="ค้นหาเลขที่, ผู้ขาย, สินค้า..."
                  className="h-7.5 pl-8 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>

            {/* Bounded Scrollable Table Container (Rule 12) */}
            <div className="flex-1 min-h-[260px] max-h-[calc(100vh-320px)] overflow-y-auto overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 shadow-2xs">
              <Table>
                <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10 shadow-2xs">
                  <TableRow className="border-b border-slate-200 dark:border-slate-700 h-8">
                    <TableHead className="w-10 text-center py-1.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedProcessedKeys.size === filteredProcessed.length && filteredProcessed.length > 0}
                        onChange={toggleSelectAllProcessed}
                        className="rounded border-slate-300 cursor-pointer"
                      />
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-16 text-center py-1.5">
                      ประเภท
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28 py-1.5">
                      เลขที่เอกสาร
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-12 text-center py-1.5">
                      ลำดับ
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center py-1.5">
                      วันที่รับ
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-48 py-1.5">
                      ผู้จำหน่าย/เจ้าหนี้
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 py-1.5">
                      สินค้า/วัตถุดิบ
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-20 text-right py-1.5">
                      จำนวน
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-28 text-right py-1.5">
                      ยอดเงินรวม
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-700 dark:text-slate-200 w-24 text-center py-1.5">
                      สถานะ
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedProcessed.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-12 text-xs text-slate-400">
                        {loading ? "กำลังโหลดข้อมูล..." : "ไม่มีข้อมูลในแฟ้มวิเคราะห์จัดซื้อ"}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedProcessed.map((item) => {
                      const isChecked = selectedProcessedKeys.has(item.key)
                      return (
                      <TableRow
                        key={item.key}
                        className={`border-b border-slate-100 dark:border-slate-800 transition-colors h-9 ${
                          isChecked
                            ? "bg-rose-50/40 dark:bg-rose-950/20"
                            : "hover:bg-slate-50/70 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <TableCell className="text-center py-1.5 px-3">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectProcessedItem(item.key)}
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs font-bold text-slate-700 dark:text-slate-300 py-1.5">
                          <Badge variant="outline" className="text-[11px] px-1.5 py-0 border-slate-300 font-mono">
                            {item.doc_code}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 py-1.5">
                          {item.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs text-slate-500 py-1.5">
                          {item.seq_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300 py-1.5">
                          {item.doc_date_formatted}
                        </TableCell>
                        <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[200px] truncate py-1.5" title={`${item.vendor_code} ${item.vendor_name}`}>
                          <span className="font-mono text-slate-500 mr-1">{item.vendor_code}</span>
                          <span>{item.vendor_name}</span>
                        </TableCell>
                        <TableCell className="text-xs text-slate-800 dark:text-slate-200 max-w-[240px] truncate py-1.5" title={`${item.item_code} ${item.item_name}`}>
                          <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mr-1.5">
                            {item.item_code}
                          </span>
                          {item.item_name && (
                            <span className="text-slate-500 text-[11px]">({item.item_name})</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 py-1.5">
                          {item.received_qty.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-bold text-red-700 dark:text-red-400 py-1.5">
                          ฿{item.total_amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className="text-center py-1.5">
                          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 text-[10px] px-1.5 py-0 font-medium">
                            โอนแล้ว (P)
                          </Badge>
                        </TableCell>
                      </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Bar (Rule 12) */}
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

      {/* ─────────────────────────────────────────────────────────────
          5. Batch Confirmation Modal (ยืนยันเริ่มประมวลผล)
          ───────────────────────────────────────────────────────────── */}
      <Dialog open={confirmModalOpen} onOpenChange={setConfirmModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-blue-600 fill-current" />
              ยืนยันการประมวลผลโอนข้อมูลและคำนวณใหม่
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              โอนรายการรับสินค้าและคำนวณสรุปยอดรายเดือน/สะสมทั้งปีพร้อมจัดอันดับสถิติระบบวิเคราะห์จัดซื้อใหม่ทั้งหมดตามเงื่อนไขที่เลือก
            </DialogDescription>
          </DialogHeader>

          <div className="py-2.5 flex flex-col gap-2.5">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs flex flex-col gap-2">
              <div className="flex justify-between">
                <span className="text-slate-500">ข้อมูลต้นทาง:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  รายการรับสินค้าและตรวจรับ
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ข้อมูลปลายทาง:</span>
                <span className="font-bold text-blue-700 dark:text-blue-400">
                  แฟ้มประวัติ สรุปยอดรายเดือน และจัดอันดับวิเคราะห์จัดซื้อ
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
                <span className="text-slate-500">จำนวนที่จะประมวลผล:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {pendingItems.length > 0 && selectedCount > 0 && selectedCount < pendingItems.length
                    ? selectedCount
                    : status.total_receipts}{" "}
                  รายการ
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ยอดเงินรวมทั้งสิ้น:</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400">
                  ฿
                  {(pendingItems.length > 0 && selectedCount > 0 && selectedCount < pendingItems.length
                    ? selectedAmount
                    : status.pending_amount + status.processed_amount
                  ).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Processing Progress Bar */}
            {processing && (
              <div className="flex flex-col gap-1.5 pt-1">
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
              className="border-slate-300 dark:border-slate-700 h-8 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleExecuteBatch}
              disabled={processing || (pendingItems.length > 0 && selectedCount === 0)}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium h-8 text-xs"
            >
              {processing ? (
                <>
                  <RefreshCw className="w-3 h-3 mr-1.5 animate-spin" />
                  กำลังประมวลผล...
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 mr-1.5 fill-current" />
                  ยืนยันเริ่มประมวลผล (Enter)
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          6. Reset Dialog (F9)
          ───────────────────────────────────────────────────────────── */}
      <Dialog open={resetModalOpen} onOpenChange={setResetModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              {selectedMonth === "ALL"
                ? `อัปเดตสถานะรอประมวลผลทั้งปี (ปี ${fiscalYear || "26"})`
                : `อัปเดตสถานะรอประมวลผลตามเดือน (${THAI_MONTHS.find((m) => m.value === selectedMonth)?.label || selectedMonth} ปี ${fiscalYear || "26"})`}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              ย้อนสถานะรายการรับสินค้าในช่วงเดือนที่เลือกจากแฟ้มวิเคราะห์จัดซื้อ กลับเป็น &quot;รอประมวลผล&quot; เพื่อเตรียมประมวลผลใหม่
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 text-xs text-slate-600 dark:text-slate-300">
            {selectedMonth === "ALL"
              ? `ต้องการย้ายรายการรับสินค้าทั้งหมดในปี ${fiscalYear || "26"} กลับมาที่แท็บ "รายการรับสินค้าที่รอประมวลผล" ใช่หรือไม่?`
              : `ต้องการย้ายรายการรับสินค้าในเดือน ${THAI_MONTHS.find((m) => m.value === selectedMonth)?.label || selectedMonth} ปี ${fiscalYear || "26"} กลับมาที่แท็บ "รายการรับสินค้าที่รอประมวลผล" ใช่หรือไม่?`}
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setResetModalOpen(false)}
              disabled={processing}
              className="h-8 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleResetStatus}
              disabled={processing}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium h-8 text-xs"
            >
              {processing ? "กำลังดำเนินการ..." : "ยืนยันรีเซ็ต (F9)"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          6B. Revert Selected Processed Items Dialog
          ───────────────────────────────────────────────────────────── */}
      <Dialog open={revertModalOpen} onOpenChange={setRevertModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" />
              ยืนยันคืนค่ากลับไปรอประมวลผล
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              ย้อนสถานะรายการที่เลือกจากแฟ้มวิเคราะห์จัดซื้อ กลับเป็น &quot;รอประมวลผล&quot; เพื่อเตรียมประมวลผลใหม่
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
            <p>
              จำนวนรายการที่เลือกคืนค่า:{" "}
              <strong className="font-mono text-rose-600">{selectedProcessedCount} รายการ</strong>
            </p>
            <p>
              ยอดเงินรวม:{" "}
              <strong className="font-mono text-rose-700 dark:text-rose-400">
                ฿{selectedProcessedAmount.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              </strong>
            </p>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRevertModalOpen(false)}
              disabled={processing}
              className="h-8 text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleRevertSelectedToPending}
              disabled={processing || selectedProcessedCount === 0}
              className="bg-rose-600 hover:bg-rose-700 text-white font-medium h-8 text-xs"
            >
              {processing ? "กำลังดำเนินการ..." : "ยืนยันคืนค่ากลับไปรอประมวลผล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          7. Bottom Sticky Footer Bar (Rule 10)
          ───────────────────────────────────────────────────────────── */}
      <div className="fixed bottom-0 left-0 lg:left-64 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-t border-slate-200 dark:border-slate-800 py-2.5 px-6 shadow-md flex items-center justify-between">
        {/* Left Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (activeTab !== "processed") {
                setActiveTab("processed")
                setResultSuccess(false)
                setResultMessage("กรุณาเลือกรายการในแท็บ 'แฟ้มข้อมูลวิเคราะห์จัดซื้อ (ประวัติโอนแล้ว)' ที่ต้องการคืนค่ากลับไปรอประมวลผล")
                return
              }
              if (selectedProcessedKeys.size === 0) {
                setResultSuccess(false)
                setResultMessage("กรุณาเลือกรายการที่ต้องการคืนค่ากลับไปรอประมวลผลอย่างน้อย 1 รายการ")
                return
              }
              setRevertModalOpen(true)
            }}
            disabled={processing || processedTotal === 0}
            className="border-rose-300 dark:border-rose-700 bg-rose-50/70 hover:bg-rose-100 text-rose-700 dark:text-rose-300 text-xs font-semibold h-8"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5 text-rose-600" />
            คืนค่ากลับไปรอประมวลผล{selectedProcessedCount > 0 ? ` (${selectedProcessedCount})` : ""}
          </Button>

          <Button
            size="sm"
            onClick={() => setConfirmModalOpen(true)}
            disabled={processing}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs h-8"
          >
            <Play className="w-3.5 h-3.5 mr-1.5 fill-current" />
            เริ่มประมวลผลข้อมูล (Enter / F10)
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
            className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs h-8"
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
          className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-semibold h-8"
        >
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
