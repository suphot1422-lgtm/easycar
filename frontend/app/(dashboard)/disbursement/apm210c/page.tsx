"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, ArrowLeft, Banknote,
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

interface CashPaymentItem {
  payment_no: number
  payment_date: number
  payment_date_formatted: string
  company_code: string
  doc_code: string
  payee_code: string
  payee_name: string
  total_amount: number
  total_tax: number
  net_amount: number
  remark?: string
}

export default function APM210CPage() {
  const router = useRouter()

  const [payments, setPayments] = useState<CashPaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ── Modal State ──
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"add" | "view">("view")
  const [selectedPayment, setSelectedPayment] = useState<CashPaymentItem | null>(null)

  // ── Form State ──
  const [formData, setFormData] = useState({
    payment_no: 1810001,
    payment_date_formatted: "24/09/26",
    payee_code: "",
    payee_name: "",
    total_amount: 0,
    total_tax: 0,
    net_amount: 0,
    remark: ""
  })

  // ── Fetch Cash Payments ──
  const fetchCashPayments = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบจ่ายเงินสดได้")
      const data = await res.json()
      setPayments(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCashPayments()
  }, [fetchCashPayments])

  // ── Filtered Payments ──
  const filteredPayments = useMemo(() => {
    let result = [...payments]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        p =>
          p.payment_no.toString().includes(q) ||
          (p.payee_name && p.payee_name.toLowerCase().includes(q)) ||
          (p.payee_code && p.payee_code.toLowerCase().includes(q))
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

  const handleOpenAdd = () => {
    const nextNo = payments.length > 0 ? Math.max(...payments.map(p => p.payment_no)) + 1 : 1810001
    setFormData({
      payment_no: nextNo,
      payment_date_formatted: "24/09/26",
      payee_code: "",
      payee_name: "",
      total_amount: 0,
      total_tax: 0,
      net_amount: 0,
      remark: ""
    })
    setModalMode("add")
    setModalOpen(true)
  }

  const handleOpenView = (p: CashPaymentItem) => {
    setSelectedPayment(p)
    setFormData({
      payment_no: p.payment_no,
      payment_date_formatted: p.payment_date_formatted,
      payee_code: p.payee_code,
      payee_name: p.payee_name,
      total_amount: p.total_amount,
      total_tax: p.total_tax,
      net_amount: p.net_amount,
      remark: p.remark || ""
    })
    setModalMode("view")
    setModalOpen(true)
  }

  const totalCash = useMemo(() => {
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
                APM210C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                จัดทำใบจ่ายเงินสด
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              จัดทำเอกสารและบันทึกการจ่ายเงินสดและเงินสดย่อย (Petty Cash Payment)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchCashPayments}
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
            จัดทำใบจ่ายเงินสดใหม่ (F1)
          </Button>
        </div>
      </div>

      {/* ── Metric Summary ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">ใบจ่ายเงินสดทั้งหมด</span>
            <Banknote className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2 font-mono">
            {payments.length.toLocaleString()} <span className="text-xs font-normal text-slate-500">ฉบับ</span>
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">ยอดเงินสดจ่ายรวม</span>
            <span className="text-xs font-mono text-emerald-600 font-bold">THB</span>
          </div>
          <p className="text-2xl font-bold text-emerald-700 mt-2 font-mono">
            {formatCurrency(totalCash)} บาท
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
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินรวม</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-600">หัก ณ ที่จ่าย</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดจ่ายสุทธิ</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">หมายเหตุ</TableHead>
                <TableHead className="w-20 text-center text-xs font-semibold text-slate-600">ดูข้อมูล</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && payments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดรายการใบจ่ายเงินสด...
                  </TableCell>
                </TableRow>
              ) : paginatedPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการใบจ่ายเงินสด
                  </TableCell>
                </TableRow>
              ) : (
                paginatedPayments.map((p, idx) => {
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow
                      key={p.payment_no}
                      onClick={() => handleOpenView(p)}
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
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{p.payee_name || "-"}</div>
                        {p.payee_code && (
                          <span className="text-[10px] font-mono text-slate-400">
                            รหัส: {p.payee_code}
                          </span>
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
                      <TableCell className="text-xs text-slate-500 truncate max-w-xs">
                        {p.remark || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-500 hover:text-slate-900"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenView(p)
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

      {/* ── Modal Form ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                APM210C
              </span>
              {modalMode === "add" ? "จัดทำใบจ่ายเงินสดใหม่" : `รายละเอียดใบจ่ายเงินสดเลขที่ ${formData.payment_no}`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">เลขที่ใบจ่ายเงินสด</label>
                <Input
                  value={formData.payment_no}
                  disabled={modalMode !== "add"}
                  className={cn(
                    "h-8 text-xs font-mono",
                    modalMode !== "add" && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  )}
                  maxLength={7}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">วันที่จ่ายเงินสด</label>
                <AS400DatePicker
                  value={formData.payment_date_formatted}
                  onChange={(val) => setFormData(p => ({ ...p, payment_date_formatted: val }))}
                  disabled={modalMode === "view"}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-600 mb-1 block">ชื่อผู้รับเงิน</label>
              <Input
                value={formData.payee_name}
                onChange={(e) => setFormData(p => ({ ...p, payee_name: e.target.value }))}
                disabled={modalMode === "view"}
                className="h-8 text-xs"
                maxLength={50}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">ยอดเงินรวม</label>
                <Input
                  type="number"
                  value={formData.total_amount}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0
                    setFormData(p => ({
                      ...p,
                      total_amount: val,
                      net_amount: val - p.total_tax
                    }))
                  }}
                  onFocus={(e) => e.target.select()}
                  disabled={modalMode === "view"}
                  className="h-8 text-xs font-mono text-right"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">หัก ณ ที่จ่าย</label>
                <Input
                  type="number"
                  value={formData.total_tax}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0
                    setFormData(p => ({
                      ...p,
                      total_tax: val,
                      net_amount: p.total_amount - val
                    }))
                  }}
                  onFocus={(e) => e.target.select()}
                  disabled={modalMode === "view"}
                  className="h-8 text-xs font-mono text-right"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 mb-1 block">ยอดจ่ายสุทธิ</label>
                <Input
                  value={formatCurrency(formData.net_amount)}
                  disabled
                  className="h-8 text-xs font-mono text-right font-bold text-emerald-700 bg-emerald-50/50"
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
                  alert("บันทึกใบจ่ายเงินสดเรียบร้อยแล้ว")
                  setModalOpen(false)
                }}
                className="text-xs bg-rose-600 hover:bg-rose-700 text-white"
              >
                บันทึกใบจ่ายเงินสด
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
