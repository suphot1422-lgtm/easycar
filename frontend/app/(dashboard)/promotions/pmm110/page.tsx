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
  Sparkles,
  Receipt,
  CheckCircle2,
  Tag,
  Layers,
  Banknote,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getPromotions,
  getPaymentRequests,
  processPaymentRequest,
  getSettledReceipts,
  getPaymentSummary,
  PromotionItem,
  PaymentRequestItem,
  SettledReceiptItem,
  PaymentSummaryResponse,
} from "@/lib/api"

export default function PromotionsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดระบบงานส่งเสริมการขายและรับชำระเงิน...</div>}>
      <PromotionsContent />
    </Suspense>
  )
}

function PromotionsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("promotions")
  const [searchQuery, setSearchQuery] = useState<string>("")

  // Sync tab with URL
  useEffect(() => {
    const t = searchParams.get("tab")
    if (t) setActiveTab(t)
  }, [searchParams])
  const [selectedReq, setSelectedReq] = useState<PaymentRequestItem | null>(null)

  // Data states
  const [promos, setPromos] = useState<PromotionItem[]>([])
  const [promoTotal, setPromoTotal] = useState<number>(0)
  const [requests, setRequests] = useState<PaymentRequestItem[]>([])
  const [reqTotal, setReqTotal] = useState<number>(0)
  const [reqTotalAmt, setReqTotalAmt] = useState<number>(0)
  const [receipts, setReceipts] = useState<SettledReceiptItem[]>([])
  const [receiptTotal, setReceiptTotal] = useState<number>(0)
  const [receiptTotalAmt, setReceiptTotalAmt] = useState<number>(0)
  const [summaryData, setSummaryData] = useState<PaymentSummaryResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Promos (PMM110)
  const fetchPromosList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getPromotions(query, 100, 0)
      setPromos(res.items)
      setPromoTotal(res.total)
    } catch (err) {
      console.error("Failed to load promotions:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  // 2. Fetch Tab data
  const fetchTabData = useCallback(async (tab: string, query = "") => {
    setLoading(true)
    try {
      if (tab === "promotions") {
        fetchPromosList(query)
      } else if (tab === "requests") {
        const res = await getPaymentRequests(query)
        setRequests(res.items)
        setReqTotal(res.total)
        setReqTotalAmt(res.total_amount)
        if (res.items.length > 0 && !selectedReq) {
          setSelectedReq(res.items[0])
        }
      } else if (tab === "receipts") {
        const rec = await getSettledReceipts(query)
        setReceipts(rec.items)
        setReceiptTotal(rec.total)
        setReceiptTotalAmt(rec.total_amount)
      } else if (tab === "summary") {
        const s = await getPaymentSummary()
        setSummaryData(s)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [fetchPromosList, selectedReq])

  // Initial load
  useEffect(() => {
    fetchPromosList()
  }, [fetchPromosList])

  // Tab switch
  useEffect(() => {
    fetchTabData(activeTab, searchQuery)
  }, [activeTab, searchQuery, fetchTabData])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("promotions")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("requests")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("receipts")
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

  // Process Request
  const handleProcessRequest = async (docNo: number) => {
    if (!confirm(`ต้องการประมวลผลรับชำระเงินตามคำขอเลขที่ #${docNo} หรือไม่?`)) return
    setLoading(true)
    try {
      await processPaymentRequest(docNo)
      alert(`ประมวลผลรับชำระเงินคำขอ #${docNo} สำเร็จ`)
      fetchTabData("requests", searchQuery)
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
          <div className="p-2 bg-purple-500/10 text-purple-500 rounded-lg">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">PMM110 — ระบบส่งเสริมการขายและรับชำระเงิน (Promotions & Payments)</h1>
              <Badge variant="outline" className="font-mono text-xs bg-purple-500/5 text-purple-600 border-purple-500/20">
                Promotions & Customer Payments
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              แคมเปญส่งเสริมการขาย, คำขอรับชำระเงินลูกค้า และประมวลผลใบเสร็จรับเงิน (ISZLIB/PMTSRC)
            </p>
          </div>
        </div>

        {selectedReq && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">เลขที่คำขอ: </span>
              <span className="font-mono font-bold text-foreground">#{selectedReq.doc_no}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ลูกค้า: </span>
              <span className="font-semibold text-foreground">{selectedReq.customer_name}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ยอดเงิน: </span>
              <span className="font-mono font-bold text-purple-600">{formatCurrency(selectedReq.request_amount)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab List */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="promotions" className="text-xs py-1.5 px-2">
              F1 แคมเปญโปรโมชั่น (Promotions)
            </TabsTrigger>
            <TabsTrigger value="requests" className="text-xs py-1.5 px-2">
              F2 คำขอรับชำระเงิน (Requests)
            </TabsTrigger>
            <TabsTrigger value="receipts" className="text-xs py-1.5 px-2">
              F3 ใบเสร็จรับเงิน (Receipts)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              F5 สรุปยอดรับชำระ (Summary)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Promotions (PMM110 - BIKPMT) */}
        <TabsContent value="promotions" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัส หรือชื่อแคมเปญโปรโมชั่น..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchPromosList(searchQuery)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchPromosList(searchQuery)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">เลขที่โปรโมชั่น</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อแคมเปญโปรโมชั่น</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold font-mono">วันที่โปรโมชั่น</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center font-mono">สาขา</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {promos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดแคมเปญโปรโมชั่น..." : "ไม่พบข้อมูลโปรโมชั่น"}
                    </TableCell>
                  </TableRow>
                ) : (
                  promos.map((p, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/50">
                      <TableCell className="font-mono font-bold text-foreground">{p.doc_code}</TableCell>
                      <TableCell className="font-mono font-semibold text-purple-600">#{p.promo_no}</TableCell>
                      <TableCell className="font-medium">{p.campaign_name}</TableCell>
                      <TableCell className="font-mono">{p.promo_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{p.branch_code}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="bg-purple-500/10 text-purple-600 border-purple-500/20 text-[10px]">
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

        {/* Tab 2: F2 - Payment Requests (PMM120 - BIKAM4) */}
        <TabsContent value="requests" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่คำขอ หรือรหัสลูกค้า..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchTabData("requests", searchQuery)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                คำขอทั้งหมด: <strong>{reqTotal}</strong> ฉบับ
              </span>
              <span className="font-mono text-purple-600 bg-purple-500/10 px-2 py-1 rounded border border-purple-500/20 font-bold">
                ยอดขอรับชำระ: {formatCurrency(reqTotalAmt)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold font-mono">เลขที่คำขอ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[130px] text-xs font-semibold text-right font-mono text-purple-600">ยอดเงินคำขอ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดคำขอรับชำระ..." : "ไม่พบคำขอรับชำระเงิน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  requests.map((r) => {
                    const isSelected = selectedReq && selectedReq.doc_no === r.doc_no
                    return (
                      <TableRow
                        key={r.doc_no}
                        onClick={() => setSelectedReq(r)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-purple-500/10 hover:bg-purple-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">#{r.doc_no}</TableCell>
                        <TableCell className="font-mono">{r.request_date_formatted || "-"}</TableCell>
                        <TableCell className="font-mono font-bold">{r.customer_no}</TableCell>
                        <TableCell className="truncate max-w-xs">{r.customer_name}</TableCell>
                        <TableCell className="font-mono text-right font-bold text-purple-600">{formatCurrency(r.request_amount)}</TableCell>
                        <TableCell className="text-center">
                          {r.status === "C" ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Settled
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                              Pending
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-[11px] px-2 text-purple-600 hover:bg-purple-500/10"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleProcessRequest(r.doc_no)
                            }}
                          >
                            รับชำระ
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - Receipts (BIKRT4) */}
        <TabsContent value="receipts" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่ใบเสร็จ หรือรหัสลูกค้า..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchTabData("receipts", searchQuery)
                  }}
                  className="pl-8 h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-foreground bg-muted/50 px-2 py-1 rounded border border-border">
                ใบเสร็จทั้งหมด: <strong>{receiptTotal}</strong> ฉบับ
              </span>
              <span className="font-mono text-emerald-600 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20 font-bold">
                ยอดรับชำระรวม: {formatCurrency(receiptTotalAmt)}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">เลขที่ใบเสร็จ</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold font-mono">วันที่ใบเสร็จ</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold font-mono">รหัสลูกค้า</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-[140px] text-xs font-semibold text-right font-mono text-emerald-600">จำนวนเงินที่ชำระ</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดใบเสร็จ..." : "ไม่พบข้อมูลใบเสร็จรับเงิน"}
                    </TableCell>
                  </TableRow>
                ) : (
                  receipts.map((rc, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/50">
                      <TableCell className="font-mono font-bold text-foreground">{rc.doc_code}-{rc.doc_no}</TableCell>
                      <TableCell className="font-mono">{rc.receipt_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono font-bold">{rc.customer_no}</TableCell>
                      <TableCell className="truncate max-w-xs">{rc.customer_name}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-emerald-600">{formatCurrency(rc.receipt_amount)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                          Settled
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - Summary (PMR110) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-6 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-3xl mx-auto space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">คำขอรับชำระเงิน (Payment Requests)</span>
                    <Badge variant="outline" className="font-mono text-xs">{summaryData.total_payment_requests} ฉบับ</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>ยอดรวมคำขอรับชำระเงินทั้งหมด:</p>
                    <p className="text-lg font-mono font-bold text-purple-600">{formatCurrency(summaryData.total_request_amount)}</p>
                  </div>
                </Card>

                <Card className="p-4 bg-muted/30 border border-border space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">ใบเสร็จรับเงินที่ตัดชำระแล้ว (Settled Receipts)</span>
                    <Badge variant="outline" className="font-mono text-xs text-emerald-600 border-emerald-500/30">{summaryData.total_settled_receipts} ฉบับ</Badge>
                  </div>
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>ยอดรวมเงินที่รับชำระเรียบร้อย:</p>
                    <p className="text-lg font-mono font-bold text-emerald-600">{formatCurrency(summaryData.total_settled_amount)}</p>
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
          variant={activeTab === "promotions" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("promotions")}
        >
          โปรโมชั่น (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "requests" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("requests")}
        >
          คำขอรับชำระ (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "receipts" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("receipts")}
        >
          ใบเสร็จรับเงิน (F3)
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
