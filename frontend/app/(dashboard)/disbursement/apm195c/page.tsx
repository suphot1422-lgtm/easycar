"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, Eye, FileText,
  ChevronLeft, ChevronRight, Building2, Calendar,
  CreditCard, CheckSquare, Square, X, Check, ArrowRightLeft,
  AlertCircle, CheckCircle2, RotateCcw
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface TransferItem {
  status: string
  fiscal_year: number
  company_code: string
  branch_code: string
  doc_code: string
  voucher_no: number
  seq_no: number
  approval_date: string
  approval_date_num: number
  voucher_date: number
  voucher_date_formatted: string
  due_date: string
  due_date_num: number
  vendor_code: string
  payee_code: string
  vendor_name: string
  payee_name: string
  tax_id: string
  payee_address1: string
  payee_address2: string
  dept_code: string
  dept_name: string
  bank_code: string
  bank_name: string
  approved_amount: number
  total_amount: number
  wht_amount: number
  total_tax: number
  net_amount: number
  payin_type: string
  payin_type_label: string
  batch_no: number | null
  transfer_status: string
  transfer_flag: string
  transfer_status_label: string
  transfer_date: string
  narrative: string
}

interface BankFilterOption {
  code: string
  name: string
  count: number
}

function getTransferRowKey(item: TransferItem): string {
  return `${item.company_code || "99"}-${item.branch_code || "00"}-${item.doc_code || "176"}-${item.voucher_no}-${item.seq_no || 1}`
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

export default function APM195CPage() {
  const router = useRouter()

  // ── Main Data States ──
  const [transfers, setTransfers] = useState<TransferItem[]>([])
  const [banks, setBanks] = useState<BankFilterOption[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)

  // ── Filter States (Rule 20) ──
  const [searchQuery, setSearchQuery] = useState("")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "transferred">("pending")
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

  // ── Selection & Cursor States (Rule 21 Subfile Traversal) ──
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  // ── Detail Modal State (AS/400 SFL05 / F6) ──
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [selectedDetail, setSelectedDetail] = useState<any | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // ── Confirm Bank Transfer Modal (AS/400 SCRN02/HLP03 / F9) ──
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [transferDate, setTransferDate] = useState("24/09/26")
  const [bankRefNo, setBankRefNo] = useState("")

  // ── Cancel Transfer Confirmation Dialog (AS/400 HLP04 / F4) ──
  const [cancelModalOpen, setCancelModalOpen] = useState(false)

  // ── Print Dialog State (Rule 23 & Rule 25) ──
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<VoucherPrintData | VoucherPrintData[] | null>(null)

  // ── Fetch Transfers Data ──
  const fetchTransfers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm195c/transfers?page=1&page_size=1000`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการโอนเงินธนาคารได้")
      const data = await res.json()
      setTransfers(data.items || [])
      if (data.banks) setBanks(data.banks)
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTransfers()
  }, [fetchTransfers])

  // ── Filtered Transfers Memo ──
  const filteredTransfers = useMemo(() => {
    let result = [...transfers]

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        t =>
          t.voucher_no.toString().includes(q) ||
          (t.payee_name && t.payee_name.toLowerCase().includes(q)) ||
          (t.vendor_code && t.vendor_code.toLowerCase().includes(q)) ||
          (t.bank_name && t.bank_name.toLowerCase().includes(q)) ||
          (t.bank_code && t.bank_code.toLowerCase().includes(q)) ||
          (t.dept_name && t.dept_name.toLowerCase().includes(q)) ||
          (t.narrative && t.narrative.toLowerCase().includes(q)) ||
          (t.batch_no && t.batch_no.toString().includes(q))
      )
    }

    // Bank filter
    if (bankFilter !== "ALL") {
      result = result.filter(t => (t.bank_code || "").trim() === bankFilter)
    }

    // Status filter
    if (statusFilter === "pending") {
      result = result.filter(t => t.transfer_status !== "Y")
    } else if (statusFilter === "transferred") {
      result = result.filter(t => t.transfer_status === "Y")
    }

    // Date range filter
    if (dateFrom.trim()) {
      const fromVal = toDateComparable(dateFrom)
      if (fromVal > 0) {
        result = result.filter(t => toDateComparable(t.approval_date || "") >= fromVal)
      }
    }
    if (dateTo.trim()) {
      const toVal = toDateComparable(dateTo)
      if (toVal > 0) {
        result = result.filter(t => toDateComparable(t.approval_date || "") <= toVal)
      }
    }

    // Natural sort by voucher_no descending
    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [transfers, searchQuery, bankFilter, statusFilter, dateFrom, dateTo])

  // ── Pagination (Rule 7 & Rule 12) ──
  const totalPages = Math.max(1, Math.ceil(filteredTransfers.length / PAGE_SIZE))
  const paginatedTransfers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredTransfers.slice(start, start + PAGE_SIZE)
  }, [filteredTransfers, page])

  // ── Auto-select first row (Rule 21 Subfile Cursor) ──
  useEffect(() => {
    if (paginatedTransfers.length > 0) {
      const firstKey = getTransferRowKey(paginatedTransfers[0])
      if (focusedKey === null || !paginatedTransfers.some(t => getTransferRowKey(t) === focusedKey)) {
        setFocusedKey(firstKey)
      }
    } else {
      setFocusedKey(null)
    }
  }, [paginatedTransfers, focusedKey])

  // ── Toggle Single Selection Checkbox ──
  const toggleSelect = (rowKey: string) => {
    setSelectedKeys(prev =>
      prev.includes(rowKey) ? prev.filter(k => k !== rowKey) : [...prev, rowKey]
    )
  }

  // ── Select All on Current Page ──
  const toggleSelectAllCurrentPage = () => {
    const pageKeys = paginatedTransfers.map(t => getTransferRowKey(t))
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

  // ── Clear All Filters ──
  const clearAllFilters = () => {
    setSearchQuery("")
    setBankFilter("ALL")
    setStatusFilter("all")
    setDateFrom("")
    setDateTo("")
    setPage(1)
  }

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    bankFilter !== "ALL" ||
    statusFilter !== "all" ||
    dateFrom.trim() ||
    dateTo.trim()
  )

  // ── View Voucher Detail Modal (AS/400 SFL05 / F6) ──
  const handleOpenDetail = async (item: TransferItem) => {
    try {
      setDetailLoading(true)
      setDetailModalOpen(true)
      const params = new URLSearchParams({
        doc_code: item.doc_code || "176",
        branch_code: item.branch_code || "00",
        company_code: item.company_code || "99"
      })
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${item.voucher_no}?${params.toString()}`)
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
  const handleOpenPrint = async (
    targets: Array<TransferItem | { voucher_no: number; doc_code?: string; branch_code?: string; company_code?: string }>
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
            voucher_title: "ใบขออนุมัติการจ่ายเงิน (โอนเงินผ่านธนาคาร)",
            doc_no: h.voucher_no || vNo,
            doc_date: h.approval_date || h.voucher_date_formatted || "",
            due_date: h.due_date || "",
            payment_method: h.payin_type === "U" ? "โอนเงินข้ามเขต (Upcountry)" : "โอนเงินในเขต (Local)",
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
      alert(err.message || "เกิดข้อผิดพลาดในการเตรียมเอกสารสำหรับพิมพ์")
    } finally {
      setProcessing(false)
    }
  }

  // ── Open Confirm Bank Transfer Modal (F9) ──
  const handleOpenConfirmModal = () => {
    if (stats.selectedCount === 0) {
      if (focusedKey) {
        const target = paginatedTransfers.find(t => getTransferRowKey(t) === focusedKey)
        if (target) {
          if (target.transfer_status !== "Y") {
            toggleSelect(focusedKey)
            setConfirmModalOpen(true)
            return
          } else {
            alert(
              `รายการที่เลือก (เลขที่ ${target.voucher_no}) มีสถานะ "โอนเงินผ่านธนาคารแล้ว"\n\nจึงไม่สามารถกดยืนยันการโอนซ้ำได้ หากต้องการเปลี่ยนสถานะ ให้กดปุ่ม "ยกเลิกสถานะโอน (F4)"`
            )
            return
          }
        }
      }
      alert("กรุณาเลือกรายการที่มีสถานะ 'รอโอนธนาคาร' ที่ต้องการบันทึกการโอนเงิน")
      return
    }

    if (stats.selectedPendingCount === 0) {
      alert(
        `รายการที่เลือกทั้งหมด (${stats.selectedCount} รายการ) มีสถานะ "โอนเงินผ่านธนาคารแล้ว" ทั้งหมด\n\nจึงไม่สามารถกดยืนยันการโอนซ้ำได้ หากต้องการเปลี่ยนสถานะ ให้กดปุ่ม "ยกเลิกสถานะโอน (F4)" หรือเลือกรายการจากแท็บ "รอโอนธนาคาร"`
      )
      return
    }

    setConfirmModalOpen(true)
  }

  // ── Process Bank Transfer (F9 Confirm) ──
  const handleConfirmTransfer = async () => {
    const selectedItems = transfers.filter(t => selectedKeys.includes(getTransferRowKey(t)))
    if (selectedItems.length === 0) {
      alert("กรุณาเลือกรายการที่ต้องการบันทึกการโอนเงิน")
      return
    }

    try {
      setProcessing(true)
      const payload = {
        action: "approve",
        transfer_date: transferDate,
        bank_ref_no: bankRefNo,
        items: selectedItems.map(item => ({
          voucher_no: item.voucher_no,
          doc_code: item.doc_code || "176",
          branch_code: item.branch_code || "00",
          company_code: item.company_code || "99"
        }))
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm195c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกผลการโอนเงินไม่สำเร็จ")
      }

      const resp = await res.json()
      alert(resp.message || "บันทึกผลการโอนเงินผ่านธนาคารเรียบร้อยแล้ว")
      setConfirmModalOpen(false)
      clearSelection()
      await fetchTransfers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Cancel Bank Transfer Status (F4 Cancel - AS/400 HLP04) ──
  const handleCancelTransfer = async () => {
    const selectedItems = transfers.filter(t => selectedKeys.includes(getTransferRowKey(t)))
    if (selectedItems.length === 0) {
      alert("กรุณาเลือกรายการที่ต้องการยกเลิกสถานะโอนเงิน")
      return
    }

    try {
      setProcessing(true)
      const payload = {
        action: "cancel",
        items: selectedItems.map(item => ({
          voucher_no: item.voucher_no,
          doc_code: item.doc_code || "176",
          branch_code: item.branch_code || "00",
          company_code: item.company_code || "99"
        }))
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm195c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ยกเลิกสถานะโอนเงินไม่สำเร็จ")
      }

      const resp = await res.json()
      alert(resp.message || "ยกเลิกสถานะโอนเงินเรียบร้อยแล้ว")
      setCancelModalOpen(false)
      clearSelection()
      await fetchTransfers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการยกเลิกสถานะโอน")
    } finally {
      setProcessing(false)
    }
  }

  // ── Summary Stats ──
  const stats = useMemo(() => {
    const totalCount = transfers.length
    const pendingCount = transfers.filter(t => t.transfer_status !== "Y").length
    const transferredCount = transfers.filter(t => t.transfer_status === "Y").length
    const totalNet = transfers.reduce((sum, t) => sum + Number(t.net_amount || 0), 0)

    const selectedItems = transfers.filter(t => selectedKeys.includes(getTransferRowKey(t)))
    const selectedCount = selectedItems.length
    const selectedNet = selectedItems.reduce((sum, t) => sum + Number(t.net_amount || 0), 0)
    const selectedGross = selectedItems.reduce((sum, t) => sum + Number(t.approved_amount || 0), 0)
    const selectedWht = selectedItems.reduce((sum, t) => sum + Number(t.wht_amount || 0), 0)
    const selectedPendingCount = selectedItems.filter(t => t.transfer_status !== "Y").length
    const selectedTransferredCount = selectedItems.filter(t => t.transfer_status === "Y").length

    return {
      totalCount,
      pendingCount,
      transferredCount,
      totalNet,
      selectedCount,
      selectedNet,
      selectedGross,
      selectedWht,
      selectedPendingCount,
      selectedTransferredCount
    }
  }, [transfers, selectedKeys])

  // ── Keyboard Traversal (Rule 21 & Rule 22) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in input or select
      const activeTag = (document.activeElement?.tagName || "").toLowerCase()
      const isInputActive = activeTag === "input" || activeTag === "textarea" || activeTag === "select"

      if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
        return
      }

      if (e.key === "F12") {
        e.preventDefault()
        fetchTransfers()
        return
      }

      if (e.key === "F6") {
        e.preventDefault()
        const target = focusedKey
          ? paginatedTransfers.find(t => getTransferRowKey(t) === focusedKey)
          : paginatedTransfers[0]
        if (target) handleOpenDetail(target)
        return
      }

      if (e.key === "F8") {
        e.preventDefault()
        const selected = transfers.filter(t => selectedKeys.includes(getTransferRowKey(t)))
        if (selected.length > 0) {
          handleOpenPrint(selected)
        } else if (focusedKey) {
          const target = paginatedTransfers.find(t => getTransferRowKey(t) === focusedKey)
          if (target) handleOpenPrint([target])
        }
        return
      }

      if (e.key === "F9") {
        e.preventDefault()
        handleOpenConfirmModal()
        return
      }

      if (e.key === "F4") {
        e.preventDefault()
        if (stats.selectedTransferredCount > 0) {
          setCancelModalOpen(true)
        }
        return
      }

      if (isInputActive) return

      // Arrow Up / Down traversal
      if (e.key === "ArrowDown") {
        e.preventDefault()
        if (paginatedTransfers.length === 0) return
        const curIdx = paginatedTransfers.findIndex(t => getTransferRowKey(t) === focusedKey)
        if (curIdx < paginatedTransfers.length - 1) {
          setFocusedKey(getTransferRowKey(paginatedTransfers[curIdx + 1]))
        }
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        if (paginatedTransfers.length === 0) return
        const curIdx = paginatedTransfers.findIndex(t => getTransferRowKey(t) === focusedKey)
        if (curIdx > 0) {
          setFocusedKey(getTransferRowKey(paginatedTransfers[curIdx - 1]))
        }
      } else if (e.key === " ") {
        // Spacebar to toggle selection
        e.preventDefault()
        if (focusedKey) toggleSelect(focusedKey)
      } else if (e.key === "Enter") {
        // Enter to view detail
        e.preventDefault()
        const target = paginatedTransfers.find(t => getTransferRowKey(t) === focusedKey)
        if (target) handleOpenDetail(target)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchTransfers, focusedKey, paginatedTransfers, selectedKeys, stats, transfers])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      <div className="flex-1 p-4 max-w-[1700px] w-full mx-auto space-y-3 flex flex-col">

        {/* ══ SECTION 1: TITLE HEADER BAR (Rule 10: No top-left back button) ══ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-rose-600 dark:text-rose-400" />
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว
              </h1>
              <span className="text-xs text-slate-500 font-mono">[APM195C]</span>
            </div>

            <div className="hidden sm:flex items-center gap-1.5 pl-3 border-l border-slate-200 dark:border-slate-700 text-xs text-slate-500">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <span>บริษัท 99 สาขา 00 (สำนักงานใหญ่)</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchTransfers}
              variant="outline"
              disabled={loading}
              className="text-xs h-8 px-3 flex items-center gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* ══ SECTION 2: 2-ROW BALANCED FILTER BAR (Rule 20) ══ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3 space-y-2.5 shrink-0">
          {/* Row 1: Search & Date Range */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Search Input */}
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
                  className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
                  maxLength={50}
                />
              </div>
            </div>

            {/* Date Range Filters */}
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ตั้งแต่วันที่:</span>
              <div className="w-36">
                <AS400DatePicker
                  value={dateFrom}
                  onChange={(val) => {
                    setDateFrom(val)
                    setPage(1)
                  }}
                />
              </div>
              <span className="text-slate-400">ถึง</span>
              <div className="w-36">
                <AS400DatePicker
                  value={dateTo}
                  onChange={(val) => {
                    setDateTo(val)
                    setPage(1)
                  }}
                />
              </div>
            </div>
          </div>

          {/* Row 2: Status Tabs, Bank Dropdown, and Clear Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              {/* Status Segmented Tabs */}
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-400">สถานะ:</span>
                <div className="flex rounded border border-slate-300 dark:border-slate-700 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("all")
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 transition-colors",
                      statusFilter === "all"
                        ? "bg-slate-800 text-white font-medium dark:bg-slate-200 dark:text-slate-900"
                        : "bg-white dark:bg-slate-800 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    ทั้งหมด ({stats.totalCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("pending")
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 border-l border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1",
                      statusFilter === "pending"
                        ? "bg-amber-600 text-white font-medium"
                        : "bg-white dark:bg-slate-800 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    รอโอนธนาคาร ({stats.pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("transferred")
                      setPage(1)
                    }}
                    className={cn(
                      "px-2.5 py-1 border-l border-slate-300 dark:border-slate-700 transition-colors flex items-center gap-1",
                      statusFilter === "transferred"
                        ? "bg-emerald-600 text-white font-medium"
                        : "bg-white dark:bg-slate-800 text-slate-600 hover:bg-slate-50"
                    )}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    โอนแล้ว ({stats.transferredCount})
                  </button>
                </div>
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
                  className="h-7 text-xs px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 max-w-[220px] truncate"
                >
                  <option value="ALL">-- ทุกธนาคาร ({banks.length}) --</option>
                  {banks.map(b => (
                    <option key={b.code} value={b.code}>
                      {b.code} - {b.name} ({b.count})
                    </option>
                  ))}
                </select>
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
            <Table className="text-xs w-full min-w-[1100px] border-collapse">
              <TableHeader className="bg-slate-100 dark:bg-slate-800/90 border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10 shadow-sm divide-x divide-slate-200 dark:divide-slate-700">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 text-center p-2">
                    <button
                      type="button"
                      onClick={toggleSelectAllCurrentPage}
                      className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      title="เลือกทั้งหมดในหน้านี้"
                    >
                      {paginatedTransfers.length > 0 &&
                      paginatedTransfers.every(t => selectedKeys.includes(getTransferRowKey(t))) ? (
                        <CheckSquare className="w-4 h-4 text-rose-600" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>
                  </TableHead>
                  <TableHead className="w-12 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">เลขที่ใบอนุมัติ</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">วันที่</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">Batch No.</TableHead>
                  <TableHead className="w-20 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">แผนก</TableHead>
                  <TableHead className="text-xs font-semibold text-slate-700 dark:text-slate-300 min-w-[170px] whitespace-nowrap">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                  <TableHead className="w-40 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">ธนาคาร / บัญชี</TableHead>
                  <TableHead className="w-20 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">ประเภทโอน</TableHead>
                  <TableHead className="w-28 text-right text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">ยอดเงินโอน</TableHead>
                  <TableHead className="w-24 text-right text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">หัก ณ ที่จ่าย</TableHead>
                  <TableHead className="w-28 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">สถานะการโอน</TableHead>
                  <TableHead className="w-16 text-center text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading && transfers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-44 text-center text-xs text-slate-400">
                      <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังโหลดข้อมูลการโอนเงินธนาคาร...
                    </TableCell>
                  </TableRow>
                ) : paginatedTransfers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={13} className="h-36 text-center text-xs text-slate-400">
                      ไม่พบรายการใบอนุมัติจ่ายตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedTransfers.map((item, idx) => {
                    const rowKey = getTransferRowKey(item)
                    const isChecked = selectedKeys.includes(rowKey)
                    const isFocused = focusedKey === rowKey
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    const isTransferred = item.transfer_status === "Y"

                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => {
                          setFocusedKey(rowKey)
                          toggleSelect(rowKey)
                        }}
                        onDoubleClick={() => handleOpenDetail(item)}
                        className={cn(
                          "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800",
                          isFocused ? "bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-inset ring-amber-300 dark:ring-amber-700" : "",
                          isChecked ? "bg-rose-50/50 dark:bg-rose-950/20" : "",
                          !isFocused && !isChecked && "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        )}
                      >
                        {/* Checkbox */}
                        <TableCell className="text-center p-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(rowKey)}
                            className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                        </TableCell>

                        {/* Row Index */}
                        <TableCell className="text-center font-mono text-slate-500">
                          {rowIdx}
                        </TableCell>

                        {/* Voucher No */}
                        <TableCell className="text-center font-mono font-bold text-slate-900 dark:text-slate-100">
                          {item.voucher_no}
                        </TableCell>

                        {/* Voucher Date */}
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                          {item.voucher_date_formatted || "-"}
                        </TableCell>

                        {/* Batch No */}
                        <TableCell className="text-center font-mono">
                          {item.batch_no ? (
                            <span className="font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-1.5 py-0.5 rounded text-[11px]">
                              {item.batch_no}
                            </span>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </TableCell>

                        {/* Department */}
                        <TableCell className="text-slate-600 dark:text-slate-400 truncate max-w-[100px]" title={item.dept_name || item.dept_code}>
                          {item.dept_name || item.dept_code || "-"}
                        </TableCell>

                        {/* Payee Name / Vendor */}
                        <TableCell className="text-slate-800 dark:text-slate-200">
                          <div className="font-medium truncate max-w-[260px]" title={item.payee_name}>
                            {item.payee_name || "-"}
                          </div>
                          {item.vendor_code && (
                            <div className="text-[10px] font-mono text-slate-400">
                              รหัสเจ้าหนี้: {item.vendor_code}
                            </div>
                          )}
                        </TableCell>

                        {/* Bank Code & Name */}
                        <TableCell className="text-slate-700 dark:text-slate-300">
                          <div className="font-medium truncate max-w-[180px]" title={item.bank_name || item.bank_code}>
                            {item.bank_name || item.bank_code || "-"}
                          </div>
                        </TableCell>

                        {/* Payin Type */}
                        <TableCell className="text-center">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-mono",
                              item.payin_type === "U"
                                ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300"
                                : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300"
                            )}
                          >
                            {item.payin_type === "U" ? "ข้ามเขต (U)" : "ในเขต (L)"}
                          </Badge>
                        </TableCell>

                        {/* Net Amount */}
                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {formatCurrency(item.net_amount)}
                        </TableCell>

                        {/* WHT Amount */}
                        <TableCell className="text-right font-mono text-rose-600 dark:text-rose-400 whitespace-nowrap">
                          {item.wht_amount > 0 ? formatCurrency(item.wht_amount) : "-"}
                        </TableCell>

                        {/* Transfer Status Badge */}
                        <TableCell className="text-center px-1 whitespace-nowrap">
                          {isTransferred ? (
                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] border-emerald-200 flex items-center justify-center gap-1 mx-auto whitespace-nowrap">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              โอนแล้ว
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] border-amber-300 mx-auto whitespace-nowrap">
                              รอโอนธนาคาร
                            </Badge>
                          )}
                        </TableCell>

                        {/* Actions */}
                        <TableCell className="text-center p-1" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenDetail(item)}
                              className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
                              title="ดูรายละเอียด (F6)"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenPrint([item])}
                              className="h-6 w-6 p-0 text-slate-500 hover:text-slate-900"
                              title="พิมพ์ใบสำคัญ (F8)"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* ── Pagination Controls (Rule 7) ── */}
          <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
            <div>
              แสดง {paginatedTransfers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
              {Math.min(page * PAGE_SIZE, filteredTransfers.length)} จากทั้งหมด{" "}
              {filteredTransfers.length.toLocaleString()} รายการ (หน้าละ {PAGE_SIZE} แถว)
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

      {/* ══ SECTION 4: PINNED BOTTOM FOOTER BAR (Rule 10, 21, 22) ══ */}
      <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
        {/* Left: Summary Stats */}
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
          <span className="whitespace-nowrap">
            ยอดเงินรวม:{" "}
            <strong className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
              {formatCurrency(stats.totalNet)}
            </strong>{" "}
            บาท
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span className="whitespace-nowrap">
            เลือกแล้ว:{" "}
            <strong className="font-mono font-bold text-rose-700 dark:text-rose-400">
              {stats.selectedCount}
            </strong>{" "}
            รายการ
            {stats.selectedCount > 0 && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                (รอโอน <strong className="text-amber-600 dark:text-amber-400 font-mono">{stats.selectedPendingCount}</strong>, โอนแล้ว <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{stats.selectedTransferredCount}</strong>)
              </span>
            )}
            {" "}
            ({formatCurrency(stats.selectedNet)} บาท)
          </span>
        </div>

        {/* Right: Function Keys */}
        <div className="flex items-center gap-2">
          {/* F6: View Detail */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const target = focusedKey
                ? paginatedTransfers.find(t => getTransferRowKey(t) === focusedKey)
                : paginatedTransfers[0]
              if (target) handleOpenDetail(target)
            }}
            disabled={!focusedKey && paginatedTransfers.length === 0}
            className="h-8 text-xs gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>ดูรายละเอียด (F6)</span>
          </Button>

          {/* F8: Print Vouchers */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const selected = transfers.filter(t => selectedKeys.includes(getTransferRowKey(t)))
              if (selected.length > 0) {
                handleOpenPrint(selected)
              } else if (focusedKey) {
                const target = paginatedTransfers.find(t => getTransferRowKey(t) === focusedKey)
                if (target) handleOpenPrint([target])
              }
            }}
            disabled={selectedKeys.length === 0 && !focusedKey}
            className="h-8 text-xs gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>พิมพ์ใบสำคัญ (F8)</span>
          </Button>

          {/* F9: Confirm Bank Transfer */}
          <Button
            type="button"
            size="sm"
            onClick={handleOpenConfirmModal}
            disabled={stats.selectedPendingCount === 0}
            className={cn(
              "text-xs h-8 px-3.5 flex items-center gap-1.5 font-medium shadow-sm transition-all",
              stats.selectedPendingCount > 0
                ? "bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                : "bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 cursor-not-allowed opacity-50 shadow-none"
            )}
            title={
              stats.selectedPendingCount === 0
                ? "กรุณาเลือกรายการที่มีสถานะ 'รอโอนธนาคาร' เพื่อยืนยันการโอนเงิน (F9)"
                : `คลิกเพื่อยืนยันการโอนเงิน ${stats.selectedPendingCount} รายการ (F9)`
            }
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              ยืนยันการโอนเงิน {stats.selectedPendingCount > 0 ? `(${stats.selectedPendingCount} ใบ)` : ""} (F9)
            </span>
          </Button>

          {/* F4: Cancel Bank Transfer */}
          {stats.selectedTransferredCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(true)}
              className="text-amber-700 border-amber-300 hover:bg-amber-50 dark:text-amber-300 dark:border-amber-800 text-xs h-8 px-3 flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ยกเลิกสถานะโอน (F4)</span>
            </Button>
          )}

          {/* F12: Refresh */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={fetchTransfers}
            disabled={loading}
            className="h-8 text-xs gap-1 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            <span>รีเฟรช (F12)</span>
          </Button>

          {/* F3: Exit at extreme right */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="h-8 text-xs text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 ml-2"
          >
            ออก (F3)
          </Button>
        </div>
      </footer>

      {/* ══ MODAL 1: CONFIRM BANK TRANSFER (AS/400 HLP03 / F9) ══ */}
      <Dialog open={confirmModalOpen} onOpenChange={setConfirmModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800" showClose={false}>
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-rose-600" />
              ยืนยันการโอนเงินผ่านธนาคาร (Process Transfer Bank)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="p-3 rounded border border-rose-100 dark:border-rose-950 bg-rose-50/50 dark:bg-rose-950/20 space-y-1.5">
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span>จำนวนรายการที่เลือก:</span>
                <span className="font-bold text-rose-700 dark:text-rose-400 font-mono">
                  {stats.selectedCount} รายการ
                </span>
              </div>
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span>ยอดเงินรวม (Gross):</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {formatCurrency(stats.selectedGross)} บาท
                </span>
              </div>
              <div className="flex justify-between text-slate-700 dark:text-slate-300">
                <span>ภาษีหัก ณ ที่จ่าย (WHT):</span>
                <span className="font-mono text-rose-600 dark:text-rose-400">
                  {formatCurrency(stats.selectedWht)} บาท
                </span>
              </div>
              <div className="flex justify-between text-slate-900 dark:text-slate-100 font-semibold pt-1 border-t border-rose-200 dark:border-rose-900">
                <span>ยอดเงินโอนสุทธิทั้งสิ้น:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono text-sm">
                  {formatCurrency(stats.selectedNet)} บาท
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                วันที่ทำการโอนเงิน (Transfer Date):
              </label>
              <AS400DatePicker
                value={transferDate}
                onChange={setTransferDate}
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 block">
                เลขที่อ้างอิงของธนาคาร (Bank Ref No.):
              </label>
              <Input
                value={bankRefNo}
                onChange={(e) => setBankRefNo(e.target.value)}
                className="h-8 text-xs font-mono"
                maxLength={20}
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmModalOpen(false)}
              className="text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleConfirmTransfer}
              disabled={processing}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
            >
              {processing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              ยืนยันบันทึกผลการโอน
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ MODAL 2: CANCEL TRANSFER STATUS CONFIRMATION (AS/400 HLP04 / F4) ══ */}
      <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800" showClose={false}>
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              ยกเลิกสถานะการโอนเงิน (Cancel Process Transfer)
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="p-3 rounded border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
              <p className="font-semibold mb-1">คำเตือน:</p>
              <p>
                คุณกำลังจะยกเลิกสถานะการโอนเงินสำหรับ{" "}
                <strong className="font-mono font-bold">{stats.selectedTransferredCount} รายการ</strong>{" "}
                ระบบจะเปลี่ยนสถานะกลับเป็น <span className="font-bold underline">"รอโอนธนาคาร"</span>
              </p>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              ต้องการยืนยันการยกเลิกสถานะโอนเงินหรือไม่?
            </p>
          </div>

          <DialogFooter className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
              className="text-xs"
            >
              ย้อนกลับ
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCancelTransfer}
              disabled={processing}
              className="text-xs bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
            >
              {processing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              ยืนยันการยกเลิกสถานะ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ MODAL 3: DETAIL MODAL (AS/400 SFL05 / F6) ══ */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent className="max-w-4xl bg-white dark:bg-slate-900 max-h-[85vh] flex flex-col" showClose={false}>
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center justify-between text-slate-900 dark:text-slate-100">
              <div className="flex items-center gap-2">
                <span>รายละเอียดใบขออนุมัติการจ่ายเงิน [SFL05]</span>
                {selectedDetail?.header?.transfer_status === "Y" ? (
                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] border-emerald-300">
                    โอนเงินผ่านธนาคารแล้ว
                  </Badge>
                ) : (
                  <Badge variant="outline" className="bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[10px] border-amber-300">
                    รอโอนธนาคาร
                  </Badge>
                )}
              </div>
              {selectedDetail?.header?.voucher_no && (
                <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">
                  เลขที่: {selectedDetail.header.voucher_no}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>

          {detailLoading ? (
            <div className="py-16 text-center text-xs text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-rose-500" />
              กำลังโหลดรายละเอียด...
            </div>
          ) : selectedDetail ? (
            <div className="space-y-4 overflow-y-auto pr-1 text-xs">
              {/* Header Card */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div>
                  <span className="text-slate-500 block">วันที่อนุมัติ:</span>
                  <span className="font-semibold font-mono text-slate-800 dark:text-slate-200">
                    {selectedDetail.header?.approval_date || selectedDetail.header?.voucher_date_formatted || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">ธนาคาร:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedDetail.header?.bank_name || selectedDetail.header?.bank_code || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">รหัสเจ้าหนี้:</span>
                  <span className="font-semibold font-mono text-slate-800 dark:text-slate-200">
                    {selectedDetail.header?.vendor_code || "-"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">ชื่อผู้รับเงิน:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                    {selectedDetail.payee?.payee_name || selectedDetail.header?.payee_name || "-"}
                  </span>
                </div>
              </div>

              {/* Invoices Breakdown Table */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-blue-600" />
                    รายการตั้งเบิก / Invoice Breakdown (171)
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {(selectedDetail.invoices || []).length} รายการ
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden max-h-56 overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 shadow-sm">
                      <TableRow>
                        <TableHead className="w-12 text-center whitespace-nowrap">ลำดับ</TableHead>
                        <TableHead className="w-32 whitespace-nowrap">เลขที่เอกสาร</TableHead>
                        <TableHead className="w-24 text-center whitespace-nowrap">วันที่</TableHead>
                        <TableHead className="whitespace-nowrap">คำอธิบาย</TableHead>
                        <TableHead className="w-28 text-right whitespace-nowrap">ยอดเงิน</TableHead>
                        <TableHead className="w-24 text-right whitespace-nowrap">ภาษี หัก ณ ที่จ่าย</TableHead>
                        <TableHead className="w-28 text-right whitespace-nowrap">สุทธิ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(selectedDetail.invoices || []).length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-4 text-slate-400">
                            ไม่มีรายการตั้งเบิก
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedDetail.invoices.map((inv: any, i: number) => (
                          <TableRow key={i}>
                            <TableCell className="text-center font-mono">{inv.seq_no || i + 1}</TableCell>
                            <TableCell className="font-mono font-medium">{inv.invoice_no}</TableCell>
                            <TableCell className="text-center font-mono">{inv.invoice_date || "-"}</TableCell>
                            <TableCell className="text-slate-600 dark:text-slate-400">{inv.narrative || inv.remark || "-"}</TableCell>
                            <TableCell className="text-right font-mono">{formatCurrency(inv.invoice_amount || inv.gross_amount || 0)}</TableCell>
                            <TableCell className="text-right font-mono text-rose-600">{formatCurrency(inv.wht_amount || inv.tax_amount || 0)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-700">{formatCurrency(inv.net_amount || 0)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                    {(selectedDetail.invoices || []).length > 0 && (
                      <TableFooter className="bg-slate-50 dark:bg-slate-800/90 font-bold sticky bottom-0 z-10 border-t-2 border-slate-300 dark:border-slate-700">
                        <TableRow>
                          <TableCell colSpan={4} className="text-right font-semibold text-slate-700 dark:text-slate-300">
                            รวมรายการตั้งเบิก ({(selectedDetail.invoices || []).length} ใบ):
                          </TableCell>
                          <TableCell className="text-right font-mono text-slate-900 dark:text-slate-100 font-bold">
                            {formatCurrency((selectedDetail.invoices || []).reduce((s: number, i: any) => s + Number(i.invoice_amount || i.gross_amount || 0), 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono text-rose-600 dark:text-rose-400 font-bold">
                            {formatCurrency((selectedDetail.invoices || []).reduce((s: number, i: any) => s + Number(i.wht_amount || i.tax_amount || 0), 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                            {formatCurrency((selectedDetail.invoices || []).reduce((s: number, i: any) => s + Number(i.net_amount || 0), 0))}
                          </TableCell>
                        </TableRow>
                      </TableFooter>
                    )}
                  </Table>
                </div>
              </div>

              {/* GL Distribution Entries */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                    การลงบัญชี / General Ledger Entries (GSKGT2)
                  </h3>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {(selectedDetail.gl_entries || []).length} รายการ
                  </span>
                </div>
                <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden max-h-48 overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 shadow-sm">
                      <TableRow>
                        <TableHead className="w-12 text-center whitespace-nowrap">ลำดับ</TableHead>
                        <TableHead className="w-28 whitespace-nowrap">รหัสบัญชี</TableHead>
                        <TableHead className="whitespace-nowrap">ชื่อบัญชี</TableHead>
                        <TableHead className="w-16 text-center whitespace-nowrap">D/C</TableHead>
                        <TableHead className="w-28 text-right whitespace-nowrap">เดบิต</TableHead>
                        <TableHead className="w-28 text-right whitespace-nowrap">เครดิต</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(selectedDetail.gl_entries || []).length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-4 text-slate-400">
                            ไม่มีรายการผังบัญชี
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedDetail.gl_entries.map((gl: any, i: number) => {
                          const isDebit = gl.debit_credit === "D" || (gl.debit && gl.debit > 0)
                          return (
                            <TableRow key={i}>
                              <TableCell className="text-center font-mono">{gl.seq_no || i + 1}</TableCell>
                              <TableCell className="font-mono font-medium">{gl.account_code}</TableCell>
                              <TableCell className="text-slate-600 dark:text-slate-400">{gl.account_name || "-"}</TableCell>
                              <TableCell className="text-center font-mono font-bold">
                                {isDebit ? (
                                  <span className="text-blue-600">D</span>
                                ) : (
                                  <span className="text-rose-600">C</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {isDebit ? formatCurrency(gl.amount || gl.debit || 0) : "-"}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {!isDebit ? formatCurrency(gl.amount || gl.credit || 0) : "-"}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                    {(selectedDetail.gl_entries || []).length > 0 && (
                      <TableFooter className="bg-slate-50 dark:bg-slate-800/90 font-bold sticky bottom-0 z-10 border-t-2 border-slate-300 dark:border-slate-700">
                        <TableRow>
                          <TableCell colSpan={4} className="text-right font-semibold text-slate-700 dark:text-slate-300">
                            รวมยอดผังบัญชี:
                          </TableCell>
                          <TableCell className="text-right font-mono text-blue-600 dark:text-blue-400 font-bold">
                            {formatCurrency((selectedDetail.gl_entries || []).reduce((s: number, g: any) => s + (g.debit_credit === "D" || (g.debit && g.debit > 0) ? Number(g.amount || g.debit || 0) : 0), 0))}
                          </TableCell>
                          <TableCell className="text-right font-mono text-rose-600 dark:text-rose-400 font-bold">
                            {formatCurrency((selectedDetail.gl_entries || []).reduce((s: number, g: any) => s + (!(g.debit_credit === "D" || (g.debit && g.debit > 0)) ? Number(g.amount || g.credit || 0) : 0), 0))}
                          </TableCell>
                        </TableRow>
                      </TableFooter>
                    )}
                  </Table>
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between sm:justify-between">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (selectedDetail?.header) {
                  const targetItem = transfers.find(t => t.voucher_no === selectedDetail.header.voucher_no)
                  if (targetItem) {
                    handleOpenPrint([targetItem])
                  }
                }
              }}
              className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs h-8 px-3 flex items-center gap-1.5 shadow"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ใบสำคัญนี้ (F8)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDetailModalOpen(false)}
              className="text-xs h-8"
            >
              ปิด (Close)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ══ MODAL 4: VOUCHER PRINT DIALOG (Rule 23 & Rule 25) ══ */}
      {printData && (
        <VoucherPrintDialog
          open={printOpen}
          onOpenChange={setPrintOpen}
          data={printData}
        />
      )}
    </div>
  )
}
