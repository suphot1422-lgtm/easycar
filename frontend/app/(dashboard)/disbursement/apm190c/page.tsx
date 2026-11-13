"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, Eye, FileText,
  ChevronLeft, ChevronRight, Building2, Calendar,
  Layers, CheckSquare, Square, X, Check, SlidersHorizontal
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
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface VoucherDoc {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  voucher_no: number
  seq_no: number
  voucher_date: number
  voucher_date_formatted: string
  vendor_code: string
  payee_code: string
  payee_name: string
  dept_code: string
  dept_name: string
  bank_code: string
  bank_name: string
  bank_account_no: string
  cheque_no: string
  total_amount: number
  total_tax: number
  net_amount: number
  payin_type: string
  transfer_flag: string
  batch_code: string
  batch_no: number
  wht_type: string
  narrative: string
  invoice_count: number
}

interface FilterOption {
  code: string
  name: string
}

function getVoucherRowKey(v: VoucherDoc): string {
  return `${v.company_code || "99"}-${v.branch_code || "00"}-${v.doc_code || "176"}-${v.voucher_no}-${v.seq_no || 1}`
}

function toDateComparable(dmy: string): number {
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

export default function APM190CPage() {
  const router = useRouter()

  // ── States ──
  const [vouchers, setVouchers] = useState<VoucherDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [departments, setDepartments] = useState<FilterOption[]>([])
  const [banks, setBanks] = useState<FilterOption[]>([])

  // ── Filter States (Rule 20) ──
  const [searchQuery, setSearchQuery] = useState("")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [batchStatusFilter, setBatchStatusFilter] = useState("ALL") // 'ALL', 'READY', 'BATCHED'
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

  // ── Selection & Cursor States (Rule 21) ──
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  // ── Detail Modal State (AS/400 SFL05 / F6) ──
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<any | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // ── Batch Modal State (AS/400 SCRN03) ──
  const [batchModalOpen, setBatchModalOpen] = useState(false)
  const [customBatchNo, setCustomBatchNo] = useState("")

  // ── Print Dialog State (Rule 23 & Rule 25) ──
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<VoucherPrintData | VoucherPrintData[] | null>(null)

  // ── Fetch Documents ──
  const fetchDocuments = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm190c/documents?page=1&page_size=1000`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเอกสารใบอนุมัติจ่ายได้")
      const data = await res.json()
      setVouchers(data.items || [])
      if (data.departments) setDepartments(data.departments)
      if (data.banks) setBanks(data.banks)
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchDocuments()
  }, [fetchDocuments])

  // ── Filtered Vouchers ──
  const filteredVouchers = useMemo(() => {
    let result = [...vouchers]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        v =>
          v.voucher_no.toString().includes(q) ||
          (v.payee_name && v.payee_name.toLowerCase().includes(q)) ||
          (v.payee_code && v.payee_code.toLowerCase().includes(q)) ||
          (v.cheque_no && v.cheque_no.toLowerCase().includes(q)) ||
          (v.bank_name && v.bank_name.toLowerCase().includes(q)) ||
          (v.dept_name && v.dept_name.toLowerCase().includes(q)) ||
          (v.batch_no && v.batch_no.toString().includes(q))
      )
    }

    if (branchFilter !== "ALL") {
      result = result.filter(v => (v.branch_code || "00") === branchFilter)
    }

    if (deptFilter !== "ALL") {
      result = result.filter(v => (v.dept_code || "").trim() === deptFilter)
    }

    if (bankFilter !== "ALL") {
      result = result.filter(v => (v.bank_code || "").trim() === bankFilter)
    }

    if (batchStatusFilter === "READY") {
      result = result.filter(v => !v.batch_no || v.batch_no === 0)
    } else if (batchStatusFilter === "BATCHED") {
      result = result.filter(v => v.batch_no && v.batch_no > 0)
    }

    if (dateFrom) {
      const fromVal = toDateComparable(dateFrom)
      if (fromVal > 0) {
        result = result.filter(v => toDateComparable(v.voucher_date_formatted || "") >= fromVal)
      }
    }
    if (dateTo) {
      const toVal = toDateComparable(dateTo)
      if (toVal > 0) {
        result = result.filter(v => toDateComparable(v.voucher_date_formatted || "") <= toVal)
      }
    }

    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [vouchers, searchQuery, branchFilter, deptFilter, bankFilter, batchStatusFilter, dateFrom, dateTo])

  // ── Pagination (Rule 7 & Rule 12) ──
  const totalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE))
  const paginatedVouchers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredVouchers.slice(start, start + PAGE_SIZE)
  }, [filteredVouchers, page])

  // ── Auto-select first row (Rule 21 Subfile Cursor) ──
  useEffect(() => {
    if (paginatedVouchers.length > 0) {
      const firstKey = getVoucherRowKey(paginatedVouchers[0])
      if (focusedKey === null || !paginatedVouchers.some(v => getVoucherRowKey(v) === focusedKey)) {
        setFocusedKey(firstKey)
      }
    } else {
      setFocusedKey(null)
    }
  }, [paginatedVouchers, focusedKey])

  // ── Toggle Single Selection Checkbox ──
  const toggleSelect = (rowKey: string) => {
    setSelectedKeys(prev =>
      prev.includes(rowKey) ? prev.filter(x => x !== rowKey) : [...prev, rowKey]
    )
  }

  // ── Select All on Current Page ──
  const toggleSelectAllCurrentPage = () => {
    const pageKeys = paginatedVouchers.map(v => getVoucherRowKey(v))
    const allSelected = pageKeys.length > 0 && pageKeys.every(k => selectedKeys.includes(k))
    if (allSelected) {
      setSelectedKeys(prev => prev.filter(k => !pageKeys.includes(k)))
    } else {
      setSelectedKeys(prev => Array.from(new Set([...prev, ...pageKeys])))
    }
  }

  // ── Clear Selection ──
  const clearSelection = () => {
    setSelectedKeys([])
  }

  // ── View Voucher Detail Modal (AS/400 SFL05 / F6) ──
  const handleOpenDetail = async (v: VoucherDoc) => {
    try {
      setDetailLoading(true)
      setDetailModalOpen(true)
      const params = new URLSearchParams({
        doc_code: v.doc_code || "176",
        branch_code: v.branch_code || "00",
        company_code: v.company_code || "99"
      })
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${v.voucher_no}?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายละเอียดเอกสารได้")
      const detail = await res.json()
      setSelectedDetail(detail)
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    } finally {
      setDetailLoading(false)
    }
  }

  // ── Print Preview Handler (Rule 23 & Rule 25) ──
  const handleOpenPrintVouchers = async (
    targets: Array<VoucherDoc | { voucher_no: number; doc_code?: string; branch_code?: string; company_code?: string }>
  ) => {
    if (targets.length === 0) {
      alert("กรุณาเลือกรายการที่ต้องการพิมพ์")
      return
    }

    try {
      setProcessing(true)
      const payloads: VoucherPrintData[] = await Promise.all(
        targets.map(async (t) => {
          const vNo = t.voucher_no
          const dCode = t.doc_code || "176"
          const bCode = t.branch_code || "00"
          const cCode = t.company_code || "99"

          const params = new URLSearchParams({
            doc_code: dCode,
            branch_code: bCode,
            company_code: cCode
          })

          const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}?${params.toString()}`)
          if (!res.ok) throw new Error(`ไม่สามารถโหลดข้อมูลสำหรับพิมพ์เลขที่ ${vNo} ได้`)
          const detail = await res.json()

          const h = detail.header || {}
          const p = detail.payee || {}

          return {
            voucher_title: "ใบขออนุมัติการจ่ายเงิน (Approval Voucher)",
            doc_no: h.voucher_no || vNo,
            doc_date: h.approval_date || h.voucher_date_formatted || "",
            due_date: h.due_date || "",
            payment_method: h.payin_type === "U" ? "จ่ายนอกเขต (Upcountry)" : "จ่ายในเขต (Local)",
            bank_name: h.bank_name || h.bank_code,
            cheque_no: h.cheque_no || "",
            cheque_date: h.cheque_date_formatted || "",
            payee_code: h.vendor_code || h.payee_code || "",
            payee_name: p.payee_name || h.payee_name || "",
            tax_id: p.tax_id || h.tax_id || "",
            payee_address: [p.address1, p.address2].filter(Boolean).join(" "),
            invoices: (detail.invoices || []).map((inv: any) => ({
              seq_no: inv.seq_no,
              invoice_no: inv.invoice_no,
              invoice_date: inv.invoice_date,
              amount: inv.invoice_amount || inv.gross_amount || 0,
              wht_amount: inv.wht_amount || inv.tax_amount || 0,
              net_amount: inv.net_amount || 0,
              narrative: inv.narrative || inv.remark || ""
            })),
            gl_entries: (detail.gl_entries || []).map((gl: any) => ({
              seq_no: gl.seq_no || gl.line_no,
              account_code: gl.account_code,
              account_name: gl.account_name,
              debit_credit: gl.debit_credit || (gl.credit > 0 ? "C" : "D"),
              amount: gl.amount || (gl.debit || gl.credit || 0),
              narrative: gl.narrative || gl.description || ""
            })),
            total_gross: h.approved_amount || h.total_amount || 0,
            total_wht: h.wht_amount || h.total_tax || 0,
            net_amount: h.net_amount || 0,
            narrative: h.narrative || h.remark || ""
          }
        })
      )

      setPrintData(payloads.length === 1 ? payloads[0] : payloads)
      setPrintOpen(true)
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดแบบฟอร์มเอกสาร")
    } finally {
      setProcessing(false)
    }
  }

  // ── Print Current / Selected ──
  const handlePrintAction = () => {
    if (selectedKeys.length > 0) {
      const selectedItems = vouchers.filter(v => selectedKeys.includes(getVoucherRowKey(v)))
      if (selectedItems.length > 0) {
        handleOpenPrintVouchers(selectedItems)
        return
      }
    }
    if (focusedKey) {
      const item = vouchers.find(v => getVoucherRowKey(v) === focusedKey)
      if (item) {
        handleOpenPrintVouchers([item])
        return
      }
    }
    alert("กรุณาเลือกรายการที่ต้องการพิมพ์")
  }

  // ── Open Detail for Focused Item (F6) ──
  const handleDetailAction = () => {
    if (focusedKey) {
      const item = vouchers.find(v => getVoucherRowKey(v) === focusedKey)
      if (item) {
        handleOpenDetail(item)
        return
      }
    }
    if (paginatedVouchers.length > 0) {
      handleOpenDetail(paginatedVouchers[0])
    }
  }

  // ── Batch Process Handler (Assign or Cancel Batch No.) ──
  const handleBatchProcess = async (action: "assign" | "cancel") => {
    if (selectedKeys.length === 0) {
      alert("กรุณาเลือกใบอนุมัติที่ต้องการจัดทำชุด Batch")
      return
    }

    const selectedItems = vouchers.filter(v => selectedKeys.includes(getVoucherRowKey(v)))
    const parsedBatch = customBatchNo.trim() ? parseInt(customBatchNo.trim(), 10) : undefined

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm190c/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: selectedItems.map(v => ({
            voucher_no: v.voucher_no,
            doc_code: v.doc_code || "176",
            branch_code: v.branch_code || "00",
            company_code: v.company_code || "99"
          })),
          batch_no: parsedBatch,
          action
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ดำเนินการจัดชุด Batch ไม่สำเร็จ")
      }

      const resData = await res.json()
      alert(resData.message || "ดำเนินการสำเร็จ")
      setBatchModalOpen(false)
      setCustomBatchNo("")
      setSelectedKeys([])
      await fetchDocuments()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Keyboard Shortcuts (Rule 21 Subfile Traversal & Action Readiness) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
        return
      }

      if (e.key === "F12") {
        e.preventDefault()
        fetchDocuments()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleDetailAction()
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrintAction()
      } else if (e.key === "F9") {
        e.preventDefault()
        if (selectedKeys.length > 0) {
          setBatchModalOpen(true)
        } else if (focusedKey) {
          toggleSelect(focusedKey)
        }
      } else if (e.key === " " || e.code === "Space") {
        e.preventDefault()
        if (focusedKey) {
          toggleSelect(focusedKey)
        }
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        if (paginatedVouchers.length === 0) return
        const currentIdx = paginatedVouchers.findIndex(v => getVoucherRowKey(v) === focusedKey)
        if (currentIdx < paginatedVouchers.length - 1) {
          setFocusedKey(getVoucherRowKey(paginatedVouchers[currentIdx + 1]))
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        if (paginatedVouchers.length === 0) return
        const currentIdx = paginatedVouchers.findIndex(v => getVoucherRowKey(v) === focusedKey)
        if (currentIdx > 0) {
          setFocusedKey(getVoucherRowKey(paginatedVouchers[currentIdx - 1]))
        }
      } else if (e.key === "Escape" || e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fetchDocuments, router, selectedKeys, focusedKey, paginatedVouchers, vouchers])

  // ── Summary Stats ──
  const stats = useMemo(() => {
    const selectedItems = vouchers.filter(v => selectedKeys.includes(getVoucherRowKey(v)))
    const selectedAmount = selectedItems.reduce((s, v) => s + Number(v.net_amount || 0), 0)
    const batchedCount = vouchers.filter(v => v.batch_no && v.batch_no > 0).length
    const readyCount = vouchers.filter(v => !v.batch_no || v.batch_no === 0).length

    return {
      totalCount: vouchers.length,
      batchedCount,
      readyCount,
      selectedCount: selectedKeys.length,
      selectedTotal: selectedAmount
    }
  }, [vouchers, selectedKeys])

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    branchFilter !== "ALL" ||
    deptFilter !== "ALL" ||
    bankFilter !== "ALL" ||
    batchStatusFilter !== "ALL" ||
    dateFrom ||
    dateTo
  )

  const clearAllFilters = () => {
    setSearchQuery("")
    setBranchFilter("ALL")
    setDeptFilter("ALL")
    setBankFilter("ALL")
    setBatchStatusFilter("ALL")
    setDateFrom("")
    setDateTo("")
    setPage(1)
  }

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">

        {/* ══ SECTION 1: HEADER BAR (Rule 10 & Rule 22: Single F12 Refresh) ══ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 border border-indigo-200 dark:border-indigo-900/50">
              <Layers className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  จัดทำเอกสารใบอนุมัติจ่าย ที่ผ่านแล้ว
                </h1>
                <span className="text-xs text-slate-500 font-mono">[APM190C]</span>
                <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                  ดับเบิลคลิกเพื่อดูรายละเอียด (F6)
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Process Select Pre-Payment For Approved Status & Payment Batch Printing — IBM AS/400
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchDocuments}
              variant="outline"
              disabled={loading}
              className="text-xs h-8 px-3 flex items-center gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="รีเฟรชข้อมูล (F12)"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* ══ SECTION 2: BALANCED 2-ROW FILTER BAR (Rule 20) ══ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3 space-y-2.5 shrink-0">
          {/* Row 1: Search & Date Range */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 flex-1 min-w-[300px]">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                ค้นหา:
              </span>
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหาเลขที่ใบอนุมัติ / ชื่อผู้รับเงิน / ธนาคาร / เลขที่เช็ค / Batch No..."
                  className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 w-full"
                  maxLength={50}
                />
              </div>
            </div>

            {/* Date Range Picker (Rule 5: AS400DatePicker) */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                ช่วงวันที่:
              </span>
              <AS400DatePicker
                value={dateFrom}
                onChange={(val) => {
                  setDateFrom(val)
                  setPage(1)
                }}
                className="w-32"
              />
              <span className="text-xs text-slate-400">ถึง</span>
              <AS400DatePicker
                value={dateTo}
                onChange={(val) => {
                  setDateTo(val)
                  setPage(1)
                }}
                className="w-32"
              />
            </div>
          </div>

          {/* Row 2: Secondary Dropdowns (Branch, Dept, Bank, Batch Status) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              {/* Branch Selector */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-400">สาขา:</span>
                <select
                  value={branchFilter}
                  onChange={(e) => {
                    setBranchFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <option value="ALL">-- ทุกสาขา --</option>
                  <option value="00">00 สำนักงานใหญ่</option>
                  <option value="01">01 สาขา</option>
                </select>
              </div>

              {/* Department Selector */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-400">แผนก:</span>
                <select
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 max-w-[180px] truncate"
                >
                  <option value="ALL">-- ทุกแผนก ({departments.length}) --</option>
                  {departments.map(d => (
                    <option key={d.code} value={d.code}>
                      {d.code} - {d.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bank Selector */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-400">ธนาคาร:</span>
                <select
                  value={bankFilter}
                  onChange={(e) => {
                    setBankFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 max-w-[200px] truncate"
                >
                  <option value="ALL">-- ทุกธนาคาร ({banks.length}) --</option>
                  {banks.map(b => (
                    <option key={b.code} value={b.code}>
                      {b.code} - {b.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Batch Status Segmented Tabs */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-400">สถานะชุด:</span>
                <div className="flex rounded border border-slate-300 dark:border-slate-700 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setBatchStatusFilter("ALL")
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 transition-colors",
                      batchStatusFilter === "ALL"
                        ? "bg-slate-800 text-white font-medium dark:bg-slate-200 dark:text-slate-900"
                        : "bg-white dark:bg-slate-800 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    ทั้งหมด ({stats.totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchStatusFilter("BATCHED")
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 border-l border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1",
                      batchStatusFilter === "BATCHED"
                        ? "bg-indigo-600 text-white font-medium"
                        : "bg-white dark:bg-slate-800 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                    มีเลข Batch แล้ว ({stats.batchedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchStatusFilter("READY")
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 border-l border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1",
                      batchStatusFilter === "READY"
                        ? "bg-amber-600 text-white font-medium"
                        : "bg-white dark:bg-slate-800 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    รอดำเนินการ ({stats.readyCount})
                  </button>
                </div>
              </div>
            </div>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearAllFilters}
                className="h-7 text-xs px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <X className="w-3.5 h-3.5 mr-1" />
                ล้างตัวกรอง
              </Button>
            )}
          </div>
        </div>

        {/* ══ SECTION 3: SUBFILE TABLE (SFL03 - Rule 12 & Rule 21) ══ */}
        <div className="bg-white dark:bg-slate-900 rounded border border-slate-300 dark:border-slate-800 shadow-sm flex flex-col overflow-hidden">
          <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
            <Table className="text-xs w-full min-w-[1150px] border-collapse">
              <TableHeader className="bg-slate-100 dark:bg-slate-800/90 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10 shadow-sm divide-x divide-slate-200 dark:divide-slate-700">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 text-center p-2">
                    <button
                      type="button"
                      onClick={toggleSelectAllCurrentPage}
                      className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="เลือกทั้งหมดในหน้านี้"
                    >
                      {paginatedVouchers.length > 0 &&
                      paginatedVouchers.every(v => selectedKeys.includes(getVoucherRowKey(v))) ? (
                        <CheckSquare className="w-4 h-4 text-blue-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">Batch No.</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">เลขที่ใบอนุมัติ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">วันที่</TableHead>
                  <TableHead className="w-28 text-xs font-semibold text-slate-700 dark:text-slate-300">แผนก</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300">ชื่อผู้รับเงิน</TableHead>
                  <TableHead className="w-44 text-xs font-semibold text-slate-700 dark:text-slate-300">ธนาคาร / เช็ค</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-300">ยอดเงินรวม</TableHead>
                  <TableHead className="w-24 text-right text-xs font-semibold text-slate-700 dark:text-slate-300">หัก ณ ที่จ่าย</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-300">ยอดจ่ายสุทธิ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading && vouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-48 text-center text-xs text-slate-400">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-indigo-500" />
                      กำลังโหลดข้อมูลเอกสารใบอนุมัติจ่าย...
                    </TableCell>
                  </TableRow>
                ) : paginatedVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-xs text-slate-400">
                      ไม่พบเอกสารใบอนุมัติจ่ายตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedVouchers.map((v, idx) => {
                    const rowKey = getVoucherRowKey(v)
                    const isSelected = selectedKeys.includes(rowKey)
                    const isFocused = focusedKey === rowKey
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1

                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => setFocusedKey(rowKey)}
                        onDoubleClick={() => handleOpenDetail(v)}
                        className={cn(
                          "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60",
                          isFocused && "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]",
                          isSelected && !isFocused && "bg-indigo-50/50 dark:bg-indigo-950/30",
                          !isSelected && !isFocused && (idx % 2 === 1 ? "bg-slate-50/40 dark:bg-slate-900/40" : "")
                        )}
                      >
                        {/* Checkbox */}
                        <TableCell className="p-2 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => toggleSelect(rowKey)}
                            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-blue-600" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400" />
                            )}
                          </button>
                        </TableCell>

                        {/* Row Index */}
                        <TableCell className="text-center font-mono text-xs text-slate-500">
                          {rowIdx}
                        </TableCell>

                        {/* Batch No (RGDRT3) */}
                        <TableCell className="text-center">
                          {v.batch_no && v.batch_no > 0 ? (
                            <Badge
                              variant="outline"
                              className="font-mono text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800"
                            >
                              {v.batch_no}
                            </Badge>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">- รอดำเนินการ -</span>
                          )}
                        </TableCell>

                        {/* Voucher No (DNORT3) */}
                        <TableCell className="text-center font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                          {v.voucher_no}
                        </TableCell>

                        {/* Voucher Date (IDTRT3) */}
                        <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-400">
                          {v.voucher_date_formatted || "-"}
                        </TableCell>

                        {/* Department */}
                        <TableCell className="text-xs text-slate-700 dark:text-slate-300">
                          <div className="truncate max-w-[120px]" title={`${v.dept_code} ${v.dept_name}`}>
                            {v.dept_name || v.dept_code || "-"}
                          </div>
                        </TableCell>

                        {/* Payee Name */}
                        <TableCell className="text-xs text-slate-800 dark:text-slate-200">
                          <div className="font-semibold truncate max-w-[280px]" title={v.payee_name}>
                            {v.payee_name || "-"}
                          </div>
                          {v.payee_code && (
                            <span className="text-[10px] font-mono text-slate-400">
                              รหัส: {v.payee_code}
                            </span>
                          )}
                        </TableCell>

                        {/* Bank & Cheque */}
                        <TableCell className="text-xs text-slate-600 dark:text-slate-400">
                          <div className="truncate max-w-[170px]" title={v.bank_name || v.bank_code}>
                            {v.bank_name || v.bank_code || "-"}
                          </div>
                          {v.cheque_no && (
                            <div className="text-[10px] font-mono text-slate-500">
                              เช็ค: {v.cheque_no}
                            </div>
                          )}
                        </TableCell>

                        {/* Total Gross */}
                        <TableCell className="text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                          {formatCurrency(v.total_amount)}
                        </TableCell>

                        {/* Tax (WHT) */}
                        <TableCell className="text-right font-mono text-xs text-amber-600 dark:text-amber-400">
                          {formatCurrency(v.total_tax)}
                          {v.wht_type && (
                            <div className="text-[10px] text-slate-400">({v.wht_type})</div>
                          )}
                        </TableCell>

                        {/* Net Amount */}
                        <TableCell className="text-right font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(v.net_amount)}
                        </TableCell>

                        {/* Action Buttons */}
                        <TableCell className="text-center p-1" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(v)}
                              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="ดูรายละเอียดเอกสาร (F6)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPrintVouchers([v])}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="พิมพ์เอกสาร (F8)"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* ── Pagination Bar (Rule 7 & Rule 12) ── */}
          <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 shrink-0 z-10">
            <div>
              แสดง {paginatedVouchers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
              {Math.min(page * PAGE_SIZE, filteredVouchers.length)} จากทั้งหมด{" "}
              {filteredVouchers.length.toLocaleString()} รายการ (หน้าละ {PAGE_SIZE} แถว)
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="h-7 px-2 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                ก่อนหน้า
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
                ถัดไป
                <ChevronRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ══ SECTION 4: PINNED FOOTER ACTION BAR (Rule 10 & Rule 22) ══ */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between shadow-lg">
        {/* Left: Selection Summary Stats */}
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 mr-4 min-w-0">
          <span>
            เลือกแล้ว:{" "}
            <strong className="font-mono font-bold text-indigo-700 dark:text-indigo-400 text-sm">
              {stats.selectedCount}
            </strong>{" "}
            รายการ{" "}
            {stats.selectedCount > 0 && (
              <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold ml-1">
                ({formatCurrency(stats.selectedTotal)} บาท)
              </span>
            )}
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span>
            ทั้งหมด: <strong>{filteredVouchers.length}</strong> รายการ
          </span>
        </div>

        {/* Right: Action Buttons Group */}
        <div className="flex items-center gap-2 shrink-0">
          {/* F6 Detail Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDetailAction}
            className="h-8 text-xs gap-1 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
            title="ดูรายละเอียดเอกสาร (F6)"
          >
            <Eye className="w-3.5 h-3.5 text-blue-600" />
            <span>ดูรายละเอียด (F6)</span>
          </Button>

          {/* F8 Print Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={processing}
            onClick={handlePrintAction}
            className="h-8 text-xs gap-1 border-slate-300 dark:border-slate-700 hover:bg-slate-100 text-slate-800 dark:text-slate-200 font-medium"
            title="พิมพ์เอกสารที่เลือกหรือแถวปัจจุบัน (F8)"
          >
            <Printer className="w-3.5 h-3.5 text-rose-600" />
            <span>พิมพ์ (F8){stats.selectedCount > 0 ? ` (${stats.selectedCount})` : ""}</span>
          </Button>

          {/* Select All on Page Button */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={toggleSelectAllCurrentPage}
            className="h-8 text-xs gap-1 border-slate-300 dark:border-slate-700 hover:bg-slate-100 text-slate-700 dark:text-slate-300"
          >
            <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
            <span>เลือกทั้งหน้า</span>
          </Button>

          {/* Clear Selection Button */}
          {stats.selectedCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearSelection}
              className="h-8 text-xs gap-1 border-slate-300 dark:border-slate-700 hover:bg-slate-100 text-rose-600"
            >
              <X className="w-3.5 h-3.5" />
              <span>ล้างที่เลือก</span>
            </Button>
          )}

          {/* Navigation Hints */}
          <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-400 font-mono px-2">
            <span>[Space] เลือก</span>
            <span>|</span>
            <span>[↑/↓] เลื่อนแถว</span>
          </div>

          {/* F9 / Batch Action Button */}
          <Button
            type="button"
            size="sm"
            disabled={processing || stats.selectedCount === 0}
            onClick={() => setBatchModalOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-semibold shadow-sm transition-all"
            title="จัดทำชุด Batch การจ่ายเงิน (F9)"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>จัดชุด Batch {stats.selectedCount > 0 ? `(${stats.selectedCount} ใบ)` : ""} (F9)</span>
          </Button>

          {/* Rule 10: Exit (F3) Button at Rightmost */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="h-8 text-xs text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ══ DETAIL MODAL (AS/400 SFL05 / F6) ══ */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <DialogHeader className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-blue-600" />
              <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
                รายละเอียดใบขออนุมัติการจ่ายเงินเลขที่ {selectedDetail?.header?.voucher_no}
              </DialogTitle>
              <Badge variant="outline" className="font-mono text-[10px]">
                {selectedDetail?.header?.doc_code === "177" ? "177 — เงินทดรอง" : "176 — อนุมัติจ่าย"}
              </Badge>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {detailLoading || !selectedDetail ? (
              <div className="py-20 text-center text-xs text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-indigo-500" />
                กำลังโหลดรายละเอียดเอกสาร...
              </div>
            ) : (
              <>
                {/* Header Information Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded border border-slate-200 dark:border-slate-700 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[11px]">ผู้รับเงิน:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {selectedDetail.payee?.payee_name || selectedDetail.header?.payee_name}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">วันที่เอกสาร:</span>
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                      {selectedDetail.header?.voucher_date_formatted || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ธนาคาร / เช็ค:</span>
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {selectedDetail.header?.bank_name || selectedDetail.header?.bank_code || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">ยอดสุทธิ:</span>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
                      {formatCurrency(selectedDetail.header?.net_amount)} บาท
                    </span>
                  </div>
                </div>

                {/* Invoices Breakdown Table */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      รายการใบแจ้งหนี้ / เอกสารที่ตัดจ่าย (171)
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      รวม {selectedDetail.invoices?.length || 0} รายการ
                    </span>
                  </div>
                  <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <Table className="text-xs">
                      <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px]">
                        <TableRow>
                          <TableHead className="w-12 text-center">ลำดับ</TableHead>
                          <TableHead className="w-32">เลขที่ใบแจ้งหนี้</TableHead>
                          <TableHead className="w-24 text-center">วันที่</TableHead>
                          <TableHead className="text-right w-28">ยอดเงินรวม</TableHead>
                          <TableHead className="text-right w-24">หัก ณ ที่จ่าย</TableHead>
                          <TableHead className="text-right w-28">ยอดสุทธิ</TableHead>
                          <TableHead>คำอธิบาย</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {selectedDetail.invoices && selectedDetail.invoices.length > 0 ? (
                          selectedDetail.invoices.map((inv: any, i: number) => (
                            <TableRow key={i}>
                              <TableCell className="text-center font-mono text-slate-500">{i + 1}</TableCell>
                              <TableCell className="font-mono font-bold text-slate-800 dark:text-slate-200">{inv.invoice_no}</TableCell>
                              <TableCell className="text-center font-mono text-slate-600">{inv.invoice_date || "-"}</TableCell>
                              <TableCell className="text-right font-mono">{formatCurrency(inv.invoice_amount || inv.gross_amount)}</TableCell>
                              <TableCell className="text-right font-mono text-amber-600">{formatCurrency(inv.wht_amount || inv.tax_amount)}</TableCell>
                              <TableCell className="text-right font-mono font-bold text-slate-800 dark:text-slate-200">{formatCurrency(inv.net_amount)}</TableCell>
                              <TableCell className="text-slate-500 truncate max-w-xs">{inv.narrative || inv.remark || "-"}</TableCell>
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell colSpan={7} className="py-4 text-center text-slate-400">
                              ไม่มีรายการใบแจ้งหนี้ตัดจ่าย
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {/* GL Accounting Distribution Table */}
                {selectedDetail.gl_entries && selectedDetail.gl_entries.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        การลงบัญชีแยกประเภท (GL Distribution)
                      </h3>
                      <span className="text-[11px] text-slate-500">
                        รวม {selectedDetail.gl_entries.length} รายการ
                      </span>
                    </div>
                    <div className="rounded border border-slate-200 dark:border-slate-800 overflow-hidden">
                      <Table className="text-[11px]">
                        <TableHeader className="bg-slate-100 dark:bg-slate-800">
                          <TableRow>
                            <TableHead className="w-12 text-center">ลำดับ</TableHead>
                            <TableHead className="w-28 font-mono">รหัสบัญชี</TableHead>
                            <TableHead>ชื่อผังบัญชี</TableHead>
                            <TableHead className="text-right w-28">เดบิต (Dr)</TableHead>
                            <TableHead className="text-right w-28">เครดิต (Cr)</TableHead>
                            <TableHead>คำอธิบายรายการ</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {selectedDetail.gl_entries.map((g: any, i: number) => {
                            const isDebit = g.debit_credit === "D" || g.debit > 0
                            return (
                              <TableRow key={i}>
                                <TableCell className="text-center font-mono text-slate-500">{i + 1}</TableCell>
                                <TableCell className="font-mono font-bold text-slate-700 dark:text-slate-300">{g.account_code}</TableCell>
                                <TableCell className="text-slate-800 dark:text-slate-200">{g.account_name}</TableCell>
                                <TableCell className="text-right font-mono">{isDebit ? formatCurrency(g.amount || g.debit) : "-"}</TableCell>
                                <TableCell className="text-right font-mono">{!isDebit ? formatCurrency(g.amount || g.credit) : "-"}</TableCell>
                                <TableCell className="text-slate-500 truncate max-w-xs">{g.narrative || g.description || "-"}</TableCell>
                              </TableRow>
                            )
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDetailModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง (F3)
            </Button>
            {selectedDetail?.header && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setDetailModalOpen(false)
                  handleOpenPrintVouchers([selectedDetail.header])
                }}
                className="text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>พิมพ์ใบสำคัญนี้ (F8)</span>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ BATCH ASSIGN MODAL (AS/400 SCRN03) ══ */}
      <Dialog open={batchModalOpen} onOpenChange={setBatchModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-indigo-600" />
              <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100">
                จัดทำชุด Batch การจ่ายเงิน (APM190)
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">จำนวนใบอนุมัติที่เลือก:</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">{stats.selectedCount} รายการ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">ยอดรวมจ่ายสุทธิ:</span>
                <span className="font-bold font-mono text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(stats.selectedTotal)} บาท
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                เลขที่ Batch No. (ปล่อยว่างเพื่อออกเลขอัตโนมัติ):
              </label>
              <Input
                type="number"
                value={customBatchNo}
                onChange={(e) => setCustomBatchNo(e.target.value)}
                placeholder="เช่น 10050 หรือปล่อยว่าง"
                className="h-8 text-xs font-mono"
              />
              <p className="text-[11px] text-slate-500 italic">
                * ระบบ AS/400 จะจัดเก็บ Batch ในรหัสเอกสาร 400 (RGDRT3) เพื่อใช้พิมพ์และตรวจสอบประจำวัน
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setBatchModalOpen(false)}
              className="text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={processing}
              onClick={() => handleBatchProcess("assign")}
              className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
            >
              {processing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" />
                  กำลังประมวลผล...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 mr-1.5" />
                  ยืนยันจัดชุด Batch
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ PRINT DIALOG (Rule 23 Isolated Iframe Canvas) ══ */}
      {printOpen && printData && (
        <VoucherPrintDialog
          open={printOpen}
          onOpenChange={setPrintOpen}
          data={printData}
        />
      )}
    </div>
  )
}
