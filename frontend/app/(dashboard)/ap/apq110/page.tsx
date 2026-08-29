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
  Building2,
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Calendar,
  Layers,
  ChevronRight,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import {
  getApVendors,
  getApVendorFixInfo,
  getApOutstanding,
  getApStatement,
  getApPoOutstanding,
  getApPoStatement,
  getApSummary,
  getApAging,
  getApChequesByDue,
  ApVendorItem,
  ApVendorFixInfo,
  ApOutstandingItem,
  ApStatementItem,
  ApPoOutstandingItem,
  ApPoStatementItem,
  ApSummaryResponse,
  ApAgingResponse,
  ApChequeDueItem,
} from "@/lib/api"

export default function Apq110Page() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-muted-foreground">กำลังโหลดหน้าจอ APQ110...</div>}>
      <Apq110Content />
    </Suspense>
  )
}

function Apq110Content() {
  const router = useRouter()
  const searchParams = useSearchParams()

  // State
  const [activeTab, setActiveTab] = useState<string>("vendors")
  const [selectedVendorCode, setSelectedVendorCode] = useState<string>("")
  const [selectedVendor, setSelectedVendor] = useState<ApVendorItem | null>(null)
  const [searchQuery, setSearchQuery] = useState<string>("")
  const [isPending, startTransition] = useTransition()

  // Data states
  const [vendors, setVendors] = useState<ApVendorItem[]>([])
  const [vendorTotal, setVendorTotal] = useState<number>(0)
  const [fixInfo, setFixInfo] = useState<ApVendorFixInfo | null>(null)
  const [outstandingItems, setOutstandingItems] = useState<ApOutstandingItem[]>([])
  const [outstandingSummary, setOutstandingSummary] = useState<{ totalDoc: number; totalBal: number }>({ totalDoc: 0, totalBal: 0 })
  const [statementItems, setStatementItems] = useState<ApStatementItem[]>([])
  const [poOutstandingItems, setPoOutstandingItems] = useState<ApPoOutstandingItem[]>([])
  const [poStatementItems, setPoStatementItems] = useState<ApPoStatementItem[]>([])
  const [summaryData, setSummaryData] = useState<ApSummaryResponse | null>(null)
  const [agingData, setAgingData] = useState<ApAgingResponse | null>(null)
  const [cheques, setCheques] = useState<ApChequeDueItem[]>([])
  const [chequeTotalAmt, setChequeTotalAmt] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(false)

  // 1. Fetch Vendors (F1 Search Name)
  const fetchVendorsList = useCallback(async (query = "") => {
    setLoading(true)
    try {
      const res = await getApVendors(query, undefined, 100, 0)
      setVendors(res.items)
      setVendorTotal(res.total)
      if (res.items.length > 0 && !selectedVendorCode) {
        setSelectedVendorCode(res.items[0].vendor_code)
        setSelectedVendor(res.items[0])
      }
    } catch (err) {
      console.error("Failed to load vendors:", err)
    } finally {
      setLoading(false)
    }
  }, [selectedVendorCode])

  // 2. Fetch specific vendor details based on active tab
  const fetchVendorDetails = useCallback(async (code: string, tab: string) => {
    if (!code) return
    setLoading(true)
    try {
      if (tab === "fix-info") {
        const data = await getApVendorFixInfo(code)
        setFixInfo(data)
      } else if (tab === "outstanding") {
        const data = await getApOutstanding(code)
        setOutstandingItems(data.items)
        setOutstandingSummary({ totalDoc: data.total_doc_amount, totalBal: data.total_balance_amount })
      } else if (tab === "statement") {
        const data = await getApStatement(code)
        setStatementItems(data.items)
      } else if (tab === "po-outstanding") {
        const data = await getApPoOutstanding(code)
        setPoOutstandingItems(data.items)
      } else if (tab === "po-statement") {
        const data = await getApPoStatement(code)
        setPoStatementItems(data.items)
      } else if (tab === "summary") {
        const data = await getApSummary(code)
        setSummaryData(data)
      } else if (tab === "aging") {
        const data = await getApAging(code)
        setAgingData(data)
      } else if (tab === "cheques") {
        const data = await getApChequesByDue()
        setCheques(data.items)
        setChequeTotalAmt(data.total_amount)
      }
    } catch (err) {
      console.error(`Failed to load data for tab ${tab}:`, err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial load
  useEffect(() => {
    fetchVendorsList()
  }, [fetchVendorsList])

  // Sync with searchParams ?tab=...
  useEffect(() => {
    const tabParam = searchParams.get("tab")
    if (tabParam) {
      setActiveTab(tabParam)
    }
  }, [searchParams])

  // Trigger data load when vendor or tab changes
  useEffect(() => {
    if (selectedVendorCode || activeTab === "cheques" || activeTab === "vendors") {
      fetchVendorDetails(selectedVendorCode, activeTab)
    }
  }, [selectedVendorCode, activeTab, fetchVendorDetails])

  // Keyboard shortcut listener for F1 - F12
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setActiveTab("vendors")
      } else if (e.key === "F2") {
        e.preventDefault()
        setActiveTab("po-outstanding")
      } else if (e.key === "F3") {
        e.preventDefault()
        setActiveTab("po-statement")
      } else if (e.key === "F5") {
        e.preventDefault()
        setActiveTab("fix-info")
      } else if (e.key === "F6") {
        e.preventDefault()
        setActiveTab("outstanding")
      } else if (e.key === "F7") {
        e.preventDefault()
        setActiveTab("statement")
      } else if (e.key === "F8") {
        e.preventDefault()
        setActiveTab("summary")
      } else if (e.key === "F9") {
        e.preventDefault()
        setActiveTab("aging")
      } else if (e.key === "F10") {
        e.preventDefault()
        if (selectedVendorCode) fetchVendorDetails(selectedVendorCode, activeTab)
      } else if (e.key === "F11") {
        e.preventDefault()
        setActiveTab("cheques")
      } else if (e.key === "F12" || e.key === "F3" && e.altKey) {
        e.preventDefault()
        router.back()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selectedVendorCode, activeTab, fetchVendorDetails, router])

  // Double click handler on vendor item -> Switch to Outstanding (F6)
  const handleVendorDoubleClick = (v: ApVendorItem) => {
    setSelectedVendorCode(v.vendor_code)
    setSelectedVendor(v)
    setActiveTab("outstanding")
  }

  // Single click handler -> Select vendor
  const handleVendorSelect = (v: ApVendorItem) => {
    setSelectedVendorCode(v.vendor_code)
    setSelectedVendor(v)
  }

  return (
    <div className="flex flex-col h-full space-y-3">
      {/* Header Banner */}
      <div className="flex items-center justify-between bg-card p-3 rounded-lg border border-border shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-rose-500/10 text-rose-500 rounded-lg">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">APQ110 — สอบถามข้อมูลเจ้าหนี้รายตัว</h1>
              <Badge variant="outline" className="font-mono text-xs bg-rose-500/5 text-rose-600 border-rose-500/20">
                Inquiry A/P Information By Vendor
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              ระบบตรวจสอบข้อมูลเจ้าหนี้, ยอดหนี้คงค้าง, สเตทเมนต์, ใบสั่งซื้อ และวิเคราะห์อายุหนี้ (ISZLIB/APSRC)
            </p>
          </div>
        </div>

        {/* Selected Vendor Quick Info */}
        {selectedVendor && (
          <div className="hidden md:flex items-center gap-4 bg-muted/40 px-3 py-1.5 rounded-lg border border-border text-xs">
            <div>
              <span className="text-muted-foreground">รหัสผู้จำหน่าย: </span>
              <span className="font-mono font-bold text-foreground">{selectedVendor.vendor_code}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ชื่อ: </span>
              <span className="font-semibold text-foreground">{selectedVendor.thai_name}</span>
            </div>
            <div className="h-4 w-[1px] bg-border" />
            <div>
              <span className="text-muted-foreground">ประเภท: </span>
              <span className="font-mono text-foreground">{selectedVendor.vendor_type || "-"}</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Content Area with Subfile Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        {/* Tab Navigation Bar */}
        <div className="bg-card border border-border rounded-t-lg p-1">
          <TabsList className="grid grid-cols-4 md:grid-cols-9 h-auto p-1 gap-1 bg-muted/50 text-xs">
            <TabsTrigger value="vendors" className="text-xs py-1.5 px-2">
              ค้นหาชื่อ (F1)
            </TabsTrigger>
            <TabsTrigger value="po-outstanding" className="text-xs py-1.5 px-2">
              PO ค้างรับ (F2)
            </TabsTrigger>
            <TabsTrigger value="po-statement" className="text-xs py-1.5 px-2">
              PO สเตทเมนต์ (F3)
            </TabsTrigger>
            <TabsTrigger value="fix-info" className="text-xs py-1.5 px-2">
              ข้อมูลคงที่ (F5)
            </TabsTrigger>
            <TabsTrigger value="outstanding" className="text-xs py-1.5 px-2">
              หนี้ค้างชำระ (F6)
            </TabsTrigger>
            <TabsTrigger value="statement" className="text-xs py-1.5 px-2">
              สเตทเมนต์ (F7)
            </TabsTrigger>
            <TabsTrigger value="summary" className="text-xs py-1.5 px-2">
              สรุปยอด (F8)
            </TabsTrigger>
            <TabsTrigger value="aging" className="text-xs py-1.5 px-2">
              วิเคราะห์อายุหนี้ (F9)
            </TabsTrigger>
            <TabsTrigger value="cheques" className="text-xs py-1.5 px-2">
              เช็คตามวัน (F11)
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab 1: F1 - Search Name (SCRDA01) */}
        <TabsContent value="vendors" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          {/* Search bar */}
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสเจ้าหนี้, ชื่อภาษาไทย, หรือที่อยู่..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") fetchVendorsList(searchQuery)
                }}
                className="pl-8 h-9 text-xs"
              />
            </div>
            <Button size="sm" className="h-9 text-xs" onClick={() => fetchVendorsList(searchQuery)}>
              <Search className="mr-1.5 h-3.5 w-3.5" /> ค้นหา (Enter)
            </Button>
            <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setSearchQuery(""); fetchVendorsList("") }}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> รีเซ็ต
            </Button>
          </div>

          {/* Vendors Table */}
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="text-xs font-semibold">ชื่อผู้จำหน่าย (ภาษาไทย)</TableHead>
                  <TableHead className="text-xs font-semibold">ที่อยู่ (Address Thai)</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">ประเภท</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold text-center">ผู้ติดต่อ</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold text-center">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {vendors.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลเจ้าหนี้..." : "ไม่พบข้อมูลเจ้าหนี้"}
                    </TableCell>
                  </TableRow>
                ) : (
                  vendors.map((v) => {
                    const isSelected = v.vendor_code === selectedVendorCode
                    return (
                      <TableRow
                        key={v.vendor_code}
                        onClick={() => handleVendorSelect(v)}
                        onDoubleClick={() => handleVendorDoubleClick(v)}
                        className={cn(
                          "cursor-pointer transition-colors text-xs",
                          isSelected ? "bg-rose-500/10 hover:bg-rose-500/15 font-medium" : "hover:bg-muted/50"
                        )}
                      >
                        <TableCell className="font-mono font-bold text-foreground">{v.vendor_code}</TableCell>
                        <TableCell className="font-medium text-foreground">{v.thai_name || v.eng_name || "-"}</TableCell>
                        <TableCell className="text-muted-foreground truncate max-w-xs">{v.full_address || "-"}</TableCell>
                        <TableCell className="font-mono text-center">{v.vendor_type || "-"}</TableCell>
                        <TableCell className="font-mono text-center">{v.contact_person || "-"}</TableCell>
                        <TableCell className="text-center">
                          {v.status === "A" ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-slate-500/10 text-slate-600 border-slate-500/20 text-[10px]">
                              Inactive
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
            <span>แสดง {vendors.length} รายการ จากทั้งหมด {vendorTotal} รายการ</span>
            <span className="text-[11px] italic text-rose-500">💡 ดับเบิ้ลคลิกที่รายการ เพื่อเปิดดูยอดหนี้คงค้าง (F6) ทันที</span>
          </div>
        </TabsContent>

        {/* Tab 2: F2 - P.O. Outstanding (SCRDA02) */}
        <TabsContent value="po-outstanding" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[80px] text-xs font-semibold">ประเภทบัญชี</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่ P.O.</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">วันที่ P.O.</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">รหัสผู้จำหน่าย</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">Serial No.</TableHead>
                  <TableHead className="text-xs font-semibold">รหัสสินค้า (Product Code)</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono">จำนวนสั่ง #1</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono">จำนวนสั่ง #2</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-rose-600">ค้างรับ #1</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-rose-600">ค้างรับ #2</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold text-right font-mono">ราคาต่อหน่วย</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {poOutstandingItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูล P.O. ค้างรับ..." : "ไม่พบรายการ P.O. ค้างรับสำหรับเจ้าหนี้รายนี้"}
                    </TableCell>
                  </TableRow>
                ) : (
                  poOutstandingItems.map((item, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono">{item.account_type || "-"}</TableCell>
                      <TableCell className="font-mono font-bold text-foreground">{item.po_no}</TableCell>
                      <TableCell className="font-mono">{item.po_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{item.vendor_code}</TableCell>
                      <TableCell className="font-mono text-[11px]">{item.serial_no || "-"}</TableCell>
                      <TableCell className="font-mono">{item.product_code || "-"}</TableCell>
                      <TableCell className="font-mono text-right">{item.po_qty1}</TableCell>
                      <TableCell className="font-mono text-right">{item.po_qty2}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-rose-600">{item.balance_qty1}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-rose-600">{item.balance_qty2}</TableCell>
                      <TableCell className="font-mono text-right font-medium">{formatCurrency(item.unit_cost1)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 3: F3 - P.O. Statement (SCRDA03) */}
        <TabsContent value="po-statement" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[80px] text-xs font-semibold">ประเภทบัญชี</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่ P.O.</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">วันที่</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">Serial No.</TableHead>
                  <TableHead className="text-xs font-semibold">รหัสสินค้า</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono">จำนวนสั่ง #1</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono">จำนวนสั่ง #2</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-emerald-600">รับแล้ว #1</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-emerald-600">รับแล้ว #2</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-rose-600">คงเหลือ #1</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold text-right font-mono text-rose-600">คงเหลือ #2</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {poStatementItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดประวัติ P.O. สเตทเมนต์..." : "ไม่พบประวัติความเคลื่อนไหว P.O."}
                    </TableCell>
                  </TableRow>
                ) : (
                  poStatementItems.map((item, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono">{item.account_type || "-"}</TableCell>
                      <TableCell className="font-mono">{item.doc_code || "-"}</TableCell>
                      <TableCell className="font-mono font-bold">{item.doc_po_no}</TableCell>
                      <TableCell className="font-mono">{item.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-[11px]">{item.serial_no || "-"}</TableCell>
                      <TableCell className="font-mono">{item.product_code || "-"}</TableCell>
                      <TableCell className="font-mono text-right">{item.qty1}</TableCell>
                      <TableCell className="font-mono text-right">{item.qty2}</TableCell>
                      <TableCell className="font-mono text-right text-emerald-600 font-medium">{item.received_qty1}</TableCell>
                      <TableCell className="font-mono text-right text-emerald-600 font-medium">{item.received_qty2}</TableCell>
                      <TableCell className="font-mono text-right text-rose-600 font-bold">{item.balance_qty1}</TableCell>
                      <TableCell className="font-mono text-right text-rose-600 font-bold">{item.balance_qty2}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 4: F5 - A/P Fix Information (SCRN02) */}
        <TabsContent value="fix-info" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {fixInfo ? (
            <div className="max-w-4xl space-y-4">
              <Card className="border border-border shadow-sm">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-sm font-semibold flex items-center justify-between">
                    <span>ข้อมูลทั่วไปของผู้จำหน่าย (Vendor Master Profile)</span>
                    <Badge variant="outline" className="font-mono text-xs">
                      Status: {fixInfo.status === "A" ? "Active" : "Inactive"}
                    </Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-muted-foreground block mb-1">รหัสผู้จำหน่าย (Vendor Code):</span>
                    <p className="font-mono font-bold text-sm text-foreground bg-muted/40 p-2 rounded border border-border">
                      {fixInfo.vendor_code}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">ชื่อผู้จำหน่าย (ภาษาไทย):</span>
                    <p className="font-medium text-sm text-foreground bg-muted/40 p-2 rounded border border-border">
                      {fixInfo.thai_name || "-"}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">ชื่อภาษาอังกฤษ (English Name):</span>
                    <p className="font-medium text-foreground bg-muted/40 p-2 rounded border border-border">
                      {fixInfo.eng_name || "-"}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">วันที่เริ่มติดต่อ (Start Date):</span>
                    <p className="font-mono text-foreground bg-muted/40 p-2 rounded border border-border">
                      {fixInfo.start_date_formatted || "-"}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-border shadow-sm">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-sm font-semibold">ที่อยู่และสถานที่ตั้ง (Address & Location)</CardTitle>
                </CardHeader>
                <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="md:col-span-2">
                    <span className="text-muted-foreground block mb-1">ที่อยู่บรรทัดที่ 1 (Address Line 1):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border">{fixInfo.address1 || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">ที่อยู่บรรทัดที่ 2 (Address Line 2):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border">{fixInfo.address2 || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">รหัสไปรษณีย์ (Zip Code):</span>
                    <p className="font-mono p-2 bg-muted/40 rounded border border-border">{fixInfo.zip_code || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">ภูมิภาค (Region):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border">
                      {fixInfo.region_code} {fixInfo.region_name ? `— ${fixInfo.region_name}` : ""}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">เขต/พื้นที่ (Area):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border">
                      {fixInfo.area_code} {fixInfo.area_name ? `— ${fixInfo.area_name}` : ""}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="border border-border shadow-sm">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-sm font-semibold">การติดต่อและการสั่งซื้อ (Contact & Ordering)</CardTitle>
                </CardHeader>
                <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-muted-foreground block mb-1">ประเภทผู้จำหน่าย (Vendor Type):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border font-medium">
                      {fixInfo.vendor_type} {fixInfo.vendor_type_name ? `— ${fixInfo.vendor_type_name}` : ""}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">รหัสผู้ติดต่อ (Contact Person):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border font-mono">{fixInfo.contact_person || "-"}</p>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">วิธีการสั่งซื้อ (Order Type):</span>
                    <p className="p-2 bg-muted/40 rounded border border-border">
                      {fixInfo.order_type} {fixInfo.order_type_desc ? `(${fixInfo.order_type_desc})` : ""}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดข้อมูลคงที่..." : "กรุณาเลือกผู้จำหน่าย"}
            </div>
          )}
        </TabsContent>

        {/* Tab 5: F6 - A/P Outstanding (SCRDA04) */}
        <TabsContent value="outstanding" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          {/* Summary Cards Header */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3 shrink-0">
            <Card className="p-3 bg-muted/30 border border-border">
              <span className="text-[11px] text-muted-foreground block">จำนวนรายการหนี้คงค้าง</span>
              <span className="text-lg font-mono font-bold text-foreground">{outstandingItems.length} รายการ</span>
            </Card>
            <Card className="p-3 bg-muted/30 border border-border">
              <span className="text-[11px] text-muted-foreground block">ยอดหนี้ตามเอกสารรวม (Total Document Amount)</span>
              <span className="text-lg font-mono font-bold text-foreground">{formatCurrency(outstandingSummary.totalDoc)}</span>
            </Card>
            <Card className="p-3 bg-rose-500/10 border border-rose-500/20">
              <span className="text-[11px] text-rose-600 block font-medium">ยอดหนี้ค้างชำระสุทธิ (Total Balance Due)</span>
              <span className="text-lg font-mono font-bold text-rose-600">{formatCurrency(outstandingSummary.totalBal)}</span>
            </Card>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[70px] text-xs font-semibold">ประเภท</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold">เลขที่ P.O.</TableHead>
                  <TableHead className="w-[60px] text-xs font-semibold text-center">ชำระ</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center">ธนาคาร</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่เช็ค</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ยอดหนี้ (Amount)</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-rose-600">ยอดคงเหลือ (Balance)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {outstandingItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดยอดหนี้คงค้าง..." : "ไม่มียอดหนี้ค้างชำระสำหรับเจ้าหนี้รายนี้"}
                    </TableCell>
                  </TableRow>
                ) : (
                  outstandingItems.map((item, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono">{item.account_type || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold">{item.doc_code}</TableCell>
                      <TableCell className="font-mono font-bold text-foreground">{item.doc_no}</TableCell>
                      <TableCell className="font-mono">{item.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{item.po_no || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{item.payment_type || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{item.bank_code || "-"}</TableCell>
                      <TableCell className="font-mono">{item.cheque_no || "-"}</TableCell>
                      <TableCell className="font-mono">{item.cheque_due_date_formatted || item.doc_due_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-right font-medium">{formatCurrency(item.doc_amount)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-rose-600">{formatCurrency(item.balance_amount)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 6: F7 - A/P Statement (SCRDA05) */}
        <TabsContent value="statement" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[70px] text-xs font-semibold">ประเภท</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold">เลขที่ P.O.</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center">ธนาคาร</TableHead>
                  <TableHead className="w-[100px] text-xs font-semibold">เลขที่เช็ค</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">จำนวนเงิน (Dr./Cr.)</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono">ยอดคงเหลือ (Balance)</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-rose-600">ยอดยกไปสะสม</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statementItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดสเตทเมนต์..." : "ไม่พบประวัติสเตทเมนต์สำหรับเจ้าหนี้รายนี้"}
                    </TableCell>
                  </TableRow>
                ) : (
                  statementItems.map((item, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono">{item.account_type || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold">{item.doc_code}</TableCell>
                      <TableCell className="font-mono font-bold text-foreground">{item.doc_no}</TableCell>
                      <TableCell className="font-mono">{item.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{item.po_no || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{item.bank_code || "-"}</TableCell>
                      <TableCell className="font-mono">{item.cheque_no || "-"}</TableCell>
                      <TableCell className="font-mono">{item.cheque_due_date_formatted || item.doc_due_date_formatted || "-"}</TableCell>
                      <TableCell className={cn("font-mono text-right font-medium", item.dr_cr_amount < 0 ? "text-emerald-600" : "text-foreground")}>
                        {formatCurrency(item.dr_cr_amount)}
                      </TableCell>
                      <TableCell className="font-mono text-right">{formatCurrency(item.balance_amount)}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-rose-600">{formatCurrency(item.running_balance)}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Tab 7: F8 - A/P Summary (SCRN03) */}
        <TabsContent value="summary" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {summaryData ? (
            <div className="max-w-4xl space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* MTD Card */}
                <Card className="border border-border shadow-sm">
                  <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                    <CardTitle className="text-sm font-semibold">ยอดความเคลื่อนไหวประจำเดือน (M.T.D. Summary)</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ยอดยกมาใบรับสินค้า (Balance Forward RCV):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.balance_forward)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ใบรับสินค้าประจำเดือน (M.T.D. Receipt Voucher):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.mtd_receipt_voucher)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">การจ่ายชำระประจำเดือน (M.T.D. Payment):</span>
                      <span className="font-mono font-medium text-emerald-600">{formatCurrency(summaryData.mtd_payment)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ใบเพิ่มหนี้ (M.T.D. Debit Note):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.mtd_debit_note)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ใบลดหนี้ (M.T.D. Credit Note):</span>
                      <span className="font-mono font-medium text-emerald-600">{formatCurrency(summaryData.mtd_credit_note)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ยอดปรับปรุง (M.T.D. Adjustment):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.mtd_adjustment)}</span>
                    </div>
                  </CardContent>
                </Card>

                {/* Cheque & Advance Card */}
                <Card className="border border-border shadow-sm">
                  <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                    <CardTitle className="text-sm font-semibold">ยอดเช็คและเงินจ่ายล่วงหน้า (Cheques & Advances)</CardTitle>
                  </CardHeader>
                  <CardContent className="p-4 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">เช็คลงวันที่ล่วงหน้า (Post Date Cheque Bal):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.post_date_cheque_bal)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">เช็ครอเรียกเก็บ (Unclear Cheque Bal):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.unclear_cheque_bal)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">เช็คคืน (Cheque Return Bal):</span>
                      <span className="font-mono font-medium text-destructive">{formatCurrency(summaryData.cheque_return_bal)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ยอดสั่งซื้อสะสมทั้งปี (Y.T.D. Purchasing Order):</span>
                      <span className="font-mono font-medium">{formatCurrency(summaryData.ytd_po)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-border/40">
                      <span className="text-muted-foreground">ยอดจ่ายชำระสะสมทั้งปี (Y.T.D. Payment):</span>
                      <span className="font-mono font-medium text-emerald-600">{formatCurrency(summaryData.ytd_payment)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 pt-2 border-t-2 border-border font-bold">
                      <span>ยอดหนี้คงเหลือรวมสุทธิ:</span>
                      <span className="font-mono text-sm text-rose-600">{formatCurrency(summaryData.total_balance)}</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังโหลดสรุปยอด..." : "กรุณาเลือกผู้จำหน่าย"}
            </div>
          )}
        </TabsContent>

        {/* Tab 8: F9 - Aged by Vendor (SCRN04) */}
        <TabsContent value="aging" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-4 m-0 overflow-auto">
          {agingData ? (
            <div className="max-w-4xl space-y-4">
              <Card className="border border-border shadow-sm">
                <CardHeader className="py-3 px-4 bg-muted/30 border-b border-border">
                  <CardTitle className="text-sm font-semibold flex items-center justify-between">
                    <span>ตารางวิเคราะห์อายุหนี้แยกตามช่วงวัน (A/P Aging Analysis)</span>
                    <span className="font-mono text-xs text-rose-600 font-bold">
                      ยอดรวมทั้งหมด: {formatCurrency(agingData.grand_total)}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="text-xs font-semibold">ประเภทหนี้ (Item Type)</TableHead>
                        <TableHead className="text-xs font-semibold">สถานะ</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono">1 – 30 วัน</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono">31 – 60 วัน</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono">61 – 90 วัน</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono">เกิน 90 วัน</TableHead>
                        <TableHead className="text-xs font-semibold text-right font-mono text-rose-600">รวม (Total)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {/* Receipt Voucher - Not Yet Due */}
                      <TableRow className="text-xs">
                        <TableCell rowSpan={2} className="font-semibold align-top border-r border-border">
                          ใบรับสินค้า (Receipt Voucher)
                        </TableCell>
                        <TableCell className="text-emerald-600 font-medium">ยังไม่ถึงกำหนด (Not Yet Due)</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.receipt_voucher.not_yet_due[0])}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.receipt_voucher.not_yet_due[1])}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.receipt_voucher.not_yet_due[2])}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.receipt_voucher.not_yet_due[3])}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-600">{formatCurrency(agingData.receipt_voucher.total_not_yet_due)}</TableCell>
                      </TableRow>
                      {/* Receipt Voucher - Over Due */}
                      <TableRow className="text-xs border-b-2 border-border">
                        <TableCell className="text-destructive font-medium">เกินกำหนด (Over Due)</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.receipt_voucher.over_due[0])}</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.receipt_voucher.over_due[1])}</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.receipt_voucher.over_due[2])}</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.receipt_voucher.over_due[3])}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-destructive">{formatCurrency(agingData.receipt_voucher.total_over_due)}</TableCell>
                      </TableRow>

                      {/* Cheque - Not Yet Due */}
                      <TableRow className="text-xs">
                        <TableCell rowSpan={2} className="font-semibold align-top border-r border-border">
                          เช็คจ่าย (Cheques)
                        </TableCell>
                        <TableCell className="text-emerald-600 font-medium">ยังไม่ถึงกำหนด (Not Yet Due)</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.cheque.not_yet_due[0])}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.cheque.not_yet_due[1])}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.cheque.not_yet_due[2])}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(agingData.cheque.not_yet_due[3])}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-600">{formatCurrency(agingData.cheque.total_not_yet_due)}</TableCell>
                      </TableRow>
                      {/* Cheque - Over Due */}
                      <TableRow className="text-xs border-b-2 border-border">
                        <TableCell className="text-destructive font-medium">เกินกำหนด (Over Due)</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.cheque.over_due[0])}</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.cheque.over_due[1])}</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.cheque.over_due[2])}</TableCell>
                        <TableCell className="text-right font-mono text-destructive">{formatCurrency(agingData.cheque.over_due[3])}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-destructive">{formatCurrency(agingData.cheque.total_over_due)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-xs text-muted-foreground">
              {loading ? "กำลังคำนวณอายุหนี้..." : "กรุณาเลือกผู้จำหน่าย"}
            </div>
          )}
        </TabsContent>

        {/* Tab 9: F11 - Cheque by Due Date (SCRDA06) */}
        <TabsContent value="cheques" className="flex-1 bg-card border-x border-b border-border rounded-b-lg p-3 m-0 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-foreground">รายการเช็คทั้งหมดเรียงตามวันครบกำหนด</span>
            <span className="font-mono font-bold text-rose-600 bg-rose-500/10 px-2 py-1 rounded border border-rose-500/20">
              ยอดเงินเช็ครวม: {formatCurrency(chequeTotalAmt)}
            </span>
          </div>
          <div className="flex-1 overflow-auto border border-border rounded-lg">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur z-10">
                <TableRow>
                  <TableHead className="w-[100px] text-xs font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-[60px] text-xs font-semibold text-center">Process</TableHead>
                  <TableHead className="w-[60px] text-xs font-semibold text-center">Status</TableHead>
                  <TableHead className="w-[60px] text-xs font-semibold text-center">Type</TableHead>
                  <TableHead className="w-[70px] text-xs font-semibold text-center">ธนาคาร</TableHead>
                  <TableHead className="w-[110px] text-xs font-semibold">เลขที่เช็ค</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">รหัสเอกสาร</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-[95px] text-xs font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-[80px] text-xs font-semibold">ประเภท</TableHead>
                  <TableHead className="w-[90px] text-xs font-semibold">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="w-[120px] text-xs font-semibold text-right font-mono text-rose-600">จำนวนเงินเช็ค</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cheques.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-40 text-center text-muted-foreground text-xs">
                      {loading ? "กำลังโหลดข้อมูลเช็ค..." : "ไม่พบรายการเช็ค"}
                    </TableCell>
                  </TableRow>
                ) : (
                  cheques.map((c, idx) => (
                    <TableRow key={idx} className="text-xs hover:bg-muted/40">
                      <TableCell className="font-mono font-bold text-foreground">{c.due_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{c.process_code || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{c.status_code || "-"}</TableCell>
                      <TableCell className="font-mono text-center">{c.payment_type || "-"}</TableCell>
                      <TableCell className="font-mono text-center font-semibold">{c.bank_code || "-"}</TableCell>
                      <TableCell className="font-mono font-bold">{c.cheque_no || "-"}</TableCell>
                      <TableCell className="font-mono">{c.doc_code || "-"}</TableCell>
                      <TableCell className="font-mono">{c.doc_no || "-"}</TableCell>
                      <TableCell className="font-mono">{c.doc_date_formatted || "-"}</TableCell>
                      <TableCell className="font-mono">{c.account_type || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold">{c.vendor_code || "-"}</TableCell>
                      <TableCell className="font-mono text-right font-bold text-rose-600">{formatCurrency(c.cheque_amount)}</TableCell>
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
          variant={activeTab === "vendors" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("vendors")}
        >
          ค้นหาชื่อ (F1)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "po-outstanding" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("po-outstanding")}
        >
          PO ค้างรับ (F2)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "po-statement" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("po-statement")}
        >
          PO สเตทเมนต์ (F3)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "fix-info" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("fix-info")}
        >
          ข้อมูลคงที่ (F5)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "outstanding" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("outstanding")}
        >
          หนี้ค้างชำระ (F6)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "statement" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("statement")}
        >
          สเตทเมนต์ (F7)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "summary" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("summary")}
        >
          สรุปยอด (F8)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "aging" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("aging")}
        >
          วิเคราะห์อายุหนี้ (F9)
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={() => {
            if (selectedVendorCode) fetchVendorDetails(selectedVendorCode, activeTab)
          }}
        >
          <RefreshCw className="mr-1 h-3 w-3" /> รีเฟรช (F10)
        </Button>
        <Button
          size="sm"
          variant={activeTab === "cheques" ? "default" : "outline"}
          className="h-7 text-xs px-2.5"
          onClick={() => setActiveTab("cheques")}
        >
          เช็คตามวัน (F11)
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
