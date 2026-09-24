"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft, CheckCircle2,
  Table as TableIcon, Download, ChevronLeft, ChevronRight,
  CheckSquare, Square, CreditCard, Building2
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
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 15

interface TransferItem {
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  payee_code: string
  payee_name: string
  payee_bank_acc?: string
  bank_code: string
  bank_name: string
  payin_type: string
  net_amount: number
  transfer_flag: string
  status: string
  remark?: string
}

export default function APM195CPage() {
  const router = useRouter()

  const [transfers, setTransfers] = useState<TransferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedVouchers, setSelectedVouchers] = useState<number[]>([])
  const [page, setPage] = useState(1)

  // ── Confirmation Modal ──
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [transferDate, setTransferDate] = useState("24/09/26")
  const [bankRefNo, setBankRefNo] = useState("")
  const [processing, setProcessing] = useState(false)

  // ── Fetch Transfers ──
  const fetchTransfers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm195c/transfers?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการโอนเงินธนาคารได้")
      const data = await res.json()
      setTransfers(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTransfers()
  }, [fetchTransfers])

  // ── Keyboard Shortcuts (F3: Exit, F9: Confirm, F12: Refresh) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchTransfers()
      } else if (e.key === "F9") {
        if (selectedVouchers.length > 0) {
          e.preventDefault()
          setConfirmModalOpen(true)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchTransfers, selectedVouchers.length])

  // ── Filtered Transfers ──
  const filteredTransfers = useMemo(() => {
    let result = [...transfers]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        t =>
          t.voucher_no.toString().includes(q) ||
          (t.payee_name && t.payee_name.toLowerCase().includes(q)) ||
          (t.payee_bank_acc && t.payee_bank_acc.toLowerCase().includes(q)) ||
          (t.bank_name && t.bank_name.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [transfers, searchQuery])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredTransfers.length / PAGE_SIZE))
  const paginatedTransfers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredTransfers.slice(start, start + PAGE_SIZE)
  }, [filteredTransfers, page])

  // ── Selection Toggle ──
  const toggleSelect = (vNo: number) => {
    setSelectedVouchers(prev =>
      prev.includes(vNo) ? prev.filter(x => x !== vNo) : [...prev, vNo]
    )
  }

  const toggleSelectAllCurrentPage = () => {
    const pageNos = paginatedTransfers.map(v => v.voucher_no)
    const allSelected = pageNos.every(no => selectedVouchers.includes(no))
    if (allSelected) {
      setSelectedVouchers(prev => prev.filter(no => !pageNos.includes(no)))
    } else {
      setSelectedVouchers(prev => Array.from(new Set([...prev, ...pageNos])))
    }
  }

  // ── Process Confirmation ──
  const handleProcessTransfer = async () => {
    if (selectedVouchers.length === 0) {
      alert("กรุณาเลือกรายการที่ต้องการบันทึกการโอน")
      return
    }

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm195c/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          voucher_nos: selectedVouchers,
          transfer_date: transferDate,
          bank_ref_no: bankRefNo
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกการโอนเงินไม่สำเร็จ")
      }

      alert("บันทึกการโอนเงินผ่านธนาคารเรียบร้อยแล้ว")
      setConfirmModalOpen(false)
      setSelectedVouchers([])
      await fetchTransfers()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Summary Stats ──
  const stats = useMemo(() => {
    const totalAmount = transfers.reduce((s, t) => s + Number(t.net_amount || 0), 0)
    const selectedAmount = transfers
      .filter(t => selectedVouchers.includes(t.voucher_no))
      .reduce((s, t) => s + Number(t.net_amount || 0), 0)
    return {
      totalCount: transfers.length,
      totalAmount,
      selectedCount: selectedVouchers.length,
      selectedAmount
    }
  }, [transfers, selectedVouchers])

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
              <CreditCard className="w-5 h-5 text-rose-600" />
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว
              </h1>
              <span className="text-xs text-slate-500 font-mono">[APM195C]</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchTransfers}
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
                  placeholder="ค้นหาเลขที่ / ชื่อผู้รับเงิน / เลขบัญชี / ธนาคาร..."
                  className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300"
                  maxLength={50}
                />
              </div>
            </div>

            <div className="text-xs text-slate-500 font-medium">
              รายการโอนทั้งหมด: <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">{filteredTransfers.length}</span> รายการ
            </div>
          </div>
        </div>

        {/* Section 3: Data Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 divide-x divide-slate-200">
                <TableRow className="hover:bg-transparent">
                <TableHead className="w-12 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAllCurrentPage}
                    className="p-1 text-slate-500 hover:text-slate-800"
                  >
                    {paginatedTransfers.length > 0 &&
                    paginatedTransfers.every(t => selectedVouchers.includes(t.voucher_no)) ? (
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
                <TableHead className="w-36 text-xs font-semibold text-slate-600">เลขที่บัญชีผู้รับ</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคารที่สั่งจ่าย</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินโอน</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">ประเภทการจ่าย</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && transfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดรายการโอนเงิน...
                  </TableCell>
                </TableRow>
              ) : paginatedTransfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการโอนผ่านธนาคาร
                  </TableCell>
                </TableRow>
              ) : (
                paginatedTransfers.map((t, idx) => {
                  const isChecked = selectedVouchers.includes(t.voucher_no)
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow
                      key={t.voucher_no}
                      onClick={() => toggleSelect(t.voucher_no)}
                      className={cn(
                        "hover:bg-slate-50/80 cursor-pointer transition-colors",
                        isChecked && "bg-rose-50/40"
                      )}
                    >
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(t.voucher_no)}
                          className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {t.voucher_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600">
                        {t.voucher_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{t.payee_name || "-"}</div>
                        {t.payee_code && (
                          <span className="text-[10px] font-mono text-slate-400">
                            รหัส: {t.payee_code}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs font-mono text-slate-700">
                        {t.payee_bank_acc || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div className="truncate max-w-[140px]">{t.bank_name || t.bank_code || "-"}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-emerald-700">
                        {formatCurrency(t.net_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {t.payin_type}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination ── */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/50 text-xs text-slate-500">
          <div>
            แสดง {paginatedTransfers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredTransfers.length)} จากทั้งหมด{" "}
            {filteredTransfers.length.toLocaleString()} รายการ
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

      {/* Section 4: Sticky Locked Footer Bar */}
      <div className="sticky bottom-0 z-20 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-md px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-4">
          <span className="text-slate-600 dark:text-slate-400">
            ยอดเงินรวมทั้งหมด:{" "}
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
              {formatCurrency(stats.totalAmount)}
            </span>{" "}
            บาท ({stats.totalCount} รายการ)
          </span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            เลือกแล้ว:{" "}
            <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
              {stats.selectedCount}
            </span>{" "}
            รายการ ({formatCurrency(stats.selectedAmount)} บาท)
          </span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-500 text-[11px] font-mono">
            [F9] ยืนยันการโอน | [F12] รีเฟรช
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={selectedVouchers.length === 0}
            onClick={() => setConfirmModalOpen(true)}
            className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>ยืนยันการโอนเงิน (F9)</span>
          </Button>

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

      {/* ── Confirmation Modal ── */}
      <Dialog open={confirmModalOpen} onOpenChange={setConfirmModalOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900">
              ยืนยันการโอนเงินผ่านธนาคาร
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="p-3 rounded-lg border border-rose-100 bg-rose-50/40 text-xs space-y-1">
              <div className="flex justify-between font-medium text-slate-700">
                <span>จำนวนรายการที่เลือก:</span>
                <span className="font-bold text-rose-700 font-mono">{selectedVouchers.length} รายการ</span>
              </div>
              <div className="flex justify-between font-medium text-slate-700">
                <span>ยอดเงินรวมทั้งสิ้น:</span>
                <span className="font-bold text-emerald-700 font-mono">{formatCurrency(stats.selectedAmount)} บาท</span>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">
                วันที่ทำการโอนเงิน
              </label>
              <AS400DatePicker
                value={transferDate}
                onChange={setTransferDate}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">
                เลขที่อ้างอิงของธนาคาร (Bank Ref No.)
              </label>
              <Input
                value={bankRefNo}
                onChange={(e) => setBankRefNo(e.target.value)}
                className="h-8 text-xs font-mono"
                maxLength={20}
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmModalOpen(false)}
              className="text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleProcessTransfer}
              disabled={processing}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
            >
              {processing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              ยืนยันบันทึกผลการโอน
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
