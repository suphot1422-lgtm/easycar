"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Printer, Download,
  ChevronLeft, ChevronRight, Filter, AlertCircle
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
const PAGE_SIZE = 10

interface APR230ChequeItem {
  doc_no: number
  cheque_no: string
  cheque_date: string
  clear_date: string
  clear_status: string
  bank_code: string
  bank_name: string
  vendor_code: string
  vendor_name: string
  amount: number
}

function getDefaultMonthRange() {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return {
    start: `01/${mm}/${yy}`,
    end: `${dd}/${mm}/${yy}`,
  }
}

export default function APR230CPage() {
  const router = useRouter()
  const printRef = useRef<HTMLDivElement>(null)
  const defaultRange = useMemo(() => getDefaultMonthRange(), [])

  const [startDate, setStartDate] = useState(defaultRange.start)
  const [endDate, setEndDate] = useState(defaultRange.end)
  const [branchCode, setBranchCode] = useState("00")
  const [clearStatus, setClearStatus] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  const [items, setItems] = useState<APR230ChequeItem[]>([])
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState(0)

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true)
      setFormError(null)
      const params = new URLSearchParams({
        date_from: startDate,
        date_to: endDate,
        branch: branchCode,
        clear_status: clearStatus,
        page: "1",
        page_size: "500",
      })
      const res = await fetch(`${API_BASE}/api/v1/disbursement/app210c/cheques?${params.toString()}`, {
        cache: "no-store",
      })
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายงานใบตัดเช็คถึงกำหนดได้")
      const data = await res.json()
      const list: APR230ChequeItem[] = data.items || []
      setItems(list)
      setTotalAmount(
        typeof data.total_amount === "number"
          ? data.total_amount
          : list.reduce((sum, r) => sum + Number(r.amount || 0), 0)
      )
    } catch (err: any) {
      setFormError(err.message || "เกิดข้อผิดพลาดในการโหลดรายงาน")
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate, branchCode, clearStatus])

  useEffect(() => {
    fetchReport()
  }, [fetchReport])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        window.print()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/disbursement")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchReport()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [fetchReport, router])

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (r) =>
        String(r.doc_no || "").toLowerCase().includes(q) ||
        String(r.cheque_no || "").toLowerCase().includes(q) ||
        String(r.vendor_code || "").toLowerCase().includes(q) ||
        String(r.vendor_name || "").toLowerCase().includes(q) ||
        String(r.bank_name || "").toLowerCase().includes(q)
    )
  }, [items, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const handleExportCSV = () => {
    const headers = ["สถานะ", "เลขที่ใบสำคัญ", "เลขที่เช็ค", "เช็คลงวันที่", "วันที่ตัดเช็ค", "รหัสเจ้าหนี้", "ชื่อเจ้าหนี้/ผู้รับเงิน", "ธนาคาร", "จำนวนเงิน"]
    const rows = filteredItems.map((r) => [
      r.clear_status === "Y" ? "ตัดเช็คแล้ว" : "รอตัดเช็ค",
      r.doc_no,
      r.cheque_no,
      r.cheque_date,
      r.clear_date || "-",
      r.vendor_code,
      `"${(r.vendor_name || "").replace(/"/g, '""')}"`,
      `"${(r.bank_name || r.bank_code || "").replace(/"/g, '""')}"`,
      Number(r.amount || 0).toFixed(2),
    ])
    const csv = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `ใบตัดเช็คถึงกำหนด_${startDate.replace(/\//g, "-")}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-slate-50 dark:bg-slate-950 font-sans text-slate-800 dark:text-slate-100 pb-20">
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:hidden">
        <div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <span>ระบบตั้งเบิกและจ่ายเงิน</span>
            <span>&gt;</span>
            <span>รายงานตรวจสอบประจำวัน</span>
            <span>&gt;</span>
            <span className="text-slate-800 dark:text-slate-200 font-semibold">ใบตัดเช็คถึงกำหนด</span>
          </div>
          <h1 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
            รายงานใบตัดเช็คถึงกำหนด
          </h1>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            placeholder="ค้นหาเลขที่เช็ค, ใบสำคัญ, เจ้าหนี้..."
            className="h-8 pl-8 text-xs bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700"
          />
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3 min-h-0" ref={printRef}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-rose-600 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> เงื่อนไข:
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">จากวันที่:</span>
              <AS400DatePicker value={startDate} onChange={setStartDate} className="w-32 h-7 text-xs" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">ถึงวันที่:</span>
              <AS400DatePicker value={endDate} onChange={setEndDate} className="w-32 h-7 text-xs" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">สาขา:</span>
              <select
                value={branchCode}
                onChange={(e) => {
                  setBranchCode(e.target.value)
                  setPage(1)
                }}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="00">00 (สำนักงานใหญ่)</option>
                <option value="ALL">ทุกสาขา</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">สถานะ:</span>
              <select
                value={clearStatus}
                onChange={(e) => {
                  setClearStatus(e.target.value)
                  setPage(1)
                }}
                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="ALL">ทั้งหมด</option>
                <option value="Y">ตัดเช็คแล้ว</option>
                <option value="N">รอตัดเช็ค</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span>
              จำนวนข้อมูล: <strong className="font-mono">{filteredItems.length}</strong> รายการ
            </span>
            <span>
              ยอดรวม:{" "}
              <strong className="font-mono text-rose-600">{formatCurrency(totalAmount)} บาท</strong>
            </span>
          </div>
        </div>

        {formError && (
          <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex-1 min-h-[280px] overflow-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 shadow-2xs">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                <TableHead className="text-xs font-bold text-center w-24">สถานะ</TableHead>
                <TableHead className="text-xs font-bold w-28">เลขที่ใบสำคัญ</TableHead>
                <TableHead className="text-xs font-bold w-28">เลขที่เช็ค</TableHead>
                <TableHead className="text-xs font-bold text-center w-24">เช็คลงวันที่</TableHead>
                <TableHead className="text-xs font-bold text-center w-24">วันที่ตัดเช็ค</TableHead>
                <TableHead className="text-xs font-bold w-24">รหัสเจ้าหนี้</TableHead>
                <TableHead className="text-xs font-bold">ชื่อเจ้าหนี้/ผู้รับเงิน</TableHead>
                <TableHead className="text-xs font-bold">ธนาคาร</TableHead>
                <TableHead className="text-xs font-bold text-right w-32">จำนวนเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-xs text-slate-400">
                    {loading ? "กำลังโหลดข้อมูล..." : "ไม่พบข้อมูลใบตัดเช็คถึงกำหนดในช่วงวันที่ที่เลือก"}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => (
                  <TableRow
                    key={`${item.doc_no}-${item.cheque_no}-${idx}`}
                    onClick={() => setSelectedRowIndex(idx)}
                    className={cn(
                      "h-9 cursor-pointer border-b border-slate-100 dark:border-slate-800 text-xs",
                      selectedRowIndex === idx
                        ? "bg-blue-600 text-white hover:bg-blue-600"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    )}
                  >
                    <TableCell className="text-center">
                      <Badge
                        className={cn(
                          "text-[10px] px-1.5 py-0",
                          item.clear_status === "Y"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        )}
                      >
                        {item.clear_status === "Y" ? "ตัดเช็คแล้ว" : "รอตัดเช็ค"}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono font-bold">{item.doc_no}</TableCell>
                    <TableCell className="font-mono font-semibold">{item.cheque_no}</TableCell>
                    <TableCell className="text-center font-mono">{item.cheque_date}</TableCell>
                    <TableCell className="text-center font-mono">{item.clear_date || "-"}</TableCell>
                    <TableCell className="font-mono">{item.vendor_code}</TableCell>
                    <TableCell className="max-w-[220px] truncate">{item.vendor_name}</TableCell>
                    <TableCell className="max-w-[180px] truncate">{item.bank_name || item.bank_code}</TableCell>
                    <TableCell className="text-right font-mono font-bold">
                      {formatCurrency(item.amount)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 px-1 print:hidden">
          <div>
            แสดง {filteredItems.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} -{" "}
            {Math.min(page * PAGE_SIZE, filteredItems.length)} จาก {filteredItems.length} รายการ
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-2">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="h-7 px-2 text-xs"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 lg:left-64 right-0 z-40 bg-slate-900 border-t border-slate-800 py-2.5 px-6 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => window.print()} className="h-8 text-xs bg-slate-800 hover:bg-slate-700 text-white">
            <Printer className="w-3.5 h-3.5 mr-1.5" /> พิมพ์ / เอกสาร (F1)
          </Button>
          <Button size="sm" onClick={handleExportCSV} className="h-8 text-xs bg-emerald-700 hover:bg-emerald-600 text-white">
            <Download className="w-3.5 h-3.5 mr-1.5" /> ส่งออก Excel (.csv)
          </Button>
          <Button size="sm" onClick={fetchReport} className="h-8 text-xs bg-slate-800 hover:bg-slate-700 text-white">
            <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", loading && "animate-spin")} /> รีเฟรช (F5)
          </Button>
        </div>
        <Button size="sm" onClick={() => router.push("/disbursement")} className="h-8 text-xs bg-slate-800 hover:bg-rose-700 text-white">
          ออก (F3)
        </Button>
      </div>
    </div>
  )
}
