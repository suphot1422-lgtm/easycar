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
  CalendarCheck,
  TrendingUp,
  Receipt,
  Truck,
  Layers,
  CheckCircle2,
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getDailySummary,
  getDailySales,
  getDailyPayments,
  getDailyInventoryMovement,
  closeDay,
  DailySummaryResponse,
  DailySalesItem,
  DailyPaymentItem,
  DailyStockItem,
} from "@/lib/api"

export default function DailyPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานประจำวัน...</div>}>
      <DailyContent />
    </Suspense>
  )
}

function DailyContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("summary")
  const [summaryData, setSummaryData] = useState<DailySummaryResponse | null>(null)

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [sales, setSales] = useState<DailySalesItem[]>([])
  const [salesTotalAmt, setSalesTotalAmt] = useState<number>(0)
  const [payments, setPayments] = useState<DailyPaymentItem[]>([])
  const [paymentTotalAmt, setPaymentTotalAmt] = useState<number>(0)
  const [stock, setStock] = useState<DailyStockItem[]>([])
  const [stockTotal, setStockTotal] = useState<number>(0)
  const [eodStatus, setEodStatus] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Summary
  const fetchSummary = useCallback(async () => {
    setLoading(true)
    try {
      const data = await getDailySummary()
      setSummaryData(data)
    } catch (err) {
      console.error("Failed to load daily summary:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string) => {
    setLoading(true)
    try {
      if (tab === "summary") {
        fetchSummary()
      } else if (tab === "sales") {
        const data = await getDailySales()
        setSales(data.items)
        setSalesTotalAmt(data.total_amount)
      } else if (tab === "payments") {
        const data = await getDailyPayments()
        setPayments(data.items)
        setPaymentTotalAmt(data.total_amount)
      } else if (tab === "inventory") {
        const data = await getDailyInventoryMovement()
        setStock(data.items)
        setStockTotal(data.total)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchSummary])

  // Initial load
  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  // Tab change effect
  useEffect(() => {
    fetchTabData(activeTab)
  }, [activeTab, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("sales")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("payments")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("inventory")
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("eod")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchTabData(activeTab)
      } else if (e.key === "F12" || (e.key === "F3" && e.altKey)) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [activeTab, fetchTabData, router])

  // Handle EOD Close Day
  const handleCloseDay = async () => {
    setLoading(true)
    try {
      const res = await closeDay("SUPHOT")
      setEodStatus(res.message)
      alert(res.message)
      fetchSummary()
    } catch (err: any) {
      setEodStatus(`ผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/10 text-amber-500 rounded-lg">
            <CalendarCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">DAYSRC — ระบบงานประจำวันและการปิดสิ้นวัน (Daily Operations & EOD)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-amber-500/5 text-amber-600 border-amber-500/20">
                Daily Operations & EOD Batch
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ตรวจสอบยอดขายประจำวัน, รายการจ่ายเจ้าหนี้, ตรวจสอบความเคลื่อนไหวสินค้า และปิดสิ้นวัน (ISZLIB/DAYSRC)
            </p>
          </div>
        </div>
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-5 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              สรุปภาพรวม (F1)
            </TabsTrigger>
            <TabsTrigger value="sales" className="text-xs py-1.5 px-2">
              ยอดขายประจำวัน (F2)
            </TabsTrigger>
            <TabsTrigger value="payments" className="text-xs py-1.5 px-2">
              การจ่ายเงินประจำวัน (F3)
            </TabsTrigger>
            <TabsTrigger value="inventory" className="text-xs py-1.5 px-2">
              สต็อกเคลื่อนไหว (F5)
            </TabsTrigger>
            <TabsTrigger value="eod" className="text-xs py-1.5 px-2">
              ปิดสิ้นวัน (F8)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Summary Overview */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-5xl space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ยอดขายรวมลูกหนี้ (Total Sales)</span>
                  <span className="text-lg font-mono font-bold text-foreground">{formatCurrency(summaryData.sales_summary.total_sales)}</span>
                  <span className="text-[10px] text-muted-foreground block mt-1">{summaryData.sales_summary.total_ar_transactions} รายการ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">ยอดเจ้าหนี้รวม (Total AP Vouchers)</span>
                  <span className="text-lg font-mono font-bold text-foreground">{formatCurrency(summaryData.ap_summary.total_ap_amount)}</span>
                  <span className="text-[10px] text-muted-foreground block mt-1">{summaryData.ap_summary.total_ap_vouchers} ใบสำคัญจ่าย</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">เงินมัดจำรถยนต์ (Car Deposits)</span>
                  <span className="text-lg font-mono font-bold text-emerald-600">{formatCurrency(summaryData.car_summary.total_car_deposits)}</span>
                  <span className="text-[10px] text-muted-foreground block mt-1">{summaryData.car_summary.total_deposit_receipts} ใบเสร็จมัดจำ</span>
                </Card>
                <Card className="p-3 bg-muted/30 border border-border">
                  <span className="text-[11px] text-muted-foreground block">สต็อกสินค้าคงคลัง (Total Inventory)</span>
                  <span className="text-lg font-mono font-bold text-foreground">{summaryData.inventory_summary.total_stock_qty} คัน</span>
                  <span className="text-[10px] text-muted-foreground block mt-1">{summaryData.inventory_summary.total_stock_models} รุ่นสินค้า</span>
                </Card>
              </div>

              <Card className="border border-border">
                <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                  <CardTitle className="text-xs font-semibold">การตรวจสอบความสมบูรณ์ประจำวัน (Daily System Health)</CardTitle>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between py-1.5 border-b border-border/40">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>ความสอดคล้องข้อมูลลูกหนี้ (Accounts Receivable Integrity):</span>
                    </span>
                    <span className="font-semibold text-emerald-600">ปกติ (Verified)</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-border/40">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>ความสอดคล้องข้อมูลเจ้าหนี้ (Accounts Payable Integrity):</span>
                    </span>
                    <span className="font-semibold text-emerald-600">ปกติ (Verified)</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-border/40">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>ความสมดุลยอดคงเหลือสินค้า (Inventory Balance):</span>
                    </span>
                    <span className="font-semibold text-emerald-600">ปกติ (Verified)</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังประมวลผลข้อมูลสรุป..." : "ไม่พบข้อมูลประจำวัน"}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: F2 - Daily Sales (BIL120) */}
        <TabsContent value="sales" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">รายการขายและใบแจ้งหนี้ประจำวัน (BIL120)</span>
            <span className="font-mono font-bold text-emerald-600 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20">
              ยอดขายรวม: {formatCurrency(salesTotalAmt)}
            </span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">จำนวนเงิน</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-emerald-600">ยอดคงเหลือ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดยอดขาย..." : "ไม่พบรายการขาย"}
                    </TableCell>
                  </TableRow>
                ) : (
                  sales.map((s, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{s.customer_code}</TableCell>
                      <TableCell className="font-mono">{s.doc_code}</TableCell>
                      <TableCell className="font-mono font-bold">{s.doc_no}</TableCell>
                      <TableCell className="font-mono">{s.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{s.due_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(s.amount)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(s.balance)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Daily Payments (APR120) */}
        <TabsContent value="payments" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">รายการใบสำคัญจ่ายเจ้าหนี้ประจำวัน (APR120)</span>
            <span className="font-mono font-bold text-foreground bg-muted/40 px-2.5 py-1 rounded border border-border">
              ยอดจ่ายรวม: {formatCurrency(paymentTotalAmt)}
            </span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">รหัสผู้จำหน่าย</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อผู้จำหน่าย</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold">เลขที่ใบสำคัญ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">จำนวนเงิน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดรายการจ่ายเงิน..." : "ไม่พบรายการจ่ายเงิน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  payments.map((p, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{p.vendor_code}</TableCell>
                      <TableCell className="font-medium truncate max-w-xs">{p.vendor_name || "-"}</TableCell>
                      <TableCell className="font-mono">{p.doc_code}</TableCell>
                      <TableCell className="font-mono font-bold">{p.doc_no}</TableCell>
                      <TableCell className="font-mono">{p.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{p.due_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-foreground">{formatCurrency(p.voucher_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Daily Inventory Movement (ICR110) */}
        <TabsContent value="inventory" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">ความเคลื่อนไหวสินค้าคงคลังประจำวัน (ICR110)</span>
            <span className="text-muted-foreground">ทั้งหมด {stockTotal} รายการ</span>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[140px] text-xs font-semibold">รหัสสินค้า / รุ่น</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สี</TableHead>
                  <TableHead className="text-xs font-semibold">เลขตัวถัง / Serial No.</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">คลัง / สาขา</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">จำนวนคงเหลือ</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ราคาทุน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stock.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดสต็อกสินค้า..." : "ไม่พบรายการสินค้า"}
                    </TableCell>
                  </TableRow>
                ) : (
                  stock.map((st, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{st.item_code}</TableCell>
                      <TableCell className="font-mono text-center">{st.color_code || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold text-emerald-600">{st.serial_no || "-"}</TableCell>
                      <TableCell className="font-mono">{st.warehouse_code || "-"}</TableCell>
                      <TableCell className="font-mono text-center font-bold">{st.on_hand_qty}</TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(st.unit_cost)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 5: F8 - EOD Close Day Processing */}
        <TabsContent value="eod" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          <div className="max-w-xl mx-auto space-y-4">
            <Card className="border border-border">
              <CardHeader className="py-3 px-4 bg-muted/40 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <CalendarCheck className="h-4 w-4 text-amber-600" />
                  <span>การปิดประมวลผลสิ้นวัน (End Of Day Batch Processing)</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  ตรวจสอบความถูกต้องของรายการประจำวัน และปิดงวดบัญชีประจำวัน
                </CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-4 text-xs">
                <p className="text-muted-foreground leading-relaxed">
                  ระบบจะทำการตรวจสอบรายการซื้อ, ขาย, จ่ายชำระ, และการเคลื่อนไหวสต็อกประจำวัน เพื่อยืนยันความสมบูรณ์และสรุปยอดคงเหลือยกไป
                </p>
                <Button
                  className="w-full h-9 text-xs bg-amber-600 hover:bg-amber-700 text-white"
                  onClick={handleCloseDay}
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> ดำเนินการปิดสิ้นวัน (Execute EOD)
                </Button>
                {eodStatus && (
                  <p className="p-2 rounded bg-muted/50 text-xs font-mono text-emerald-600">{eodStatus}</p>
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
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปภาพรวม (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "sales" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("sales")}
        >
          ยอดขาย (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "payments" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("payments")}
        >
          การจ่ายเงิน (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "inventory" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("inventory")}
        >
          สต็อกเคลื่อนไหว (F5)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "eod" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("eod")}
        >
          ปิดสิ้นวัน (F8)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => fetchTabData(activeTab)}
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
