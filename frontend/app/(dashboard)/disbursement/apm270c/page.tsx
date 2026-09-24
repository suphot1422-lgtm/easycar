"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, ArrowLeft, FileText, CheckCircle2,
  ChevronLeft, ChevronRight, Eye, Link as LinkIcon, Building2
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
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 15

interface PaymentItem {
  payment_no: number
  payment_date: number
  payment_date_formatted: string
  company_code: string
  doc_code: string
  ref_voucher_no: number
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

export default function APM270CPage() {
  const router = useRouter()

  const [payments, setPayments] = useState<PaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ── Detail Modal ──
  const [selectedPayment, setSelectedPayment] = useState<PaymentItem | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  // ── Fetch Payments ──
  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบจ่ายเงินได้")
      const data = await res.json()
      setPayments(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPayments()
  }, [fetchPayments])

  // ── Filtered Payments ──
  const filteredPayments = useMemo(() => {
    let result = [...payments]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        p =>
          p.payment_no.toString().includes(q) ||
          p.ref_voucher_no.toString().includes(q) ||
          (p.payee_name && p.payee_name.toLowerCase().includes(q)) ||
          (p.cheque_no && p.cheque_no.toLowerCase().includes(q)) ||
          (p.bank_name && p.bank_name.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => b.payment_no - a.payment_no)
  }, [payments, searchQuery])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE))
  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPayments.slice(start, start + PAGE_SIZE)
  }, [filteredPayments, page])

  const handleOpenDetail = (p: PaymentItem) => {
    setSelectedPayment(p)
    setModalOpen(true)
  }

  // ── Stats ──
  const totalNet = useMemo(() => {
    return payments.reduce((s, p) => s + Number(p.net_amount || 0), 0)
  }, [payments])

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
                APM270C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                จัดทำใบจ่ายเงินอ้างถึงใบอนุมัติ
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              จัดทำเอกสารใบจ่ายเงิน (Payment Voucher) โดยอ้างอิงเลขที่ใบอนุมัติการจ่ายเงิน
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchPayments}
            disabled={loading}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
        </div>
      </div>

      {/* ── Metric Summary ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">ใบจ่ายเงินทั้งหมด</span>
            <FileText className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2 font-mono">
            {payments.length.toLocaleString()} <span className="text-xs font-normal text-slate-500">ฉบับ</span>
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">ยอดเงินจ่ายสุทธิรวม</span>
            <span className="text-xs font-mono text-emerald-600 font-bold">THB</span>
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono">
            {formatCurrency(totalNet)} บาท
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
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่ใบจ่ายเงิน</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-rose-700">อ้างอิงใบอนุมัติ</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคาร / เช็ค</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินรวม</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-600">หัก ณ ที่จ่าย</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดจ่ายสุทธิ</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-600">ดูข้อมูล</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบจ่ายเงิน...
                  </TableCell>
                </TableRow>
              ) : paginatedPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการใบจ่ายเงินอ้างถึงใบอนุมัติ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedPayments.map((p, idx) => {
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow
                      key={p.payment_no}
                      onClick={() => handleOpenDetail(p)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {p.payment_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600">
                        {p.payment_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-rose-700">
                        {p.ref_voucher_no > 0 ? (
                          <span className="flex items-center gap-1">
                            <LinkIcon className="h-3 w-3" />
                            {p.ref_voucher_no}
                          </span>
                        ) : "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{p.payee_name || "-"}</div>
                        {p.payee_code && (
                          <span className="text-[10px] font-mono text-slate-400">
                            รหัส: {p.payee_code}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div className="truncate max-w-[140px]">{p.bank_name || p.bank_code || "-"}</div>
                        {p.cheque_no && (
                          <div className="text-[10px] font-mono text-slate-500">
                            เช็ค: {p.cheque_no}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-700">
                        {formatCurrency(p.total_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-amber-600">
                        {formatCurrency(p.total_tax)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-emerald-700">
                        {formatCurrency(p.net_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-slate-900"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDetail(p)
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
            แสดง {paginatedPayments.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredPayments.length)} จากทั้งหมด{" "}
            {filteredPayments.length.toLocaleString()} รายการ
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

      {/* ── Detail Dialog ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-xl bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                APM270C
              </span>
              รายละเอียดใบจ่ายเงินเลขที่ {selectedPayment?.payment_no}
            </DialogTitle>
          </DialogHeader>

          {selectedPayment && (
            <div className="space-y-4 py-2 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่ใบจ่ายเงิน:</span>
                  <span className="font-bold font-mono text-slate-800">{selectedPayment.payment_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">วันที่จ่ายเงิน:</span>
                  <span className="font-mono text-slate-800">{selectedPayment.payment_date_formatted}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">อ้างอิงใบอนุมัติจ่าย:</span>
                  <span className="font-mono font-bold text-rose-700">{selectedPayment.ref_voucher_no || "-"}</span>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">ผู้รับเงิน:</span>
                  <span className="font-semibold text-slate-800">{selectedPayment.payee_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">ธนาคาร:</span>
                  <span className="text-slate-800">{selectedPayment.bank_name || selectedPayment.bank_code || "-"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">เลขที่เช็ค:</span>
                  <span className="font-mono text-slate-800">{selectedPayment.cheque_no || "-"}</span>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2 font-bold text-sm">
                  <span>ยอดจ่ายสุทธิ:</span>
                  <span className="font-mono text-emerald-700">{formatCurrency(selectedPayment.net_amount)} บาท</span>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
              className="text-xs"
            >
              ปิดหน้าต่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
