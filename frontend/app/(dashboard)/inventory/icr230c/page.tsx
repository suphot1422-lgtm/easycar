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
  BookOpen,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 14

interface StockCardLine {
  doc_date: number
  doc_date_formatted: string
  doc_code: string
  doc_no: number
  mov_code: string
  mov_type?: string
  mov_name?: string
  warehouse: string
  warehouse_name?: string
  from_whs?: string
  to_whs?: string
  item_code: string
  item_name?: string | null
  chassis_no?: string | null
  frame_no?: string | null
  qty: number
  in_qty: number
  out_qty: number
  unit_cost: number
  total_amount: number
  balance_qty: number
  running_balance: number
  reference?: string | null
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

export default function ICR230CPage() {
  const router = useRouter()
  const printIframeRef = useRef<HTMLIFrameElement>(null)

  // Parameters matching AS/400 ICR23001 DSPF
  const companyCode = "99"
  const companyName = "บ.ระยองอีซูซุเซลส์ จก."
  const branchCode = "00"
  const branchName = "สำนักงานใหญ่"

  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [itemCodeInput, setItemCodeInput] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Data state
  const [items, setItems] = useState<StockCardLine[]>([])
  const [currentItemCode, setCurrentItemCode] = useState("")
  const [currentItemName, setCurrentItemName] = useState("")
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [printModalOpen, setPrintModalOpen] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr230", window.location.origin)
      url.searchParams.set("company", companyCode)
      if (itemCodeInput.trim()) {
        url.searchParams.set("item_code", itemCodeInput.trim())
      }
      if (warehouseFilter !== "ALL") {
        url.searchParams.set("warehouse", warehouseFilter)
      }
      url.searchParams.set("limit", "1000")

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setItems(data.items || [])
      setCurrentItemCode(data.item_code || itemCodeInput)
      setCurrentItemName(data.item_name || "")
      if (!itemCodeInput && data.item_code) {
        setItemCodeInput(data.item_code)
      }
      setSelectedRowIndex(null)
    } catch (err) {
      console.error(err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [itemCodeInput, warehouseFilter])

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
          i.doc_code.toLowerCase().includes(q) ||
          i.doc_no.toString().includes(q) ||
          (i.chassis_no && i.chassis_no.toLowerCase().includes(q)) ||
          (i.mov_name && i.mov_name.toLowerCase().includes(q)) ||
          i.warehouse.toLowerCase().includes(q)
      )
    }
    return result
  }, [items, warehouseFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE))
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalIn = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.in_qty || 0), 0)
  }, [filteredItems])

  const totalOut = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.out_qty || 0), 0)
  }, [filteredItems])

  const finalBalance = useMemo(() => {
    if (filteredItems.length === 0) return 0
    return filteredItems[filteredItems.length - 1].balance_qty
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
      reportCode: "ICR230C",
      reportTitle: `บัญชีคุมสินค้า / สต็อกการ์ด (Stock Card Ledger) - ${currentItemCode}`,
      params: {
        "บริษัท": `${companyCode} — ${companyName}`,
        "สาขา": `${branchCode} — ${branchName}`,
        "รหัสสินค้า": `${currentItemCode} : ${currentItemName}`,
        "คลังสินค้า": warehouseFilter === "ALL" ? "ทุกคลังสินค้า" : warehouseFilter,
      },
      headers: [
        "ลำดับ",
        "วันที่เอกสาร",
        "รหัสเอกสาร",
        "เลขที่เอกสาร",
        "ประเภทการเคลื่อนไหว",
        "คลัง",
        "เลขคัสซี/ตัวถัง",
        "รับเข้า (+)",
        "จ่ายออก (-)",
        "ยอดคงเหลือ",
        "ต้นทุน/หน่วย",
        "มูลค่ารวม (บาท)",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.doc_date_formatted,
        r.doc_code,
        r.doc_no,
        r.mov_name || r.mov_code,
        r.warehouse,
        r.chassis_no || r.frame_no || "-",
        r.in_qty > 0 ? r.in_qty : 0,
        r.out_qty > 0 ? r.out_qty : 0,
        r.balance_qty,
        r.unit_cost,
        r.total_amount,
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "รวมรับเข้า": totalIn,
        "รวมจ่ายออก": totalOut,
        "ยอดคงเหลือปลายงวด": finalBalance,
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
        <title>ICR230C - บัญชีคุมสินค้า / สต็อกการ์ด</title>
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
            บัญชีคุมสินค้า / สต็อกการ์ด (ICR230C / ICR230PT)
          </div>
          <div class="meta">
            <div>รหัสสินค้า: ${currentItemCode} : ${currentItemName} | คลัง: ${warehouseFilter === "ALL" ? "ทุกคลังสินค้า" : warehouseFilter}</div>
            <div>พิมพ์เมื่อ: ${thaiDate} ${thaiTime} | หน้า: 1/1</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 40px;">ลำดับ</th>
              <th class="text-center" style="width: 75px;">วันที่</th>
              <th style="width: 60px;">รหัสเอกสาร</th>
              <th class="text-center" style="width: 70px;">เลขที่</th>
              <th>ประเภทการเคลื่อนไหว</th>
              <th class="text-center" style="width: 50px;">คลัง</th>
              <th style="width: 140px;">เลขคัสซี/ตัวถัง</th>
              <th class="text-right" style="width: 70px;">รับเข้า (+)</th>
              <th class="text-right" style="width: 70px;">จ่ายออก (-)</th>
              <th class="text-right" style="width: 80px;">ยอดคงเหลือ</th>
              <th class="text-right" style="width: 85px;">ต้นทุน/หน่วย</th>
              <th class="text-right" style="width: 100px;">มูลค่ารวม</th>
            </tr>
          </thead>
          <tbody>
            ${filteredItems
              .map(
                (r, idx) => `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td class="text-center">${r.doc_date_formatted}</td>
                <td>${r.doc_code}</td>
                <td class="text-center">${r.doc_no}</td>
                <td>${r.mov_name || r.mov_code}</td>
                <td class="text-center font-bold">${r.warehouse}</td>
                <td>${r.chassis_no || r.frame_no || "-"}</td>
                <td class="text-right text-emerald-700 font-bold">${r.in_qty > 0 ? `+${r.in_qty.toLocaleString()}` : "-"}</td>
                <td class="text-right text-rose-700 font-bold">${r.out_qty > 0 ? `-${r.out_qty.toLocaleString()}` : "-"}</td>
                <td class="text-right font-bold">${r.balance_qty.toLocaleString()}</td>
                <td class="text-right">${r.unit_cost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="text-right font-bold">${r.total_amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            `
              )
              .join("")}
            <tr class="totals-row">
              <td colspan="7" class="text-right font-bold">รวมยอดทั้งสิ้น (${filteredItems.length} รายการ):</td>
              <td class="text-right font-bold text-emerald-700">+${totalIn.toLocaleString()}</td>
              <td class="text-right font-bold text-rose-700">-${totalOut.toLocaleString()}</td>
              <td class="text-right font-bold text-blue-700">${finalBalance.toLocaleString()}</td>
              <td></td>
              <td></td>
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
              ICR230C
            </span>
            <span className="text-sm font-bold text-slate-800">
              บัญชีคุมสินค้า / สต็อกการ์ด (Stock Card Ledger)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
              [AS/400: BIKIM2 ⨝ BIKCDE(MV)]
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
            <span className="text-slate-600 font-medium">รหัสสินค้า (Item Code):</span>
            <Input
              value={itemCodeInput}
              onChange={(e) => setItemCodeInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchData()}
              className="h-7 w-32 text-xs font-mono font-bold bg-white border-slate-300 uppercase text-blue-700"
              maxLength={20}
            />
            {currentItemName && (
              <span className="text-xs font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                {currentItemName}
              </span>
            )}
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
              ค้นหา/รีเฟรช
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
                <TableHead className="w-24 text-center font-bold">วันที่เอกสาร</TableHead>
                <TableHead className="w-20 font-bold">รหัสเอกสาร</TableHead>
                <TableHead className="w-24 text-center font-bold">เลขที่เอกสาร</TableHead>
                <TableHead className="min-w-[160px] font-bold">ประเภทการเคลื่อนไหว</TableHead>
                <TableHead className="w-16 text-center font-bold">คลัง</TableHead>
                <TableHead className="w-40 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                <TableHead className="w-24 text-right font-bold text-emerald-700">รับเข้า (+)</TableHead>
                <TableHead className="w-24 text-right font-bold text-rose-700">จ่ายออก (-)</TableHead>
                <TableHead className="w-24 text-right font-bold">ยอดคงเหลือ</TableHead>
                <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                <TableHead className="w-32 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลบัญชีคุมสินค้า (สต็อกการ์ด) จาก AS/400 (BIKIM2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="h-32 text-center text-slate-400">
                    ไม่พบรายการเคลื่อนไหวของสินค้า {itemCodeInput || "ที่ระบุ"}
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
                      <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                        {r.doc_date_formatted}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                        {r.doc_code}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] text-slate-800 py-1">
                        {r.doc_no}
                      </TableCell>
                      <TableCell className="py-1 text-slate-800 font-medium">
                        {r.mov_name || r.mov_code}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] font-bold text-emerald-700 py-1">
                        {r.warehouse}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-slate-700 py-1">
                        {r.chassis_no || r.frame_no || "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-emerald-700 py-1">
                        {r.in_qty > 0 ? `+${r.in_qty.toLocaleString()}` : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                        {r.out_qty > 0 ? `-${r.out_qty.toLocaleString()}` : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-slate-900 py-1">
                        {r.balance_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                        {formatCurrency(r.unit_cost)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-bold text-slate-800 py-1">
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
            จำนวน: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> รายการ
          </span>
          <span>
            รวมรับเข้า: <strong className="text-emerald-700 font-mono">+{totalIn.toLocaleString()}</strong>
          </span>
          <span>
            รวมจ่ายออก: <strong className="text-rose-700 font-mono">-{totalOut.toLocaleString()}</strong>
          </span>
          <span>
            ยอดคงเหลือปลายงวด: <strong className="text-blue-700 font-mono">{finalBalance.toLocaleString()}</strong> หน่วย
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
            พิมพ์สต็อกการ์ด (F9)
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
              ตัวอย่างก่อนพิมพ์: ICR230C บัญชีคุมสินค้า / สต็อกการ์ด
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-auto p-4 bg-slate-100 rounded border border-slate-200 font-mono text-[11px]">
            <div className="bg-white p-6 shadow-sm min-w-[700px]">
              <div className="text-center font-bold text-sm">{companyCode} — {companyName}</div>
              <div className="text-center font-bold text-xs mt-1">
                บัญชีคุมสินค้า / สต็อกการ์ด (ICR230C / ICR230PT)
              </div>
              <div className="flex justify-between text-[10px] text-slate-600 border-b pb-1 mt-2">
                <span>สินค้า: {currentItemCode} : {currentItemName} | คลัง: {warehouseFilter === "ALL" ? "ทุกคลังสินค้า" : warehouseFilter}</span>
                <span>พิมพ์: {new Date().toLocaleDateString("th-TH")}</span>
              </div>

              <table className="w-full mt-2 text-[10px] border-collapse">
                <thead>
                  <tr className="border-b border-t border-slate-800 text-left font-bold">
                    <th className="py-1">ลำดับ</th>
                    <th className="text-center">วันที่</th>
                    <th>รหัสเอกสาร</th>
                    <th className="text-center">เลขที่</th>
                    <th>ประเภทการเคลื่อนไหว</th>
                    <th className="text-center">คลัง</th>
                    <th>เลขคัสซี/ตัวถัง</th>
                    <th className="text-right">รับเข้า (+)</th>
                    <th className="text-right">จ่ายออก (-)</th>
                    <th className="text-right">ยอดคงเหลือ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.slice(0, 50).map((r, i) => (
                    <tr key={i} className="h-6">
                      <td>{i + 1}</td>
                      <td className="text-center">{r.doc_date_formatted}</td>
                      <td>{r.doc_code}</td>
                      <td className="text-center">{r.doc_no}</td>
                      <td>${r.mov_name || r.mov_code}</td>
                      <td className="text-center font-bold">{r.warehouse}</td>
                      <td>{r.chassis_no || r.frame_no || "-"}</td>
                      <td className="text-right font-bold text-emerald-700">{r.in_qty > 0 ? `+${r.in_qty}` : "-"}</td>
                      <td className="text-right font-bold text-rose-700">{r.out_qty > 0 ? `-${r.out_qty}` : "-"}</td>
                      <td className="text-right font-bold">{r.balance_qty}</td>
                    </tr>
                  ))}
                  {filteredItems.length > 50 && (
                    <tr>
                      <td colSpan={10} className="text-center py-2 text-slate-400 italic">
                        ... แสดงตัวอย่าง 50 รายการแรกจากทั้งหมด {filteredItems.length} รายการ (พิมพ์จริงจะพิมพ์ครบทุกรายการ) ...
                      </td>
                    </tr>
                  )}
                  <tr className="border-t border-b-2 border-slate-800 font-bold bg-slate-50">
                    <td colSpan={7} className="text-right py-1">รวมทั้งสิ้น ({filteredItems.length} รายการ):</td>
                    <td className="text-right text-emerald-700">+{totalIn.toLocaleString()}</td>
                    <td className="text-right text-rose-700">-{totalOut.toLocaleString()}</td>
                    <td className="text-right text-blue-700 font-bold">{finalBalance.toLocaleString()}</td>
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
