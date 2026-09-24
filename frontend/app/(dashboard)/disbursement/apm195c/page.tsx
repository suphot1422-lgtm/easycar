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
                APM195C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                เลือกใบอนุมัติจ่าย ที่โอนผ่านธนาคารแล้ว
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              ตรวจเช็คและยืนยันใบอนุมัติการจ่ายเงินที่โอนเงินผ่านระบบธนาคาร (Bank Electronic Transfer)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchTransfers}
            disabled={loading}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
          <Button
            size="sm"
            onClick={() => setConfirmModalOpen(true)}
            disabled={selectedVouchers.length === 0}
            className="text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            ยืนยันการโอนเงิน ({selectedVouchers.length})
          </Button>
        </div>
      </div>

      {/* ── Metric Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">รายการโอนทั้งหมด</span>
            <CreditCard className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2 font-mono">
            {stats.totalCount.toLocaleString()} <span className="text-xs font-normal text-slate-500">รายการ</span>
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono">
            ยอดเงินรวม: {formatCurrency(stats.totalAmount)} บาท
          </p>
        </div>

        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 shadow-sm sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-800">รายการที่เลือกยืนยัน</span>
            <span className="text-xs font-mono font-bold text-rose-700">
              {stats.selectedCount} รายการ
            </span>
          </div>
          <p className="text-xl font-bold text-rose-900 mt-2 font-mono">
            ยอดเงินที่เลือกโอน: {formatCurrency(stats.selectedAmount)} บาท
          </p>
        </div>
      </div>

      {/* ── Search Bar ── */}
      <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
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
      </div>

      {/* ── Table ── */}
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
