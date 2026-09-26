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
  Search,
  RefreshCw,
  Printer,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

export default function CRM230CPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("N") // Default to Pending Approval
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [approvingNo, setApprovingNo] = useState<number | null>(null)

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

  // Handle Approve
  const handleApprove = async (orderNo: number) => {
    if (!confirm(`ยืนยันการอนุมัติการขายรถยนต์ เลขที่ ${orderNo} ใช่หรือไม่?`)) return
    setApprovingNo(orderNo)
    try {
      const res = await fetch(`/api/v1/car/orders/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved_by: "Admin" }),
      })
      if (!res.ok) throw new Error("Approval failed")
      alert(`อนุมัติใบขอซื้อรถยนต์เลขที่ ${orderNo} สำเร็จ`)
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setApprovingNo(null)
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

  // Pagination
  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE))
  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return orders.slice(start, start + PAGE_SIZE)
  }, [orders, page])

  const totalNetAmount = useMemo(() => {
    return orders.reduce((sum, o) => sum + (o.net_amount || 0), 0)
  }, [orders])

  // Export to Excel
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "CRM230C",
      reportTitle: "การอนุมัติขายรถยนต์ (Car Sales Approvals)",
      params: {
        "บริษัท": "99",
        "สถานะ": statusFilter === "ALL" ? "ทั้งหมด" : statusFilter === "Y" ? "อนุมัติแล้ว" : "รออนุมัติ",
        "คำค้นหา": searchQuery || "ทั้งหมด",
      },
      headers: [
        "ลำดับ",
        "เลขที่ขอซื้อ",
        "วันที่ขอซื้อ",
        "รหัสลูกค้า",
        "ชื่อลูกค้า",
        "รุ่นรถ",
        "เลขตัวถัง/คัสซี",
        "ราคารถ",
        "เงินดาวน์",
        "ยอดสุทธิ",
        "สถานะ",
      ],
      rows: orders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.model_code,
        o.chassis_no || "-",
        o.unit_price,
        o.down_payment,
        o.net_amount,
        o.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ",
      ]),
      summary: {
        "จำนวนรายการ": `${orders.length} รายการ`,
        "มูลค่าสุทธิรวมทั้งสิ้น": totalNetAmount,
      },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">CRM230C</Badge>
          <span className="font-semibold text-sm">บันทึก การอนุมัติขายรถยนต์ (Car Sales Approval Workflow)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400: BIKOM5 / BIKRT4]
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
          <option value="N">แสดง: รอการอนุมัติขาย (Pending)</option>
          <option value="Y">แสดง: อนุมัติขายแล้ว (Approved)</option>
          <option value="ALL">แสดง: ทั้งหมด (All Statuses)</option>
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
            setStatusFilter("N")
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
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 font-mono">เลขตัวถัง/คัสซี</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right font-mono">เงินดาวน์</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-32 text-right font-mono text-emerald-700">ยอดเงินสุทธิ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">สถานะ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-center">การอนุมัติ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-48 text-center text-xs text-muted-foreground">
                    กำลังโหลดข้อมูลการอนุมัติขายรถยนต์...
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-48 text-center text-xs text-muted-foreground">
                    ไม่พบรายการที่รอการอนุมัติขาย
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
                      className={cn(
                        "h-8 py-1 px-2.5 text-xs border-b border-border/40 hover:bg-muted/40",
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
                      <TableCell className="h-8 py-1 px-2.5 font-mono">
                        {o.customer_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 truncate max-w-[180px]">
                        {o.customer_name || "-"}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono">
                        {o.model_code}
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2.5 font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {o.chassis_no || "-"}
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
                        {o.is_approved ? (
                          <span className="text-[11px] text-emerald-600 font-mono">
                            {o.approved_date_formatted}
                          </span>
                        ) : (
                          <Button
                            size="sm"
                            className="h-6 px-2 text-[11px] bg-emerald-700 hover:bg-emerald-800 text-white"
                            disabled={approvingNo === o.order_no}
                            onClick={(e) => {
                              e.stopPropagation()
                              handleApprove(o.order_no)
                            }}
                          >
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            อนุมัติขาย
                          </Button>
                        )}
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
            จำนวน: <strong className="text-slate-900 dark:text-slate-100">{orders.length}</strong> รายการ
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
    </div>
  )
}
