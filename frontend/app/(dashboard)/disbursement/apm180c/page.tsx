"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Send, CheckCircle2, Clock,
  ArrowLeft, CheckSquare, Square, ChevronLeft, ChevronRight,
  Filter, FileText, AlertCircle, RotateCcw
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 15

interface VoucherItem {
  company_code: string
  doc_code: string
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  transfer_flag: string
  status: string
  payin_type: string
  dept_code: string
  payee_code: string
  payee_name: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  total_amount: number
  total_tax: number
  net_amount: number
  remark?: string
}

export default function APM180CPage() {
  const router = useRouter()

  const [vouchers, setVouchers] = useState<VoucherItem[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("N") // default to pending send
  const [selectedVouchers, setSelectedVouchers] = useState<number[]>([])
  const [page, setPage] = useState(1)

  // ── Fetch Vouchers ──
  const fetchVouchers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm180c/vouchers?limit=500`)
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

  // ── Hotkeys (F5, F9: Send, Esc: Back) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F5") {
        e.preventDefault()
        fetchVouchers()
      } else if (e.key === "F9") {
        e.preventDefault()
        if (selectedVouchers.length > 0) {
          handleBatchAction(statusFilter === "Y" ? "cancel" : "send")
        }
      } else if (e.key === "Escape" || e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fetchVouchers, router, selectedVouchers, statusFilter])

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
          (v.cheque_no && v.cheque_no.toLowerCase().includes(q))
      )
    }

    if (statusFilter !== "ALL") {
      result = result.filter(v => v.transfer_flag === statusFilter)
    }

    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [vouchers, searchQuery, statusFilter])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE))
  const paginatedVouchers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredVouchers.slice(start, start + PAGE_SIZE)
  }, [filteredVouchers, page])

  // ── Toggle Single Selection ──
  const toggleSelect = (vNo: number) => {
    setSelectedVouchers(prev =>
      prev.includes(vNo) ? prev.filter(x => x !== vNo) : [...prev, vNo]
    )
  }

  // ── Select All on Current Page ──
  const toggleSelectAllCurrentPage = () => {
    const pageNos = paginatedVouchers.map(v => v.voucher_no)
    const allSelected = pageNos.every(no => selectedVouchers.includes(no))
    if (allSelected) {
      setSelectedVouchers(prev => prev.filter(no => !pageNos.includes(no)))
    } else {
      setSelectedVouchers(prev => Array.from(new Set([...prev, ...pageNos])))
    }
  }

  // ── Batch Process (Send or Cancel) ──
  const handleBatchAction = async (action: "send" | "cancel") => {
    if (selectedVouchers.length === 0) {
      alert("กรุณาเลือกใบอนุมัติที่ต้องการทำรายการ")
      return
    }

    const actionText = action === "send" ? "ส่งสำนักงานใหญ่" : "ยกเลิกการส่งสำนักงานใหญ่"
    if (!confirm(`ยืนยันการ${actionText} จำนวน ${selectedVouchers.length} รายการ หรือไม่?`)) return

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm180c/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucher_nos: selectedVouchers,
          action
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ทำรายการไม่สำเร็จ")
      }

      const resData = await res.json()
      alert(`ทำรายการสำเร็จ: ${resData.updated_count} รายการ`)
      setSelectedVouchers([])
      await fetchVouchers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Summary Stats ──
  const stats = useMemo(() => {
    const pendingList = vouchers.filter(v => v.transfer_flag !== "Y")
    const sentList = vouchers.filter(v => v.transfer_flag === "Y")
    const selectedAmount = vouchers
      .filter(v => selectedVouchers.includes(v.voucher_no))
      .reduce((s, v) => s + Number(v.net_amount || 0), 0)

    return {
      pendingCount: pendingList.length,
      pendingTotal: pendingList.reduce((s, v) => s + Number(v.net_amount || 0), 0),
      sentCount: sentList.length,
      selectedCount: selectedVouchers.length,
      selectedTotal: selectedAmount
    }
  }, [vouchers, selectedVouchers])

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* ── Top Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/disbursement")}
            className="text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            กลับไประบบที่ 3
          </Button>
          <div className="h-4 w-px bg-slate-200" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                APM180C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              เลือกใบอนุมัติการจ่ายเงินที่ตรวจสอบแล้วเพื่อส่งข้อมูลไปยังสำนักงานใหญ่
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchVouchers}
            disabled={loading}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          {statusFilter === "Y" ? (
            <Button
              size="sm"
              onClick={() => handleBatchAction("cancel")}
              disabled={processing || selectedVouchers.length === 0}
              className="text-xs gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              ยกเลิกการส่ง ({selectedVouchers.length})
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => handleBatchAction("send")}
              disabled={processing || selectedVouchers.length === 0}
              className="text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Send className="h-3.5 w-3.5" />
              ส่งสำนักงานใหญ่ ({selectedVouchers.length}) (F9)
            </Button>
          )}
        </div>
      </div>

      {/* ── Metric Summary Cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-600">รอส่งสำนักงานใหญ่</span>
            <Clock className="h-4 w-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-2 font-mono">
            {stats.pendingCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">ใบ</span>
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono">
            {formatCurrency(stats.pendingTotal)} บาท
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-600">ส่งสำนักงานใหญ่แล้ว</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono">
            {stats.sentCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">ใบ</span>
          </p>
        </div>

        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 shadow-sm sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-800">รายการที่เลือกทำรายการ</span>
            <span className="text-xs font-mono font-bold text-rose-700">
              {stats.selectedCount} รายการ
            </span>
          </div>
          <p className="text-xl font-bold text-rose-900 mt-2 font-mono">
            ยอดเงินที่เลือก: {formatCurrency(stats.selectedTotal)} บาท
          </p>
        </div>
      </div>

      {/* ── Search & Filter Bar ── */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            className="pl-9 h-9 text-xs"
            maxLength={50}
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">สถานะส่ง:</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setSelectedVouchers([])
              setPage(1)
            }}
            className="h-9 px-3 text-xs rounded-md border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-rose-500"
          >
            <option value="N">รอส่งสำนักงานใหญ่ (N)</option>
            <option value="Y">ส่งสำนักงานใหญ่แล้ว (Y)</option>
            <option value="ALL">ทั้งหมด</option>
          </select>
        </div>
      </div>

      {/* ── Vouchers Table with Checkboxes ── */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/80 border-b border-slate-200">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllCurrentPage}
                    className="p-1 text-slate-500 hover:text-slate-800"
                  >
                    {paginatedVouchers.length > 0 &&
                    paginatedVouchers.every(v => selectedVouchers.includes(v.voucher_no)) ? (
                      <CheckSquare className="h-4 w-4 text-rose-600" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400" />
                    )}
                  </button>
                </TableHead>
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่ใบอนุมัติ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคาร / เช็ค</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินรวม</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-600">หัก ณ ที่จ่าย</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดจ่ายสุทธิ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">สถานะส่ง</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && vouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบอนุมัติ...
                  </TableCell>
                </TableRow>
              ) : paginatedVouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการใบอนุมัติตามเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedVouchers.map((v, idx) => {
                  const isChecked = selectedVouchers.includes(v.voucher_no)
                  const isSent = v.transfer_flag === "Y"
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1

                  return (
                    <TableRow
                      key={v.voucher_no}
                      onClick={() => toggleSelect(v.voucher_no)}
                      className={cn(
                        "hover:bg-slate-50/80 cursor-pointer transition-colors",
                        isChecked && "bg-rose-50/40"
                      )}
                    >
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(v.voucher_no)}
                          className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {v.voucher_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600">
                        {v.voucher_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{v.payee_name || "-"}</div>
                        {v.payee_code && (
                          <span className="text-[10px] font-mono text-slate-400">
                            รหัส: {v.payee_code}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div className="truncate max-w-[140px]">{v.bank_name || v.bank_code || "-"}</div>
                        {v.cheque_no && (
                          <div className="text-[10px] font-mono text-slate-500">
                            เช็ค: {v.cheque_no}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-700">
                        {formatCurrency(v.total_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-amber-600">
                        {formatCurrency(v.total_tax)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-emerald-700">
                        {formatCurrency(v.net_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        {isSent ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-normal">
                            ส่งแล้ว (Y)
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-normal">
                            รอส่ง (N)
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination Controls ── */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-500">
          <div>
            แสดง {paginatedVouchers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredVouchers.length)} จากทั้งหมด{" "}
            {filteredVouchers.length.toLocaleString()} รายการ
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              ก่อนหน้า
            </Button>
            <span className="font-mono text-xs px-2 text-slate-700">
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
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
