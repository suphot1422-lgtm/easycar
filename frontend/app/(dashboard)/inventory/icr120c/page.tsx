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
import { Search, RefreshCw, Printer, FileSpreadsheet, LogOut, ChevronLeft, ChevronRight, CheckCircle2, AlertTriangle } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

interface ReconciliationItem {
  item_code: string
  item_name: string | null
  warehouse: string
  master_qty: number
  master_cost: number
  movement_qty: number
  diff_qty: number
  audit_status: string
}

export default function ICR120CPage() {
  const router = useRouter()
  const [items, setItems] = useState<ReconciliationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [warehouseFilter, setWarehouseFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icr120", window.location.origin)
      if (warehouseFilter !== "ALL") {
        url.searchParams.set("warehouse", warehouseFilter)
      }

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
  }, [warehouseFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const warehouses = useMemo(() => {
    const set = new Set<string>()
    items.forEach((i) => {
      if (i.warehouse) set.add(i.warehouse)
    })
    return Array.from(set).sort()
  }, [items])

  const filteredItems = useMemo(() => {
    let result = [...items]
    if (warehouseFilter !== "ALL") {
      result = result.filter((i) => i.warehouse === warehouseFilter)
    }
    if (statusFilter !== "ALL") {
      result = result.filter((i) => i.audit_status === statusFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (i) =>
          i.item_code.toLowerCase().includes(q) ||
          (i.item_name && i.item_name.toLowerCase().includes(q)) ||
          i.warehouse.toLowerCase().includes(q)
      )
    }
    return result
  }, [items, warehouseFilter, statusFilter, searchQuery])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalMasterQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.master_qty || 0), 0)
  }, [filteredItems])

  const totalMovementQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.movement_qty || 0), 0)
  }, [filteredItems])

  const totalDiffQty = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (cur.diff_qty || 0), 0)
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
      reportCode: "ICR120C",
      reportTitle: "รายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Reconciliation)",
      params: {
        "คลัง": warehouseFilter === "ALL" ? "ทั้งหมด" : warehouseFilter,
        "สถานะ": statusFilter,
      },
      headers: [
        "ลำดับ",
        "รหัสสินค้า",
        "รายละเอียดสินค้า",
        "คลัง",
        "ยอดคงเหลือในแฟ้มหลัก (BIKIM1)",
        "ยอดคำนวณจากเคลื่อนไหว (BIKIM2)",
        "ผลต่าง (Diff)",
        "สถานะตรวจสอบ",
      ],
      rows: filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.item_name || "-",
        r.warehouse,
        r.master_qty,
        r.movement_qty,
        r.diff_qty,
        r.audit_status,
      ]),
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
        "ยอดแฟ้มหลักรวม": `${totalMasterQty} หน่วย`,
        "ยอดเคลื่อนไหวรวม": `${totalMovementQty} หน่วย`,
        "ผลต่างรวม": `${totalDiffQty} หน่วย`,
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
              ICR120C
            </span>
            <span className="text-sm font-bold text-slate-800">
              รายงานค่าเปรียบเทียบระหว่างแฟ้มต่างๆในระบบสินค้า (Cross-File Reconciliation)
            </span>
            <span className="text-[11px] text-slate-500 font-mono hidden sm:inline">
              [AS/400: BIKIM1 vs BIKIM2]
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Select value={statusFilter} onValueChange={(val) => { setStatusFilter(val); setPage(1); }}>
              <SelectTrigger className="h-7 w-32 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="สถานะ" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">ทุกสถานะ</SelectItem>
                <SelectItem value="BALANCED">ยอดตรงกัน (Balanced)</SelectItem>
                <SelectItem value="VARIANCE">มียอดผลต่าง (Variance)</SelectItem>
              </SelectContent>
            </Select>

            <Select value={warehouseFilter} onValueChange={(val) => { setWarehouseFilter(val); setPage(1); }}>
              <SelectTrigger className="h-7 w-32 text-xs bg-slate-50 border-slate-200">
                <SelectValue placeholder="เลือกคลัง" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">ทุกคลัง (ALL)</SelectItem>
                {warehouses.map((w) => (
                  <SelectItem key={w} value={w}>
                    คลัง {w}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="relative w-44">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                placeholder="ค้นหารหัส/ชื่อสินค้า..."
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
                <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                <TableHead className="min-w-[220px] font-bold">รายละเอียดสินค้า</TableHead>
                <TableHead className="w-20 text-center font-bold">คลัง</TableHead>
                <TableHead className="w-28 text-right font-bold">ยอดในแฟ้มหลัก</TableHead>
                <TableHead className="w-28 text-right font-bold">ยอดเคลื่อนไหว</TableHead>
                <TableHead className="w-24 text-right font-bold">ผลต่าง (Diff)</TableHead>
                <TableHead className="w-32 text-center font-bold">สถานะตรวจสอบ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังตรวจสอบเปรียบเทียบแฟ้มข้อมูล AS/400 (BIKIM1 vs BIKIM2)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลที่ตรงตามเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                currentPageItems.map((r, idx) => {
                  const actualIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === actualIdx
                  const isBalanced = r.diff_qty === 0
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
                        {r.item_code}
                      </TableCell>
                      <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[240px]" title={r.item_name || r.item_code}>
                        {r.item_name || r.item_code}
                      </TableCell>
                      <TableCell className="text-center font-mono text-[11px] font-bold text-emerald-700 py-1">
                        {r.warehouse}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-900 py-1">
                        {r.master_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                        {r.movement_qty.toLocaleString()}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono text-[11px] font-bold py-1",
                          isBalanced ? "text-emerald-700" : "text-rose-700"
                        )}
                      >
                        {r.diff_qty > 0 ? `+${r.diff_qty}` : r.diff_qty}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        {isBalanced ? (
                          <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200">
                            <CheckCircle2 className="h-3 w-3 mr-1 inline" /> BALANCED
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-rose-700 bg-rose-50 border-rose-200 font-semibold">
                            <AlertTriangle className="h-3 w-3 mr-1 inline" /> VARIANCE
                          </Badge>
                        )}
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
            ยอดแฟ้มหลัก:{" "}
            <strong className="text-blue-700 font-mono">{totalMasterQty.toLocaleString()}</strong> หน่วย
          </span>
          <span>
            ยอดเคลื่อนไหว:{" "}
            <strong className="text-slate-800 font-mono">{totalMovementQty.toLocaleString()}</strong> หน่วย
          </span>
          <span>
            ผลต่างรวม:{" "}
            <strong className={cn("font-mono", totalDiffQty === 0 ? "text-emerald-700" : "text-rose-700")}>
              {totalDiffQty.toLocaleString()}
            </strong>{" "}
            หน่วย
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
