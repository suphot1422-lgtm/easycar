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
  approval_date?: string
  transfer_flag: string
  status: string
  payin_type: string
  dept_code: string
  payee_code: string
  vendor_code?: string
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
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-slate-100 dark:bg-slate-950 text-slate-800 dark:text-slate-200">
      <div className="p-4 flex flex-col gap-3 max-w-[1600px] mx-auto w-full">

        {/* Section 1: Title Header Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/disbursement")}
              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>กลับเมนูหลัก</span>
            </Button>
            <div className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-rose-600" />
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                เลือกใบอนุมัติจ่ายเงิน ส่งสำนักงานใหญ่
              </h1>
              <span className="text-xs text-slate-500 font-mono">[APM180C]</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchVouchers}
              variant="outline"
              disabled={loading}
              className="text-xs h-8 px-3 flex items-center gap-1.5 border-slate-300"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              <span>รีเฟรช (F12)</span>
            </Button>
          </div>
        </div>

        {/* Section 2: Compact Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-1 min-w-[280px] max-w-md">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ค้นหา:</span>
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  placeholder="ค้นหาเลขที่ / ชื่อผู้รับเงิน / รหัส / ธนาคาร..."
                  className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300"
                  maxLength={50}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">สถานะส่ง สนง.ใหญ่:</span>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setSelectedVouchers([])
                  setPage(1)
                }}
                className="h-8 text-xs border border-slate-300 rounded px-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="N">รอส่งสำนักงานใหญ่ ({stats.pendingCount})</option>
                <option value="Y">ส่งสำนักงานใหญ่แล้ว ({stats.sentCount})</option>
                <option value="ALL">ทั้งหมด ({vouchers.length})</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 3: Data Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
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
                  <TableHead className="w-12 text-center">ลำดับ</TableHead>
                  <TableHead className="w-24 text-center">สถานะ</TableHead>
                  <TableHead className="w-28 text-center">เลขที่ใบอนุมัติ</TableHead>
                  <TableHead className="w-24 text-center">วันที่</TableHead>
                  <TableHead className="w-24 text-center">รหัสผู้รับเงิน</TableHead>
                  <TableHead className="min-w-[220px]">ชื่อผู้รับเงิน</TableHead>
                  <TableHead className="w-40">ธนาคาร / เช็ค</TableHead>
                  <TableHead className="w-28 text-right">ยอดเงินรวม</TableHead>
                  <TableHead className="w-24 text-right">หัก ณ ที่จ่าย</TableHead>
                  <TableHead className="w-28 text-right">ยอดจ่ายสุทธิ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                {loading && vouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังโหลดข้อมูลใบอนุมัติ...
                    </TableCell>
                  </TableRow>
                ) : paginatedVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-10 text-slate-500">
                      ไม่พบรายการใบอนุมัติตามเงื่อนไขที่ระบุ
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
                        className={`cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                          isChecked
                            ? "bg-rose-50/80 dark:bg-rose-950/40 ring-1 ring-rose-500/50"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelect(v.voucher_no)}
                            className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-500">
                          {rowIdx}
                        </TableCell>
                        <TableCell className="text-center">
                          {isSent ? (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] px-2 py-0.5">
                              ส่ง สนญ. แล้ว
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-50 text-amber-700 border-amber-300 text-[10px] px-2 py-0.5">
                              รอส่ง สนญ.
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-rose-700 dark:text-rose-400">
                          {v.voucher_no}
                        </TableCell>
                        <TableCell className="text-center font-mono">
                          {v.voucher_date_formatted || v.approval_date || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-400">
                          {v.payee_code || v.vendor_code || "-"}
                        </TableCell>
                        <TableCell className="truncate max-w-[240px] font-medium" title={v.payee_name}>
                          {v.payee_name || "-"}
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-400">
                          <div className="truncate text-xs font-mono">{v.bank_name || v.bank_code || "-"}</div>
                          {v.cheque_no && (
                            <div className="text-[10px] text-slate-500 font-mono">
                              เช็ค: {v.cheque_no}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(v.total_amount || 0)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-amber-600 dark:text-amber-400">
                          {formatCurrency(v.total_tax || 0)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(v.net_amount || 0)}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Controls */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-600 dark:text-slate-400">
              แสดง {paginatedVouchers.length} จากทั้งหมด{" "}
              <span className="font-bold text-slate-900 dark:text-slate-100">{filteredVouchers.length}</span> รายการ
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="h-7 text-xs border-slate-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>ก่อนหน้า</span>
              </Button>
              <span className="px-2 font-medium font-mono text-slate-700 dark:text-slate-300">
                หน้า {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                className="h-7 text-xs border-slate-300"
              >
                <span>ถัดไป</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* Section 4: Sticky Locked Footer Bar */}
        <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4">
            <span className="text-slate-600 dark:text-slate-400">
              เลือกแล้ว:{" "}
              <span className="font-mono font-bold text-rose-700 dark:text-rose-400 text-sm">
                {stats.selectedCount}
              </span>{" "}
              รายการ
              {stats.selectedCount > 0 && (
                <span className="ml-1 text-slate-700 font-bold">
                  (รวม {formatCurrency(stats.selectedTotal)} บาท)
                </span>
              )}
              <span className="text-slate-500 ml-2">
                | รอส่ง {stats.pendingCount} ใบ | ส่งแล้ว {stats.sentCount} ใบ
              </span>
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-slate-500 text-[11px] font-mono">
              [Space/คลิก] เลือก | [F9] {statusFilter === "Y" ? "ยกเลิกส่ง" : "ส่ง สนญ."} | [F12] รีเฟรช
            </span>
          </div>

          <div className="flex items-center gap-2">
            {statusFilter === "Y" ? (
              <Button
                type="button"
                size="sm"
                onClick={() => handleBatchAction("cancel")}
                disabled={processing || selectedVouchers.length === 0}
                className="bg-amber-600 hover:bg-amber-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ยกเลิกการส่ง ({selectedVouchers.length}) (F9)</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => handleBatchAction("send")}
                disabled={processing || selectedVouchers.length === 0}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ส่งสำนักงานใหญ่ ({selectedVouchers.length}) (F9)</span>
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push("/disbursement")}
              className="text-xs h-8 px-3 border-slate-300 text-slate-700 dark:text-slate-200"
            >
              <span>ออก (F3)</span>
            </Button>
          </div>
        </div>

      </div>
    </div>
  )
}
