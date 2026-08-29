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
  ShoppingBag,
  PackageCheck,
  Plus,
  CheckCircle2,
  TrendingUp,
  Truck,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getPurchaseOrders,
  getPurchaseOrderDetails,
  createPurchaseOrder,
  receivePurchaseOrder,
  getPurchasingSummary,
  PurchaseOrderItem,
  PurchasingSummaryResponse,
} from "@/lib/api"

export default function PurchasingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบจัดซื้อและตรวจรับสินค้า...</div>}>
      <PurchasingContent />
    </Suspense>
  )
}

function PurchasingContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("orders")
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedPO, setSelectedPO] = useState<PurchaseOrderItem | null>(null)

  // Data states
  const [orders, setOrders] = useState<PurchaseOrderItem[]>([])
  const [orderTotal, setOrderTotal] = useState<number>(0)
  const [orderTotalSpend, setOrderTotalSpend] = useState<number>(0)
  const [summaryData, setSummaryData] = useState<PurchasingSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // Form states for new PO
  const [vendorCode, setVendorCode] = useState<string>("30014")
  const [itemCode, setItemCode] = useState<string>("OIL-SYN-5W30")
  const [orderDate, setOrderDate] = useState<string>("260115")
  const [orderQty, setOrderQty] = useState<string>("10")
  const [unitPrice, setUnitPrice] = useState<string>("450")

  // 1. Fetch Orders (PUR210)
  const fetchOrdersList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getPurchaseOrders(query, undefined, 100, 0)
      setOrders(res.items)
      setOrderTotal(res.total)
      setOrderTotalSpend(res.total_spend)
      if (res.items.length > 0 && !selectedPO) {
        setSelectedPO(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load purchase orders:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedPO])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "orders" || tab === "receive") {
        fetchOrdersList(query)
      } else if (tab === "summary") {
        const s = await getPurchasingSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchOrdersList])

  // Initial load
  useEffect(() => {
    fetchOrdersList()
  }, [fetchOrdersList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery)
  }, [activeTab, searchQuery, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("orders")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("receive")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("create")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchTabData(activeTab, searchQuery)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, searchQuery, fetchTabData, router])

  // Create PO
  const handleCreatePO = async () => {
    if (!vendorCode || !itemCode || !unitPrice) {
      alert("กรุณาระบุรหัสผู้จำหน่าย, รหัสสินค้า และราคาต่อหน่วย")
      return
    }
    setLoading(true)
    try {
      const res = await createPurchaseOrder({
        vendor_code: vendorCode,
        item_code: itemCode,
        order_date: Number(orderDate) || 260115,
        order_qty: Number(orderQty) || 1,
        unit_price: Number(unitPrice) || 0,
      })
      alert(`บันทึกใบสั่งซื้อ PO #${res.order_no} มูลค่า ${formatCurrency(res.total_amount)} สำเร็จ`)
      setActiveTab("orders")
      fetchOrdersList()
    } catch (err: any) {
      alert(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  // Receive Goods (APM130)
  const handleReceiveGoods = async (orderNo: number, qty: number) => {
    if (!confirm(`ต้องการยืนยันตรวจรับสินค้าเข้าคลังตามใบสั่งซื้อ PO #${orderNo} จำนวน ${qty} รายการหรือไม่?`)) return
    setLoading(true)
    try {
      await receivePurchaseOrder(orderNo, qty, "W01")
      alert(`ตรวจรับสินค้าเข้าคลังสำหรับ PO #${orderNo} สำเร็จ`)
      fetchOrdersList(searchQuery)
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
          <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-lg">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">PUR210 — ระบบสั่งซื้อสินค้าและตรวจรับเข้าคลัง (Purchasing System)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-emerald-500/5 text-emerald-600 border-emerald-500/20">
                Purchase Order & Goods Inward
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ออกใบสั่งซื้อ (P/O), รายงานสินค้าค้างรับ, บันทึกการตรวจรับเข้าคลัง (ISZLIB/PURSRC)
            </p>
          </div>
        </div>

        {selectedPO && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">เลขที่ PO: </span>
              <span className="font-mono font-bold text-foreground">#{selectedPO.order_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ผู้จำหน่าย: </span>
              <span className="font-semibold text-foreground">{selectedPO.vendor_name}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ยอดสั่งซื้อ: </span>
              <span className="font-mono font-bold text-emerald-600">{formatCurrency(selectedPO.total_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="orders" className="text-xs py-1.5 px-2">
              F1 รายการใบสั่งซื้อ (Purchase Orders)
            </TabsTrigger>
            <TabsTrigger value="receive" className="text-xs py-1.5 px-2">
              F2 ตรวจรับเข้าคลัง (Goods Inward)
            </TabsTrigger>
            <TabsTrigger value="create" className="text-xs py-1.5 px-2">
              F3 ออกใบสั่งซื้อใหม่ (Create PO)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปยอดจัดซื้อ (Spend Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Purchase Orders (PUR210 - BIKOM3) */}
        <TabsContent value="orders" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่ PO, รหัสผู้จำหน่าย หรือสินค้า..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchOrdersList(searchQuery)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                ใบสั่งซื้อทั้งหมด: <strong>{orderTotal}</strong> ฉบับ
              </span>
              <span className="font-mono text-emerald-600 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20 font-bold">
                ยอดสั่งซื้อรวม: {formatCurrency(orderTotalSpend)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขที่ P/O</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่สั่งซื้อ</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">ผู้จำหน่าย</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อสินค้า / อะไหล่</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">จำนวน</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคา/หน่วย</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-emerald-600">มูลค่ารวม</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายการสั่งซื้อ..." : "ไม่พบข้อมูลใบสั่งซื้อ"}
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((o) => {
                    const isSelected = selectedPO && selectedPO.order_no === o.order_no
                    return (
                      <TableRow
                        key={o.order_no}
                        onClick={() => setSelectedPO(o)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">#{o.order_no}</TableCell>
                        <TableCell className="font-mono">{o.order_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono font-semibold">{o.vendor_code}</TableCell>
                        <TableCell className="truncate max-w-xs">{o.item_name}</TableCell>
                        <TableCell className="font-mono text-center">{o.order_qty}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(o.unit_price)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(o.total_amount)}</TableCell>
                        <TableCell className="text-center">
                          {o.status === "C" ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Received
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              Open PO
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
        </TabsContent>

        {/* Tab 2: F2 - Receive (APM130) */}
        <TabsContent value="receive" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขที่ P/O</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">วันที่สั่ง</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">ผู้จำหน่าย</TableHead>
                  <TableHead className="text-xs font-semibold">สินค้า / รายการ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">สั่งซื้อ</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-emerald-600">มูลค่า</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.filter(o => o.status !== "C").map((o) => (
                  <TableRow key={o.order_no} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">#{o.order_no}</TableCell>
                    <TableCell className="font-mono">{o.order_date_formatted || "-"}</TableCell>
                    <TableCell className="font-mono">{o.vendor_name}</TableCell>
                    <TableCell className="truncate max-w-xs">{o.item_name}</TableCell>
                    <TableCell className="font-mono text-center font-bold">{o.order_qty}</TableCell>
                    <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(o.total_amount)}</TableCell>
                    <TableCell className="text-center">
                      <Button
                        size="sm"
                        className="h-6 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => handleReceiveGoods(o.order_no, o.order_qty)}
                      >
                        <PackageCheck className="mr-1 h-3 w-3" /> รับเข้าคลัง
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Create */}
        <TabsContent value="create" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Plus className="h-4 w-4 text-emerald-600" />
                  <span>ออกใบสั่งซื้อสินค้าใหม่ (APM110 - Create P/O)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  บันทึกข้อมูลใบสั่งซื้อสินค้าหรืออะไหล่ไปยังผู้จำหน่าย
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">รหัสผู้จำหน่าย (Vendor Code):</label>
                    <Input
                      placeholder="เช่น 30014"
                      value={vendorCode}
                      onChange={(e) => setVendorCode(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">วันที่สั่งซื้อ (YYMMDD):</label>
                    <Input
                      type="number"
                      placeholder="260115"
                      value={orderDate}
                      onChange={(e) => setOrderDate(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-muted-foreground font-semibold">รหัสสินค้า / อะไหล่ (Item Code):</label>
                  <Input
                    placeholder="เช่น OIL-SYN-5W30 หรือ ISUZU-DMAX-PARTS"
                    value={itemCode}
                    onChange={(e) => setItemCode(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">จำนวนที่สั่ง (Quantity):</label>
                    <Input
                      type="number"
                      placeholder="10"
                      value={orderQty}
                      onChange={(e) => setOrderQty(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-muted-foreground font-semibold">ราคาต่อหน่วย (Unit Price):</label>
                    <Input
                      type="number"
                      placeholder="450.00"
                      value={unitPrice}
                      onChange={(e) => setUnitPrice(e.target.value)}
                      className="h-8 text-xs font-mono font-bold text-emerald-600"
                    />
                  </div>
                </div>

                <Button
                  className="w-full h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white mt-2"
                  onClick={handleCreatePO}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> ยืนยันการออกใบสั่งซื้อ (Issue P/O)
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (PUR230) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-4xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนใบสั่งซื้อทั้งหมด</span>
                  <span className="text-base font-mono font-bold text-foreground">{summaryData.total_orders} ฉบับ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนผู้จำหน่าย</span>
                  <span className="text-base font-mono font-bold text-blue-600">{summaryData.total_vendors} ราย</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ยอดจัดซื้อสะสมรวม</span>
                  <span className="text-base font-mono font-bold text-emerald-600">{formatCurrency(summaryData.total_spend)}</span>
                </Card>
              </div>

              <div className="border border-border rounded-lg overflow-hidden">
                <div className="bg-muted/60 p-2.5 text-xs font-bold border-b border-border flex items-center justify-between">
                  <span>ผู้จำหน่ายที่มียอดสั่งซื้อสูงสุด (Top Vendors Spend)</span>
                  <Badge variant="outline" className="font-mono text-[10px]">PUR230</Badge>
                </div>
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสผู้จำหน่าย</TableHead>
                      <TableHead className="text-xs font-semibold">ชื่อผู้จำหน่าย</TableHead>
                      <TableHead className="w-[100px] text-xs font-semibold text-center font-mono">จำนวน PO</TableHead>
                      <TableHead className="w-[110px] text-xs font-semibold text-center font-mono">จำนวนชิ้น</TableHead>
                      <TableHead className="w-[140px] text-xs font-semibold text-right font-mono text-emerald-600">ยอดเงินรวม</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summaryData.top_vendors.map((v, idx) => (
                      <TableRow key={idx} className="text-xs hover:bg-muted/50">
                        <TableCell className="font-mono font-bold text-foreground">{v.vendor_code}</TableCell>
                        <TableCell className="font-medium">{v.vendor_name}</TableCell>
                        <TableCell className="font-mono text-center">{v.total_orders}</TableCell>
                        <TableCell className="font-mono text-center">{v.total_qty}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(v.total_spend)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุปจัดซื้อ..." : "ไม่พบข้อมูลสรุปจัดซื้อ"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "orders" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("orders")}
        >
          ใบสั่งซื้อ (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "receive" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("receive")}
        >
          ตรวจรับเข้าคลัง (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "create" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("create")}
        >
          ออกใบสั่งซื้อ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปยอด (F5)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab, searchQuery)}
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
