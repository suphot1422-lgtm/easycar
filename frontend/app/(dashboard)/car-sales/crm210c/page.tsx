"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs"
import {
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Eye,
  CheckCircle2,
  FileText,
  DollarSign,
  Gift,
  Receipt,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

interface CarOrder {
  status: string | null
  order_no: number
  order_date: number
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string
  customer_code: string
  customer_name: string
  model_code: string
  model_name: string
  color_code: string
  chassis_no: string
  unit_price: number
  net_amount: number
  tax_amount: number
  down_payment: number
  finance_code: string
  terms_months: number
  interest_rate: number
  monthly_payment: number
  is_approved: boolean
  approved_date: number | null
  approved_date_formatted: string
  salesman_code: number
}

export default function CRM210CPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<CarOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)

  // Detail Modal state
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalLoading, setModalLoading] = useState(false)

  const fetchOrders = useCallback(async () => {
    setLoading(true)
    try {
      const url = new URL("/api/v1/car/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (statusFilter !== "ALL") {
        url.searchParams.set("status", statusFilter)
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch orders")
      const data = await res.json()
      setOrders(data.items || [])
    } catch (err) {
      console.error(err)
      setOrders([])
    } finally {
      setLoading(false)
    }
  }, [searchQuery, statusFilter])

  useEffect(() => {
    fetchOrders()
  }, [fetchOrders])

  useEffect(() => {
    setPage(1)
    setSelectedRowIndex(null)
  }, [searchQuery, statusFilter])

  // Open Detail Modal
  const handleOpenDetail = async (orderNo: number) => {
    setModalLoading(true)
    setModalOpen(true)
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to load details")
      const data = await res.json()
      setSelectedOrder(data)
    } catch (err) {
      console.error(err)
    } finally {
      setModalLoading(false)
    }
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchOrders])

  // Sorting
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => b.order_no - a.order_no)
  }, [orders])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedOrders.slice(start, start + PAGE_SIZE)
  }, [sortedOrders, page])

  const totalNetAmount = useMemo(() => {
    return sortedOrders.reduce((sum, o) => sum + (o.net_amount || 0), 0)
  }, [sortedOrders])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM210C",
      reportTitle: "แฟ้มใบขอซื้อรถยนต์ (Car Booking Orders)",
      params: {
        "บริษัท": "99",
        "สถานะ": statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "Y" ? "อนุมัติแล้ว" : "รออนุมัติ",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ใบขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถ",
        "สี",
        "เลขตัวถัง/คัสซี",
        "ราคารถ",
        "เงินดาวน์",
        "ยอดสุทธิ",
        "สถานะ",
      ],
      rows: sortedOrders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.model_code,
        o.color_code || "-",
        o.chassis_no || "-",
        o.unit_price,
        o.down_payment,
        o.net_amount,
        o.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ",
      ]),
      summary: {
        "จำนวนรายการ": `${sortedOrders.length} รายการ`,
        "มูลค่าสุทธิรวมทั้งสิ้น": totalNetAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">CRM210C</Badge>
          <span className="font-semibold text-sm">บันทึก/แก้ไข ใบขอซื้อรถยนต์ (Car Booking Orders)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400: BIKOM5 / BIKRT4 / BIKAM4]
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2 text-slate-600"
          onClick={fetchOrders}
          title="รีเฟรช (F10)"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
        </Button>
      </div>

      {/* Filter Row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่ขอซื้อ, ลูกค้า, รุ่นรถ, เลขคัสซี..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchOrders()
            }}
            className="h-7 pl-8 text-xs bg-background"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-7 px-2 border border-border rounded text-xs bg-background outline-none font-mono"
        >
          <option value="ALL">สถานะ: ทั้งหมด (All)</option>
          <option value="Y">สถานะ: อนุมัติแล้ว (Approved)</option>
          <option value="N">สถานะ: รออนุมัติ (Pending)</option>
        </select>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={fetchOrders}
        >
          ค้นหา (Enter)
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs px-2 text-muted-foreground"
          onClick={() => {
            setSearchQuery("")
            setStatusFilter("ALL")
          }}
        >
          ล้างตัวกรอง
        </Button>
      </div>

      {/* Main Table Area */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">#</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">เลขที่ขอซื้อ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center font-mono">วันที่</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">รหัสลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">รุ่นรถ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-16 text-center font-mono">สี</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 font-mono">เลขตัวถัง/คัสซี</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">ราคารถ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">เงินดาวน์</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-32 text-right font-mono text-emerald-700">ยอดสุทธิ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center">สถานะ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-16 text-center">ดู</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-48 text-center text-xs text-muted-foreground">
                    กำลังโหลดข้อมูลใบขอซื้อรถยนต์...
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={13} className="h-48 text-center text-xs text-muted-foreground">
                    ไม่พบข้อมูลใบขอซื้อรถยนต์
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((o, idx) => {
                  const absoluteIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === absoluteIdx
                  return (
                    <TableRow
                      key={idx}
                      onClick={() => setSelectedRowIndex(absoluteIdx)}
                      onDoubleClick={() => handleOpenDetail(o.order_no)}
                      className={cn(
                        "h-8 py-1 px-2.5 text-xs cursor-pointer border-b border-border/40 hover:bg-muted/40",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/30 font-medium"
                      )}
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {absoluteIdx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {o.order_no}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono">
                        {o.order_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-700 dark:text-slate-300">
                        {o.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[180px]">
                        {o.customer_name || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono">
                        {o.model_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono">
                        {o.color_code || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {o.chassis_no || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono">
                        {formatCurrency(o.unit_price)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono">
                        {formatCurrency(o.down_payment)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(o.net_amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] py-0 px-1.5",
                            o.is_approved
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-700 border-amber-200"
                          )}
                        >
                          {o.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0 text-slate-500 hover:text-blue-600"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDetail(o.order_no)
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* APM120 Single-line Sticky Footer */}
      <div className="sticky bottom-0 z-20 bg-background/95 backdrop-blur border-t border-border/80 px-3 py-1.5 flex items-center justify-between shadow-sm shrink-0">
        {/* Left: Summary */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <span className="text-slate-600">
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{sortedOrders.length}</strong> รายการ
          </span>
          <span className="text-slate-600">
            ยอดเงินสุทธิรวม: <strong className="text-emerald-700 dark:text-emerald-400">{formatCurrency(totalNetAmount)}</strong> บาท
          </span>
        </div>

        {/* Middle: Pagination */}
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
            onClick={() => router.push("/car-sales")}
            className="h-7 px-3 text-xs bg-slate-800 hover:bg-slate-900 text-white"
          >
            <LogOut className="h-3.5 w-3.5 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Order Detail Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto p-4">
          <DialogHeader className="pb-2 border-b border-border/60">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                ใบขอซื้อรถยนต์เลขที่: <span className="font-mono text-blue-700">{selectedOrder?.ORDOM5}</span>
              </span>
              {selectedOrder?.is_approved ? (
                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-xs">
                  อนุมัติขายแล้ว ({selectedOrder?.approved_date_formatted})
                </Badge>
              ) : (
                <Badge className="bg-amber-50 text-amber-700 border-amber-300 text-xs">
                  รอการอนุมัติขาย
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>

          {modalLoading || !selectedOrder ? (
            <div className="py-8 text-center text-xs text-muted-foreground">
              กำลังโหลดข้อมูลใบขอซื้อรถยนต์...
            </div>
          ) : (
            <Tabs defaultValue="general" className="w-full mt-2">
              <TabsList className="grid grid-cols-4 h-8 text-xs bg-muted/60 p-0.5">
                <TabsTrigger value="general" className="h-7 text-xs flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5" /> 1. ข้อมูลรถ/ลูกค้า
                </TabsTrigger>
                <TabsTrigger value="finance" className="h-7 text-xs flex items-center gap-1">
                  <DollarSign className="h-3.5 w-3.5" /> 2. การเงิน/ค่างวด
                </TabsTrigger>
                <TabsTrigger value="accessories" className="h-7 text-xs flex items-center gap-1">
                  <Gift className="h-3.5 w-3.5" /> 3. ของแถม/อุปกรณ์ ({selectedOrder.accessories?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="deposits" className="h-7 text-xs flex items-center gap-1">
                  <Receipt className="h-3.5 w-3.5" /> 4. มัดจำ/รับล่วงหน้า ({selectedOrder.deposits?.length || 0})
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: GENERAL */}
              <TabsContent value="general" className="space-y-3 pt-3 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-muted/30 p-3 rounded border border-border/60">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">รหัสลูกค้า:</span>
                    <span className="font-mono font-bold text-red-700 dark:text-red-400">
                      {selectedOrder.CNOOM5}
                    </span>
                    <span className="block font-medium text-foreground mt-0.5">{selectedOrder.customer_name}</span>
                    <span className="text-[11px] text-muted-foreground block">{selectedOrder.customer_address1}</span>
                    {selectedOrder.customer_tel && (
                      <span className="text-[11px] text-muted-foreground block">โทร: {selectedOrder.customer_tel}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">วันที่ขอซื้อ:</span>
                    <span className="font-mono font-bold">{selectedOrder.order_date_formatted}</span>
                    <span className="text-muted-foreground block text-[11px] mt-2">พนักงานขาย:</span>
                    <span className="font-mono font-bold">{selectedOrder.SMNOM5 || "-"}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-muted/20 p-3 rounded border border-border/60 font-mono">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">รุ่นรถ (Model):</span>
                    <span className="font-bold text-blue-700">{selectedOrder.PRDOM5}</span>
                    {selectedOrder.model_name && (
                      <span className="text-[11px] text-muted-foreground block">{selectedOrder.model_name}</span>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">สีรถ (Color):</span>
                    <span className="font-bold">{selectedOrder.COLOM5 || "-"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">เลขตัวถัง/คัสซี (Chassis):</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {selectedOrder.SEROM5 || "-"}
                    </span>
                  </div>
                </div>
              </TabsContent>

              {/* TAB 2: FINANCE */}
              <TabsContent value="finance" className="space-y-3 pt-3 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-muted/30 p-3 rounded border border-border/60 font-mono">
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">ราคารถ (Unit Price):</span>
                      <span className="font-bold">{formatCurrency(selectedOrder.unit_price)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">ภาษีมูลค่าเพิ่ม (VAT):</span>
                      <span>{formatCurrency(selectedOrder.tax_amount)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-1">
                      <span className="font-semibold">ราคาสุทธิ (Net Amount):</span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(selectedOrder.net_amount)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">เงินดาวน์ (Down Payment):</span>
                      <span className="font-bold text-blue-700">{formatCurrency(selectedOrder.down_payment)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">รหัสไฟแนนซ์:</span>
                      <span>{selectedOrder.FCDOM5 || "-"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">จำนวนงวด / ดอกเบี้ย:</span>
                      <span>
                        {selectedOrder.terms_months} งวด ({selectedOrder.interest_rate}%)
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-1">
                      <span className="font-semibold">ค่างวดต่อเดือน:</span>
                      <span className="font-bold text-blue-700">{formatCurrency(selectedOrder.monthly_payment)}</span>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* TAB 3: ACCESSORIES */}
              <TabsContent value="accessories" className="pt-3 text-xs">
                <div className="border border-border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 border-b border-border/80">
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-12 text-center">#</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold">รายการอุปกรณ์ตกแต่ง / ของแถม</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-32 font-mono">เลขตัวถัง</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-28 text-right font-mono">มูลค่า</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.accessories?.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                            ไม่มีรายการของแถมหรืออุปกรณ์ตกแต่ง
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedOrder.accessories?.map((acc: any, aIdx: number) => (
                          <TableRow key={aIdx} className="h-7 border-b border-border/40">
                            <TableCell className="h-7 py-1 px-2.5 text-center font-mono text-[11px]">{aIdx + 1}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5">{acc.detail}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 font-mono">{acc.chassis_no}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 text-right font-mono font-bold text-emerald-700">
                              {formatCurrency(acc.amount)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              {/* TAB 4: DEPOSITS */}
              <TabsContent value="deposits" className="pt-3 text-xs">
                <div className="border border-border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 border-b border-border/80">
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-12 text-center">#</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-28 font-mono">เลขที่ใบรับ</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-24 text-center font-mono">วันที่</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-20 text-center">ประเภท</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-24 font-mono">ธนาคาร</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold">หมายเหตุ</TableHead>
                        <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold w-28 text-right font-mono text-emerald-700">จำนวนเงิน</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.deposits?.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                            ไม่มีรายการเงินรับมัดจำล่วงหน้า
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedOrder.deposits?.map((dep: any, dIdx: number) => (
                          <TableRow key={dIdx} className="h-7 border-b border-border/40">
                            <TableCell className="h-7 py-1 px-2.5 text-center font-mono text-[11px]">{dIdx + 1}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 font-mono font-bold text-blue-700">{dep.deposit_doc_no}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 text-center font-mono">{dep.deposit_date_formatted}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 text-center font-mono">{dep.payment_type || "เงินสด"}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 font-mono">{dep.bank_code || "-"}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5">{dep.narration || "-"}</TableCell>
                            <TableCell className="h-7 py-1 px-2.5 text-right font-mono font-bold text-emerald-700">
                              {formatCurrency(dep.deposit_amount)}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            </Tabs>
          )}

          <div className="flex justify-end pt-3 border-t border-border/60 mt-3">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-3 text-xs"
              onClick={() => setModalOpen(false)}
            >
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
