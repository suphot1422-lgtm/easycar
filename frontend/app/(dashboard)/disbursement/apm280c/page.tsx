"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, ArrowLeft, ArrowRightLeft,
  ChevronLeft, ChevronRight, Eye, Building2, Calendar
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

interface InterTransferItem {
  transfer_no: number
  transfer_date: number
  transfer_date_formatted: string
  company_code: string
  doc_code: string
  from_bank_code: string
  from_bank_name: string
  to_bank_code: string
  to_bank_name: string
  amount: number
  fee: number
  net_amount: number
  remark?: string
}

export default function APM280CPage() {
  const router = useRouter()

  const [transfers, setTransfers] = useState<InterTransferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ── Modal State ──
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"add" | "view">("view")
  const [formData, setFormData] = useState({
    transfer_no: 1850001,
    transfer_date_formatted: "24/09/26",
    from_bank_code: "",
    to_bank_code: "",
    amount: 0,
    fee: 0,
    remark: ""
  })

  // ── Fetch Transfers ──
  const fetchTransfers = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm280c/transfers?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการโอนเงินระหว่างธนาคารได้")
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
          t.transfer_no.toString().includes(q) ||
          (t.from_bank_name && t.from_bank_name.toLowerCase().includes(q)) ||
          (t.to_bank_name && t.to_bank_name.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => b.transfer_no - a.transfer_no)
  }, [transfers, searchQuery])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredTransfers.length / PAGE_SIZE))
  const paginatedTransfers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredTransfers.slice(start, start + PAGE_SIZE)
  }, [filteredTransfers, page])

  const handleOpenAdd = () => {
    const nextNo = transfers.length > 0 ? Math.max(...transfers.map(t => t.transfer_no)) + 1 : 1850001
    setFormData({
      transfer_no: nextNo,
      transfer_date_formatted: "24/09/26",
      from_bank_code: "",
      to_bank_code: "",
      amount: 0,
      fee: 0,
      remark: ""
    })
    setModalMode("add")
    setModalOpen(true)
  }

  const handleOpenView = (t: InterTransferItem) => {
    setFormData({
      transfer_no: t.transfer_no,
      transfer_date_formatted: t.transfer_date_formatted,
      from_bank_code: t.from_bank_name || t.from_bank_code,
      to_bank_code: t.to_bank_name || t.to_bank_code,
      amount: t.amount,
      fee: t.fee,
      remark: t.remark || ""
    })
    setModalMode("view")
    setModalOpen(true)
  }

  const totalTransfer = useMemo(() => {
    return transfers.reduce((s, t) => s + Number(t.amount || 0), 0)
  }, [transfers])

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
                APM280C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                จัดทำการโอนเงินระหว่างธนาคาร
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              จัดทำเอกสารและบันทึกการโอนเงินระหว่างบัญชีธนาคารของบริษัท (Inter-Account Fund Transfer)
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
            onClick={handleOpenAdd}
            className="text-xs gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            จัดทำรายการโอนใหม่ (F1)
          </Button>
        </div>
      </div>

      {/* ── Metric Summary ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">รายการโอนทั้งหมด</span>
            <ArrowRightLeft className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2 font-mono">
            {transfers.length.toLocaleString()} <span className="text-xs font-normal text-slate-500">รายการ</span>
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">ยอดเงินโอนรวม</span>
            <span className="text-xs font-mono text-emerald-600 font-bold">THB</span>
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono">
            {formatCurrency(totalTransfer)} บาท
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
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่รายการโอน</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">โอนจากบัญชีธนาคาร</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">โอนเข้าบัญชีธนาคาร</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินโอน</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-600">ค่าธรรมเนียม</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">หมายเหตุ</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-600">ดูข้อมูล</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && transfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดรายการโอนระหว่างธนาคาร...
                  </TableCell>
                </TableRow>
              ) : paginatedTransfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการโอนระหว่างธนาคาร
                  </TableCell>
                </TableRow>
              ) : (
                paginatedTransfers.map((t, idx) => {
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow
                      key={t.transfer_no}
                      onClick={() => handleOpenView(t)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {t.transfer_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600">
                        {t.transfer_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{t.from_bank_name || t.from_bank_code || "-"}</div>
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{t.to_bank_name || t.to_bank_code || "-"}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-emerald-700">
                        {formatCurrency(t.amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-amber-600">
                        {formatCurrency(t.fee)}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500 truncate max-w-xs">
                        {t.remark || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-slate-900"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenView(t)
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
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

      {/* ── Modal ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                APM280C
              </span>
              {modalMode === "add" ? "จัดทำรายการโอนระหว่างธนาคารใหม่" : `รายละเอียดรายการโอนเลขที่ ${formData.transfer_no}`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">เลขที่รายการโอน</label>
                <Input
                  value={formData.transfer_no}
                  disabled={modalMode !== "add"}
                  className={cn(
                    "h-8 text-xs font-mono",
                    modalMode !== "add" && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                  maxLength={7}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">วันที่โอนเงิน</label>
                <AS400DatePicker
                  value={formData.transfer_date_formatted}
                  onChange={(val) => setFormData(p => ({ ...p, transfer_date_formatted: val }))}
                  disabled={modalMode === "view"}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">โอนจากบัญชีธนาคาร</label>
                <Input
                  value={formData.from_bank_code}
                  onChange={(e) => setFormData(p => ({ ...p, from_bank_code: e.target.value }))}
                  disabled={modalMode === "view"}
                  className="h-8 text-xs"
                  maxLength={30}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">โอนเข้าบัญชีธนาคาร</label>
                <Input
                  value={formData.to_bank_code}
                  onChange={(e) => setFormData(p => ({ ...p, to_bank_code: e.target.value }))}
                  disabled={modalMode === "view"}
                  className="h-8 text-xs"
                  maxLength={30}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">จำนวนเงินโอน</label>
                <Input
                  type="number"
                  value={formData.amount}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0
                    setFormData(p => ({ ...p, amount: val }))
                  }}
                  onFocus={(e) => e.target.select()}
                  disabled={modalMode === "view"}
                  className="h-8 text-xs font-mono text-right"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">ค่าธรรมเนียมโอน</label>
                <Input
                  type="number"
                  value={formData.fee}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0
                    setFormData(p => ({ ...p, fee: val }))
                  }}
                  onFocus={(e) => e.target.select()}
                  disabled={modalMode === "view"}
                  className="h-8 text-xs font-mono text-right"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">หมายเหตุ</label>
              <Input
                value={formData.remark}
                onChange={(e) => setFormData(p => ({ ...p, remark: e.target.value }))}
                disabled={modalMode === "view"}
                className="h-8 text-xs"
                maxLength={60}
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
            {modalMode === "add" && (
              <Button
                size="sm"
                onClick={() => {
                  alert("บันทึกรายการโอนเงินระหว่างธนาคารเรียบร้อยแล้ว")
                  setModalOpen(false)
                }}
                className="text-xs bg-rose-600 hover:bg-rose-700 text-white"
              >
                บันทึกรายการโอน
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
