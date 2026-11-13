"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Send, CheckSquare, Square,
  ChevronLeft, ChevronRight, FileText, RotateCcw,
  Printer, Calendar, X, Building2
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface VoucherItem {
  company_code: string
  branch_code?: string
  doc_code: string
  voucher_no: number
  seq_no?: number
  fiscal_year?: number
  voucher_date: number
  voucher_date_formatted: string
  approval_date?: string
  due_date?: string
  transfer_flag: string
  send_status?: string
  status: string
  payin_type?: string
  dept_code?: string
  payee_code: string
  vendor_code?: string
  payee_name: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  approved_amount?: number
  total_amount: number
  wht_amount?: number
  total_tax: number
  net_amount: number
  narrative?: string
  remark?: string
}

function getVoucherRowKey(v: VoucherItem): string {
  return `${v.company_code || "99"}-${v.branch_code || "00"}-${v.doc_code || "176"}-${v.voucher_no}-${v.seq_no || 1}-${v.vendor_code || v.payee_code || ""}`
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

function parseNarrativePayee(payeeName: string): { docRef: string; cleanName: string } {
  if (!payeeName) return { docRef: "", cleanName: "" }
  const s = payeeName.trim()
  const match = s.match(/^([A-Za-z0-9\u0E00-\u0E7F]{3,16}\d+)\s+(.+)$/)
  if (match) {
    return { docRef: match[1], cleanName: match[2] }
  }
  return { docRef: "", cleanName: s }
}

export default function APM180CPage() {
  const router = useRouter()

  // ── States ──
  const [vouchers, setVouchers] = useState<VoucherItem[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [branchFilter, setBranchFilter] = useState<string>("ALL")
  const [docTypeFilter, setDocTypeFilter] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("N") // default: Pending Send (รอส่ง สนญ.)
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
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  // ── Print Dialog State (Rule 23) ──
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<VoucherPrintData | VoucherPrintData[] | null>(null)

  // ── Fetch Vouchers ──
  const fetchVouchers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm180c/vouchers?page=1&page_size=1000&send_status=all`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบอนุมัติได้")
      const data = await res.json()
      setVouchers(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchVouchers()
  }, [fetchVouchers])

  // ── Print Preview Handler (Supports Single or Batch Multi-Voucher) ──
  const handleOpenPrintVouchers = async (
    targets: Array<number | { voucher_no: number; doc_code?: string; branch_code?: string }>
  ) => {
    if (targets.length === 0) {
      alert("กรุณาเลือกรายการที่ต้องการพิมพ์")
      return
    }

    try {
      setProcessing(true)
      const payloads: VoucherPrintData[] = await Promise.all(
        targets.map(async (t) => {
          const vNo = typeof t === "number" ? t : t.voucher_no
          const dCode = typeof t === "number" ? "" : (t.doc_code || "")
          const bCode = typeof t === "number" ? "" : (t.branch_code || "")

          const params = new URLSearchParams()
          if (dCode) params.append("doc_code", dCode)
          if (bCode) params.append("branch_code", bCode)
          const qs = params.toString() ? `?${params.toString()}` : ""

          const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}${qs}`)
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

  const handleOpenPrintVoucher = (
    v: number | { voucher_no: number; doc_code?: string; branch_code?: string }
  ) => {
    handleOpenPrintVouchers([v])
  }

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
          (v.bank_name && v.bank_name.toLowerCase().includes(q))
      )
    }

    if (branchFilter !== "ALL") {
      result = result.filter(v => (v.branch_code || "00") === branchFilter)
    }

    if (docTypeFilter !== "ALL") {
      result = result.filter(v => (v.doc_code || "176") === docTypeFilter)
    }

    if (statusFilter !== "ALL") {
      result = result.filter(v => (v.transfer_flag || "N") === statusFilter)
    }

    if (dateFrom) {
      const fromVal = toDateComparable(dateFrom)
      if (fromVal > 0) {
        result = result.filter(v => toDateComparable(v.voucher_date_formatted || v.approval_date || "") >= fromVal)
      }
    }
    if (dateTo) {
      const toVal = toDateComparable(dateTo)
      if (toVal > 0) {
        result = result.filter(v => toDateComparable(v.voucher_date_formatted || v.approval_date || "") <= toVal)
      }
    }

    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [vouchers, searchQuery, branchFilter, docTypeFilter, statusFilter, dateFrom, dateTo])

  // ── Pagination (Rule 7) ──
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

  // ── Print Current / Focused Voucher (Supports Multi-Selection Batch) ──
  const handlePrintCurrent = () => {
    if (selectedKeys.length > 0) {
      const selectedItems = vouchers.filter(v => selectedKeys.includes(getVoucherRowKey(v)))
      if (selectedItems.length > 0) {
        handleOpenPrintVouchers(selectedItems.map(v => ({
          voucher_no: v.voucher_no,
          doc_code: v.doc_code,
          branch_code: v.branch_code
        })))
        return
      }
    }
    if (focusedKey) {
      const item = vouchers.find(v => getVoucherRowKey(v) === focusedKey)
      if (item) {
        handleOpenPrintVouchers([{
          voucher_no: item.voucher_no,
          doc_code: item.doc_code,
          branch_code: item.branch_code
        }])
        return
      }
    }
    alert("กรุณาเลือกรายการที่ต้องการพิมพ์")
  }

  // ── Batch Process (Send or Cancel) ──
  const handleBatchAction = async (action: "send" | "cancel") => {
    if (selectedKeys.length === 0) {
      alert("กรุณาเลือกใบอนุมัติที่ต้องการทำรายการ")
      return
    }

    const selectedItems = vouchers.filter(v => selectedKeys.includes(getVoucherRowKey(v)))
    const voucherNos = Array.from(new Set(selectedItems.map(v => v.voucher_no)))

    const actionText = action === "send" ? "ส่งสำนักงานใหญ่" : "ยกเลิกการส่งสำนักงานใหญ่"
    if (!confirm(`ยืนยันการ${actionText} จำนวน ${selectedKeys.length} รายการ หรือไม่?`)) return

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm180c/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucher_nos: voucherNos,
          items: selectedItems.map(v => ({
            voucher_no: v.voucher_no,
            doc_code: v.doc_code || "176",
            branch_code: v.branch_code || "00",
            company_code: v.company_code || "99"
          })),
          send_status: action === "send" ? "Y" : "N",
          action
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ทำรายการไม่สำเร็จ")
      }

      const resData = await res.json()
      alert(resData.message || `ทำรายการสำเร็จ: ${resData.updated_count || resData.count || selectedKeys.length} รายการ`)
      setSelectedKeys([])
      await fetchVouchers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Hotkeys (Rule 21 Subfile Traversal & Action Readiness) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in input
      if (["INPUT", "SELECT", "TEXTAREA"].includes((e.target as HTMLElement)?.tagName)) {
        return
      }

      if (e.key === "F12") {
        e.preventDefault()
        fetchVouchers()
      } else if (e.key === "F9") {
        e.preventDefault()
        if (selectedKeys.length > 0) {
          handleBatchAction(statusFilter === "Y" ? "cancel" : "send")
        } else if (focusedKey) {
          toggleSelect(focusedKey)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        handlePrintCurrent()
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
  }, [fetchVouchers, router, selectedKeys, statusFilter, focusedKey, paginatedVouchers, vouchers])

  // ── Summary Stats ──
  const stats = useMemo(() => {
    const pendingList = vouchers.filter(v => (v.transfer_flag || v.send_status || "N") !== "Y")
    const sentList = vouchers.filter(v => (v.transfer_flag || v.send_status || "N") === "Y")
    const selectedItems = vouchers.filter(v => selectedKeys.includes(getVoucherRowKey(v)))
    const selectedAmount = selectedItems.reduce((s, v) => s + Number(v.net_amount || 0), 0)

    return {
      pendingCount: pendingList.length,
      pendingTotal: pendingList.reduce((s, v) => s + Number(v.net_amount || 0), 0),
      sentCount: sentList.length,
      sentTotal: sentList.reduce((s, v) => s + Number(v.net_amount || 0), 0),
      selectedCount: selectedKeys.length,
      selectedTotal: selectedAmount
    }
  }, [vouchers, selectedKeys])

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    branchFilter !== "ALL" ||
    docTypeFilter !== "ALL" ||
    dateFrom ||
    dateTo
  )

  const clearAllFilters = () => {
    setSearchQuery("")
    setBranchFilter("ALL")
    setDocTypeFilter("ALL")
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
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 border border-rose-200 dark:border-rose-900/50">
              <Send className="w-5 h-5 text-rose-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่
                </h1>
                <span className="text-xs text-slate-500 font-mono">[APM180C]</span>
                <span className="text-[10px] text-slate-400 bg-slate-100 dark:bg-slate-800 border px-1.5 py-0.5 rounded">
                  ดับเบิลคลิกเพื่อดูเอกสาร
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Online Approved Pre-Pay Amount As Request Send Head Office — IBM AS/400
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchVouchers}
              variant="outline"
              disabled={loading}
              className="text-xs h-8 px-3 flex items-center gap-1.5 border-slate-300 shadow-sm cursor-pointer"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* ══ SECTION 2: BALANCED 2-ROW FILTER BAR (Rule 20) ══ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3 shrink-0 space-y-2">
          {/* Row 1: Main Query Layer */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-1 min-w-[280px]">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ค้นหา:</span>
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหาเลขที่ใบอนุมัติ / ชื่อผู้รับเงิน / รหัส / ธนาคาร / เลขที่เช็ค..."
                  className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300"
                  maxLength={50}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(""); setPage(1) }}
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Date Range: AS400DatePicker */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-medium text-slate-600 dark:text-slate-400">ช่วงวันที่:</span>
              <div className="w-28">
                <AS400DatePicker
                  value={dateFrom}
                  onChange={(val) => { setDateFrom(val); setPage(1) }}
                  placeholder="วว/ดด/ปป"
                />
              </div>
              <span className="text-slate-400">ถึง</span>
              <div className="w-28">
                <AS400DatePicker
                  value={dateTo}
                  onChange={(val) => { setDateTo(val); setPage(1) }}
                  placeholder="วว/ดด/ปป"
                />
              </div>
              {(dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => { setDateFrom(""); setDateTo(""); setPage(1) }}
                  className="text-[11px] text-rose-600 hover:underline ml-1"
                >
                  ล้างวันที่
                </button>
              )}
            </div>
          </div>

          {/* Row 2: AS/400 Classification Layer */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/60">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-slate-600 dark:text-slate-400">สาขา:</span>
                <select
                  value={branchFilter}
                  onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}
                  className="h-7 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  <option value="ALL">-- ทุกสาขา --</option>
                  <option value="00">00 - สำนักงานใหญ่</option>
                  <option value="01">01 - สาขา 1</option>
                  <option value="02">02 - สาขา 2</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-medium text-slate-600 dark:text-slate-400">ประเภท:</span>
                <select
                  value={docTypeFilter}
                  onChange={(e) => { setDocTypeFilter(e.target.value); setPage(1) }}
                  className="h-7 text-xs border border-slate-300 rounded px-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  <option value="ALL">-- ทุกประเภท (176/177) --</option>
                  <option value="176">176 — ขออนุมัติจ่ายเจ้าหนี้</option>
                  <option value="177">177 — ขออนุมัติจ่ายอื่นๆ</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="font-medium text-slate-600 dark:text-slate-400">สถานะ:</span>
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("N")
                      setSelectedKeys([])
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 text-xs rounded font-medium transition-all cursor-pointer flex items-center gap-1.5",
                      statusFilter === "N"
                        ? "bg-white dark:bg-slate-700 text-amber-700 dark:text-amber-300 shadow-sm font-semibold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    )}
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                    รอส่ง สนญ. ({stats.pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("Y")
                      setSelectedKeys([])
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 text-xs rounded font-medium transition-all cursor-pointer flex items-center gap-1.5",
                      statusFilter === "Y"
                        ? "bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-sm font-semibold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    )}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                    ส่ง สนญ. แล้ว ({stats.sentCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ALL")
                      setSelectedKeys([])
                      setPage(1)
                    }}
                    className={cn(
                      "px-2 py-1 text-xs rounded font-medium transition-all cursor-pointer",
                      statusFilter === "ALL"
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm font-semibold"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-900"
                    )}
                  >
                    ทั้งหมด ({vouchers.length})
                  </button>
                </div>
              </div>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-[11px] text-slate-500 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" /> ล้างตัวกรองทั้งหมด
              </button>
            )}
          </div>
        </div>

        {/* ══ SECTION 3: DATA TABLE CARD (Rule 21 Subfile Traversal) ══ */}
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
            <Table className="text-xs w-full border-collapse">
              <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10 shadow-sm">
                <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="w-9 text-center p-1">
                    <button
                      type="button"
                      onClick={toggleSelectAllCurrentPage}
                      className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                      title="เลือก/ยกเลิกเลือก ทั้งหมดในหน้านี้"
                    >
                      {paginatedVouchers.length > 0 &&
                      paginatedVouchers.every(v => selectedKeys.includes(getVoucherRowKey(v))) ? (
                        <CheckSquare className="h-4 w-4 text-rose-600" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-400" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead className="w-10 text-center px-1">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center px-1">สถานะ</TableHead>
                  <TableHead className="w-24 text-center px-1">เลขที่ใบอนุมัติ</TableHead>
                  <TableHead className="w-20 text-center px-1">วันที่</TableHead>
                  <TableHead className="min-w-[170px] px-2">ชื่อผู้รับเงิน</TableHead>
                  <TableHead className="w-36 px-2">ธนาคาร / เช็ค</TableHead>
                  <TableHead className="w-24 text-right px-2">ยอดเงินรวม</TableHead>
                  <TableHead className="w-20 text-right px-2">หัก ณ ที่จ่าย</TableHead>
                  <TableHead className="w-24 text-right px-2">ยอดจ่ายสุทธิ</TableHead>
                  <TableHead className="w-16 text-center px-1">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loading && vouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-12 text-slate-500">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังโหลดข้อมูลใบอนุมัติจาก AS/400...
                    </TableCell>
                  </TableRow>
                ) : paginatedVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-12 text-slate-500">
                      ไม่พบรายการใบอนุมัติตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedVouchers.map((v, idx) => {
                    const rowKey = getVoucherRowKey(v)
                    const isChecked = selectedKeys.includes(rowKey)
                    const isFocused = focusedKey === rowKey
                    const isSent = (v.transfer_flag || v.send_status || "N") === "Y"
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const { docRef, cleanName } = parseNarrativePayee(v.payee_name)

                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => {
                          setFocusedKey(rowKey)
                        }}
                        onDoubleClick={() => handleOpenPrintVoucher(v)}
                        className={cn(
                          "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60",
                          isFocused && "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]",
                          isChecked && "bg-rose-50/70 dark:bg-rose-950/30",
                          !isFocused && !isChecked && "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                        )}
                      >
                        <TableCell className="text-center py-1 px-1" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(rowKey)}
                            className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-500 px-1">
                          {rowIdx}
                        </TableCell>
                        <TableCell className="text-center px-1">
                          {isSent ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-1.5 py-0.5 font-normal">
                              ส่ง สนญ. แล้ว
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-50 text-amber-700 border-amber-300 text-[10px] px-1.5 py-0.5 font-normal">
                              รอส่ง สนญ.
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100 px-1">
                          {v.voucher_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400 px-1">
                          {v.voucher_date_formatted || v.approval_date || "-"}
                        </TableCell>
                        <TableCell className="px-2 py-1">
                          <div
                            className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[240px] xl:max-w-[340px] 2xl:max-w-[440px]"
                            title={cleanName || v.payee_name || ""}
                          >
                            {cleanName || v.payee_name || "-"}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-mono text-slate-500">
                            {docRef && (
                              <span className="text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-1 rounded">
                                {docRef}
                              </span>
                            )}
                            {(v.payee_code || v.vendor_code) && (
                              <span>รหัส: {v.payee_code || v.vendor_code}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400 px-2 py-1">
                          <div
                            className="truncate text-xs font-mono max-w-[140px] xl:max-w-[200px]"
                            title={v.bank_name || v.bank_code || ""}
                          >
                            {v.bank_name || v.bank_code || "-"}
                          </div>
                          {v.cheque_no && (
                            <div className="text-[10px] text-slate-500 font-mono truncate max-w-[140px] xl:max-w-[200px]">
                              เช็ค: {v.cheque_no}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300 px-2 py-1">
                          {formatCurrency(v.total_amount || 0)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-amber-600 dark:text-amber-400 px-2 py-1">
                          {formatCurrency(v.total_tax || 0)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 px-2 py-1">
                          {formatCurrency(v.net_amount || 0)}
                        </TableCell>
                        <TableCell className="text-center py-1 px-1" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenPrintVoucher(v)}
                              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              title="ดูรายละเอียดเอกสาร"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPrintVoucher(v)}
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

          {/* ── Pagination Controls inside Card (Rule 7) ── */}
          <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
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

      {/* ══ SECTION 4: FIXED FOOTER BAR (Rule 22: Semantics & Responsive Spacing) ══ */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 flex items-center justify-between shadow-lg">
        {/* Left: Real-time Selection & Summary */}
        <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400 mr-4 min-w-0">
          <div className="truncate shrink-0">
            เลือกแล้ว:{" "}
            <strong className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">
              {stats.selectedCount}
            </strong>{" "}
            รายการ
            {stats.selectedCount > 0 && (
              <span className="ml-1 text-slate-900 dark:text-slate-100 font-bold font-mono">
                ({formatCurrency(stats.selectedTotal)} บาท)
              </span>
            )}
          </div>
          <span className="text-slate-300 hidden md:inline">|</span>
          <span className="hidden lg:inline text-slate-500 shrink-0">
            ทั้งหมด: <strong className="font-mono">{filteredVouchers.length}</strong> รายการ
          </span>
          <span className="text-slate-300 hidden md:inline">|</span>

          {/* Action Buttons in Footer */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrintCurrent}
              className={cn(
                "h-7 text-xs flex items-center gap-1 cursor-pointer font-medium transition-colors",
                stats.selectedCount > 0
                  ? "border-blue-400 bg-blue-50/90 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold"
                  : "text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              )}
              title={
                stats.selectedCount > 0
                  ? `พิมพ์ใบอนุมัติที่เลือก (${stats.selectedCount} รายการ) (F8)`
                  : "พิมพ์ใบอนุมัติที่โฟกัสอยู่ (F8)"
              }
            >
              <Printer className="w-3.5 h-3.5 text-blue-600" />
              <span>
                พิมพ์ (F8){stats.selectedCount > 1 ? ` (${stats.selectedCount})` : ""}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleSelectAllCurrentPage}
              className="h-7 text-xs text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer font-medium"
              title="เลือกทั้งหมดในหน้านี้"
            >
              <CheckSquare className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">เลือกทั้งหน้า</span>
            </Button>

            {stats.selectedCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearSelection}
                className="h-7 text-xs border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 flex items-center gap-1 cursor-pointer font-medium transition-colors"
                title="ยกเลิกการเลือกทั้งหมด"
              >
                <X className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ล้างที่เลือก</span>
              </Button>
            )}
          </div>

          <span className="text-slate-300 hidden xl:inline">|</span>
          <div className="hidden xl:inline text-[11px] text-slate-400 font-mono truncate">
            [Space] เลือก | [↑/↓] เลื่อนแถว
          </div>
        </div>

        {/* Right: Primary Batch Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {statusFilter === "Y" ? (
            <Button
              type="button"
              size="sm"
              onClick={() => handleBatchAction("cancel")}
              disabled={processing || stats.selectedCount === 0}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ยกเลิกการส่ง ({stats.selectedCount}) (F9)</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => handleBatchAction("send")}
              disabled={processing || stats.selectedCount === 0}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                ส่งสำนักงานใหญ่ ({stats.selectedCount} รายการ
                {stats.selectedCount > 0 ? ` — ${formatCurrency(stats.selectedTotal)} บาท` : ""}
                ) (F9)
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="h-8 text-xs text-slate-600 dark:text-slate-300 border-slate-300 hover:bg-slate-100 cursor-pointer"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ══ PRINT PREVIEW MODAL (Rule 23 Isolated Iframe Printing) ══ */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
