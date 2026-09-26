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
  XCircle,
} from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"

const PAGE_SIZE = 12

export default function ARM120CPage() {
  const router = useRouter()
  const [orders, setOrders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [page, setPage] = useState(1)
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null)
  const [actionLoadingNo, setActionLoadingNo] = useState<number | null>(null)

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

  // Handle Approve
  const handleApprove = async (orderNo: number) => {
    if (!confirm(`ยืนยันการอนุมัติคำสั่งซื้อเลขที่ ${orderNo} ใช่หรือไม่?`)) return
    setActionLoadingNo(orderNo)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved_by: "Admin" }),
      })
      if (!res.ok) throw new Error("Approval failed")
      alert(`อนุมัติคำสั่งซื้อเลขที่ ${orderNo} สำเร็จ`)
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setActionLoadingNo(null)
    }
  }

  // Handle Cancel
  const handleCancel = async (orderNo: number) => {
    if (!confirm(`ต้องการยกเลิกคำสั่งซื้อเลขที่ ${orderNo} ใช่หรือไม่?`)) return
    setActionLoadingNo(orderNo)
    try {
      const res = await fetch(`/api/v1/general-sales/orders/${orderNo}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelled_by: "Admin", reason: "Cancelled by User" }),
      })
      if (!res.ok) throw new Error("Cancel failed")
      alert(`ยกเลิกคำสั่งซื้อเลขที่ ${orderNo} เรียบร้อย`)
      fetchOrders()
    } catch (err: any) {
      alert(`เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setActionLoadingNo(null)
    }
  }

  // Keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/general-sales")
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

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ARM120C",
      reportTitle: "อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า (Sales Order Approval)",
      params: { "บริษัท": "99", "สถานะ": statusFilter },
      headers: ["ลำดับ", "เลขที่คำสั่งซื้อ", "วันที่", "รหัสลูกค้า", "ชื่อลูกค้า", "ยอดเงินรวม", "สถานะ"],
      rows: sortedOrders.map((o, idx) => [
        idx + 1,
        o.order_no,
        o.order_date_formatted || "-",
        o.customer_code,
        o.customer_name || "-",
        o.total_amount,
        o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิกแล้ว" : "รออนุมัติ",
      ]),
      summary: { "จำนวนรายการ": `${orders.length} รายการ`, "ยอดเงินรวม": totalNetAmount },
    })
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-background text-foreground">
      {/* Header Banner */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/60 bg-muted/20 shrink-0">
        <div className="flex items-center gap-2">
          <Badge className="font-mono text-xs bg-slate-800 text-white hover:bg-slate-700">ARM120C</Badge>
          <span className="font-semibold text-sm">อนุมัติหรือพิมพ์ใหม่หรือยกเลิกใบคำสั่งซื้อจากลูกค้า (Approval Workflow)</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">
            [AS/400: BIKOM1 / BIKOT1]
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
          <option value="ALL">แสดง: ทั้งหมด (All Statuses)</option>
          <option value="PENDING">แสดง: รออนุมัติ (Pending)</option>
          <option value="APPROVED">แสดง: อนุมัติแล้ว (Approved)</option>
          <option value="CANCELLED">แสดง: ยกเลิกแล้ว (Cancelled)</option>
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
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">เลขที่คำสั่งซื้อ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-center font-mono">วันที่</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 font-mono">รหัสลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700">ชื่อลูกค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 font-mono">รหัสสินค้า</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-20 text-right">จำนวนสั่ง</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-28 text-right">ยอดเงินรวม</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-24 text-center">สถานะ</TableHead>
                <TableHead className="h-7 py-1 px-2.5 text-[11px] font-semibold text-slate-700 w-36 text-center">การดำเนินการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-xs text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin inline-block mr-1.5" />
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-xs text-muted-foreground">
                    ไม่พบรายการคำสั่งซื้อ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedOrders.map((o, idx) => {
                  const globalIdx = (page - 1) * PAGE_SIZE + idx
                  const isSelected = selectedRowIndex === globalIdx
                  const isActing = actionLoadingNo === o.order_no
                  return (
                    <TableRow
                      key={o.order_no}
                      className={cn(
                        "h-8 border-b border-border/40 text-xs transition-colors hover:bg-muted/40 cursor-pointer",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium"
                      )}
                      onClick={() => setSelectedRowIndex(globalIdx)}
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
                          {o.is_approved ? "อนุมัติแล้ว" : o.is_cancelled ? "ยกเลิกแล้ว" : "รออนุมัติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="h-8 py-1 px-2 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {!o.is_approved && !o.is_cancelled && (
                            <Button
                              size="sm"
                              variant="default"
                              className="h-6 text-[10px] px-2 bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleApprove(o.order_no)
                              }}
                              disabled={isActing}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              อนุมัติ
                            </Button>
                          )}
                          {!o.is_cancelled && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 text-[10px] px-2 text-red-600 hover:bg-red-50 border-red-200 gap-1"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleCancel(o.order_no)
                              }}
                              disabled={isActing}
                            >
                              <XCircle className="h-3 w-3" />
                              ยกเลิก
                            </Button>
                          )}
                          {o.is_approved && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 text-[10px] px-2 text-slate-600 gap-1"
                              onClick={() => window.print()}
                              title="พิมพ์ใหม่"
                            >
                              <Printer className="h-3 w-3" />
                              พิมพ์ใหม่
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-3 py-1.5 border-t border-border/80 bg-muted/40 shrink-0 text-xs select-none">
        <div className="flex items-center gap-4 text-muted-foreground">
          <span>
            จำนวน: <strong className="text-foreground font-mono">{orders.length}</strong> รายการ
          </span>
          <span>
            ยอดเงินสุทธิรวม:{" "}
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
    </div>
  )
}
