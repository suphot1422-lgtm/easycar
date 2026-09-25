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

interface EndingInventoryItem {
  warehouse: string
  distinct_items: number
  total_qty: number
  total_amount: number
}

export default function ICR260CPage() {
  const router = useRouter()
  const [items, setItems] = useState<EndingInventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [fiscalYear, setFiscalYear] = useState("26")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr260", window.location.origin)
      url.searchParams.set("fiscal_year", fiscalYear)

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
  }, [fiscalYear])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.ceil(items.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return items.slice(start, start + PAGE_SIZE)
  }, [items, page])

  const grandTotalQty = useMemo(() => {
    return items.reduce((acc, cur) => acc + (cur.total_qty || 0), 0)
  }, [items])

  const grandTotalAmount = useMemo(() => {
    return items.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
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
      reportCode: "ICR260C",
      reportTitle: `รายงานสินค้าคงเหลือปลายงวดต่อปี (ปี ${fiscalYear})`,
      params: {
        "ปีบัญชี": `25${fiscalYear} / 20${fiscalYear}`,
      },
      headers: [
        "ลำดับ",
        "คลังสินค้า",
        "จำนวนรายการสินค้า",
        "จำนวนคงเหลือรวม (หน่วย)",
        "มูลค่าคงเหลือปลายงวด (บาท)",
      ],
      rows: items.map((r, idx) => [
        idx + 1,
        r.warehouse,
        r.distinct_items,
        r.total_qty,
        r.total_amount,
      ]),
      summary: {
        "จำนวนคลัง": `${items.length} คลัง`,
        "ยอดคงเหลือรวม": `${grandTotalQty} หน่วย`,
        "มูลค่ารวมทั้งสิ้น": grandTotalAmount,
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
              ICR260C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานสินค้าคงเหลือปลายงวดต่อปี (Year-End Ending Inventory)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
              [AS/400: BIKIM1]
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-xs text-slate-600 bg-slate-50 px-2 py-1 rounded border border-slate-200">
              <span>ปีภาษี/งวด:</span>
              <input
                type="text"
                value={fiscalYear}
                onChange={(e) => setFiscalYear(e.target.value)}
                maxLength={2}
                className="w-10 font-mono font-bold text-blue-700 bg-white border border-slate-300 rounded px-1 text-center"
              />
            </div>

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
                <TableHead className="w-32 font-bold">คลังสินค้า</TableHead>
                <TableHead className="w-40 text-center font-bold">จำนวนชนิดสินค้า</TableHead>
                <TableHead className="w-44 text-right font-bold">จำนวนคงเหลือรวม</TableHead>
                <TableHead className="min-w-[200px] text-right font-bold">มูลค่าคงเหลือปลายงวด (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลยอดคงเหลือปลายงวดจาก AS/400 (BIKIM1)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลยอดคงเหลือปลายงวด
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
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
                      <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                        คลัง {r.warehouse}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-700 py-1">
                        {r.distinct_items.toLocaleString()} รายการ
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-900 py-1">
                        {r.total_qty.toLocaleString()} หน่วย
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                        {formatCurrency(r.total_amount)}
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
            จำนวน: <strong className="text-slate-900 font-mono">{items.length}</strong> คลัง
          </span>
          <span>
            รวมยอดคงเหลือ:{" "}
            <strong className="text-blue-700 font-mono">{grandTotalQty.toLocaleString()}</strong> หน่วย
          </span>
          <span>
            มูลค่าคงเหลือปลายงวดรวม:{" "}
            <strong className="text-rose-700 font-mono">{formatCurrency(grandTotalAmount)}</strong> บาท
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
