"use client"

import { useEffect, useState, useMemo, useCallback, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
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
  Tabs,
  TabsContent,
} from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ArrowRightLeft,
  CheckCircle2,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import {
  getInventoryItems,
  getPhysicalStock,
  getInventoryValuation,
  transferStockUnit,
  InventoryItemMaster,
  PhysicalStockItem,
  InventoryValuationSummary,
} from "@/lib/api"

const PAGE_SIZE = 12

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-muted-foreground">กำลังโหลดระบบสินค้าคงคลัง...</div>}>
      <InventoryContent />
    </Suspense>
  )
}

function InventoryContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("items")
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [warehouseFilter, setWarehouseFilter] = useState<string>("")
  const [page, setPage] = useState<number>(1)
  const [selectedStock, setSelectedStock] = useState<PhysicalStockItem | null>(null)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])

  // Data states
  const [items, setItems] = useState<InventoryItemMaster[]>([])
  const [stock, setStock] = useState<PhysicalStockItem[]>([])
  const [stockTotalQty, setStockTotalQty] = useState<number>(0)
  const [stockTotalVal, setStockTotalVal] = useState<number>(0)
  const [valuation, setValuation] = useState<InventoryValuationSummary | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Transfer form states
  const [transferTargetWhs, setTransferTargetWhs] = useState<string>("W02")

  // Reset page when tab or search changes
  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [activeTab, searchQuery, warehouseFilter])

  // Fetch items
  const fetchItemsList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getInventoryItems(query, 500, 0)
      setItems(res.items || [])
    } catch (err) {
      console.error("Failed to load inventory items:", err)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  // Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "", whs = "") => {
    setLoading(true)
    try {
      if (tab === "items") {
        await fetchItemsList(query)
      } else if (tab === "stock") {
        const data = await getPhysicalStock(query, whs || undefined)
        setStock(data.items || [])
        setStockTotalQty(data.total_on_hand_qty || 0)
        setStockTotalVal(data.total_stock_value || 0)
        if (data.items?.length > 0 && !selectedStock) {
          setSelectedStock(data.items[0])
        }
      } else if (tab === "valuation") {
        const val = await getInventoryValuation()
        setValuation(val)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchItemsList, selectedStock])

  // Initial load
  useEffect(() => {
    fetchItemsList()
  }, [fetchItemsList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery, warehouseFilter)
  }, [activeTab, searchQuery, warehouseFilter, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("items")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("stock")
      } else if (e.key === "F3" && !e.altKey) {
        e.preventDefault()
        setActiveTab("transfer")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("valuation")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchTabData(activeTab, searchQuery, warehouseFilter)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.push("/inventory")
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, searchQuery, warehouseFilter, fetchTabData, router])

  // Handle Transfer
  const handleTransfer = async () => {
    if (!selectedStock) {
      alert("กรุณาเลือกรายการสินค้าจากหน้า F2 ก่อนทำการโอนย้าย")
      return
    }
    setLoading(true)
    try {
      await transferStockUnit(
        selectedStock.item_code,
        selectedStock.serial_no,
        selectedStock.warehouse_code,
        transferTargetWhs
      )
      alert(`โอนย้ายสินค้า ${selectedStock.item_code} (Serial: ${selectedStock.serial_no}) ไปยังคลัง ${transferTargetWhs} สำเร็จ`)
      setActiveTab("stock")
      fetchTabData("stock", searchQuery, warehouseFilter)
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Filtered & Sorted items
  const filteredItems = useMemo(() => {
    return [...items].sort((a, b) => as400SortCompare(a.item_code, b.item_code))
  }, [items])

  const filteredStock = useMemo(() => {
    return [...stock].sort((a, b) => as400SortCompare(a.item_code, b.item_code))
  }, [stock])

  // Pagination calculations
  const currentTotal = activeTab === "items" ? filteredItems.length : filteredStock.length
  const totalPages = Math.max(1, Math.ceil(currentTotal / PAGE_SIZE))

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredItems.slice(start, start + PAGE_SIZE)
  }, [filteredItems, page])

  const paginatedStock = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredStock.slice(start, start + PAGE_SIZE)
  }, [filteredStock, page])

  // Export to Excel
  const handleExportExcel = () => {
    if (activeTab === "items") {
      exportReportToExcel({
        reportCode: "ICM110C",
        reportTitle: "แฟ้มข้อมูลสินค้าและราคามาตรฐาน (Item Master)",
        params: {
          "บริษัท": "99",
          "สถานะ": "Active",
        },
        headers: [
          "ลำดับ",
          "รหัสสินค้า",
          "ชื่อสินค้า",
          "หน่วยนับ",
          "ราคาทุนมาตรฐาน",
          "ราคาขายปลีก",
          "สถานะ",
        ],
        rows: filteredItems.map((it, idx) => [
          idx + 1,
          it.item_code,
          it.display_name,
          it.unit_thai || it.unit_eng || "-",
          it.standard_cost,
          it.retail_price,
          "Active",
        ]),
        summary: {
          "จำนวนรายการ": `${filteredItems.length} รายการ`,
        },
      })
    } else if (activeTab === "stock") {
      exportReportToExcel({
        reportCode: "ICM110C_STOCK",
        reportTitle: "สต็อกสินค้าคงเหลือรายหน่วย (Physical Stock)",
        params: {
          "บริษัท": "99",
          "คลัง": warehouseFilter || "ทุกคลัง",
        },
        headers: [
          "ลำดับ",
          "รหัสสินค้า",
          "สี",
          "เลขตัวถัง/Serial",
          "คลังสินค้า",
          "คงเหลือ",
          "ราคาทุน/หน่วย",
          "มูลค่ารวม",
        ],
        rows: filteredStock.map((st, idx) => [
          idx + 1,
          st.item_code,
          st.color_code || "-",
          st.serial_no || "-",
          st.warehouse_code,
          st.on_hand_qty,
          st.unit_cost,
          st.total_cost,
        ]),
        summary: {
          "จำนวนรายการ": `${filteredStock.length} รายการ`,
          "จำนวนคงคลังรวม": `${stockTotalQty} หน่วย`,
          "มูลค่าคงคลังรวม": stockTotalVal,
        },
      })
    }
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Top Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">ICM110C</Badge>
          <span className="font-semibold text-sm">ขั้นตอนการรับ/เบิก/โอน สินค้าเข้าคลัง (Inventory Control)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400: BIKPM1 / BIKIM1 / BIKIT2]
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={activeTab === "items" ? "default" : "outline"}
            className="h-7 text-xs px-2.5"
            onClick={() => setActiveTab("items")}
          >
            แฟ้มสินค้า (F1)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "stock" ? "default" : "outline"}
            className="h-7 text-xs px-2.5"
            onClick={() => setActiveTab("stock")}
          >
            สต็อกคงคลัง (F2)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "transfer" ? "default" : "outline"}
            className="h-7 text-xs px-2.5"
            onClick={() => setActiveTab("transfer")}
          >
            โอนย้าย (F3)
          </Button>
          <Button
            size="sm"
            variant={activeTab === "valuation" ? "default" : "outline"}
            className="h-7 text-xs px-2.5"
            onClick={() => setActiveTab("valuation")}
          >
            มูลค่าคลัง (F5)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2 text-slate-600"
            onClick={() => fetchTabData(activeTab, searchQuery, warehouseFilter)}
            title="รีเฟรช (F10)"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหารหัสสินค้า, ชื่อ หรือเลขตัวถัง..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchTabData(activeTab, searchQuery, warehouseFilter)
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>
        {activeTab === "stock" && (
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-mono"
          >
            <option value="">ทุกคลังสินค้า (All)</option>
            <option value="EXP">EXP — สินค้านำเข้า/เตรียมส่ง</option>
            <option value="W00">W00 — โกดังกลาง</option>
            <option value="W01">W01 — คลังสินค้าหลัก</option>
            <option value="W02">W02 — คลังสินค้าสาขา 2</option>
            <option value="GD1">GD1 — โกดัง 1</option>
            <option value="SVC">SVC — ศูนย์บริการ</option>
          </select>
        )}
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab, searchQuery, warehouseFilter)}
        >
          ค้นหา (Enter)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs px-2 text-muted-foreground"
          onClick={() => {
            setSearchQuery("")
            setWarehouseFilter("")
            fetchTabData(activeTab, "", "")
          }}
        >
          ล้างตัวกรอง
        </Button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-2">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
          {/* TAB 1: ITEMS */}
          <TabsContent value="items" className="m-0 h-full flex flex-col">
            <div className="border border-border rounded overflow-hidden bg-card">
              <Table>
                <TableHeader className="bg-muted/70">
                  <TableRow className="h-7 border-b border-border/80">
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">#</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36 font-mono">รหัสสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700">ชื่อสินค้า (ไทย / อังกฤษ)</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">หน่วยนับ</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-32 text-right font-mono">ราคาทุนมาตรฐาน</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-32 text-right font-mono text-emerald-700">ราคาขายปลีก</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center">สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center text-xs text-muted-foreground">
                        กำลังโหลดข้อมูลสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : paginatedItems.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-48 text-center text-xs text-muted-foreground">
                        ไม่พบข้อมูลสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedItems.map((it, idx) => {
                      const absoluteIdx = (page - 1) * PAGE_SIZE + idx
                      const isSelected = selectedRowIndex === absoluteIdx
                      return (
                        <TableRow
                          key={idx}
                          onClick={() => setSelectedRowIndex(absoluteIdx)}
                          className={cn(
                            "h-8 py-1 px-2.5 text-xs cursor-pointer border-b border-border/40 hover:bg-muted/40",
                            isSelected && "bg-blue-50/80 dark:bg-blue-950/30 font-medium"
                          )}
                        >
                          <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                            {absoluteIdx + 1}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                            {it.item_code}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5">
                            <span className="font-medium text-foreground">{it.display_name}</span>
                            {it.eng_name && (
                              <span className="text-[11px] text-muted-foreground ml-2 font-mono">{it.eng_name}</span>
                            )}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center font-mono">
                            {it.unit_thai || it.unit_eng || "-"}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-right font-mono">
                            {formatCurrency(it.standard_cost)}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(it.retail_price)}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center">
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] py-0 px-1.5">
                              Active
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* TAB 2: STOCK */}
          <TabsContent value="stock" className="m-0 h-full flex flex-col">
            <div className="border border-border rounded overflow-hidden bg-card">
              <Table>
                <TableHeader className="bg-muted/70">
                  <TableRow className="h-7 border-b border-border/80">
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">#</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36 font-mono">รหัสสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center font-mono">สี</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 font-mono">เลขตัวถัง / Serial No.</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">คลังสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">จำนวน</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-32 text-right font-mono">ราคาทุน/หน่วย</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36 text-right font-mono text-emerald-700">มูลค่ารวม</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center text-xs text-muted-foreground">
                        กำลังโหลดสต็อกสินค้า...
                      </TableCell>
                    </TableRow>
                  ) : paginatedStock.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-48 text-center text-xs text-muted-foreground">
                        ไม่พบข้อมูลสต็อกสินค้า
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedStock.map((st, idx) => {
                      const absoluteIdx = (page - 1) * PAGE_SIZE + idx
                      const isSelected = selectedStock && selectedStock.item_code === st.item_code && selectedStock.serial_no === st.serial_no
                      return (
                        <TableRow
                          key={idx}
                          onClick={() => {
                            setSelectedStock(st)
                            setSelectedRowIndex(absoluteIdx)
                          }}
                          onDoubleClick={() => {
                            setSelectedStock(st)
                            setActiveTab("transfer")
                          }}
                          className={cn(
                            "h-8 py-1 px-2.5 text-xs cursor-pointer border-b border-border/40 hover:bg-muted/40",
                            isSelected ? "bg-emerald-50/80 dark:bg-emerald-950/30 font-medium" : ""
                          )}
                        >
                          <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                            {absoluteIdx + 1}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                            {st.item_code}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center font-mono">
                            {st.color_code || "-"}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                            {st.serial_no || "-"}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center font-mono font-bold">
                            <Badge variant="outline" className="text-[10px] py-0 px-1 font-mono">
                              {st.warehouse_code}
                            </Badge>
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-center font-mono font-bold">
                            {st.on_hand_qty}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-right font-mono">
                            {formatCurrency(st.unit_cost)}
                          </TableCell>
                          <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(st.total_cost)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* TAB 3: TRANSFER */}
          <TabsContent value="transfer" className="m-0 h-full flex flex-col">
            <div className="border border-border rounded p-4 bg-card max-w-xl mx-auto w-full my-4 shadow-sm text-xs">
              <div className="flex items-center gap-2 pb-2.5 border-b border-border/60 mb-3">
                <ArrowRightLeft className="h-4 w-4 text-emerald-600" />
                <span className="font-semibold text-sm">โอนย้ายสินค้าข้ามคลัง / สาขา (ICM210 / BIKIT2)</span>
              </div>
              {selectedStock ? (
                <div className="space-y-3">
                  <div className="bg-muted/30 p-2.5 rounded border border-border/60 space-y-1 font-mono">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">รหัสสินค้า:</span>
                      <span className="font-bold text-blue-700">{selectedStock.item_code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">เลขตัวถัง / Serial:</span>
                      <span className="font-bold text-slate-800">{selectedStock.serial_no || "-"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">คลังต้นทาง:</span>
                      <span className="font-bold text-amber-600">{selectedStock.warehouse_code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">จำนวนคงเหลือ:</span>
                      <span className="font-bold">{selectedStock.on_hand_qty}</span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="font-medium text-slate-700">เลือกคลังปลายทาง:</label>
                    <select
                      value={transferTargetWhs}
                      onChange={(e) => setTransferTargetWhs(e.target.value)}
                      className="w-full h-8 px-2 border border-border rounded text-xs bg-background outline-none font-mono font-bold"
                    >
                      <option value="EXP">EXP — สินค้านำเข้า/เตรียมส่ง</option>
                      <option value="W00">W00 — โกดังกลาง</option>
                      <option value="W01">W01 — คลังสินค้าหลัก</option>
                      <option value="W02">W02 — คลังสินค้าสาขา 2</option>
                      <option value="GD1">GD1 — โกดัง 1</option>
                      <option value="SVC">SVC — ศูนย์บริการ</option>
                    </select>
                  </div>

                  <Button
                    className="w-full h-8 text-xs bg-emerald-700 hover:bg-emerald-800 text-white mt-2"
                    onClick={handleTransfer}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    ยืนยันการโอนย้ายสินค้า (Confirm Transfer)
                  </Button>
                </div>
              ) : (
                <div className="py-8 text-center text-muted-foreground">
                  กรุณาเลือกรายการสินค้าจากแท็บสต็อกคงคลัง (F2) ก่อนทำการโอนย้าย
                </div>
              )}
            </div>
          </TabsContent>

          {/* TAB 4: VALUATION */}
          <TabsContent value="valuation" className="m-0 h-full flex flex-col">
            <div className="border border-border rounded overflow-hidden bg-card">
              <div className="px-3 py-1.5 bg-muted/30 border-b border-border/60 flex items-center justify-between text-xs">
                <span className="font-semibold">สรุปมูลค่าสินค้าคงคลังแยกตามคลังสินค้า (BIKIM1 Valuation Summary)</span>
                {valuation && (
                  <div className="flex items-center gap-3 font-mono">
                    <span>ชนิดสินค้า: <strong>{valuation.distinct_items}</strong> รายการ</span>
                    <span>จำนวนหน่วย: <strong>{valuation.total_units}</strong> ชิ้น</span>
                    <span className="text-emerald-700 font-bold">มูลค่ารวม: {formatCurrency(valuation.total_value)}</span>
                  </div>
                )}
              </div>
              <Table>
                <TableHeader className="bg-muted/70">
                  <TableRow className="h-7 border-b border-border/80">
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">#</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 font-mono">รหัสคลังสินค้า</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 text-center font-mono w-40">จำนวนรายการ</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 text-center font-mono w-40">จำนวนคงเหลือ</TableHead>
                    <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 text-right font-mono text-emerald-700 w-52">มูลค่าสินค้าคงคลัง (บาท)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {!valuation ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-xs text-muted-foreground">
                        กำลังโหลดข้อมูลมูลค่าสินค้าคงคลัง...
                      </TableCell>
                    </TableRow>
                  ) : valuation.by_warehouse.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-48 text-center text-xs text-muted-foreground">
                        ไม่พบข้อมูลสรุปตามคลัง
                      </TableCell>
                    </TableRow>
                  ) : (
                    valuation.by_warehouse.map((w, idx) => (
                      <TableRow key={idx} className="h-8 py-1 px-2.5 text-xs border-b border-border/40 hover:bg-muted/40">
                        <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                          {idx + 1}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {w.warehouse_code}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-center font-mono">
                          {w.total_units}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-center font-mono font-bold">
                          {w.total_qty}
                        </TableCell>
                        <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(w.total_value)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* APM120 Single-line Sticky Footer */}
      <div className="sticky bottom-0 z-20 bg-background/95 backdrop-blur border-t border-border/80 px-3 py-1.5 flex items-center justify-between shadow-sm shrink-0">
        {/* Left: Summary */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{currentTotal}</strong> รายการ
          </span>
          {activeTab === "stock" && (
            <>
              <span className="text-slate-600">
                จำนวนคงคลัง: <strong className="text-blue-700 dark:text-blue-400">{stockTotalQty}</strong> ชิ้น
              </span>
              <span className="text-slate-600">
                มูลค่ารวม: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(stockTotalVal)}</strong>
              </span>
            </>
          )}
        </div>

        {/* Middle: Pagination */}
        {(activeTab === "items" || activeTab === "stock") && (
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
        )}

        {/* Right: Actions */}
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
