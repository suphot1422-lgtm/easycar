"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Repeat, ArrowLeft,
  ChevronLeft, ChevronRight, AlertTriangle, CheckCircle2,
  Building2, Calendar, FileText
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

interface ReturnedChequeItem {
  cheque_no: string
  bank_code: string
  bank_name: string
  cheque_date: number
  cheque_date_formatted: string
  payee_code: string
  payee_name: string
  amount: number
  status: string
  status_label: string
  return_reason?: string
  ref_voucher_no?: number
}

export default function APM240CPage() {
  const router = useRouter()

  const [cheques, setCheques] = useState<ReturnedChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ── Exchange Modal State ──
  const [modalOpen, setModalOpen] = useState(false)
  const [selectedCheque, setSelectedCheque] = useState<ReturnedChequeItem | null>(null)
  const [processing, setProcessing] = useState(false)

  const [formData, setFormData] = useState({
    old_cheque_no: "",
    new_cheque_no: "",
    new_cheque_date: "24/09/26",
    return_reason: "เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่",
    bank_fee: 0,
    remark: ""
  })

  // ── Fetch Returned Cheques ──
  const fetchReturnedCheques = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm240c/returned-cheques?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเช็คได้")
      const data = await res.json()
      setCheques(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchReturnedCheques()
  }, [fetchReturnedCheques])

  // ── Filtered Cheques ──
  const filteredCheques = useMemo(() => {
    let result = [...cheques]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        c =>
          c.cheque_no.toLowerCase().includes(q) ||
          (c.payee_name && c.payee_name.toLowerCase().includes(q)) ||
          (c.bank_name && c.bank_name.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => b.cheque_date - a.cheque_date)
  }, [cheques, searchQuery])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredCheques.length / PAGE_SIZE))
  const paginatedCheques = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredCheques.slice(start, start + PAGE_SIZE)
  }, [filteredCheques, page])

  const handleOpenExchange = (c: ReturnedChequeItem) => {
    setSelectedCheque(c)
    setFormData({
      old_cheque_no: c.cheque_no,
      new_cheque_no: "",
      new_cheque_date: "24/09/26",
      return_reason: c.return_reason || "เช็คหมดอายุ/ขอเปลี่ยนฉบับใหม่",
      bank_fee: 0,
      remark: ""
    })
    setModalOpen(true)
  }

  // ── Submit Exchange ──
  const handleSubmitExchange = async () => {
    if (!formData.new_cheque_no.trim()) {
      alert("กรุณาระบุเลขที่เช็คฉบับใหม่")
      return
    }

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm240c/replace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_cheque_no: formData.old_cheque_no,
          new_cheque_no: formData.new_cheque_no,
          new_cheque_date: formData.new_cheque_date,
          return_reason: formData.return_reason,
          bank_fee: formData.bank_fee
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "บันทึกการเปลี่ยนเช็คไม่สำเร็จ")
      }

      alert("บันทึกการเปลี่ยนเช็คเรียบร้อยแล้ว")
      setModalOpen(false)
      await fetchReturnedCheques()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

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
                APM240C
              </span>
              <h1 className="text-xl font-bold text-slate-900">
                ทำการเปลี่ยนหรือแลกเช็ค
              </h1>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              บันทึกการยกเลิกและเปลี่ยนเช็คสั่งจ่ายกรณีเช็คหมดอายุ ชำรุด หรือธนาคารคืนเช็ค (Cheque Replacement)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchReturnedCheques}
            disabled={loading}
            className="text-xs gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            รีเฟรช (F5)
          </Button>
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
        <div className="text-xs text-slate-500">
          เช็คที่สามารถเปลี่ยนได้: <span className="font-bold text-slate-800">{cheques.length}</span> ฉบับ
        </div>
      </div>

      {/* ── Table ── */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-slate-50/80 border-b border-slate-200">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่เช็คเดิม</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่เดิม</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">จำนวนเงิน</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-600">สถานะเช็ค</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-600">เปลี่ยนเช็ค</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && cheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลเช็ค...
                  </TableCell>
                </TableRow>
              ) : paginatedCheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการเช็คที่ต้องการเปลี่ยน
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCheques.map((c, idx) => {
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  return (
                    <TableRow key={c.cheque_no} className="hover:bg-slate-50/80 transition-colors">
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800">
                        {c.cheque_no}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div className="truncate max-w-[140px]">{c.bank_name || c.bank_code || "-"}</div>
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600">
                        {c.cheque_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        <div className="font-medium truncate max-w-xs">{c.payee_name || "-"}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-slate-900">
                        {formatCurrency(c.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="text-[10px]">
                          {c.status_label || c.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenExchange(c)}
                          className="h-7 text-xs gap-1 border-rose-200 text-rose-700 hover:bg-rose-50"
                        >
                          <Repeat className="h-3.5 w-3.5" />
                          เปลี่ยนเช็ค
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
            แสดง {paginatedCheques.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredCheques.length)} จากทั้งหมด{" "}
            {filteredCheques.length.toLocaleString()} รายการ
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

      {/* ── Exchange Dialog ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-lg bg-white">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                APM240C
              </span>
              ทำการเปลี่ยนหรือแลกเช็ค
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="space-y-4 py-2">
              {/* Old Cheque Info */}
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1 text-xs">
                <div className="text-slate-500 font-medium">ข้อมูลเช็คฉบับเดิม:</div>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                  <div>เลขที่เช็คเดิม: <span className="font-bold text-red-700 dark:text-red-400">{selectedCheque.cheque_no}</span></div>
                  <div>วันที่เดิม: <span>{selectedCheque.cheque_date_formatted}</span></div>
                  <div className="col-span-2 font-sans">ผู้รับเงิน: <span className="font-semibold text-slate-800">{selectedCheque.payee_name}</span></div>
                  <div>ยอดเงินหน้าเช็ค: <span className="font-bold text-slate-900">{formatCurrency(selectedCheque.amount)} บาท</span></div>
                </div>
              </div>

              {/* New Cheque Inputs */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">
                      เลขที่เช็คฉบับใหม่ <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      value={formData.new_cheque_no}
                      onChange={(e) => setFormData(p => ({ ...p, new_cheque_no: e.target.value }))}
                      className="h-8 text-xs font-mono"
                      maxLength={10}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">
                      วันที่หน้าเช็คฉบับใหม่
                    </label>
                    <AS400DatePicker
                      value={formData.new_cheque_date}
                      onChange={(val) => setFormData(p => ({ ...p, new_cheque_date: val }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600 mb-1 block">
                    เหตุผลในการเปลี่ยนเช็ค
                  </label>
                  <Input
                    value={formData.return_reason}
                    onChange={(e) => setFormData(p => ({ ...p, return_reason: e.target.value }))}
                    className="h-8 text-xs"
                    maxLength={50}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">
                      ค่าธรรมเนียมธนาคาร / หักปรับ
                    </label>
                    <Input
                      type="number"
                      value={formData.bank_fee}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0
                        setFormData(p => ({ ...p, bank_fee: val }))
                      }}
                      onFocus={(e) => e.target.select()}
                      className="h-8 text-xs font-mono text-right"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 mb-1 block">
                      ยอดเงินเช็คใหม่สุทธิ
                    </label>
                    <Input
                      value={formatCurrency(selectedCheque.amount - formData.bank_fee)}
                      disabled
                      className="h-8 text-xs font-mono text-right font-bold text-emerald-700 bg-emerald-50/50"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="flex items-center justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
              className="text-xs"
            >
              ยกเลิก
            </Button>
            <Button
              size="sm"
              onClick={handleSubmitExchange}
              disabled={processing}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
            >
              {processing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
              ยืนยันการเปลี่ยนเช็ค
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
