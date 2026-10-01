"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Calendar,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 14

interface EndingInventoryItem {
  warehouse: string
  warehouse_name?: string
  distinct_items: number
  total_qty: number
  total_amount: number
}

const WAREHOUSE_OPTIONS = [
  { code: "ALL", name: "-- ทุกคลังสินค้า (ALL) --" },
  { code: "W00", name: "W00 — สำนักงานใหญ่ ระยอง" },
  { code: "EXP", name: "EXP — ค่าใช้จ่าย" },
  { code: "SVC", name: "SVC — ฝ่ายศูนย์บริการ" },
  { code: "CEN", name: "CEN — ส่วนกลาง" },
  { code: "SLS", name: "SLS — แผนกขาย" },
  { code: "GD1", name: "GD1 — โกดัง 1 (บจก.ยานสยามขนส่ง)" },
  { code: "GD2", name: "GD2 — โกดัง 2" },
]

export default function ICR260CPage() {
  const router = useRouter()
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // Parameters matching AS/400 ICR26001 DSPF
  const companyCode = "99"
  const companyName = "บ.ระยองอีซูซุเซลส์ จก."
  const branchCode = "00"
  const branchName = "สำนักงานใหญ่"

  const [fiscalYear, setFiscalYear] = useState("26")
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [searchQuery, setSearchQuery] = useState("")

  // Data state
  const [items, setItems] = useState<EndingInventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr260", window.location.origin)
      url.searchParams.set("company", companyCode)
      url.searchParams.set("fiscal_year", fiscalYear)
      if (warehouseFilter !== "ALL") {
        url.searchParams.set("warehouse", warehouseFilter)
      }
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
      setSelectedRowIndex(null)
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [fiscalYear, warehouseFilter, searchQuery])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredItems = useMemo(() => {
    let result = [...items]
    if (warehouseFilter !== "ALL") {
      result = result.filter((i) => i.warehouse === warehouseFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.warehouse.toLowerCase().includes(q) ||
          (i.warehouse_name && i.warehouse_name.toLowerCase().includes(q))
      )
    }
    return result
  }, [items, warehouseFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const grandTotalItems = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.distinct_items || 0), 0)
  }, [filteredItems])

  const grandTotalQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_qty || 0), 0)
  }, [filteredItems])

  const grandTotalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.total_amount || 0), 0)
  }, [filteredItems])

  // Keyboard Shortcuts (AS/400 Standards)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      } else if (e.key === "F9") {
        e.preventDefault()
        setPrintModalOpen(true)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData, filteredItems])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ICR260C",
      reportTitle: `รายงานสินค้าคงเหลือปลายงวดต่อปี (Year-End Ending Inventory) - ปี ${fiscalYear}`,
      params: {
        "บริษัท": `${companyCode} — ${companyName}`,
        "สาขา": `${branchCode} — ${branchName}`,
        "ปีงบประมาณ": `25${fiscalYear} (${fiscalYear})`,
        "คลังสินค้า": warehouseFilter === "ALL" ? "ทุกคลังสินค้า" : warehouseFilter,
      },
      headers: [
        "ลำดับ",
        "รหัสคลัง",
        "ชื่อคลังสินค้า",
        "จำนวนรายการสินค้า (ชนิด)",
        "จำนวนคงเหลือรวม (หน่วย)",
        "มูลค่าคงเหลือรวม (บาท)",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.warehouse,
        r.warehouse_name || "-",
        r.distinct_items,
        r.total_qty,
        r.total_amount,
      ]),
      summary: {
        "จำนวนคลังสินค้า": `${filteredItems.length} คลัง`,
        "รวมจำนวนรายการสินค้า": grandTotalItems,
        "รวมจำนวนคงเหลือทั้งสิ้น": `${grandTotalQty.toLocaleString()} หน่วย`,
        "มูลค่าคงเหลือรวมทั้งสิ้น": grandTotalAmount,
      },
    })
  }

  // Print Handling (A4 Landscape Isolated Iframe)
  const handlePrint = () => {
    if (!printIframeRef.current) return
    const iframe = printIframeRef.current
    const doc = iframe.contentWindow?.document
    if (!doc) return

    const now = new Date()
    const thaiDate = now.toLocaleDateString("th-TH", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    })
    const thaiTime = now.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" })

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>ICR260C - รายงานสินค้าคงเหลือปลายงวดต่อปี</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: monospace, sans-serif; font-size: 11px; margin: 0; color: #111; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 8px; }
          .title { font-size: 16px; font-weight: bold; }
          .meta { display: flex; justify-content: space-between; font-size: 10px; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 4px; }
          th { border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 4px 6px; font-weight: bold; }
          td { padding: 4px 6px; border-bottom: 1px dashed #ccc; }
          .text-right { text-align: right; }
          .text-center { text-align: center; }
          .font-bold { font-weight: bold; }
          .totals-row td { border-top: 1px solid #000; border-bottom: 2px solid #000; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="title">${companyCode} — ${companyName}</div>
          <div style="font-size: 13px; font-weight: bold; margin-top: 2px;">
            รายงานสินค้าคงเหลือปลายงวดต่อปี (ICR260C / ICR260PT) - ปีงบประมาณ 25${fiscalYear}
          </div>
          <div class="meta">
            <div>สาขา: ${branchCode} — ${branchName} | คลัง: ${warehouseFilter === "ALL" ? "ทุกคลังสินค้า" : warehouseFilter}</div>
            <div>พิมพ์เมื่อ: ${thaiDate} ${thaiTime} | หน้า: 1/1</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 40px;">ลำดับ</th>
              <th class="text-center" style="width: 80px;">รหัสคลัง</th>
              <th>ชื่อคลังสินค้า</th>
              <th class="text-right" style="width: 140px;">จำนวนรายการ (ชนิด)</th>
              <th class="text-right" style="width: 140px;">จำนวนคงเหลือรวม</th>
              <th class="text-right" style="width: 180px;">มูลค่าคงเหลือรวม (บาท)</th>
            </tr>
          </thead>
          <tbody>
            ${filteredItems
              .map(
                (r, idx) => `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td class="text-center font-bold">${r.warehouse}</td>
                <td>${r.warehouse_name || "-"}</td>
                <td class="text-right">${r.distinct_items.toLocaleString()}</td>
                <td class="text-right font-bold text-blue-700">${r.total_qty.toLocaleString()}</td>
                <td class="text-right font-bold text-rose-700">${r.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            `
              )
              .join("")}
            <tr class="totals-row">
              <td colspan="3" class="text-right font-bold">รวมยอดทั้งสิ้น (${filteredItems.length} คลัง):</td>
              <td class="text-right font-bold">${grandTotalItems.toLocaleString()}</td>
              <td class="text-right font-bold text-blue-700">${grandTotalQty.toLocaleString()}</td>
              <td class="text-right font-bold text-rose-700">${grandTotalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            </tr>
          </tbody>
        </table>
      </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 300)
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50/50">
      {/* ── AS/400 Header Card & Parameter Bar (SCRN01) ── */}
      <div className="p-3 bg-white border-b border-slate-200 shadow-sm sticky top-0 z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Title & Badge */}
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              ICR260C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานสินค้าคงเหลือปลายงวดต่อปี (Year-End Ending Inventory)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
              [AS/400: BIKIM1 Year-End Balance]
            </span>
          </div>

          {/* Locked Company & Branch */}
          <div className="flex items-center gap-3 text-xs bg-slate-50 px-2.5 py-1 rounded border border-slate-200">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">บริษัท:</span>
              <span className="font-bold text-red-700 dark:text-red-400">
                {companyCode} — {companyName}
              </span>
            </div>
            <span className="text-slate-300">|</span>
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">สาขา:</span>
              <span className="font-bold text-red-700 dark:text-red-400">
                {branchCode} — {branchName}
              </span>
            </div>
          </div>
        </div>

        {/* AS/400 Filter Bar */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">ปีงบประมาณ (YY):</span>
            <Input
              value={fiscalYear}
              onChange={(e) => setFiscalYear(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchData()}
              className="h-7 w-16 text-xs font-mono font-bold bg-white border-slate-300 text-center"
              maxLength={2}
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 font-medium">คลังสินค้า:</span>
            <select
              value={warehouseFilter}
              onChange={(e) => {
                setWarehouseFilter(e.target.value)
                setPage(1)
              }}
              className="h-7 px-2 text-xs bg-white border border-slate-300 rounded font-medium text-slate-800"
            >
              {WAREHOUSE_OPTIONS.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="h-7 w-44 text-xs bg-white border-slate-300"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={fetchData}
              className="h-7 px-2.5 text-xs text-slate-600 border-slate-300"
              title="รีเฟรชข้อมูล (F5)"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
              รีเฟรช
            </Button>
          </div>
        </div>
      </div>

      {/* ── Main Data Table ── */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              <TableRow className="h-8">
                <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                <TableHead className="w-28 text-center font-bold">รหัสคลัง</TableHead>
                <TableHead className="min-w-[240px] font-bold">ชื่อคลังสินค้า</TableHead>
                <TableHead className="w-36 text-right font-bold">จำนวนรายการสินค้า (ชนิด)</TableHead>
                <TableHead className="w-36 text-right font-bold text-blue-700">จำนวนคงเหลือรวม (หน่วย)</TableHead>
                <TableHead className="w-44 text-right font-bold text-rose-700">มูลค่าคงเหลือรวม (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังประมวลผลสินค้าคงเหลือปลายงวดต่อปีจาก AS/400 (BIKIM1)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลสินค้าคงเหลือปลายงวดตามเงื่อนไขที่เลือก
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
                      <TableCell className="text-center font-mono text-[11px] font-bold text-emerald-700 py-1">
                        {r.warehouse}
                      </TableCell>
                      <TableCell className="py-1 font-medium text-slate-900">
                        {r.warehouse_name || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-800 py-1">
                        {r.distinct_items.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-blue-700 py-1">
                        {r.total_qty.toLocaleString()}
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

      {/* ── Sticky Single-Line Footer ── */}
      <div className="sticky bottom-0 z-20 bg-white border-t border-slate-200 px-4 py-2 shadow-md flex items-center justify-between gap-4 text-xs">
        {/* Left: Summary Totals */}
        <div className="flex items-center gap-4 text-slate-600">
          <span>
            จำนวนคลัง: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> คลัง
          </span>
          <span>
            รวมรายการสินค้า: <strong className="text-slate-800 font-mono">{grandTotalItems.toLocaleString()}</strong> ชนิด
          </span>
          <span>
            รวมจำนวนคงเหลือ: <strong className="text-blue-700 font-mono">{grandTotalQty.toLocaleString()}</strong> หน่วย
          </span>
          <span>
            มูลค่าคงเหลือรวม: <strong className="text-rose-700 font-mono">{formatCurrency(grandTotalAmount)}</strong> บาท
          </span>
        </div>

        {/* Center: Pagination */}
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

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPrintModalOpen(true)}
            className="h-7 px-3 text-xs text-slate-700 border-slate-300"
          >
            <Printer className="h-3.5 w-3.5 mr-1 text-slate-500" />
            พิมพ์รายงาน (F9)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-7 px-3 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            ส่งออก Excel (.xlsx) (F6)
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

      {/* ── Print Preview Dialog Modal ── */}
      <Dialog open={printModalOpen} onOpenChange={setPrintModalOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-4 bg-white">
          <DialogHeader className="border-b pb-2">
            <DialogTitle className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <Printer className="h-4 w-4 text-blue-700" />
              ตัวอย่างก่อนพิมพ์: ICR260C รายงานสินค้าคงเหลือปลายงวดต่อปี
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-4 bg-slate-100 rounded border border-slate-200 font-mono text-[11px]">
            <div className="bg-white p-6 shadow-sm min-w-[700px]">
              <div className="text-center font-bold text-sm">{companyCode} — {companyName}</div>
              <div className="text-center font-bold text-xs mt-1">
                รายงานสินค้าคงเหลือปลายงวดต่อปี (ICR260C / ICR260PT) - ปีงบประมาณ 25{fiscalYear}
              </div>
              <div className="flex justify-between text-[10px] text-slate-600 border-b pb-1 mt-2">
                <span>สาขา: {branchCode} — {branchName} | คลัง: {warehouseFilter === "ALL" ? "ทุกคลังสินค้า" : warehouseFilter}</span>
                <span>พิมพ์: {new Date().toLocaleDateString("th-TH")}</span>
              </div>

              <table className="w-full mt-2 text-[10px] border-collapse">
                <thead>
                  <tr className="border-b border-t border-slate-800 text-left font-bold">
                    <th className="py-1">ลำดับ</th>
                    <th className="text-center">รหัสคลัง</th>
                    <th>ชื่อคลังสินค้า</th>
                    <th className="text-right">จำนวนรายการ</th>
                    <th className="text-right">จำนวนคงเหลือรวม</th>
                    <th className="text-right">มูลค่ารวม (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((r, i) => (
                    <tr key={i} className="h-6">
                      <td>{i + 1}</td>
                      <td className="text-center font-bold">{r.warehouse}</td>
                      <td>{r.warehouse_name || "-"}</td>
                      <td className="text-right">{r.distinct_items.toLocaleString()}</td>
                      <td className="text-right font-bold text-blue-700">{r.total_qty.toLocaleString()}</td>
                      <td className="text-right font-bold text-rose-700">{formatCurrency(r.total_amount)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-b-2 border-slate-800 font-bold bg-slate-50">
                    <td colSpan={3} className="text-right py-1">รวมทั้งสิ้น ({filteredItems.length} คลัง):</td>
                    <td className="text-right">{grandTotalItems.toLocaleString()}</td>
                    <td className="text-right text-blue-700">{grandTotalQty.toLocaleString()}</td>
                    <td className="text-right text-rose-700">{formatCurrency(grandTotalAmount)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t">
            <Button variant="outline" size="sm" onClick={() => setPrintModalOpen(false)}>
              ปิดหน้าต่าง
            </Button>
            <Button size="sm" onClick={handlePrint} className="bg-blue-700 hover:bg-blue-800 text-white">
              <Printer className="h-4 w-4 mr-1.5" />
              พิมพ์รายงาน (A4 แนวนอน)
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Hidden Iframe for Direct A4 Landscape Printing */}
      <iframe ref={printIframeRef} className="hidden" title="Print Iframe" />
    </div>
  )
}
