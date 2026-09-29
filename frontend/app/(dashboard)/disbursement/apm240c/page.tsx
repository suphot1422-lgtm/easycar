"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Repeat,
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

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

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
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm240c/returned-cheques?page_size=500&limit=500`)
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

  // ── Keyboard Shortcuts (F3: Exit, F12: Refresh, Enter: Exchange, Esc: Close) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && modalOpen) {
        e.preventDefault()
        setModalOpen(false)
      } else if (e.key === "F3") {
        e.preventDefault()
        if (modalOpen) {
          setModalOpen(false)
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchReturnedCheques()
      } else if (e.key === "Enter" && selectedCheque && !modalOpen) {
        e.preventDefault()
        handleOpenExchange(selectedCheque)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchReturnedCheques, selectedCheque, modalOpen])

  const totalAmount = useMemo(() => {
    return cheques.reduce((s, c) => s + Number(c.amount || 0), 0)
  }, [cheques])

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
          original_cheque_no: formData.old_cheque_no,
          old_cheque_no: formData.old_cheque_no,
          new_cheque_no: formData.new_cheque_no,
          reason: formData.return_reason,
          return_reason: formData.return_reason,
          replace_date: formData.new_cheque_date,
          new_cheque_date: formData.new_cheque_date,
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
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">

      {/* Section 1: Title Header Bar (Rule 10: No top-left back button) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Repeat className="w-5 h-5 text-rose-600" />
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              ทำการเปลี่ยนหรือแลกเช็ค
            </h1>
            <span className="text-xs text-slate-500 font-mono">[APM240C]</span>
            <span className="text-xs text-slate-400 font-normal ml-2">
              (ดับเบิลคลิกที่แถวเพื่อทำรายการเปลี่ยนเช็ค)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            type="button"
            onClick={fetchReturnedCheques}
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
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3 shrink-0">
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
                placeholder="ค้นหาเลขที่เช็ค / ชื่อผู้รับเงิน / ธนาคาร..."
                className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300"
                maxLength={50}
              />
            </div>
          </div>

          <div className="text-xs text-slate-500 font-medium">
            เช็คที่สามารถเปลี่ยนได้: <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">{filteredCheques.length}</span> ฉบับ
          </div>
        </div>
      </div>

      {/* Section 3: Data Table Card (Rule 12: Viewport Bounded & Inner Scroll) */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          <Table className="text-xs w-full border-collapse">
            <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-300 dark:border-slate-700 sticky top-0 z-10 shadow-sm divide-x divide-slate-200">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600 whitespace-nowrap">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600 whitespace-nowrap">เลขที่เช็คเดิม</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600 whitespace-nowrap">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600 whitespace-nowrap">วันที่เดิม</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600 whitespace-nowrap">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600 whitespace-nowrap">จำนวนเงิน</TableHead>
                <TableHead className="w-28 text-center text-xs font-semibold text-slate-600 whitespace-nowrap">สถานะเช็ค</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && cheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลเช็ค...
                  </TableCell>
                </TableRow>
              ) : paginatedCheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการเช็คที่ต้องการเปลี่ยน
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCheques.map((c, idx) => {
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedCheque?.cheque_no === c.cheque_no
                  return (
                    <TableRow
                      key={c.cheque_no}
                      onClick={() => setSelectedCheque(c)}
                      onDoubleClick={() => handleOpenExchange(c)}
                      className={cn(
                        "hover:bg-slate-50/80 cursor-pointer transition-colors",
                        isSelected && "bg-rose-50/60 dark:bg-rose-950/30"
                      )}
                    >
                      <TableCell className="text-center font-mono text-xs text-slate-500 whitespace-nowrap">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                        {c.cheque_no}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <div className="truncate max-w-[140px]">{c.bank_name || c.bank_code || "-"}</div>
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {c.cheque_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800 dark:text-slate-200">
                        <div className="font-medium truncate max-w-xs">{c.payee_name || "-"}</div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrency(c.amount)}
                      </TableCell>
                      <TableCell className="text-center whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px]">
                          {c.status_label || c.status}
                        </Badge>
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
            แสดง {paginatedCheques.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredCheques.length)} จากทั้งหมด{" "}
            {filteredCheques.length.toLocaleString()} รายการ (หน้าละ {PAGE_SIZE} แถว)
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

    {/* Section 4: Fixed Bottom Footer Bar (APM130 Standard) */}
    <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span>
          ยอดเงินรวมหน้าเช็ค:{" "}
          <strong className="font-mono font-bold text-emerald-700 dark:text-emerald-400 text-sm">
            {formatCurrency(totalAmount)}
          </strong>{" "}
          บาท ({cheques.length} ฉบับ)
        </span>
        <span className="text-slate-400">|</span>
        <span>
          แสดง <strong>{filteredCheques.length}</strong> รายการ จาก AS/400
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!selectedCheque}
          onClick={() => selectedCheque && handleOpenExchange(selectedCheque)}
          className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm"
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>เปลี่ยนเช็ค (Enter)</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={fetchReturnedCheques}
          disabled={loading}
          className="h-8 text-xs gap-1 text-slate-600 border-slate-300"
        >
          <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
          <span>รีเฟรช (F12)</span>
        </Button>
      </div>

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/disbursement")}
          className="h-8 text-xs text-slate-600 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
        >
          ออก (F3)
        </Button>
      </div>
    </footer>

      {/* ── Exchange Dialog ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent showClose={false} className="max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                APM240C
              </span>
              ทำการเปลี่ยนหรือแลกเช็ค
            </DialogTitle>
          </DialogHeader>

          {selectedCheque && (
            <div className="space-y-4 py-2">
              {/* Old Cheque Info */}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-1 text-xs">
                <div className="text-slate-500 font-medium">ข้อมูลเช็คฉบับเดิม:</div>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono">
                  <div>เลขที่เช็คเดิม: <span className="font-bold text-red-700 dark:text-red-400">{selectedCheque.cheque_no}</span></div>
                  <div>วันที่เดิม: <span>{selectedCheque.cheque_date_formatted}</span></div>
                  <div className="col-span-2 font-sans">ผู้รับเงิน: <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedCheque.payee_name}</span></div>
                  <div>ยอดเงินหน้าเช็ค: <span className="font-bold text-slate-900 dark:text-slate-100">{formatCurrency(selectedCheque.amount)} บาท</span></div>
                </div>
              </div>

              {/* New Cheque Inputs */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">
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
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">
                      วันที่หน้าเช็คฉบับใหม่
                    </label>
                    <AS400DatePicker
                      value={formData.new_cheque_date}
                      onChange={(val) => setFormData(p => ({ ...p, new_cheque_date: val }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">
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
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">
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
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1 block">
                      ยอดเงินเช็คใหม่สุทธิ
                    </label>
                    <Input
                      value={formatCurrency(selectedCheque.amount - formData.bank_fee)}
                      disabled
                      className="h-8 text-xs font-mono text-right font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/20"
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
              ปิด (Esc)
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
