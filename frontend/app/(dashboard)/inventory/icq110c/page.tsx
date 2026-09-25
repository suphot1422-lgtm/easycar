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
import { Search, RefreshCw, FileSpreadsheet, LogOut, Package, Building2, Car, Layers, ChevronLeft, ChevronRight } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

type InquiryTab = "items" | "warehouses" | "chassis"

export default function ICQ110CPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<InquiryTab>("items")
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/inv/icq110", window.location.origin)
      url.searchParams.set("inquiry_type", activeTab)
      url.searchParams.set("limit", "500")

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
  }, [activeTab])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleTabChange = (tab: InquiryTab) => {
    setActiveTab(tab)
    setPage(1)
    setSearchQuery("")
    setSelectedRowIndex(null)
  }

  const filteredItems = useMemo(() => {
    let result = [...items]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter((i) => {
        if (activeTab === "items") {
          return (
            i.item_code?.toLowerCase().includes(q) ||
            i.thai_name?.toLowerCase().includes(q) ||
            i.eng_name?.toLowerCase().includes(q)
          )
        } else if (activeTab === "warehouses") {
          return i.warehouse?.toLowerCase().includes(q)
        } else if (activeTab === "chassis") {
          return (
            i.frame_no?.toLowerCase().includes(q) ||
            i.item_code?.toLowerCase().includes(q) ||
            i.item_name?.toLowerCase().includes(q) ||
            i.warehouse?.toLowerCase().includes(q)
          )
        }
        return false
      })
    }
    return result
  }, [items, searchQuery, activeTab])

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE) || 1
  const currentPageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const totalAmount = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (Number(cur.total_amount) || Number(cur.total_cost) || 0), 0)
  }, [filteredItems])

  const totalUnits = useMemo(() => {
    return filteredItems.reduce((acc, cur) => acc + (Number(cur.total_qty) || Number(cur.on_hand_qty) || 0), 0)
  }, [filteredItems])

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleTabChange("items")
      } else if (e.key === "F2") {
        e.preventDefault()
        handleTabChange("warehouses")
      } else if (e.key === "F3" && !e.altKey) {
        e.preventDefault()
        handleTabChange("chassis")
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.push("/inventory")
      } else if (e.key === "F5") {
        e.preventDefault()
        fetchData()
      } else if (e.key === "F6") {
        e.preventDefault()
        handleExportExcel()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchData])

  // Export
  const handleExportExcel = () => {
    let headers: string[] = []
    let rows: (string | number | null | undefined)[][] = []
    let tabLabel = ""

    if (activeTab === "items") {
      tabLabel = "ตามสินค้า"
      headers = ["ลำดับ", "รหัสสินค้า", "ชื่อสินค้า (ไทย)", "ชื่อสินค้า (อังกฤษ)", "หน่วย", "ราคาทุนมาตรฐาน", "ราคาขายปลีก", "จำนวนคงเหลือ", "มูลค่าคงเหลือ (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.item_code,
        r.thai_name || "-",
        r.eng_name || "-",
        r.unit_thai || "-",
        r.standard_cost,
        r.retail_price,
        r.on_hand_qty,
        r.total_cost,
      ])
    } else if (activeTab === "warehouses") {
      tabLabel = "ตามคลังสินค้า"
      headers = ["ลำดับ", "คลังสินค้า", "จำนวนชนิดสินค้า", "จำนวนคงเหลือรวม", "มูลค่าคงเหลือรวม (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        `คลัง ${r.warehouse}`,
        r.distinct_items,
        r.total_qty,
        r.total_amount,
      ])
    } else {
      tabLabel = "ตามคัสซี"
      headers = ["ลำดับ", "เลขคัสซี/ตัวถัง", "รหัสสินค้า", "รายละเอียดสินค้า", "สี", "คลัง", "จำนวน", "ต้นทุน/หน่วย", "มูลค่ารวม (บาท)"]
      rows = filteredItems.map((r, idx) => [
        idx + 1,
        r.frame_no,
        r.item_code,
        r.item_name || "-",
        r.color_code || "-",
        r.warehouse,
        r.on_hand_qty,
        r.unit_cost,
        r.total_amount,
      ])
    }

    exportReportToExcel({
      reportCode: "ICQ110C",
      reportTitle: `สอบถามข้อมูลระบบสินค้าคงคลัง (${tabLabel})`,
      params: {
        "มุมมอง": tabLabel,
      },
      headers,
      rows,
      summary: {
        "จำนวนรายการ": `${filteredItems.length} รายการ`,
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
              ICQ110C
            </span>
            <span className="text-sm font-bold text-slate-800">
              สอบถามข้อมูลระบบสินค้าคงคลัง (Inquiry Stock Information Hub)
            </span>
            <Badge variant="outline" className="text-[10px] text-emerald-700 bg-emerald-50 border-emerald-200 font-mono">
              INQUIRY (Q)
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-52">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                placeholder="ค้นหาข้อมูล..."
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

        {/* AS/400 Function Key Inquiry Tabs */}
        <div className="flex items-center gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
          <Button
            variant={activeTab === "items" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("items")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "items" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Package className="h-3.5 w-3.5 mr-1" />
            [F1] ค้นหาตามสินค้า
          </Button>

          <Button
            variant={activeTab === "warehouses" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("warehouses")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "warehouses" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Building2 className="h-3.5 w-3.5 mr-1" />
            [F2] สรุปตามคลังสินค้า
          </Button>

          <Button
            variant={activeTab === "chassis" ? "default" : "outline"}
            size="sm"
            onClick={() => handleTabChange("chassis")}
            className={cn(
              "h-7 px-3 text-xs font-medium",
              activeTab === "chassis" ? "bg-blue-700 text-white" : "text-slate-600 border-slate-200"
            )}
          >
            <Car className="h-3.5 w-3.5 mr-1" />
            [F3] ตรวจสอบเลขคัสซี
          </Button>
        </div>
      </div>

      {/* Main Table */}
      <div className="flex-1 p-3 overflow-auto">
        <div className="bg-white rounded border border-slate-200 shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-slate-100/90 text-slate-700 sticky top-0 z-10 text-[11px]">
              {activeTab === "items" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[220px] font-bold">ชื่อสินค้า (ไทย)</TableHead>
                  <TableHead className="min-w-[180px] font-bold">ชื่อภาษาอังกฤษ</TableHead>
                  <TableHead className="w-16 text-center font-bold">หน่วย</TableHead>
                  <TableHead className="w-28 text-right font-bold">ราคาทุน</TableHead>
                  <TableHead className="w-28 text-right font-bold text-emerald-700">ราคาขายปลีก</TableHead>
                  <TableHead className="w-24 text-right font-bold">จำนวนคงเหลือ</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่าคงเหลือ (บาท)</TableHead>
                </TableRow>
              )}
              {activeTab === "warehouses" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-32 font-bold">รหัสคลัง</TableHead>
                  <TableHead className="w-40 text-center font-bold">จำนวนชนิดสินค้า</TableHead>
                  <TableHead className="w-40 text-right font-bold">จำนวนคงเหลือรวม</TableHead>
                  <TableHead className="min-w-[200px] text-right font-bold">มูลค่าสต็อกรวม (บาท)</TableHead>
                </TableRow>
              )}
              {activeTab === "chassis" && (
                <TableRow className="h-8">
                  <TableHead className="w-12 text-center font-bold">ลำดับ</TableHead>
                  <TableHead className="w-44 font-bold">เลขคัสซี/ตัวถัง</TableHead>
                  <TableHead className="w-28 font-bold">รหัสสินค้า</TableHead>
                  <TableHead className="min-w-[200px] font-bold">รายละเอียดสินค้า</TableHead>
                  <TableHead className="w-16 text-center font-bold">สี</TableHead>
                  <TableHead className="w-20 text-center font-bold">คลัง</TableHead>
                  <TableHead className="w-20 text-right font-bold">จำนวน</TableHead>
                  <TableHead className="w-28 text-right font-bold">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="w-36 text-right font-bold">มูลค่ารวม (บาท)</TableHead>
                </TableRow>
              )}
            </TableHeader>
            <TableBody className="text-[12px] divide-y divide-slate-100">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-slate-400" />
                    กำลังดึงข้อมูลการสืบค้นสินค้าคงคลังจาก AS/400 (BIKIM1)...
                  </TableCell>
                </TableRow>
              ) : currentPageItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                    ไม่พบข้อมูลการสืบค้นตามเงื่อนไข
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

                      {activeTab === "items" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 font-medium text-slate-900 truncate max-w-[240px]">
                            {r.thai_name || r.display_name}
                          </TableCell>
                          <TableCell className="py-1 text-slate-600 truncate max-w-[180px]">
                            {r.eng_name || "-"}
                          </TableCell>
                          <TableCell className="text-center text-slate-600 py-1 text-[11px]">
                            {r.unit_thai || r.unit_eng || "-"}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.standard_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-semibold text-emerald-700 py-1">
                            {formatCurrency(r.retail_price)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-900 py-1">
                            {Number(r.on_hand_qty).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_cost)}
                          </TableCell>
                        </>
                      )}

                      {activeTab === "warehouses" && (
                        <>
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
                        </>
                      )}

                      {activeTab === "chassis" && (
                        <>
                          <TableCell className="font-mono text-[11px] font-bold text-blue-700 py-1">
                            {r.frame_no}
                          </TableCell>
                          <TableCell className="font-mono text-[11px] font-medium text-slate-800 py-1">
                            {r.item_code}
                          </TableCell>
                          <TableCell className="py-1 text-slate-900 truncate max-w-[200px]" title={r.item_name || r.item_code}>
                            {r.item_name || r.item_code}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] text-slate-600 py-1">
                            {r.color_code || "-"}
                          </TableCell>
                          <TableCell className="text-center font-mono text-[11px] font-bold text-emerald-700 py-1">
                            {r.warehouse}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-semibold text-slate-900 py-1">
                            {r.on_hand_qty.toLocaleString()}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] text-slate-700 py-1">
                            {formatCurrency(r.unit_cost)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-[11px] font-bold text-rose-700 py-1">
                            {formatCurrency(r.total_amount)}
                          </TableCell>
                        </>
                      )}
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
            จำนวนข้อมูล: <strong className="text-slate-900 font-mono">{filteredItems.length}</strong> รายการ
          </span>
          <span>
            รวมจำนวน: <strong className="text-blue-700 font-mono">{totalUnits.toLocaleString()}</strong> หน่วย
          </span>
          <span>
            มูลค่ารวม: <strong className="text-rose-700 font-mono">{formatCurrency(totalAmount)}</strong> บาท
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
