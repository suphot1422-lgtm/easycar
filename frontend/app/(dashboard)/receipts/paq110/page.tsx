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
  Boxes,
  Truck,
  TrendingDown,
  TrendingUp,
  BarChart3,
  CheckCircle2,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getReceiptsAnalysis,
  getVendorPerformance,
  getPriceVariance,
  getReceiptsSummary,
  ReceiptAnalysisItem,
  VendorPerformanceItem,
  PriceVarianceItem,
  ReceiptsSummaryResponse,
} from "@/lib/api"

export default function ReceiptsAnalysisPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบวิเคราะห์การรับสินค้าและอะไหล่...</div>}>
      <ReceiptsAnalysisContent />
    </Suspense>
  )
}

function ReceiptsAnalysisContent() {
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
  const [selectedRec, setSelectedRec] = useState<ReceiptAnalysisItem | null>(null)

  // Data states
  const [receipts, setReceipts] = useState<ReceiptAnalysisItem[]>([])
  const [recTotal, setRecTotal] = useState<number>(0)
  const [vendors, setVendors] = useState<VendorPerformanceItem[]>([])
  const [variances, setVariances] = useState<PriceVarianceItem[]>([])
  const [summaryData, setSummaryData] = useState<ReceiptsSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Receipts (PAQ110)
  const fetchReceiptsList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getReceiptsAnalysis(query, 100, 0)
      setReceipts(res.items)
      setRecTotal(res.total)
      if (res.items.length > 0 && !selectedRec) {
        setSelectedRec(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load receipts analysis:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedRec])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "analysis") {
        fetchReceiptsList(query)
      } else if (tab === "vendors") {
        const v = await getVendorPerformance()
        setVendors(v.vendors)
      } else if (tab === "variances") {
        const p = await getPriceVariance()
        setVariances(p.items)
      } else if (tab === "summary") {
        const s = await getReceiptsSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchReceiptsList])

  // Initial load
  useEffect(() => {
    fetchReceiptsList()
  }, [fetchReceiptsList])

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
        setActiveTab("vendors")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("variances")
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
          <div className="p-2 bg-indigo-500/10 text-indigo-600 rounded-lg">
            <Boxes className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">PAQ110 — ระบบวิเคราะห์การรับสินค้าและอะไหล่ (Receipts Analysis)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-indigo-500/5 text-indigo-600 border-indigo-500/20">
                Purchasing & Inward Analysis
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ตรวจสอบประวัติการรับสินค้าเข้าคลัง, วิเคราะห์ประสิทธิภาพผู้จำหน่าย และส่วนต่างราคามาตรฐาน (ISZLIB/RECSRC)
            </p>
          </div>
        </div>

        {selectedRec && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">เอกสารรับ: </span>
              <span className="font-mono font-bold text-foreground">{selectedRec.doc_code}-{selectedRec.doc_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">วันที่: </span>
              <span className="font-semibold text-foreground">{selectedRec.doc_date_formatted || "-"}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">แผนก: </span>
              <span className="font-mono font-bold text-indigo-600">{selectedRec.department}</span>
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
              F1 การรับสินค้าเข้าคลัง (Receipts)
            </TabsTrigger>
            <TabsTrigger value="vendors" className="text-xs py-1.5 px-2">
              F2 ประสิทธิภาพผู้จำหน่าย (Vendors)
            </TabsTrigger>
            <TabsTrigger value="variances" className="text-xs py-1.5 px-2">
              F3 ตรวจสอบส่วนต่างราคา (Variances)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปยอดรวม (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Receipts Analysis (PAQ110 - BIKMP3) */}
        <TabsContent value="analysis" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหารหัสเอกสาร หรือเลขที่ตรวจรับ..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchReceiptsList(searchQuery)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                รายการตรวจรับทั้งหมด: <strong>{recTotal}</strong> รายการ
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">เลขที่ตรวจรับ</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">วันที่ตรวจรับ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">แผนก</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">เอกสารอ้างอิง</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">เลขที่ใบรับสินค้า</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดประวัติการรับสินค้า..." : "ไม่พบประวัติการรับสินค้า"}
                    </TableCell>
                  </TableRow>
                ) : (
                  receipts.map((r, idx) => {
                    const isSelected = selectedRec && selectedRec.doc_no === r.doc_no && selectedRec.seq_no === r.seq_no
                    return (
                      <TableRow
                        key={idx}
                        onClick={() => setSelectedRec(r)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-indigo-500/10 hover:bg-indigo-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{r.doc_code}</TableCell>
                        <TableCell className="font-mono font-semibold text-indigo-600">#{r.doc_no}</TableCell>
                        <TableCell className="font-mono">{r.doc_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono text-center">{r.department}</TableCell>
                        <TableCell className="font-mono">{r.ref_code}-{r.ref_no}</TableCell>
                        <TableCell className="font-mono">{r.receipt_code || "-"}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                            Verified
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

        {/* Tab 2: F2 - Vendors Performance (PAR120) */}
        <TabsContent value="vendors" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสผู้จำหน่าย</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อผู้จำหน่าย</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center font-mono">จำนวน PO</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-center font-mono">จำนวนสั่งซื้อ</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-center font-mono">จำนวนรับมอบ</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-indigo-600">อัตราส่งมอบ (%)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendors.map((v, idx) => (
                  <TableRow key={idx} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">{v.vendor_code}</TableCell>
                    <TableCell className="font-medium">{v.vendor_name}</TableCell>
                    <TableCell className="font-mono text-center">{v.total_po}</TableCell>
                    <TableCell className="font-mono text-center">{v.total_ordered_qty}</TableCell>
                    <TableCell className="font-mono text-center font-bold text-emerald-600">{v.total_received_qty}</TableCell>
                    <TableCell className="font-mono text-right font-bold text-indigo-600">{v.fulfillment_rate}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Price Variance (PAR130) */}
        <TabsContent value="variances" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขที่ PO</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">รหัสสินค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อสินค้า</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคาที่สั่งซื้อ</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ต้นทุนมาตรฐาน</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ส่วนต่าง/หน่วย</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-indigo-600">ผลต่างรวม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variances.map((p, idx) => (
                  <TableRow key={idx} className="text-xs hover:bg-muted/50">
                    <TableCell className="font-mono font-bold text-foreground">#{p.order_no}</TableCell>
                    <TableCell className="font-mono font-semibold">{p.item_code}</TableCell>
                    <TableCell className="truncate max-w-xs">{p.item_name}</TableCell>
                    <TableCell className="font-mono text-right">{formatCurrency(p.purchase_price)}</TableCell>
                    <TableCell className="font-mono text-right text-muted-foreground">{formatCurrency(p.standard_cost)}</TableCell>
                    <TableCell className={cn("font-mono text-right font-bold", p.unit_variance > 0 ? "text-red-500" : "text-emerald-600")}>
                      {p.unit_variance > 0 ? `+${formatCurrency(p.unit_variance)}` : formatCurrency(p.unit_variance)}
                    </TableCell>
                    <TableCell className="font-mono text-right font-bold text-indigo-600">{formatCurrency(p.total_variance)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (PAR110) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">ประวัติการตรวจรับ (Receipts Archive)</span>
                    <Badge variant="outline" className="font-mono text-xs">{summaryData.total_receipt_records} รายการ</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>จำนวนคำสั่งซื้อที่ส่งมอบสำเร็จ:</p>
                    <p className="text-lg font-mono font-bold text-indigo-600">{summaryData.received_orders_count} รายการ</p>
                  </div>
                </Card>

                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">ประสิทธิภาพการส่งมอบ (Fulfillment Rate)</span>
                    <Badge variant="outline" className="font-mono text-xs text-emerald-600 border-emerald-500/30">On-Time</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>อัตราการส่งมอบตรงเวลาเฉลี่ย:</p>
                    <p className="text-lg font-mono font-bold text-emerald-600">{summaryData.average_fulfillment_rate}%</p>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลสรุป..." : "ไม่พบข้อมูลสรุป"}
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
          การรับสินค้า (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "vendors" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("vendors")}
        >
          ประสิทธิภาพผู้จำหน่าย (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "variances" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("variances")}
        >
          ส่วนต่างราคา (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปยอดรวม (F5)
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
