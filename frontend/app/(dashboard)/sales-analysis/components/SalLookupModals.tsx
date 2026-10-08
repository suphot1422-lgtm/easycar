"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Search, RefreshCw, ChevronLeft, ChevronRight, Check, Printer, UserCheck, Package, Building2, Car } from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

// ─────────────────────────────────────────────────────────────────────────────
// 1. Customer Lookup Modal (BIKCM1 / BIKSV1)
// ─────────────────────────────────────────────────────────────────────────────
export interface CustomerLookupItem {
  customer_code: string
  customer_name: string
  customer_type?: string
  contact_person?: string
  total_deals?: number
  total_revenue?: number
}

interface CustomerLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (customer: CustomerLookupItem) => void
}

export function CustomerLookupModal({
  open,
  onOpenChange,
  onSelect,
}: CustomerLookupModalProps) {
  const [items, setItems] = useState<CustomerLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const fetchData = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      q.set("limit", "100")

      const res = await fetch(`/api/v1/sal/lookup/customers?${q.toString()}`)
      if (res.ok) {
        const d = await res.json()
        const list = d.items || d || []
        setItems(list)
        setTotal(list.length)
      } else {
        // Fallback to customer general endpoint
        const fb = await fetch(`/api/v1/ar/lookup/customers?${q.toString()}`)
        if (fb.ok) {
          const d = await fb.json()
          const list = d.items || []
          setItems(list)
          setTotal(list.length)
        }
      }
    } catch (e) {
      console.error("Error loading customers:", e)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, search])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginated = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-background text-foreground border border-border shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-muted/50 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-blue-600" />
              <DialogTitle className="text-sm font-bold text-foreground">
                ค้นหารหัสลูกค้า (Customer Lookup - F4)
              </DialogTitle>
            </div>
            <Badge variant="outline" className="text-[11px] font-mono bg-slate-100 text-slate-800 border-slate-300">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </Badge>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            ค้นหาตามรหัสลูกค้า ชื่อบริษัท หรือชื่อบุคคล (iszdta.BIKCM1 / BIKSV1)
          </DialogDescription>
        </DialogHeader>

        {/* Toolbar */}
        <div className="p-3 border-b border-border bg-card flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="พิมพ์รหัส หรือชื่อลูกค้า..."
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 text-xs px-2.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto max-h-[380px] p-3">
          <div className="border border-border rounded overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border">
                  <TableHead className="w-12 text-center text-[11px] font-semibold">#</TableHead>
                  <TableHead className="w-28 text-center text-[11px] font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="text-[11px] font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">ประเภท</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">จำนวนคัน</TableHead>
                  <TableHead className="w-28 text-right text-[11px] font-semibold">ยอดซื้อรวม</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-semibold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-primary" />
                      กำลังค้นหาข้อมูลลูกค้า...
                    </TableCell>
                  </TableRow>
                ) : paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลลูกค้าที่ตรงกับเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((item, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow
                        key={item.customer_code}
                        onDoubleClick={() => {
                          onSelect(item)
                          onOpenChange(false)
                        }}
                        className="h-8 cursor-pointer hover:bg-muted/50 text-xs border-b border-border/50"
                      >
                        <TableCell className="text-center font-mono text-[11px] text-muted-foreground py-1">
                          {rowIdx}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {item.customer_code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground py-1">
                          {item.customer_name}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-600 py-1 text-[11px]">
                          {item.customer_type || "01"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 py-1">
                          {item.total_deals ? `${item.total_deals} คัน` : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                          {item.total_revenue ? formatCurrency(item.total_revenue) : "-"}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              onSelect(item)
                              onOpenChange(false)
                            }}
                            className="h-6 w-6 p-0 text-primary hover:bg-primary/10"
                          >
                            <Check className="h-3.5 w-3.5" />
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

        {/* Footer Pagination */}
        <div className="px-4 py-2 border-t border-border bg-muted/30 flex items-center justify-between text-xs text-muted-foreground">
          <div>
            รวม <span className="font-semibold text-foreground font-mono">{total}</span> รายการ
          </div>
          <div className="flex items-center gap-2">
            <span>
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Product / Model Lookup Modal (BIKPM1 / BIKSV1)
// ─────────────────────────────────────────────────────────────────────────────
export interface ProductLookupItem {
  product_code: string
  product_name: string
  product_type?: string
  total_units_sold?: number
  total_sales_amount?: number
}

interface ProductLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (product: ProductLookupItem) => void
}

export function ProductLookupModal({
  open,
  onOpenChange,
  onSelect,
}: ProductLookupModalProps) {
  const [items, setItems] = useState<ProductLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)

  const fetchData = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      q.set("limit", "100")

      const res = await fetch(`/api/v1/sal/lookup/products?${q.toString()}`)
      if (res.ok) {
        const d = await res.json()
        const list = d.items || d || []
        setItems(list)
        setTotal(list.length)
      }
    } catch (e) {
      console.error("Error loading products:", e)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, search])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginated = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-background text-foreground border border-border shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-muted/50 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-emerald-600" />
              <DialogTitle className="text-sm font-bold text-foreground">
                ค้นหารหัสรุ่นสินค้า (Product & Model Lookup - F4)
              </DialogTitle>
            </div>
            <Badge variant="outline" className="text-[11px] font-mono bg-slate-100 text-slate-800 border-slate-300">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </Badge>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            ค้นหาตามรหัสรุ่นสินค้า หรือชื่อทางการค้า (iszdta.BIKPM1 / BIKSV1)
          </DialogDescription>
        </DialogHeader>

        {/* Toolbar */}
        <div className="p-3 border-b border-border bg-card flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="พิมพ์รหัสรุ่น หรือชื่อรุ่นสินค้า..."
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={loading}
            className="h-8 text-xs px-2.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            รีเฟรช
          </Button>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto max-h-[380px] p-3">
          <div className="border border-border rounded overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border">
                  <TableHead className="w-12 text-center text-[11px] font-semibold">#</TableHead>
                  <TableHead className="w-32 text-center text-[11px] font-semibold">รหัสรุ่นสินค้า</TableHead>
                  <TableHead className="text-[11px] font-semibold">ชื่อรุ่นสินค้า / รายละเอียด</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">ยอดขาย (คัน)</TableHead>
                  <TableHead className="w-32 text-right text-[11px] font-semibold">ยอดขายรวม</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-semibold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-primary" />
                      กำลังค้นหาข้อมูลรุ่นสินค้า...
                    </TableCell>
                  </TableRow>
                ) : paginated.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลสินค้าที่ตรงกับเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((item, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow
                        key={item.product_code}
                        onDoubleClick={() => {
                          onSelect(item)
                          onOpenChange(false)
                        }}
                        className="h-8 cursor-pointer hover:bg-muted/50 text-xs border-b border-border/50"
                      >
                        <TableCell className="text-center font-mono text-[11px] text-muted-foreground py-1">
                          {rowIdx}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-primary py-1">
                          {item.product_code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground py-1">
                          {item.product_name}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 py-1">
                          {item.total_units_sold ? `${item.total_units_sold} คัน` : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1">
                          {item.total_sales_amount ? formatCurrency(item.total_sales_amount) : "-"}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              onSelect(item)
                              onOpenChange(false)
                            }}
                            className="h-6 w-6 p-0 text-primary hover:bg-primary/10"
                          >
                            <Check className="h-3.5 w-3.5" />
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

        {/* Footer Pagination */}
        <div className="px-4 py-2 border-t border-border bg-muted/30 flex items-center justify-between text-xs text-muted-foreground">
          <div>
            รวม <span className="font-semibold text-foreground font-mono">{total}</span> รายการ
          </div>
          <div className="flex items-center gap-2">
            <span>
              หน้า {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Universal Sales Deal Voucher Modal with Isolated Iframe Print Engine
// ─────────────────────────────────────────────────────────────────────────────
export interface SalVoucherModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: any
  programCode?: string
}

export function SalVoucherModal({
  open,
  onOpenChange,
  data,
  programCode = "SAR110C",
}: SalVoucherModalProps) {
  if (!data) return null

  const docNo = data.doc_no || data.RNOSV1 || "-"
  const saleDate = data.sale_date || data.doc_date || data.SDTSV1 || "-"
  const deliveryDate = data.delivery_date || data.DDTSV1 || "-"
  const serialNo = data.serial_no || data.chassis_no || data.SERSV1 || "-"
  const productCode = data.product_code || data.model_code || data.PRDSV1 || "-"
  const productName = data.product_name || data.model_name || "-"
  const colorName = data.color_name || data.color_code || data.COLSV1 || "-"
  const customerCode = data.customer_code || data.CNOSV1 || "-"
  const customerName = data.customer_name || data.TNMSV1 || "-"
  const salesmanName = data.salesman || data.salesman_name || data.SHPSV1 || "-"
  const deptCode = data.dept_code || data.DEPSV1 || "11"
  const branchCode = data.branch_code || data.BRNSV1 || "00"

  const qty = Number(data.qty || data.total_qty || data.actual_qty || 1)
  const salesAmount = Number(data.sales_amount || data.net_sales || data.actual_amount || data.ytd_amount || data.mtd_amount || data.AT1SV1 || 0)
  const costAmount = Number(data.cost || data.cost_amount || data.AC1SV1 || 0)
  const grossProfit = Number(data.gross_margin || data.gross_profit || (salesAmount > costAmount ? salesAmount - costAmount : 0))
  const gpPct = Number(data.gp_pct || (salesAmount > 0 && grossProfit > 0 ? (grossProfit / salesAmount) * 100 : 0))

  const netAmount = Number(data.net_amount || (salesAmount > 0 ? salesAmount / 1.07 : 0))
  const vatAmount = Number(data.vat_amount || (salesAmount > 0 ? salesAmount - netAmount : 0))

  // Isolated Iframe Print Engine
  const handlePrint = () => {
    const printId = "sal-isolated-print-iframe"
    let iframe = document.getElementById(printId) as HTMLIFrameElement
    if (!iframe) {
      iframe = document.createElement("iframe")
      iframe.id = printId
      iframe.style.position = "fixed"
      iframe.style.right = "0"
      iframe.style.bottom = "0"
      iframe.style.width = "0"
      iframe.style.height = "0"
      iframe.style.border = "none"
      document.body.appendChild(iframe)
    }

    const doc = iframe.contentWindow?.document
    if (!doc) return

    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>ใบสำคัญการขายรถยนต์และวิเคราะห์กำไร - ${docNo}</title>
          <style>
            @page { size: A4 portrait; margin: 15mm 15mm 15mm 15mm; }
            body { font-family: 'Sarabun', 'Cordia New', sans-serif; font-size: 13px; color: #111; margin: 0; padding: 0; line-height: 1.5; }
            .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 8px; margin-bottom: 12px; }
            .company { font-size: 16px; font-weight: bold; }
            .title { font-size: 18px; font-weight: bold; margin: 4px 0; color: #1e3a8a; }
            .meta { font-size: 11px; color: #555; display: flex; justify-content: space-between; }
            .grid { width: 100%; border-collapse: collapse; margin-top: 10px; }
            .grid th, .grid td { border: 1px solid #ccc; padding: 6px 10px; font-size: 12px; }
            .grid th { background-color: #f1f5f9; font-weight: bold; text-align: left; }
            .amount { font-family: monospace; font-size: 14px; font-weight: bold; text-align: right; }
            .signatures { margin-top: 40px; display: flex; justify-content: space-between; text-align: center; }
            .sig-box { width: 22%; border-top: 1px dashed #444; padding-top: 6px; font-size: 11px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="company">บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)</div>
            <div class="title">ใบสำคัญการขายรถยนต์และวิเคราะห์กำไร (Sales Deal & Profit Voucher)</div>
            <div class="meta">
              <span>รหัสโปรแกรม: ${programCode} (ISZLIB/SALSRC)</span>
              <span>วันที่พิมพ์: ${new Date().toLocaleDateString('th-TH')}</span>
            </div>
          </div>

          <table class="grid">
            <tr>
              <th style="width: 25%;">เลขที่เอกสาร / บิลขาย</th>
              <td style="width: 25%; font-family: monospace; font-weight: bold; color: #1e3a8a;">${docNo}</td>
              <th style="width: 25%;">วันที่ขาย</th>
              <td style="width: 25%; font-family: monospace;">${saleDate}</td>
            </tr>
            <tr>
              <th>เลขคัสซี / ตัวถัง (Chassis No.)</th>
              <td style="font-family: monospace; font-weight: bold; color: #b91c1c;">${serialNo}</td>
              <th>วันส่งมอบรถ</th>
              <td style="font-family: monospace;">${deliveryDate}</td>
            </tr>
            <tr>
              <th>รหัสรุ่นสินค้า</th>
              <td style="font-family: monospace; font-weight: bold;">${productCode}</td>
              <th>ชื่อรุ่นสินค้า</th>
              <td><strong>${productName}</strong></td>
            </tr>
            <tr>
              <th>รหัสลูกค้า</th>
              <td style="font-family: monospace; color: #b91c1c; font-weight: bold;">${customerCode}</td>
              <th>ชื่อลูกค้า</th>
              <td>${customerName}</td>
            </tr>
            <tr>
              <th>พนักงานขาย / ที่ปรึกษาการขาย</th>
              <td>${salesmanName}</td>
              <th>แผนก / สาขา</th>
              <td>แผนก ${deptCode} (สาขา ${branchCode})</td>
            </tr>
            <tr>
              <th>สีรถยนต์</th>
              <td>${colorName}</td>
              <th>จำนวนจำหน่าย</th>
              <td style="font-family: monospace; font-weight: bold;">${qty} คัน</td>
            </tr>
            <tr>
              <th>ยอดขายก่อนภาษีมูลค่าเพิ่ม</th>
              <td class="amount">${formatCurrency(netAmount)}</td>
              <th>ภาษีมูลค่าเพิ่ม (VAT 7%)</th>
              <td class="amount">${formatCurrency(vatAmount)}</td>
            </tr>
            <tr style="background-color: #f8fafc;">
              <th style="font-size: 13px;">ยอดรวมเงินขายทั้งสิ้น</th>
              <td class="amount" style="font-size: 15px; color: #1e3a8a;">${formatCurrency(salesAmount)} บาท</td>
              <th>ราคาทุนตามบัญชี</th>
              <td class="amount">${costAmount > 0 ? formatCurrency(costAmount) + " บาท" : "-"}</td>
            </tr>
            ${costAmount > 0 ? `
            <tr style="background-color: #ecfdf5;">
              <th>กำไรขั้นต้น (Gross Profit)</th>
              <td class="amount" style="color: #065f46; font-size: 14px;">${formatCurrency(grossProfit)} บาท</td>
              <th>อัตรากำไรขั้นต้น (GP %)</th>
              <td class="amount" style="color: #065f46; font-size: 14px;">${gpPct.toFixed(2)} %</td>
            </tr>
            ` : ""}
          </table>

          <div class="signatures">
            <div class="sig-box">
              <br/><br/>
              (................................................)<br/>
              ผู้จัดทำเอกสาร
            </div>
            <div class="sig-box">
              <br/><br/>
              (................................................)<br/>
              พนักงานขาย
            </div>
            <div class="sig-box">
              <br/><br/>
              (................................................)<br/>
              ผู้ตรวจสอบบัญชี
            </div>
            <div class="sig-box">
              <br/><br/>
              (................................................)<br/>
              ผู้จัดการฝ่ายขาย
            </div>
          </div>
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
    }, 250)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-background text-foreground border border-border shadow-2xl p-0 overflow-hidden">
        {/* Header */}
        <DialogHeader className="px-5 py-3.5 bg-gradient-to-r from-blue-900 to-indigo-900 text-white flex flex-row items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Car className="h-5 w-5 text-blue-300" />
              <DialogTitle className="text-base font-bold text-white">
                ใบสำคัญการขายรถยนต์และวิเคราะห์กำไร (Sales Deal Voucher)
              </DialogTitle>
              <Badge variant="outline" className="text-[10px] bg-white/10 text-white border-white/20 font-mono">
                {programCode}
              </Badge>
            </div>
            <DialogDescription className="text-xs text-blue-200 mt-0.5">
              ISZLIB/SALSRC (iszdta.BIKSV1) | 99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
            </DialogDescription>
          </div>
          <Button
            size="sm"
            onClick={handlePrint}
            className="h-8 text-xs px-3 bg-white text-blue-900 hover:bg-blue-50 font-bold shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-1.5 text-blue-800" />
            พิมพ์เอกสาร (Print)
          </Button>
        </DialogHeader>

        {/* Content */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto bg-card">
          {/* Section 1: Deal & Vehicle Attributes */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-muted/40 p-3.5 rounded border border-border space-y-2">
              <div className="text-[11px] font-semibold text-primary uppercase tracking-wide flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5" />
                ข้อมูลเอกสารและตัวรถ
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-muted-foreground">เลขที่เอกสาร / บิล:</span>
                <span className="font-mono font-bold text-primary">{docNo}</span>

                <span className="text-muted-foreground">วันที่ขาย:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{saleDate}</span>

                <span className="text-muted-foreground">วันส่งมอบรถ:</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">{deliveryDate}</span>

                <span className="text-muted-foreground">เลขคัสซี / ตัวถัง:</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400 break-all">{serialNo}</span>

                <span className="text-muted-foreground">รหัสรุ่นสินค้า:</span>
                <span className="font-mono font-bold">{productCode}</span>

                <span className="text-muted-foreground">ชื่อรุ่นสินค้า:</span>
                <span className="font-medium text-foreground">{productName}</span>

                <span className="text-muted-foreground">สีตัวถัง:</span>
                <span className="text-slate-700 dark:text-slate-300">{colorName}</span>

                <span className="text-muted-foreground">จำนวน:</span>
                <span className="font-mono font-bold">{qty} คัน</span>
              </div>
            </div>

            <div className="bg-muted/40 p-3.5 rounded border border-border space-y-2">
              <div className="text-[11px] font-semibold text-primary uppercase tracking-wide flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                ข้อมูลลูกค้าและฝ่ายขาย
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-muted-foreground">รหัสลูกค้า:</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400">{customerCode}</span>

                <span className="text-muted-foreground">ชื่อลูกค้า:</span>
                <span className="font-medium text-foreground">{customerName}</span>

                <span className="text-muted-foreground">พนักงานขาย:</span>
                <span className="text-foreground">{salesmanName}</span>

                <span className="text-muted-foreground">แผนก:</span>
                <span className="font-mono">แผนก {deptCode}</span>

                <span className="text-muted-foreground">สาขา:</span>
                <span className="font-mono">สาขา {branchCode}</span>

                <span className="text-muted-foreground">บริษัท:</span>
                <span className="font-medium">99 — ระยองอีซูซุเซลส์</span>
              </div>
            </div>
          </div>

          {/* Section 2: Financial & Profit Breakdown */}
          <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span>สรุปยอดเงินขายและการวิเคราะห์กำไรขาดทุน (Financial & Profit Breakdown)</span>
              <Badge variant="outline" className="bg-emerald-50 text-emerald-800 border-emerald-300 text-[10px]">
                VAT 7% INCLUDED
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-muted-foreground">ยอดก่อนภาษี</div>
                <div className="text-sm font-mono font-bold text-foreground mt-0.5">
                  {formatCurrency(netAmount)}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-800 p-2.5 rounded border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-muted-foreground">ภาษีมูลค่าเพิ่ม (VAT 7%)</div>
                <div className="text-sm font-mono font-bold text-foreground mt-0.5">
                  {formatCurrency(vatAmount)}
                </div>
              </div>

              <div className="bg-blue-50 dark:bg-blue-950/50 p-2.5 rounded border border-blue-200 dark:border-blue-800">
                <div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">ยอดขายรวมสุทธิ</div>
                <div className="text-base font-mono font-bold text-blue-700 dark:text-blue-400 mt-0.5">
                  {formatCurrency(salesAmount)}
                </div>
              </div>

              <div className="bg-emerald-50 dark:bg-emerald-950/50 p-2.5 rounded border border-emerald-200 dark:border-emerald-800">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">กำไรขั้นต้น (GP)</div>
                <div className="text-base font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {grossProfit > 0 ? `${formatCurrency(grossProfit)} (${gpPct.toFixed(1)}%)` : "-"}
                </div>
              </div>
            </div>

            {costAmount > 0 && (
              <div className="flex items-center justify-between text-xs text-muted-foreground px-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                <span>ราคาทุนตามบัญชี (Cost Amount):</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  {formatCurrency(costAmount)} บาท
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border bg-muted/40 flex items-center justify-between">
          <div className="text-xs text-muted-foreground">
            ดับเบิลคลิกแถวในตารางเพื่อเปิดดูรายละเอียด หรือกดปุ่มสั่งพิมพ์ A4
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs px-3"
            >
              ปิดหน้าต่าง
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="h-8 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium"
            >
              <Printer className="h-3.5 w-3.5 mr-1" />
              พิมพ์เอกสาร (Print)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
