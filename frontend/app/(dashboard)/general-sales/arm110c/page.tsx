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
  Package,
  Truck,
  Plus,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

interface SalesOrder {
  status: string | null
  order_no: number
  order_date: number
  order_date_formatted: string
  company_code: string
  branch_code: string
  department_code: string | null
  customer_code: string
  customer_name: string
  product_code: string | null
  product_name: string | null
  total_order_qty: number
  total_balance_qty: number
  total_amount: number
  is_approved: boolean
  is_cancelled: boolean
  item_count: number
  reference_note: string | null
  warehouse: string | null
}

export default function ARM110CPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<SalesOrder[]>([])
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
      const url = new URL("/api/v1/general-sales/orders", window.location.origin)
      url.searchParams.set("limit", "500")
      if (searchQuery.trim()) {
        url.searchParams.set("search", searchQuery.trim())
      }
      if (statusFilter !== "ALL") {
        url.searchParams.set("status", statusFilter)
      }

      const res = await fetch(url.toString())
      if (!res.ok) throw new Error("Failed to fetch")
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

  // Open detail modal
  const handleOpenDetail = async (orderNo: number) => {
    setModalLoading(true)
    setModalOpen(true)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}`)
      if (!res.ok) throw new Error("Failed to fetch order details")
      const data = await res.json()
      setSelectedOrder(data)
    } catch (err) {
      console.error(err)
      setSelectedOrder(null)
    } finally {
      setModalLoading(false)
    }
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (modalOpen) {
          setModalOpen(false)
        } else {
          router.push("/general-sales")
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        fetchOrders()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, modalOpen, fetchOrders])

  // Sorting
  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) =>
      as400SortCompare(String(a.order_no), String(b.order_no))
    )
  }, [orders])

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedOrders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return sortedOrders.slice(start, start + PAGE_SIZE)
  }, [sortedOrders, page])

  const totalNetAmount = useMemo(() => {
    return orders.reduce((sum, o) => sum + (o.total_amount || 0), 0)
  }, [orders])

  // Export Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ARM110C",
      reportTitle: "เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า (Customer Sales Orders)",
      params: { "บริษัท": "99", "สถานะ": statusFilter },
      headers: [
        "ลำดับ",
        "เลขที่คำสั่งซื้อ",
        "วันที่",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รหัสสินค้า",
        "จำนวนสั่ง",
        "คงค้าง",
        "ยอดเงินรวม",
        "สถานะ",
      ],
      rows: sortedOrders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.product_code || "-",
        o.total_order_qty,
        o.total_balance_qty,
        o.total_amount,
        o.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ",
      ]),
      summary: {
        "จำนวนรายการ": `${orders.length} รายการ`,
        "ยอดเงินรวม": totalNetAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">ARM110C</Badge>
          <span className="font-semibold text-sm">เปิดและพิมพ์ใบคำสั่งซื้อจากลูกค้า (Customer Sales Orders)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400: BIKOM1 / BIKOT1 / BIKCM1]
          </span>
        </div>
        <div className="flex items-center gap-1.5">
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
      </div>

      {/* Filter Row */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/10 shrink-0 text-xs">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="ค้นหาเลขที่คำสั่งซื้อ, ลูกค้า, สินค้า..."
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
          <option value="PENDING">สถานะ: รออนุมัติ (Pending)</option>
          <option value="APPROVED">สถานะ: อนุมัติแล้ว (Approved)</option>
          <option value="CANCELLED">สถานะ: ยกเลิก (Cancelled)</option>
        </select>

        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs px-2.5"
          onClick={fetchOrders}
        >
          ค้นหา (Enter)
        </Button>
        {(searchQuery || statusFilter !== "ALL") && (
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
        )}
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto p-2">
        <div className="border border-border rounded overflow-hidden bg-card">
          <Table>
            <TableHeader className="bg-muted/70">
              <TableRow className="h-7 border-b border-border/80">
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-12 text-center">#</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">เลขที่สั่งซื้อ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center font-mono">วันที่</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">รหัสลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">รหัสสินค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">จำนวนสั่ง</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">คงค้าง</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right">ยอดเงินรวม</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">สถานะ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-8 text-xs text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                    กำลังโหลดข้อมูลคำสั่งซื้อ...
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="text-center py-8 text-xs text-muted-foreground">
                    ไม่พบรายการคำสั่งซื้อจากลูกค้า
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((o, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  return (
                    <TableRow
                      key={o.order_no}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium"
                      )}
                      onClick={() => setSelectedRowIndex(globalIdx)}
                      onDoubleClick={() => handleOpenDetail(o.order_no)}
                    >
                      <TableCell className="h-8 py-1 px-2.5 text-center text-muted-foreground font-mono text-[11px]">
                        {globalIdx + 1}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-bold text-blue-700 dark:text-blue-400">
                        {o.order_no}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center font-mono text-slate-700">
                        {o.order_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-600">
                        {o.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[200px]" title={o.customer_name}>
                        {o.customer_name}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono text-slate-700">
                        {o.product_code || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-medium">
                        {o.total_order_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono text-amber-700">
                        {o.total_balance_qty.toLocaleString()}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-right font-mono font-semibold text-slate-800">
                        {formatCurrency(o.total_amount)}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Badge
                          variant={o.is_approved ? "default" : "secondary"}
                          className={cn(
                            "text-[10px] px-1.5 py-0 font-normal",
                            o.is_approved
                              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                              : o.is_cancelled
                              ? "bg-red-600 text-white"
                              : "bg-amber-100 text-amber-800"
                          )}
                        >
                          {o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิก" : "รออนุมัติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0 text-blue-600 hover:bg-blue-50"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleOpenDetail(o.order_no)
                          }}
                          title="ดูรายละเอียด"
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

      {/* APM120 Gold Standard Single-Line Sticky Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        <div className="flex items-center gap-4 text-muted-foreground">
          <span>
            จำนวน: <strong className="text-foreground font-mono">{orders.length}</strong> รายการ
          </span>
          <span>
            ยอดรวม:{" "}
            <strong className="text-emerald-700 font-mono font-semibold">
              {formatCurrency(totalNetAmount)}
            </strong>{" "}
            บาท
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-[11px] font-mono px-1">
            {page} / {totalPages}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 w-6 p-0 text-muted-foreground"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-slate-300"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5 text-slate-600" />
            พิมพ์รายงาน
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs px-2.5 gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            onClick={handleExportExcel}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            ส่งออก Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="default"
            className="h-7 text-xs px-3 gap-1 bg-slate-900 hover:bg-slate-800 text-white"
            onClick={() => router.push("/general-sales")}
          >
            <LogOut className="h-3.5 w-3.5" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* 3-Tab Detail Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto p-4 bg-background">
          <DialogHeader className="pb-2 border-b">
            <DialogTitle className="text-sm font-semibold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600" />
                ใบคำสั่งซื้อจากลูกค้าเลขที่:{" "}
                <strong className="font-mono text-blue-700">{selectedOrder?.header?.ORDOM1}</strong>
              </span>
              {selectedOrder?.header?.is_approved ? (
                <Badge className="bg-emerald-600 text-white font-normal text-xs">
                  อนุมัติแล้ว
                </Badge>
              ) : selectedOrder?.header?.is_cancelled ? (
                <Badge className="bg-red-600 text-white font-normal text-xs">
                  ยกเลิกแล้ว
                </Badge>
              ) : (
                <Badge variant="outline" className="text-amber-700 border-amber-300 font-normal text-xs">
                  รออนุมัติ
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>

          {modalLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
              กำลังโหลดรายละเอียดคำสั่งซื้อ...
            </div>
          ) : selectedOrder ? (
            <Tabs defaultValue="header" className="w-full">
              <TabsList className="grid grid-cols-3 h-8 text-xs mb-3">
                <TabsTrigger value="header" className="text-xs gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  1. ข้อมูลคำสั่งซื้อและลูกค้า
                </TabsTrigger>
                <TabsTrigger value="items" className="text-xs gap-1.5">
                  <Package className="h-3.5 w-3.5" />
                  2. รายการสินค้า ({selectedOrder.items?.length || 0})
                </TabsTrigger>
                <TabsTrigger value="deliveries" className="text-xs gap-1.5">
                  <Truck className="h-3.5 w-3.5" />
                  3. การส่งของ ({selectedOrder.deliveries?.length || 0})
                </TabsTrigger>
              </TabsList>

              {/* Tab 1: Header */}
              <TabsContent value="header" className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3 p-3 bg-muted/20 rounded border border-border/60">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">รหัสลูกค้า:</span>
                    <strong className="font-mono text-red-700 dark:text-red-400">
                      {selectedOrder.header.CNOOM1}
                    </strong>
                    <div className="font-medium text-slate-800 mt-0.5">
                      {selectedOrder.header.customer_name}
                    </div>
                    {selectedOrder.header.customer_address1 && (
                      <div className="text-muted-foreground text-[11px] mt-1">
                        {selectedOrder.header.customer_address1} {selectedOrder.header.customer_address2}
                      </div>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">วันที่คำสั่งซื้อ:</span>
                    <strong className="font-mono">{selectedOrder.header.order_date_formatted || "-"}</strong>
                    <div className="mt-2 text-muted-foreground text-[11px]">
                      บริษัท: <strong className="text-foreground">{selectedOrder.header.CMPOM1}</strong> | สาขา:{" "}
                      <strong className="text-foreground">{selectedOrder.header.BRNOM1}</strong>
                    </div>
                    <div className="text-muted-foreground text-[11px] mt-0.5">
                      ผู้บันทึก: <strong className="text-foreground">{selectedOrder.header.USROM1 || "SYSTEM"}</strong>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-muted/20 rounded border border-border/60 flex items-center justify-between">
                  <span className="text-muted-foreground">ยอดเงินคำสั่งซื้อรวม:</span>
                  <span className="text-base font-bold font-mono text-emerald-700">
                    {formatCurrency(selectedOrder.total_amount)} บาท
                  </span>
                </div>
              </TabsContent>

              {/* Tab 2: Items */}
              <TabsContent value="items" className="space-y-2 text-xs">
                <div className="border border-border rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/70">
                      <TableRow className="h-7 border-b">
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-10 text-center">#</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] font-mono">รหัสสินค้า</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px]">ชื่อสินค้า</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-center font-mono">คลัง</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">จำนวน</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">คงค้าง</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคา/หน่วย</TableHead>
                        <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ยอดรวม</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.items?.map((it: any, i: number) => (
                        <TableRow key={i} className="h-7 border-b">
                          <TableCell className="h-7 py-1 px-2 text-center font-mono text-[11px]">{it.seq_no}</TableCell>
                          <TableCell className="h-7 py-1 px-2 font-mono font-medium">{it.product_code}</TableCell>
                          <TableCell className="h-7 py-1 px-2">{it.product_name || "-"}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-center font-mono">{it.warehouse || "-"}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono">{it.order_qty}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono text-amber-700">{it.balance_qty}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono">{formatCurrency(it.unit_price)}</TableCell>
                          <TableCell className="h-7 py-1 px-2 text-right font-mono font-semibold">{formatCurrency(it.total_amount)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              {/* Tab 3: Deliveries */}
              <TabsContent value="deliveries" className="space-y-2 text-xs">
                {selectedOrder.deliveries?.length === 0 ? (
                  <div className="py-8 text-center text-muted-foreground text-xs">
                    ยังไม่มีประวัติการส่งสินค้าสำหรับคำสั่งซื้อนี้
                  </div>
                ) : (
                  <div className="border border-border rounded overflow-hidden">
                    <Table>
                      <TableHeader className="bg-muted/70">
                        <TableRow className="h-7 border-b">
                          <TableHead className="h-7 py-1 px-2 text-[11px] font-mono">เลขที่ใบส่งของ</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] text-center font-mono">วันที่ส่ง</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] font-mono">สินค้า</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-right">จำนวนส่ง</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">ราคา/หน่วย</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-24 text-right">มูลค่ารวม</TableHead>
                          <TableHead className="h-7 py-1 px-2 text-[11px] w-16 text-center font-mono">คลัง</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedOrder.deliveries?.map((d: any, i: number) => (
                          <TableRow key={i} className="h-7 border-b">
                            <TableCell className="h-7 py-1 px-2 font-mono font-bold text-blue-700">{d.delivery_no}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-center font-mono">{d.delivery_date_formatted || "-"}</TableCell>
                            <TableCell className="h-7 py-1 px-2 font-mono">{d.product_code}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-right font-mono font-medium">{d.shipped_qty}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-right font-mono">{formatCurrency(d.unit_price)}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-right font-mono font-semibold">{formatCurrency(d.total_amount)}</TableCell>
                            <TableCell className="h-7 py-1 px-2 text-center font-mono">{d.warehouse || "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          ) : null}

          <div className="flex justify-end pt-2 border-t">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setModalOpen(false)}>
              ปิดหน้าต่าง
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
