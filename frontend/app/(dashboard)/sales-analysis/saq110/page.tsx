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
  BarChart,
  LineChart,
  PieChart,
  TrendingUp,
  Package,
  Users,
  DollarSign,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getSalesAnalysis,
  getSalesByProduct,
  getSalesByCustomer,
  getSalesAnalyticsSummary,
  SalesAnalysisItem,
  SalesByProductItem,
  SalesByCustomerItem,
  SalesSummaryResponse,
} from "@/lib/api"

export default function SalesAnalysisPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบวิเคราะห์การขายและสถิติ...</div>}>
      <SalesAnalysisContent />
    </Suspense>
  )
}

function SalesAnalysisContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("analysis")
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedSale, setSelectedSale] = useState<SalesAnalysisItem | null>(null)

  // Data states
  const [sales, setSales] = useState<SalesAnalysisItem[]>([])
  const [salesTotal, setSalesTotal] = useState<number>(0)
  const [salesRevenueTotal, setSalesRevenueTotal] = useState<number>(0)
  const [products, setProducts] = useState<SalesByProductItem[]>([])
  const [customers, setCustomers] = useState<SalesByCustomerItem[]>([])
  const [summaryData, setSummaryData] = useState<SalesSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Sales (SAQ110)
  const fetchSalesList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getSalesAnalysis(query, undefined, undefined, 100, 0)
      setSales(res.items)
      setSalesTotal(res.total)
      setSalesRevenueTotal(res.total_sales_value)
      if (res.items.length > 0 && !selectedSale) {
        setSelectedSale(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load sales analysis:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedSale])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "analysis") {
        fetchSalesList(query)
      } else if (tab === "by-product") {
        const p = await getSalesByProduct()
        setProducts(p.products)
      } else if (tab === "by-customer") {
        const c = await getSalesByCustomer()
        setCustomers(c.customers)
      } else if (tab === "summary") {
        const s = await getSalesAnalyticsSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchSalesList])

  // Initial load
  useEffect(() => {
    fetchSalesList()
  }, [fetchSalesList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery)
  }, [activeTab, searchQuery, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("analysis")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("by-product")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("by-customer")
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

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-500/10 text-blue-600 rounded-lg">
            <BarChart className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">SAQ110 — ระบบวิเคราะห์การขายและสถิติ (Sales Analysis)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-blue-500/5 text-blue-600 border-blue-500/20">
                Sales Intelligence
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              วิเคราะห์ยอดขายตามสินค้า, จัดอันดับลูกค้ารายใหญ่, สถิติส่วนต่างกำไรขั้นต้น และยอดขายสะสม (ISZLIB/SALSRC)
            </p>
          </div>
        </div>

        {selectedSale && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">ใบสั่งขาย: </span>
              <span className="font-mono font-bold text-foreground">#{selectedSale.order_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">สินค้า: </span>
              <span className="font-mono font-bold text-blue-600 bg-blue-500/10 px-1.5 py-0.5 rounded">
                {selectedSale.product_code}
              </span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ยอดสุทธิ: </span>
              <span className="font-mono font-bold text-foreground">{formatCurrency(selectedSale.net_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="analysis" className="text-xs py-1.5 px-2">
              F1 ประวัติการขาย (Sales Orders)
            </TabsTrigger>
            <TabsTrigger value="by-product" className="text-xs py-1.5 px-2">
              F2 ยอดขายแยกตามสินค้า (By Product)
            </TabsTrigger>
            <TabsTrigger value="by-customer" className="text-xs py-1.5 px-2">
              F3 ยอดขายแยกตามลูกค้า (By Customer)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปกำไรและสถิติ (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Sales Analysis (SAQ110 - BIKOM1) */}
        <TabsContent value="analysis" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่สั่งขาย, ลูกค้า หรือสินค้า..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchSalesList(searchQuery)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                รายการสั่งขาย: <strong>{salesTotal}</strong> รายการ
              </span>
              <span className="font-mono text-blue-600 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20 font-bold">
                ยอดขายรวม: {formatCurrency(salesRevenueTotal)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขที่สั่งขาย</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสสินค้า</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center font-mono">จำนวน</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคาต่อหน่วย</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-blue-600">ยอดขายสุทธิ</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono text-emerald-600">กำไรขั้นต้น</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลวิเคราะห์การขาย..." : "ไม่พบข้อมูลการขาย"}
                    </TableCell>
                  </TableRow>
                ) : (
                  sales.map((s) => {
                    const isSelected = selectedSale && selectedSale.order_no === s.order_no && selectedSale.seq_no === s.seq_no
                    return (
                      <TableRow
                        key={`${s.order_no}-${s.seq_no}`}
                        onClick={() => setSelectedSale(s)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">#{s.order_no}</TableCell>
                        <TableCell className="font-mono">{s.order_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono">{s.customer_no}</TableCell>
                        <TableCell className="truncate max-w-xs">{s.customer_name}</TableCell>
                        <TableCell className="font-mono font-bold text-blue-600">{s.product_code}</TableCell>
                        <TableCell className="font-mono text-center">{s.order_qty}</TableCell>
                        <TableCell className="font-mono text-right">{formatCurrency(s.unit_price)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-blue-600">{formatCurrency(s.net_amount)}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(s.gross_profit)}</TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - By Product (SAR110) */}
        <TabsContent value="by-product" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">รหัสสินค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อสินค้า/รุ่น</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono text-center">รหัสซีรีส์</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-center font-mono">จำนวนคำสั่งซื้อ</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-center font-mono">จำนวนที่จำหน่าย</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold text-right font-mono text-blue-600">ยอดจำหน่ายรวม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p, idx) => (
                  <TableRow key={idx} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">{p.product_code}</TableCell>
                    <TableCell className="font-medium">{p.product_name}</TableCell>
                    <TableCell className="font-mono text-center">{p.series_code || "-"}</TableCell>
                    <TableCell className="font-mono text-center">{p.total_orders}</TableCell>
                    <TableCell className="font-mono text-center font-bold text-emerald-600">{p.total_qty}</TableCell>
                    <TableCell className="font-mono text-right font-bold text-blue-600">{formatCurrency(p.total_sales_amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - By Customer (SAR210) */}
        <TabsContent value="by-customer" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-center font-mono">จำนวนคำสั่งซื้อ</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-center font-mono">จำนวนยูนิต</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold text-right font-mono text-blue-600">ยอดซื้อสะสม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c, idx) => (
                  <TableRow key={idx} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">{c.customer_no}</TableCell>
                    <TableCell className="font-medium">{c.customer_name}</TableCell>
                    <TableCell className="font-mono text-center">{c.total_orders}</TableCell>
                    <TableCell className="font-mono text-center font-bold text-emerald-600">{c.total_units}</TableCell>
                    <TableCell className="font-mono text-right font-bold text-blue-600">{formatCurrency(c.total_spent)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (SAR290) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนใบสั่งขายทั้งหมด</span>
                  <span className="text-base font-mono font-bold text-foreground">{summaryData.total_orders} รายการ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">จำนวนยูนิตที่ขายได้</span>
                  <span className="text-base font-mono font-bold text-blue-600">{summaryData.total_units_sold} ยูนิต</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">อัตรากำไรขั้นต้น (Margin)</span>
                  <span className="text-base font-mono font-bold text-emerald-600">{summaryData.margin_percentage}%</span>
                </Card>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">รายได้จากการขายรวม</span>
                    <Badge variant="outline" className="font-mono text-xs">Total Revenue</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>ยอดจำหน่ายสะสม:</p>
                    <p className="text-lg font-mono font-bold text-blue-600">{formatCurrency(summaryData.total_revenue)}</p>
                  </div>
                </Card>

                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">กำไรขั้นต้นรวม (Gross Profit)</span>
                    <Badge variant="outline" className="font-mono text-xs text-emerald-600 border-emerald-500/30">Profit</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>กำไรขั้นต้นทั้งหมด:</p>
                    <p className="text-lg font-mono font-bold text-emerald-600">{formatCurrency(summaryData.gross_profit)}</p>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุปการขาย..." : "ไม่พบข้อมูลสรุปการขาย"}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Footer Function Key Toolbar (F1 - F12) */}
      <div className="bg-card border border-border p-2 rounded-lg flex items-center flex-wrap gap-1.5 shrink-0 shadow-sm">
        <Button
          size="sm"
          variant={activeTab === "analysis" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("analysis")}
        >
          ประวัติการขาย (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "by-product" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("by-product")}
        >
          ยอดตามสินค้า (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "by-customer" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("by-customer")}
        >
          ยอดตามลูกค้า (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปกำไรและสถิติ (F5)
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
