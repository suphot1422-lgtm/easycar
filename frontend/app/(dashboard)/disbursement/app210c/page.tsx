"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, CheckCircle2, ArrowLeft,
  ChevronLeft, ChevronRight, CheckSquare, Square,
  Clock, DollarSign, Filter
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency } from "@/lib/utils"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 15

interface ChequeItem {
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
  clear_date?: number
  clear_date_formatted?: string
  ref_voucher_no?: number
}

export default function APP210CPage() {
  const router = useRouter()

  const [cheques, setCheques] = useState<ChequeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("UNCLEARED") // default to uncleared
  const [selectedCheques, setSelectedCheques] = useState<string[]>([])
  const [reconcileDate, setReconcileDate] = useState("24/09/26")
  const [page, setPage] = useState(1)

  // ── Fetch Cheques ──
  const fetchCheques = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/cheques?limit=500`)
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
    fetchCheques()
  }, [fetchCheques])

  // ── Keyboard Shortcuts (F3: Exit, F9: Reconcile, F12: Refresh) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchCheques()
      } else if (e.key === "F9") {
        if (selectedCheques.length > 0 && !processing) {
          e.preventDefault()
          handleClearCheques()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchCheques, selectedCheques.length, processing])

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

    if (statusFilter === "UNCLEARED") {
      result = result.filter(c => c.status !== "C" && c.status !== "Y")
    } else if (statusFilter === "CLEARED") {
      result = result.filter(c => c.status === "C" || c.status === "Y")
    }

    return result.sort((a, b) => b.cheque_date - a.cheque_date)
  }, [cheques, searchQuery, statusFilter])

  // ── Pagination ──
  const totalPages = Math.max(1, Math.ceil(filteredCheques.length / PAGE_SIZE))
  const paginatedCheques = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredCheques.slice(start, start + PAGE_SIZE)
  }, [filteredCheques, page])

  // ── Selection Toggle ──
  const toggleSelect = (cNo: string) => {
    setSelectedCheques(prev =>
      prev.includes(cNo) ? prev.filter(x => x !== cNo) : [...prev, cNo]
    )
  }

  const toggleSelectAllCurrentPage = () => {
    const pageNos = paginatedCheques.map(c => c.cheque_no)
    const allSelected = pageNos.every(no => selectedCheques.includes(no))
    if (allSelected) {
      setSelectedCheques(prev => prev.filter(no => !pageNos.includes(no)))
    } else {
      setSelectedCheques(prev => Array.from(new Set([...prev, ...pageNos])))
    }
  }

  // ── Clear / Reconcile Action ──
  const handleClearCheques = async () => {
    if (selectedCheques.length === 0) {
      alert("กรุณาเลือกเช็คที่ต้องการตัดขึ้นเงิน")
      return
    }

    if (!confirm(`ยืนยันการตัดเช็คขึ้นเงินกับธนาคาร จำนวน ${selectedCheques.length} ฉบับ หรือไม่?`)) return

    try {
      setProcessing(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cheque_nos: selectedCheques,
          clear_date: reconcileDate
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ตัดเช็คไม่สำเร็จ")
      }

      alert("บันทึกตัดเช็คขึ้นเงินเรียบร้อยแล้ว")
      setSelectedCheques([])
      await fetchCheques()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการประมวลผล")
    } finally {
      setProcessing(false)
    }
  }

  // ── Stats ──
  const stats = useMemo(() => {
    const uncleared = cheques.filter(c => c.status !== "C" && c.status !== "Y")
    const cleared = cheques.filter(c => c.status === "C" || c.status === "Y")
    const selectedAmount = cheques
      .filter(c => selectedCheques.includes(c.cheque_no))
      .reduce((s, c) => s + Number(c.amount || 0), 0)

    return {
      unclearedCount: uncleared.length,
      unclearedAmount: uncleared.reduce((s, c) => s + Number(c.amount || 0), 0),
      clearedCount: cleared.length,
      selectedCount: selectedCheques.length,
      selectedAmount
    }
  }, [cheques, selectedCheques])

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
              <Clock className="w-5 h-5 text-rose-600" />
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                ตัดเช็คที่ถึงกำหนดขึ้นเงินกับธนาคาร
              </h1>
              <span className="text-xs text-slate-500 font-mono">[APP210C]</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              type="button"
              onClick={fetchCheques}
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
            <div className="flex items-center gap-4 flex-wrap flex-1">
              <div className="flex items-center gap-2 min-w-[240px] max-w-sm flex-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ค้นหา:</span>
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPage(1)
                    }}
                    placeholder="ค้นหาเลขที่เช็ค / ผู้รับเงิน / ธนาคาร..."
                    className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300"
                    maxLength={50}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">สถานะ:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    setSelectedCheques([])
                    setPage(1)
                  }}
                  className="h-8 px-2 text-xs rounded border border-slate-300 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <option value="UNCLEARED">เช็คยังไม่ตัดขึ้นเงิน ({stats.unclearedCount})</option>
                  <option value="CLEARED">เช็คตัดขึ้นเงินแล้ว ({stats.clearedCount})</option>
                  <option value="ALL">ทั้งหมด ({cheques.length})</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">วันที่ตัดขึ้นเงิน:</span>
                <div className="w-36">
                  <AS400DatePicker
                    value={reconcileDate}
                    onChange={setReconcileDate}
                  />
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-500 font-medium">
              แสดง: <span className="font-bold text-slate-800 dark:text-slate-200 font-mono">{filteredCheques.length}</span> ฉบับ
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
                    {paginatedCheques.length > 0 &&
                    paginatedCheques.every(c => selectedCheques.includes(c.cheque_no)) ? (
                      <CheckSquare className="h-4 w-4 text-rose-600" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400" />
                    )}
                  </button>
                </TableHead>
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่เช็ค</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคาร</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่หน้าเช็ค</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">จำนวนเงิน</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">สถานะ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่ขึ้นเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && cheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลเช็ค...
                  </TableCell>
                </TableRow>
              ) : paginatedCheques.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการเช็คตามเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCheques.map((c, idx) => {
                  const isChecked = selectedCheques.includes(c.cheque_no)
                  const isCleared = c.status === "C" || c.status === "Y"
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1

                  return (
                    <TableRow
                      key={c.cheque_no}
                      onClick={() => toggleSelect(c.cheque_no)}
                      className={cn(
                        "hover:bg-slate-50/80 cursor-pointer transition-colors",
                        isChecked && "bg-rose-50/40"
                      )}
                    >
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(c.cheque_no)}
                          className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                      </TableCell>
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
                        {isCleared ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-normal">
                            ขึ้นเงินแล้ว
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-normal">
                            ยังไม่ขึ้นเงิน
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {c.clear_date_formatted || "-"}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination ── */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500">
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
            <span className="font-mono text-xs px-2 text-slate-700 dark:text-slate-300">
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
            เช็คค้างขึ้นเงิน:{" "}
            <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
              {stats.unclearedCount}
            </span>{" "}
            ฉบับ ({formatCurrency(stats.unclearedAmount)} บาท)
          </span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-600 dark:text-slate-400">
            เลือกตัด:{" "}
            <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
              {selectedCheques.length}
            </span>{" "}
            ฉบับ ({formatCurrency(stats.selectedAmount)} บาท)
          </span>
          <span className="text-slate-400">|</span>
          <span className="text-slate-500 text-[11px] font-mono">
            [F9] บันทึกตัดเช็ค | [F12] รีเฟรช
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            disabled={processing || selectedCheques.length === 0}
            onClick={handleClearCheques}
            className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 px-4 flex items-center gap-1.5 font-medium shadow-sm"
          >
            {processing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>บันทึกตัดเช็คขึ้นเงิน (F9)</span>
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
  </div>
  )
}
