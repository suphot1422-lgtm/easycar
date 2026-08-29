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
  Car,
  CheckCircle2,
  XCircle,
  Calculator,
  Receipt,
  Warehouse,
  FileText,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getCarOrders,
  getCarOrderDetails,
  approveCarOrder,
  getCarDeposits,
  getVehicleInventory,
  calculateFinance,
  CarOrderItem,
  CarDepositItem,
  VehicleInventoryItem,
  FinanceCalcResponse,
} from "@/lib/api"

export default function CarSalesCrm110Page() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานขายรถยนต์...</div>}>
      <CarSalesContent />
    </Suspense>
  )
}

function CarSalesContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("orders")
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<CarOrderItem | null>(null)
  const [orderDetails, setOrderDetails] = useState<any | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])

  // Data states
  const [orders, setOrders] = useState<CarOrderItem[]>([])
  const [orderTotal, setOrderTotal] = useState<number>(0)
  const [deposits, setDeposits] = useState<CarDepositItem[]>([])
  const [depositTotalAmt, setDepositTotalAmt] = useState<number>(0)
  const [inventory, setInventory] = useState<VehicleInventoryItem[]>([])
  const [inventoryTotal, setInventoryTotal] = useState<number>(0)

  // Finance Calculator state
  const [calcPrice, setCalcPrice] = useState<number>(850000)
  const [calcDown, setCalcDown] = useState<number>(170000)
  const [calcRate, setCalcRate] = useState<number>(2.59)
  const [calcMonths, setCalcMonths] = useState<number>(60)
  const [calcResult, setCalcResult] = useState<FinanceCalcResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Orders (CRM110)
  const fetchOrdersList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getCarOrders(query, undefined, 100, 0)
      setOrders(res.items)
      setOrderTotal(res.total)
      if (res.items.length > 0 && !selectedOrderNo) {
        setSelectedOrderNo(res.items[0].order_no)
        setSelectedOrder(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load car orders:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedOrderNo])

  // 2. Fetch specific tab data
  const fetchTabData = useCallback(async (tab: string, ordNo: number | null) => {
    setLoading(true)
    try {
      if (tab === "details" && ordNo) {
        const data = await getCarOrderDetails(ordNo)
        setOrderDetails(data)
      } else if (tab === "deposits") {
        const data = await getCarDeposits()
        setDeposits(data.items)
        setDepositTotalAmt(data.total_amount)
      } else if (tab === "inventory") {
        const data = await getVehicleInventory()
        setInventory(data.items)
        setInventoryTotal(data.total)
      } else if (tab === "calc") {
        const res = await calculateFinance(calcPrice, calcDown, calcRate, calcMonths)
        setCalcResult(res)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [calcPrice, calcDown, calcRate, calcMonths])

  // Initial load
  useEffect(() => {
    fetchOrdersList()
  }, [fetchOrdersList])

  // Tab switch effect
  useEffect(() => {
    fetchTabData(activeTab, selectedOrderNo)
  }, [activeTab, selectedOrderNo, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("orders")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("deposits")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("details")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("inventory")
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("calc")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrdersList(searchQuery)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [searchQuery, fetchOrdersList, router])

  // Handle Approve
  const handleApprove = async (isOverride: boolean = false) => {
    if (!selectedOrderNo) return
    setLoading(true)
    try {
      await approveCarOrder(selectedOrderNo, "SYSTEM", isOverride)
      alert(`อนุมัติใบขอซื้อรถยนต์เลขที่ ${selectedOrderNo} เรียบร้อยแล้ว`)
      fetchOrdersList(searchQuery)
      if (selectedOrderNo) fetchTabData("details", selectedOrderNo)
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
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
            <Car className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">CRM110 — ระบบงานขายรถยนต์ (Car Sales Management)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-emerald-500/5 text-emerald-600 border-emerald-500/20">
                Car Sales Orders & Quotations
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ใบขอซื้อรถยนต์, เงินมัดจำ, อนุมัติการปล่อยรถ, คำนวณค่างวด และตรวจสอบสต็อกรถยนต์ (ISZLIB/CARSRC)
            </p>
          </div>
        </div>

        {/* Selected Order Quick Info */}
        {selectedOrder && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">เลขที่ใบสั่งขาย: </span>
              <span className="font-mono font-bold text-foreground">{selectedOrder.order_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ลูกค้า: </span>
              <span className="font-semibold text-foreground">{selectedOrder.customer_name || selectedOrder.customer_code}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ราคารถ: </span>
              <span className="font-mono font-bold text-emerald-600">{formatCurrency(selectedOrder.unit_price)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-5 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="orders" className="text-xs py-1.5 px-2">
              ใบขอซื้อรถยนต์ (F1)
            </TabsTrigger>
            <TabsTrigger value="deposits" className="text-xs py-1.5 px-2">
              เงินมัดจำค่ารถ (F2)
            </TabsTrigger>
            <TabsTrigger value="details" className="text-xs py-1.5 px-2">
              รายละเอียด & อนุมัติ (F3)
            </TabsTrigger>
            <TabsTrigger value="inventory" className="text-xs py-1.5 px-2">
              สต็อกรถคงเหลือ (F5)
            </TabsTrigger>
            <TabsTrigger value="calc" className="text-xs py-1.5 px-2">
              คำนวณไฟแนนซ์ (F8)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Car Orders (CRM110) */}
        <TabsContent value="orders" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหาเลขที่ขอซื้อ, ลูกค้า, รุ่นรถ, หรือเลขตัวถัง Chassis..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchOrdersList(searchQuery)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchOrdersList(searchQuery)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
            <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setSearchQuery(""); fetchOrdersList("") }}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> รีเซ็ต
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่ขอซื้อ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่ขอซื้อ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold">รุ่นรถยนต์</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center">สี</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold">เลขตัวถัง (Chassis)</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคารถยนต์</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-right font-mono">เงินดาวน์</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold text-right font-mono">ค่างวด/ด.</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">อนุมัติ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดใบขอซื้อรถยนต์..." : "ไม่พบข้อมูลใบขอซื้อรถยนต์"}
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((o) => {
                    const isSelected = o.order_no === selectedOrderNo
                    return (
                      <TableRow
                        key={o.order_no}
                        onClick={() => {
                          setSelectedOrderNo(o.order_no)
                          setSelectedOrder(o)
                        }}
                        onDoubleClick={() => {
                          setSelectedOrderNo(o.order_no)
                          setSelectedOrder(o)
                          setActiveTab("details")
                        }}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{o.order_no}</TableCell>
                        <TableCell className="font-mono">{o.order_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono">{o.customer_code}</TableCell>
                        <TableCell className="font-medium truncate max-w-xs">{o.customer_name || "-"}</TableCell>
                        <TableCell className="font-mono font-semibold">{o.model_code}</TableCell>
                        <TableCell className="font-mono text-center">{o.color_code || "-"}</TableCell>
                        <TableCell className="font-mono text-[11px]">{o.chassis_no || "-"}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-foreground">{formatCurrency(o.unit_price)}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(o.down_payment)}</TableCell>
                        <TableCell className="font-mono text-right text-blue-600 font-medium">{formatCurrency(o.monthly_payment)}</TableCell>
                        <TableCell className="text-center">
                          {o.is_approved ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Approved
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              Pending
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
          <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
            <span>แสดง {orders.length} รายการ จากทั้งหมด {orderTotal} รายการ</span>
            <span className="text-[11px] italic text-emerald-600">💡 ดับเบิ้ลคลิกเพื่อเปิดดูรายละเอียด & ปล่อยอนุมัติการขาย (F3)</span>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - Car Deposits (CRM120 - BIKRT4) */}
        <TabsContent value="deposits" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">รายการเงินมัดจำค่ารถยนต์และการรับเงินล่วงหน้า (CRM120)</span>
            <span className="font-mono font-bold text-emerald-600 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
              ยอดเงินมัดจำรวม: {formatCurrency(depositTotalAmt)}
            </span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[110px] text-xs font-semibold">เลขที่ใบรับมัดจำ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่รับมัดจำ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">ประเภทชำระ</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center">ธนาคาร</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่เช็ค</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-emerald-600">จำนวนเงินมัดจำ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deposits.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลเงินมัดจำ..." : "ไม่พบรายการเงินมัดจำ"}
                    </TableCell>
                  </TableRow>
                ) : (
                  deposits.map((d, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{d.deposit_doc_no}</TableCell>
                      <TableCell className="font-mono">{d.deposit_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{d.customer_code}</TableCell>
                      <TableCell className="font-medium truncate max-w-xs">{d.customer_name || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{d.payment_type || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{d.bank_code || "-"}</TableCell>
                      <TableCell className="font-mono">{d.cheque_no || "-"}</TableCell>
                      <TableCell className="font-mono">{d.due_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(d.deposit_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Details & Approval (CRM130 & CRM280) */}
        <TabsContent value="details" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {orderDetails ? (
            <div className="max-w-4xl space-y-4">
              {/* Header Action Bar */}
              <div className="flex items-center justify-between bg-muted/40 p-3 rounded-lg border border-border">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">ใบขอซื้อรถยนต์เลขที่: #{orderDetails.ORDOM5}</span>
                  {orderDetails.APPOM5 === "Y" ? (
                    <Badge className="bg-emerald-600 text-white text-xs">อนุมัติการขายแล้ว (Approved)</Badge>
                  ) : (
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-xs">
                      รอการอนุมัติปล่อยรถ (Pending Approval)
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={() => handleApprove(false)}
                    disabled={orderDetails.APPOM5 === "Y"}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> อนุมัติขายปกติ (CRM130)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs text-amber-600 border-amber-600/30 hover:bg-amber-500/10"
                    onClick={() => handleApprove(true)}
                    disabled={orderDetails.APPOM5 === "Y"}
                  >
                    อนุมัติกรณีพิเศษ (CRM280 Override)
                  </Button>
                </div>
              </div>

              {/* Order & Vehicle Specs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="border border-border">
                  <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                    <CardTitle className="text-xs font-semibold">ข้อมูลลูกค้าและสัญญา (Customer & Contract)</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">รหัสลูกค้า:</span>
                      <span className="font-mono font-bold">{orderDetails.CNOOM5}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ชื่อลูกค้า:</span>
                      <span className="font-semibold">{orderDetails.customer_name || "-"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">วันที่ขอซื้อ:</span>
                      <span className="font-mono">{orderDetails.order_date_formatted || "-"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">รหัสพนักงานขาย:</span>
                      <span className="font-mono">{orderDetails.SMNOM5 || "-"}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border border-border">
                  <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                    <CardTitle className="text-xs font-semibold">ข้อมูลตัวรถและราคา (Vehicle Specs & Price)</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">รุ่นรถยนต์ (Model):</span>
                      <span className="font-mono font-bold">{orderDetails.PRDOM5}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">รหัสสี (Color):</span>
                      <span className="font-mono">{orderDetails.COLOM5 || "-"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">เลขตัวถัง (Chassis No):</span>
                      <span className="font-mono font-bold text-emerald-600">{orderDetails.SEROM5 || "-"}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ราคารถยนต์สุทธิ:</span>
                      <span className="font-mono font-bold text-sm text-foreground">{formatCurrency(orderDetails.unit_price)}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Finance Breakdown */}
              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-xs font-semibold">เงื่อนไขการผ่อนชำระและไฟแนนซ์ (Finance & Installments)</CardTitle>
                </CardHeader>
                <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div className="bg-muted/40 p-3 rounded border border-border">
                    <span className="text-muted-foreground block mb-1">เงินดาวน์ (Down Payment):</span>
                    <span className="font-mono font-bold text-sm text-foreground">{formatCurrency(orderDetails.down_payment)}</span>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border border-border">
                    <span className="text-muted-foreground block mb-1">บริษัทไฟแนนซ์:</span>
                    <span className="font-mono font-bold text-sm text-foreground">{orderDetails.FCDOM5 || "-"}</span>
                  </div>
                  <div className="bg-muted/40 p-3 rounded border border-border">
                    <span className="text-muted-foreground block mb-1">จำนวนงวด (Terms):</span>
                    <span className="font-mono font-bold text-sm text-foreground">{orderDetails.NLEOM5 || 0} เดือน</span>
                  </div>
                  <div className="bg-emerald-500/10 p-3 rounded border border-emerald-500/20">
                    <span className="text-emerald-700 dark:text-emerald-300 block mb-1 font-medium">ค่างวดต่อเดือน:</span>
                    <span className="font-mono font-bold text-sm text-emerald-600">{formatCurrency(orderDetails.monthly_payment)}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดรายละเอียด..." : "กรุณาเลือกใบขอซื้อรถยนต์จากหน้า F1"}
            </div>
          )}
        </TabsContent>

        {/* Tab 4: F5 - Vehicle Inventory (BIKIM1) */}
        <TabsContent value="inventory" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">สต็อกรถยนต์คงเหลือและคลังสินค้า (Vehicle Inventory)</span>
            <span className="text-muted-foreground">ทั้งหมด {inventoryTotal} คันในระบบ</span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold">รุ่นรถยนต์ (Model)</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">รหัสสี</TableHead>
                  <TableHead className="text-xs font-semibold">เลขตัวถัง (Chassis / Serial No)</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">คลัง / สาขา</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">จำนวนคงเหลือ</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ราคาทุน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inventory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดสต็อกรถยนต์..." : "ไม่พบรายการรถยนต์คงเหลือ"}
                    </TableCell>
                  </TableRow>
                ) : (
                  inventory.map((item, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{item.model_code}</TableCell>
                      <TableCell className="font-mono text-center">{item.color_code || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold text-emerald-600">{item.chassis_no}</TableCell>
                      <TableCell className="font-mono">{item.warehouse_code || item.company_code}</TableCell>
                      <TableCell className="font-mono text-center font-bold text-foreground">{item.on_hand_qty}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(item.unit_cost)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 5: F8 - Finance Calculator (CRM220) */}
        <TabsContent value="calc" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-2xl mx-auto space-y-4">
            <Card className="border border-border shadow-sm">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Calculator className="h-4 w-4 text-emerald-600" />
                  <span>CRM220 — เครื่องคำนวณค่างวดและไฟแนนซ์ (Finance Installment Calculator)</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <span className="text-muted-foreground block mb-1">ราคารถยนต์ (Car Price):</span>
                    <Input
                      type="number"
                      value={calcPrice}
                      onChange={(e) => setCalcPrice(Number(e.target.value))}
                      className="font-mono h-9 text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">เงินดาวน์ (Down Payment):</span>
                    <Input
                      type="number"
                      value={calcDown}
                      onChange={(e) => setCalcDown(Number(e.target.value))}
                      className="font-mono h-9 text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">อัตราดอกเบี้ยต่อปี (Interest Rate %):</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={calcRate}
                      onChange={(e) => setCalcRate(Number(e.target.value))}
                      className="font-mono h-9 text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">จำนวนงวด (Months):</span>
                    <select
                      value={calcMonths}
                      onChange={(e) => setCalcMonths(Number(e.target.value))}
                      className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-xs font-mono"
                    >
                      <option value={36}>36 เดือน (3 ปี)</option>
                      <option value={48}>48 เดือน (4 ปี)</option>
                      <option value={60}>60 เดือน (5 ปี)</option>
                      <option value={72}>72 เดือน (6 ปี)</option>
                      <option value={84}>84 เดือน (7 ปี)</option>
                    </select>
                  </div>
                </div>

                <Button
                  className="w-full h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => fetchTabData("calc", selectedOrderNo)}
                >
                  <Calculator className="mr-1.5 h-3.5 w-3.5" /> คำนวณค่างวด (Calculate)
                </Button>

                {calcResult && (
                  <div className="p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/20 space-y-2 mt-4">
                    <div className="flex justify-between py-1 border-b border-emerald-500/20">
                      <span className="text-muted-foreground">ยอดจัดไฟแนนซ์สุทธิ:</span>
                      <span className="font-mono font-bold text-foreground">{formatCurrency(calcResult.financed_amount)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-emerald-500/20">
                      <span className="text-muted-foreground">ดอกเบี้ยรวมทั้งสัญญา:</span>
                      <span className="font-mono font-bold text-foreground">{formatCurrency(calcResult.total_interest)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-emerald-500/20">
                      <span className="text-muted-foreground">ยอดรวมที่ต้องชำระทั้งหมด:</span>
                      <span className="font-mono font-bold text-foreground">{formatCurrency(calcResult.total_payable)}</span>
                    </div>
                    <div className="flex justify-between py-2 pt-3 font-bold text-sm">
                      <span className="text-emerald-700 dark:text-emerald-300">ค่างวดผ่อนชำระต่อเดือน:</span>
                      <span className="font-mono text-base text-emerald-600">{formatCurrency(calcResult.monthly_payment)} / เดือน</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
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
          ใบขอซื้อ (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "deposits" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("deposits")}
        >
          เงินมัดจำ (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "details" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("details")}
        >
          รายละเอียด & อนุมัติ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "inventory" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("inventory")}
        >
          สต็อกรถคงเหลือ (F5)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "calc" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("calc")}
        >
          คำนวณไฟแนนซ์ (F8)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchOrdersList(searchQuery)}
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
