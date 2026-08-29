"use client"

import { useEffect, useState, useCallback, useTransition, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
  FileCheck,
  Truck,
  FileSpreadsheet,
  CheckCircle2,
  Receipt,
  ShoppingCart,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getCustomerSalesOrders,
  getCustomerSalesOrderDetails,
  approveCustomerSalesOrder,
  getCustomerDeliveryInvoices,
  getCustomerBillingStatements,
  CustomerSalesOrderItem,
  CustomerDeliveryInvoiceItem,
  BillingStatementItem,
} from "@/lib/api"

export default function BillingArm110Page() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบวางบิลและคำสั่งซื้อ...</div>}>
      <BillingContent />
    </Suspense>
  )
}

function BillingContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("orders")
  const [selectedOrderNo, setSelectedOrderNo] = useState<number | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<CustomerSalesOrderItem | null>(null)
  const [orderDetails, setOrderDetails] = useState<any | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])

  // Data states
  const [orders, setOrders] = useState<CustomerSalesOrderItem[]>([])
  const [orderTotal, setOrderTotal] = useState<number>(0)
  const [invoices, setInvoices] = useState<CustomerDeliveryInvoiceItem[]>([])
  const [invoiceTotalAmt, setInvoiceTotalAmt] = useState<number>(0)
  const [statements, setStatements] = useState<BillingStatementItem[]>([])
  const [statementTotalBal, setStatementTotalBal] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Orders (ARM110)
  const fetchOrdersList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getCustomerSalesOrders(query, 100, 0)
      setOrders(res.items)
      setOrderTotal(res.total)
      if (res.items.length > 0 && !selectedOrderNo) {
        setSelectedOrderNo(res.items[0].order_no)
        setSelectedOrder(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load customer orders:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedOrderNo])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, ordNo: number | null) => {
    setLoading(true)
    try {
      if (tab === "details" && ordNo) {
        const data = await getCustomerSalesOrderDetails(ordNo)
        setOrderDetails(data)
      } else if (tab === "invoices") {
        const data = await getCustomerDeliveryInvoices()
        setInvoices(data.items)
        setInvoiceTotalAmt(data.total_amount)
      } else if (tab === "statements") {
        const data = await getCustomerBillingStatements()
        setStatements(data.items)
        setStatementTotalBal(data.total_balance_due)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [])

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
        setActiveTab("details")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("invoices")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("statements")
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
  const handleApprove = async () => {
    if (!selectedOrderNo) return
    setLoading(true)
    try {
      await approveCustomerSalesOrder(selectedOrderNo, "SYSTEM")
      alert(`อนุมัติใบสั่งซื้อเลขที่ ${selectedOrderNo} เรียบร้อยแล้ว`)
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
          <div className="p-2 bg-indigo-500/10 text-indigo-500 rounded-lg">
            <ShoppingCart className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">ARM110 — ระบบคำสั่งซื้อลูกค้าและใบวางบิล (Customer Billing)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-indigo-500/5 text-indigo-600 border-indigo-500/20">
                Customer Sales Orders & Billing
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              เปิดใบสั่งซื้อลูกค้า, อนุมัติการขาย, ใบส่งของ/ใบกำกับภาษี และออกใบวางบิล (ISZLIB/CUSSRC)
            </p>
          </div>
        </div>

        {/* Selected Order Quick Info */}
        {selectedOrder && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">เลขที่สั่งซื้อ: </span>
              <span className="font-mono font-bold text-foreground">{selectedOrder.order_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ลูกค้า: </span>
              <span className="font-semibold text-foreground">{selectedOrder.customer_name || selectedOrder.customer_code}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">สินค้า: </span>
              <span className="font-mono text-foreground">{selectedOrder.product_code}</span>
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
              ใบคำสั่งซื้อลูกค้า (F1)
            </TabsTrigger>
            <TabsTrigger value="details" className="text-xs py-1.5 px-2">
              อนุมัติใบสั่งซื้อ (F2)
            </TabsTrigger>
            <TabsTrigger value="invoices" className="text-xs py-1.5 px-2">
              ใบส่งของ/ใบกำกับภาษี (F3)
            </TabsTrigger>
            <TabsTrigger value="statements" className="text-xs py-1.5 px-2">
              ใบวางบิล & สเตทเมนต์ (F5)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Sales Orders (ARM110) */}
        <TabsContent value="orders" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหาเลขที่สั่งซื้อ, รหัสลูกค้า, หรือรหัสสินค้า..."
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
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่สั่งซื้อ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่สั่งซื้อ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">รหัสสินค้า</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-right font-mono">จำนวนสั่ง</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-right font-mono text-emerald-600">ส่งแล้ว</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-right font-mono text-blue-600">ค้างส่ง</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคาต่อหน่วย</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-indigo-600">ยอดเงินรวม</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดใบสั่งซื้อลูกค้า..." : "ไม่พบข้อมูลใบสั่งซื้อ"}
                    </TableCell>
                  </TableRow>
                ) : (
                  orders.map((o) => {
                    const isSelected = o.order_no === selectedOrderNo
                    return (
                      <TableRow
                        key={`${o.order_no}-${o.line_seq}`}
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
                          isSelected ? "bg-indigo-500/10 hover:bg-indigo-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{o.order_no}</TableCell>
                        <TableCell className="font-mono">{o.order_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono">{o.customer_code}</TableCell>
                        <TableCell className="font-medium truncate max-w-xs">{o.customer_name || "-"}</TableCell>
                        <TableCell className="font-mono font-semibold">{o.product_code}</TableCell>
                        <TableCell className="font-mono text-right">{o.order_qty1}</TableCell>
                        <TableCell className="font-mono text-right text-emerald-600">{o.shipped_qty1}</TableCell>
                        <TableCell className="font-mono text-right text-blue-600 font-bold">{o.balance_qty1}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(o.unit_price)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-indigo-600">{formatCurrency(o.total_amount)}</TableCell>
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
        </TabsContent>

        {/* Tab 2: F2 - Order Details & Approval (ARM120) */}
        <TabsContent value="details" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {orderDetails ? (
            <div className="max-w-4xl space-y-4">
              <div className="flex items-center justify-between bg-muted/40 p-3 rounded-lg border border-border">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">ใบคำสั่งซื้อเลขที่: #{orderDetails.order_no}</span>
                  <Badge variant="outline" className="text-xs font-mono">
                    วันที่: {orderDetails.order_date_formatted}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={handleApprove}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> อนุมัติใบคำสั่งซื้อ (ARM120 Approve)
                </Button>
              </div>

              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-xs font-semibold">รายการสินค้าในใบสั่งซื้อ (Order Line Items)</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="w-[60px] text-xs font-semibold text-center">ลำดับ</TableHead>
                        <TableHead className="text-xs font-semibold">รหัสสินค้า / รายละเอียด</TableHead>
                        <TableHead className="w-[100px] text-xs font-semibold text-right font-mono">จำนวนสั่ง</TableHead>
                        <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ราคาต่อหน่วย</TableHead>
                        <TableHead className="w-[140px] text-xs font-semibold text-right font-mono text-indigo-600">ยอดเงินรวม</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orderDetails.items.map((it: any, idx: number) => (
                        <TableRow key={idx} className="text-xs hover:bg-muted/40">
                          <TableCell className="font-mono text-center">{it.SEQOM1 || idx + 1}</TableCell>
                          <TableCell>
                            <span className="font-mono font-bold block">{it.PRDOM1}</span>
                            <span className="text-muted-foreground text-[11px]">{it.product_name || "-"}</span>
                          </TableCell>
                          <TableCell className="font-mono text-right font-medium">{it.order_qty1}</TableCell>
                          <TableCell className="font-mono text-right">{formatCurrency(it.unit_price)}</TableCell>
                          <TableCell className="font-mono text-right font-bold text-indigo-600">{formatCurrency(it.total_amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดรายละเอียด..." : "กรุณาเลือกใบสั่งซื้อจากหน้า F1"}
            </div>
          )}
        </TabsContent>

        {/* Tab 3: F3 - Delivery & Invoices (ARM130 - BIKST3) */}
        <TabsContent value="invoices" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[80px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold">เลขที่ใบส่งของ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">อ้างอิงใบสั่งซื้อ</TableHead>
                  <TableHead className="text-xs font-semibold">รหัสสินค้า</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-emerald-600">จำนวนส่ง</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคาต่อหน่วย</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-indigo-600">ยอดเงินรวม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลใบส่งของ..." : "ไม่พบรายการใบส่งของ"}
                    </TableCell>
                  </TableRow>
                ) : (
                  invoices.map((inv, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono">{inv.doc_code || "-"}</TableCell>
                      <TableCell className="font-mono font-bold text-foreground">{inv.doc_no}</TableCell>
                      <TableCell className="font-mono">{inv.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold">{inv.ref_order_no || "-"}</TableCell>
                      <TableCell className="font-mono">{inv.product_code}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-emerald-600">{inv.shipped_qty}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(inv.unit_price)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-indigo-600">{formatCurrency(inv.total_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Billing Statements (BLR210) */}
        <TabsContent value="statements" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">รายการใบวางบิลและหนี้ค้างชำระตามลูกค้า (BLR210)</span>
            <span className="font-mono font-bold text-indigo-600 bg-indigo-500/10 px-2.5 py-1 rounded border border-indigo-500/20">
              ยอดคงเหลือสุทธิรวม: {formatCurrency(statementTotalBal)}
            </span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">ประเภท</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ยอดตามใบแจ้งหนี้</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-indigo-600">ยอดคงเหลือ (Balance Due)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลใบวางบิล..." : "ไม่พบรายการใบวางบิล"}
                    </TableCell>
                  </TableRow>
                ) : (
                  statements.map((s, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{s.customer_code}</TableCell>
                      <TableCell className="font-mono">{s.doc_code}</TableCell>
                      <TableCell className="font-mono font-bold">{s.doc_no}</TableCell>
                      <TableCell className="font-mono">{s.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{s.due_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-right font-medium">{formatCurrency(s.invoice_amount)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-indigo-600">{formatCurrency(s.balance_due)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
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
          ใบสั่งซื้อ (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "details" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("details")}
        >
          อนุมัติสั่งซื้อ (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "invoices" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("invoices")}
        >
          ใบส่งของ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "statements" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("statements")}
        >
          ใบวางบิล & สเตทเมนต์ (F5)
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
