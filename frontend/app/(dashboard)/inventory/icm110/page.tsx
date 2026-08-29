"use client"

import { useEffect, useState, useCallback, useTransition, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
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
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  ArrowLeft,
  Package,
  Layers,
  ArrowRightLeft,
  CheckCircle2,
  Building2,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getInventoryItems,
  getPhysicalStock,
  getInventoryValuation,
  transferStockUnit,
  InventoryItemMaster,
  PhysicalStockItem,
  InventoryValuationSummary,
} from "@/lib/api"

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบสินค้าคงคลัง...</div>}>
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

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedStock, setSelectedStock] = useState<PhysicalStockItem | null>(null)

  // Data states
  const [items, setItems] = useState<InventoryItemMaster[]>([])
  const [itemTotal, setItemTotal] = useState<number>(0)
  const [stock, setStock] = useState<PhysicalStockItem[]>([])
  const [stockTotal, setStockTotal] = useState<number>(0)
  const [stockTotalQty, setStockTotalQty] = useState<number>(0)
  const [stockTotalVal, setStockTotalVal] = useState<number>(0)
  const [valuation, setValuation] = useState<InventoryValuationSummary | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Transfer form states
  const [transferTargetWhs, setTransferTargetWhs] = useState<string>("W02")

  // 1. Fetch Items (ICM110)
  const fetchItemsList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getInventoryItems(query, 100, 0)
      setItems(res.items)
      setItemTotal(res.total)
    } catch (err) {
      console.error("Failed to load inventory items:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "", whs = "") => {
    setLoading(true)
    try {
      if (tab === "items") {
        fetchItemsList(query)
      } else if (tab === "stock") {
        const data = await getPhysicalStock(query, whs || undefined)
        setStock(data.items)
        setStockTotal(data.total)
        setStockTotalQty(data.total_on_hand_qty)
        setStockTotalVal(data.total_stock_value)
        if (data.items.length > 0 && !selectedStock) {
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
      } else if (e.key === "F3") {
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
        router.back()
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

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded-lg">
            <Package className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">ICM110 — ระบบควบคุมสินค้าคงคลัง (Inventory Control)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-emerald-500/5 text-emerald-600 border-emerald-500/20">
                Inventory & Stock Management
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              แฟ้มข้อมูลสินค้า/อะไหล่, สต็อกคงเหลือตามคลัง/สาขา, โอนย้ายสินค้า และการประเมินมูลค่า (ISZLIB/INVSRC)
            </p>
          </div>
        </div>

        {selectedStock && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">รหัสสินค้า: </span>
              <span className="font-mono font-bold text-foreground">{selectedStock.item_code}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">Serial No: </span>
              <span className="font-mono text-emerald-600 font-semibold">{selectedStock.serial_no || "-"}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">คลัง: </span>
              <span className="font-mono font-bold text-foreground">{selectedStock.warehouse_code}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="items" className="text-xs py-1.5 px-2">
              F1 แฟ้มข้อมูลสินค้า (Items)
            </TabsTrigger>
            <TabsTrigger value="stock" className="text-xs py-1.5 px-2">
              F2 สต็อกคงคลัง & Serial (Stock)
            </TabsTrigger>
            <TabsTrigger value="transfer" className="text-xs py-1.5 px-2">
              F3 โอนย้ายคลัง/สาขา (Transfer)
            </TabsTrigger>
            <TabsTrigger value="valuation" className="text-xs py-1.5 px-2">
              F5 มูลค่าสินค้าคงคลัง (Valuation)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Item Catalog (ICM110 - BIKPM1) */}
        <TabsContent value="items" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสสินค้า หรือชื่อสินค้า/อะไหล่..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchItemsList(searchQuery)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchItemsList(searchQuery)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
            <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setSearchQuery(""); fetchItemsList("") }}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> รีเซ็ต
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">รหัสสินค้า (Item Code)</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อสินค้า (Thai / English Name)</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">หน่วยนับ</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ราคาทุนมาตรฐาน</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-emerald-600">ราคาขายปลีก</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดแฟ้มสินค้า..." : "ไม่พบข้อมูลสินค้า"}
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((it, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/50 cursor-pointer">
                      <TableCell className="font-mono font-bold text-foreground">{it.item_code}</TableCell>
                      <TableCell className="font-medium">
                        <span>{it.display_name}</span>
                        {it.eng_name && <span className="text-[11px] text-muted-foreground block">{it.eng_name}</span>}
                      </TableCell>
                      <TableCell className="font-mono text-center">{it.unit_thai || it.unit_eng || "-"}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(it.standard_cost)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(it.retail_price)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                          Active
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Physical Stock Units (ICM120 / ICQ110 - BIKIM1) */}
        <TabsContent value="stock" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหา Serial No หรือรหัสสินค้า..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchTabData("stock", searchQuery, warehouseFilter)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                จำนวนคงคลัง: <strong>{stockTotalQty}</strong> คัน/ชิ้น
              </span>
              <span className="font-mono text-emerald-600 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20 font-bold">
                มูลค่ารวม: {formatCurrency(stockTotalVal)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold font-mono">รหัสสินค้า</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สี</TableHead>
                  <TableHead className="text-xs font-semibold">เลขตัวถัง / Serial No.</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center">คลัง/สาขา</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center font-mono">จำนวน</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ราคาทุนต่อหน่วย</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-emerald-600">มูลค่ารวม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stock.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดสต็อก..." : "ไม่พบรายการสินค้าคงคลัง"}
                    </TableCell>
                  </TableRow>
                ) : (
                  stock.map((st, idx) => {
                    const isSelected = selectedStock && selectedStock.item_code === st.item_code && selectedStock.serial_no === st.serial_no
                    return (
                      <TableRow
                        key={idx}
                        onClick={() => setSelectedStock(st)}
                        onDoubleClick={() => {
                          setSelectedStock(st)
                          setActiveTab("transfer")
                        }}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{st.item_code}</TableCell>
                        <TableCell className="font-mono text-center">{st.color_code || "-"}</TableCell>
                        <TableCell className="font-mono font-semibold text-emerald-600">{st.serial_no || "-"}</TableCell>
                        <TableCell className="font-mono text-center">{st.warehouse_code}</TableCell>
                        <TableCell className="font-mono text-center font-bold">{st.on_hand_qty}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(st.unit_cost)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(st.total_cost)}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Stock Transfer (ICM210) */}
        <TabsContent value="transfer" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {selectedStock ? (
            <div className="max-w-xl mx-auto space-y-4">
              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4 text-emerald-600" />
                    <span>โอนย้ายสินค้าข้ามคลัง / สาขา (ICM210)</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    บันทึกการเคลื่อนย้ายสินค้าและตัดยอดคงคลังระหว่างสาขา
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 space-y-3 text-xs">
                  <div className="bg-muted/30 p-3 rounded-lg border border-border space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">รหัสสินค้า:</span>
                      <span className="font-mono font-bold">{selectedStock.item_code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Serial No / ตัวถัง:</span>
                      <span className="font-mono font-semibold text-emerald-600">{selectedStock.serial_no || "-"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">คลังต้นทางปัจจุบัน:</span>
                      <span className="font-mono font-bold text-amber-600">{selectedStock.warehouse_code}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">จำนวนคงเหลือ:</span>
                      <span className="font-mono">{selectedStock.on_hand_qty}</span>
                    </div>
                  </div>

                  <div className="space-y-1 mt-3">
                    <label className="text-muted-foreground font-semibold">เลือกคลังปลายทาง (To Warehouse):</label>
                    <select
                      value={transferTargetWhs}
                      onChange={(e) => setTransferTargetWhs(e.target.value)}
                      className="w-full h-9 px-2.5 bg-muted/50 border border-border rounded-md text-xs outline-none cursor-pointer font-mono font-bold"
                    >
                      <option value="W01">W01 — คลังสินค้าหลัก (Main Warehouse)</option>
                      <option value="W02">W02 — คลังสินค้าสาขา 2 (Branch 2 Warehouse)</option>
                      <option value="W03">W03 — คลังอะไหล่ศูนย์บริการ (Service Parts Warehouse)</option>
                      <option value="W04">W04 — คลังรถยนต์ป้ายแดง (New Car Showroom)</option>
                    </select>
                  </div>

                  <Button
                    className="w-full h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white mt-3"
                    onClick={handleTransfer}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> ยืนยันการโอนย้ายสินค้า (Confirm Transfer)
                  </Button>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              กรุณาเลือกรายการสินค้าจากหน้า F2 ก่อนทำการโอนย้าย
            </div>
          )}
        </TabsContent>

        {/* Tab 4: F5 - Valuation (ICQ110) */}
        <TabsContent value="valuation" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {valuation ? (
            <div className="max-w-4xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนชนิดสินค้า</span>
                  <span className="text-lg font-mono font-bold text-foreground">{valuation.distinct_items} รายการ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนหน่วยคงคลัง</span>
                  <span className="text-lg font-mono font-bold text-foreground">{valuation.total_units} คัน/ชิ้น</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนคลังสินค้า</span>
                  <span className="text-lg font-mono font-bold text-foreground">{valuation.by_warehouse.length} คลัง</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">มูลค่ารวมทั้งบริษัท</span>
                  <span className="text-lg font-mono font-bold text-emerald-600">{formatCurrency(valuation.total_value)}</span>
                </Card>
              </div>

              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-xs font-semibold">สรุปมูลค่าสินค้าคงคลังแยกตามคลังสินค้า (By Warehouse)</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-[140px] text-xs font-semibold font-mono">รหัสคลัง</TableHead>
                        <TableHead className="w-[140px] text-xs font-semibold text-center font-mono">จำนวนรายการ</TableHead>
                        <TableHead className="w-[140px] text-xs font-semibold text-center font-mono">จำนวนคงเหลือ</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono text-emerald-600">มูลค่าสินค้าคงคลัง</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {valuation.by_warehouse.map((w, idx) => (
                        <TableRow key={idx} className="text-xs hover:bg-muted/40">
                          <TableCell className="font-mono font-bold text-foreground">{w.warehouse_code}</TableCell>
                          <TableCell className="font-mono text-center">{w.total_units}</TableCell>
                          <TableCell className="font-mono text-center font-bold">{w.total_qty}</TableCell>
                          <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(w.total_value)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังประเมินมูลค่าสินค้าคงคลัง..." : "ไม่พบข้อมูลสรุป"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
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
          มูลค่าสินค้า (F5)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab, searchQuery, warehouseFilter)}
        >
          <RefreshCw className="mr-1 h-3 w-3" /> รีเฟรช (F10)
        </Button>
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs px-2.5"
          onClick={() => router.back()}
        >
          <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F12)
        </Button>
      </div>
    </div>
  )
}
