"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { RefreshCw, Printer, FileSpreadsheet, LogOut, ChevronLeft, ChevronRight } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

interface MonthlyReceiptIssueItem {
  doc_date: number
  doc_date_formatted: string
  transaction_count: number
  in_qty: number
  in_amount: number
  out_qty: number
  out_amount: number
}

export default function ICR270CPage() {
  const router = useRouter()
  const [items, setItems] = useState<MonthlyReceiptIssueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr270", window.location.origin)
      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.ceil(items.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const totalInAmount = useMemo(() => {
    return items.reduce((acc, cur) => acc + (cur.in_amount || 0), 0)
  }, [items])

  const totalOutAmount = useMemo(() => {
    return items.reduce((acc, cur) => acc + (cur.out_amount || 0), 0)
  }, [items])

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6" || e.key === "F1") {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICR270C",
      reportTitle: "รายงานยอดรับและเบิกวัตถุดิบประจำเดือน (Monthly Receipts & Issues)",
      params: {},
      headers: [
        "ลำดับ",
        "วันที่",
        "จำนวนรายการ",
        "จำนวนรับเข้า",
        "มูลค่ารับเข้า (บาท)",
        "จำนวนเบิกออก",
        "มูลค่าเบิกออก (บาท)",
        "มูลค่าสุทธิ (บาท)",
      ],
      rows: items.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        r.transaction_count,
        r.in_qty,
        r.in_amount,
        r.out_qty,
        r.out_amount,
        r.in_amount - r.out_amount,
      ]),
      summary: {
        "จำนวนวัน": `${items.length} วัน`,
        "มูลค่ารับเข้ารวม": totalInAmount,
        "มูลค่าเบิกออกรวม": totalOutAmount,
        "มูลค่าสุทธิ": totalInAmount - totalOutAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* Header Bar */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICR270C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานยอดรับและเบิกวัตถุดิบประจำเดือน (Monthly Receipts & Issues)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
              [AS/400: BIKIM2]
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-200"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช
            </Button>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              <TableRow className="h-8">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-28 font-bold">วันที่</TableHead>
                <TableHead className="w-24 text-center font-bold">จำนวนรายการ</TableHead>
                <TableHead className="w-24 text-right font-bold text-emerald-700">จำนวนรับ</TableHead>
                <TableHead className="w-36 text-right font-bold text-emerald-700">มูลค่ารับเข้า (บาท)</TableHead>
                <TableHead className="w-24 text-right font-bold text-amber-700">จำนวนเบิก</TableHead>
                <TableHead className="w-36 text-right font-bold text-amber-700">มูลค่าเบิกออก (บาท)</TableHead>
                <TableHead className="min-w-[140px] text-right font-bold">มูลค่าสุทธิ (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลยอดรับและเบิกวัตถุดิบจาก AS/400 (BIKIM2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลยอดรับและเบิกวัตถุดิบ
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  const netAmount = r.in_amount - r.out_amount
                  return (
                    <TableRow
                      key={`row-${actualIdx}`}
                      onClick={() => setSelectedRowIndex(actualIdx)}
                      className={cn(
                        "h-8 py-1 px-2.5 cursor-pointer transition-colors",
                        isSelected
                          ? "bg-blue-50 text-blue-900 border-l-2 border-l-blue-600 font-semibold"
                          : "hover:bg-slate-50 text-slate-700"
                      )}
                    >
                      <TableCell className="text-center font-mono text-[11px] text-slate-500 py-1">
                        {actualIdx + 1}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-slate-800 py-1">
                        {r.doc_date_formatted}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.transaction_count}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-semibold text-emerald-700 py-1">
                        {r.in_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-emerald-700 py-1">
                        {formatCurrency(r.in_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-semibold text-amber-700 py-1">
                        {r.out_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-amber-700 py-1">
                        {formatCurrency(r.out_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                        {formatCurrency(netAmount)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 py-2 shadow-md flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-4 text-slate-600">
          <span>
            จำนวน: <strong className="text-slate-900 font-mono">{items.length}</strong> วัน
          </span>
          <span>
            รับเข้ารวม:{" "}
            <strong className="text-emerald-700 font-mono">{formatCurrency(totalInAmount)}</strong> บาท
          </span>
          <span>
            เบิกออกรวม:{" "}
            <strong className="text-amber-700 font-mono">{formatCurrency(totalOutAmount)}</strong> บาท
          </span>
          <span>
            สุทธิ:{" "}
            <strong className="text-blue-700 font-mono">{formatCurrency(totalInAmount - totalOutAmount)}</strong> บาท
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-xs font-mono text-slate-600 px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="h-7 w-7 p-0 text-slate-600"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-7 px-3 text-xs text-slate-700 border-slate-300"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
            พิมพ์รายงาน
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            onClick={() => router.push("/inventory")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>
    </div>
  )
}
