"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Search, RefreshCw, Printer, FileSpreadsheet, LogOut, ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

interface WorkshopTransferItem {
  status: string | null
  company_code: string
  branch_code: string
  doc_code: string
  doc_no: number
  seq_no: number
  doc_date: number
  doc_date_formatted: string
  frame_no: string
  item_code: string
  item_name: string | null
  color_code: string | null
  from_whs: string
  to_whs: string
  qty: number
  unit_cost: number
  total_amount: number
  ref_doc: string | null
  description: string | null
}

export default function ICM210CPage() {
  const router = useRouter()
  const [items, setItems] = useState<WorkshopTransferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [docCodeFilter, setDocCodeFilter] = useState("ALL")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icm210", window.location.origin)
      if (docCodeFilter !== "ALL") {
        url.searchParams.set("doc_code", docCodeFilter)
      }
      url.searchParams.set("limit", "200")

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
  }, [docCodeFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredItems = useMemo(() => {
    let result = [...items]
    if (docCodeFilter !== "ALL") {
      result = result.filter((i) => i.doc_code === docCodeFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.frame_no.toLowerCase().includes(q) ||
          i.item_code.toLowerCase().includes(q) ||
          (i.item_name && i.item_name.toLowerCase().includes(q)) ||
          i.doc_no.toString().includes(q) ||
          (i.ref_doc && i.ref_doc.toLowerCase().includes(q))
      )
    }
    return result
  }, [items, docCodeFilter, searchQuery])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.qty || 0), 0)
  }, [filteredItems])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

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
      reportCode: "ICM210C",
      reportTitle: "บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (Workshop Inward Transfer)",
      params: {
        "ประเภทเอกสาร": docCodeFilter,
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "เอกสาร",
        "เลขคัสซี/ตัวถัง",
        "รหัสสินค้า",
        "รายละเอียดสินค้า",
        "จากคลัง",
        "ไปคลัง",
        "จำนวน",
        "ต้นทุน/หน่วย",
        "มูลค่ารวม (บาท)",
        "เอกสารอ้างอิง",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        `${r.doc_code}/${r.doc_no}`,
        r.frame_no,
        r.item_code,
        r.item_name || "-",
        r.from_whs,
        r.to_whs,
        r.qty,
        r.unit_cost,
        r.total_amount,
        r.ref_doc || "-",
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมจำนวนรับ": `${totalQty} คัน`,
        "มูลค่ารวมทั้งสิ้น": totalAmount,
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
              ICM210C
            </span>
            <span className="text-sm font-bold text-slate-800">
              บันทึก/แก้ไข รับรถเข้าอู่ต่อเติม (Workshop Transfer In)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              ENTRY
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Select value={docCodeFilter} onValueChange={(val) => { setDocCodeFilter(val); setPage(1); }}>
              <SelectTrigger className="h-7 w-36 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="รหัสเอกสาร" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">เอกสารทั้งหมด</SelectItem>
                <SelectItem value="221">221 - โอนเข้าอู่ต่อเติม</SelectItem>
                <SelectItem value="211">211 - ใบสั่งงานดัดแปลง</SelectItem>
                <SelectItem value="212">212 - โอนเข้าศูนย์บริการ</SelectItem>
              </SelectContent>
            </Select>

            <div className="relative w-48">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                placeholder="ค้นหาคัสซี, สินค้า, เลขที่..."
                className="h-7 pl-8 text-xs bg-slate-50 border-slate-200"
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
                <TableHead className="w-20 font-bold">วันที่</TableHead>
                <TableHead className="w-24 font-bold">เอกสาร</TableHead>
                <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                <TableHead className="w-24 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[180px] font-bold">รายละเอียดสินค้า</TableHead>
                <TableHead className="w-20 text-center font-bold">จากคลัง</TableHead>
                <TableHead className="w-20 text-center font-bold">ไปคลัง</TableHead>
                <TableHead className="w-16 text-right font-bold">จำนวน</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                <TableHead className="w-28 font-bold">อ้างอิง</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลรับรถเข้าอู่จาก AS/400 (BIKIT2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลการโอนเข้าอู่ต่อเติม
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
                      <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                        {r.doc_date_formatted}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                        {r.doc_code}/{r.doc_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-slate-900 py-1">
                        {r.frame_no}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-800 py-1">
                        {r.item_code}
                      </TableCell>
                      <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[200px]" title={r.item_name || r.item_code}>
                        {r.item_name || r.item_code}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.from_whs}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] font-bold text-emerald-700 py-1">
                        {r.to_whs}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-900 py-1">
                        {r.qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                        {formatCurrency(r.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                        {formatCurrency(r.total_amount)}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-600 py-1 truncate max-w-[120px]">
                        {r.ref_doc || "-"}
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
            จำนวน: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> รายการ
          </span>
          <span>
            รวมจำนวนรับ:{" "}
            <strong className="text-blue-700 font-mono">{totalQty.toLocaleString()}</strong> คัน
          </span>
          <span>
            มูลค่ารวม:{" "}
            <strong className="text-rose-700 font-mono">{formatCurrency(totalAmount)}</strong> บาท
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
