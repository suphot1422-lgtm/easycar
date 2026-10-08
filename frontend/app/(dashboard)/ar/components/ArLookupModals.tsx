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
import { Search, RefreshCw, ChevronLeft, ChevronRight, Check, UserCheck, FileText, CreditCard, Printer } from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

// ─────────────────────────────────────────────────────────────────────────────
// 1. Customer Lookup Modal (BIKCM1 / BIKAM1)
// ─────────────────────────────────────────────────────────────────────────────
export interface CustomerLookupItem {
  customer_code: string
  customer_name: string
  customer_eng_name?: string
  customer_type?: string
  status?: string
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
      q.set("limit", String(PAGE_SIZE))
      q.set("offset", String((page - 1) * PAGE_SIZE))

      const res = await fetch(`/api/v1/ar/lookup/customers?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
      } else {
        setItems([])
        setTotal(0)
      }
    } catch (e) {
      console.error("Error fetching AR customers lookup:", e)
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [open, search, page])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (open) {
      setSearch("")
      setPage(1)
    }
  }, [open])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 gap-0 bg-background border-border shadow-2xl">
        <DialogHeader className="px-4 py-3 border-b border-border bg-muted/40">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" />
            <DialogTitle className="text-sm font-semibold text-foreground">
              ค้นหารหัสลูกหนี้ / ลูกค้า (F4 Customer Lookup)
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            ค้นหาจากฐานข้อมูลลูกค้า (BIKCM1) และสมุดลูกหนี้ (BIKAM1) สำหรับ บ.ระยองอีซูซุเซลส์ จก.
          </DialogDescription>
        </DialogHeader>

        {/* Toolbar */}
        <div className="p-3 border-b border-border bg-card flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหารหัสลูกหนี้ หรือชื่อภาษาไทย/อังกฤษ..."
              className="h-8 pl-8 text-xs bg-background"
              autoFocus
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
        <div className="flex-1 overflow-auto p-3">
          <div className="border border-border rounded overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border">
                  <TableHead className="w-12 text-center text-[11px] font-semibold">#</TableHead>
                  <TableHead className="w-28 text-center text-[11px] font-semibold">รหัสลูกหนี้</TableHead>
                  <TableHead className="text-[11px] font-semibold">ชื่อลูกค้า (ไทย)</TableHead>
                  <TableHead className="text-[11px] font-semibold">ชื่ออังกฤษ</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-semibold">สถานะ</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-semibold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-primary" />
                      กำลังค้นหาข้อมูลลูกหนี้...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลลูกหนี้ที่ตรงกับเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item, idx) => {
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
                        <TableCell className="text-muted-foreground py-1 text-[11px]">
                          {item.customer_eng_name || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-medium",
                              item.status === "ปกติ"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : "bg-slate-100 text-slate-700 border-slate-300"
                            )}
                          >
                            {item.status || "ปกติ"}
                          </Badge>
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
// 2. Invoice Lookup Modal (BIKAM1)
// ─────────────────────────────────────────────────────────────────────────────
export interface InvoiceLookupItem {
  doc_no: string
  doc_code: string
  doc_date: string
  due_date: string
  customer_code: string
  customer_name: string
  amount: number
  balance_amount: number
}

interface InvoiceLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (invoice: InvoiceLookupItem) => void
}

export function InvoiceLookupModal({
  open,
  onOpenChange,
  onSelect,
}: InvoiceLookupModalProps) {
  const [items, setItems] = useState<InvoiceLookupItem[]>([])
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
      q.set("company_code", "99")
      q.set("limit", String(PAGE_SIZE))
      q.set("offset", String((page - 1) * PAGE_SIZE))

      const res = await fetch(`/api/v1/ar/lookup/invoices?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
      } else {
        setItems([])
        setTotal(0)
      }
    } catch (e) {
      console.error("Error fetching AR invoices lookup:", e)
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [open, search, page])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (open) {
      setSearch("")
      setPage(1)
    }
  }, [open])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 gap-0 bg-background border-border shadow-2xl">
        <DialogHeader className="px-4 py-3 border-b border-border bg-muted/40">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <DialogTitle className="text-sm font-semibold text-foreground">
              ค้นหาใบแจ้งหนี้ / ใบกำกับภาษีลูกหนี้ (F4 Invoice Lookup)
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            ค้นหาจากฐานข้อมูลลูกหนี้คงค้าง (BIKAM1) บริษัท 99 — บ.ระยองอีซูซุเซลส์ จก.
          </DialogDescription>
        </DialogHeader>

        {/* Toolbar */}
        <div className="p-3 border-b border-border bg-card flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่เอกสาร, รหัสลูกหนี้ หรือชื่อลูกค้า..."
              className="h-8 pl-8 text-xs bg-background"
              autoFocus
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
        <div className="flex-1 overflow-auto p-3">
          <div className="border border-border rounded overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border">
                  <TableHead className="w-12 text-center text-[11px] font-semibold">#</TableHead>
                  <TableHead className="w-32 text-center text-[11px] font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">วันที่เอกสาร</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">รหัสลูกหนี้</TableHead>
                  <TableHead className="text-[11px] font-semibold">ชื่อลูกหนี้</TableHead>
                  <TableHead className="w-28 text-right text-[11px] font-semibold">จำนวนเงิน</TableHead>
                  <TableHead className="w-28 text-right text-[11px] font-semibold">ยอดคงเหลือ</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-semibold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-32 text-center text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-primary" />
                      กำลังค้นหาใบแจ้งหนี้...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-32 text-center text-xs text-muted-foreground">
                      ไม่พบใบแจ้งหนี้ที่ตรงกับเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow
                        key={item.doc_no}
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
                          {item.doc_no}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 py-1 text-[11px]">
                          {item.doc_date}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 py-1 text-[11px]">
                          {item.due_date}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {item.customer_code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground py-1 truncate max-w-[160px]">
                          {item.customer_name}
                        </TableCell>
                        <TableCell className="text-right font-mono font-medium py-1">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {formatCurrency(item.balance_amount)}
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
// 3. Cheque Lookup Modal (BIKRT2)
// ─────────────────────────────────────────────────────────────────────────────
export interface ChequeLookupItem {
  cheque_no: string
  cheque_ref: string
  bank_code: string
  received_date: string
  due_date: string
  customer_code: string
  customer_name: string
  amount: number
  status: string
}

interface ChequeLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (cheque: ChequeLookupItem) => void
}

export function ChequeLookupModal({
  open,
  onOpenChange,
  onSelect,
}: ChequeLookupModalProps) {
  const [items, setItems] = useState<ChequeLookupItem[]>([])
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
      q.set("company_code", "99")
      q.set("limit", String(PAGE_SIZE))
      q.set("offset", String((page - 1) * PAGE_SIZE))

      const res = await fetch(`/api/v1/ar/lookup/cheques?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
      } else {
        setItems([])
        setTotal(0)
      }
    } catch (e) {
      console.error("Error fetching AR cheques lookup:", e)
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [open, search, page])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  useEffect(() => {
    if (open) {
      setSearch("")
      setPage(1)
    }
  }, [open])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 gap-0 bg-background border-border shadow-2xl">
        <DialogHeader className="px-4 py-3 border-b border-border bg-muted/40">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            <DialogTitle className="text-sm font-semibold text-foreground">
              ค้นหาทะเบียนเช็ครับล่วงหน้า (F4 Cheque Lookup)
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            ค้นหาจากฐานข้อมูลเช็คเงินมัดจำและรับชำระลูกหนี้ (BIKRT2) บริษัท 99 — บ.ระยองอีซูซุเซลส์ จก.
          </DialogDescription>
        </DialogHeader>

        {/* Toolbar */}
        <div className="p-3 border-b border-border bg-card flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหาเลขที่เช็ค, ธนาคาร, รหัสลูกหนี้ หรือชื่อลูกค้า..."
              className="h-8 pl-8 text-xs bg-background"
              autoFocus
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
        <div className="flex-1 overflow-auto p-3">
          <div className="border border-border rounded overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/70">
                <TableRow className="h-7 border-b border-border">
                  <TableHead className="w-12 text-center text-[11px] font-semibold">#</TableHead>
                  <TableHead className="w-28 text-center text-[11px] font-semibold">เลขที่เช็ค</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-semibold">ธนาคาร</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">วันที่รับเช็ค</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">วันครบกำหนด</TableHead>
                  <TableHead className="w-24 text-center text-[11px] font-semibold">รหัสลูกหนี้</TableHead>
                  <TableHead className="text-[11px] font-semibold">ชื่อลูกหนี้</TableHead>
                  <TableHead className="w-28 text-right text-[11px] font-semibold">ยอดเงินหน้าเช็ค</TableHead>
                  <TableHead className="w-20 text-center text-[11px] font-semibold">สถานะ</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-semibold">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-32 text-center text-xs text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-primary" />
                      กำลังค้นหาเช็ค...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-32 text-center text-xs text-muted-foreground">
                      ไม่พบเช็คที่ตรงกับเงื่อนไข
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item, idx) => {
                    const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                    return (
                      <TableRow
                        key={item.cheque_no}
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
                          {item.cheque_no}
                        </TableCell>
                        <TableCell className="text-center font-mono font-semibold text-slate-700 py-1">
                          {item.bank_code || "-"}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 py-1 text-[11px]">
                          {item.received_date}
                        </TableCell>
                        <TableCell className="text-center font-mono text-slate-700 py-1 text-[11px]">
                          {item.due_date}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {item.customer_code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground py-1 truncate max-w-[140px]">
                          {item.customer_name}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 py-1">
                          {formatCurrency(item.amount)}
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-medium",
                              item.status === "ผ่านบัญชีแล้ว"
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : "bg-amber-50 text-amber-800 border-amber-300"
                            )}
                          >
                            {item.status}
                          </Badge>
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
// 4. Universal AR Voucher / Detail Modal with Isolated Iframe Print Engine
// ─────────────────────────────────────────────────────────────────────────────
interface ArVoucherModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  voucherType: "INVOICE" | "CHEQUE" | "STATEMENT" | "AGING" | "CONTROL"
  data: any
  programCode?: string
}

export function ArVoucherModal({
  open,
  onOpenChange,
  voucherType,
  data,
  programCode = "AR-VOUCHER",
}: ArVoucherModalProps) {
  if (!data) return null

  const isCheque = voucherType === "CHEQUE" || Boolean(data.cheque_no)
  const isStatement = voucherType === "STATEMENT" || Boolean(data.dr_amount !== undefined || data.cr_amount !== undefined)
  const isControl = voucherType === "CONTROL" || Boolean(data.mtd_invoices !== undefined)
  const isInvoice = !isCheque && !isStatement && !isControl

  const docTitle = isCheque
    ? "ใบสำคัญรับเช็ค / ทะเบียนเช็ค (A/R Cheque Voucher)"
    : isStatement
    ? "ใบแจ้งยอดความเคลื่อนไหวลูกหนี้ (A/R Movement Voucher)"
    : isControl
    ? "ใบสรุปการควบคุมยอดลูกหนี้ (A/R Summary Control Sheet)"
    : "ใบกำกับภาษี / ใบแจ้งหนี้ลูกหนี้ (A/R Invoice Voucher)"

  const docNo = data.doc_no || data.cheque_no || data.customer_code || "-"
  const docDate = data.doc_date || data.received_date || "-"
  const dueDate = data.due_date || "-"
  const custCode = data.customer_code || "-"
  const custName = data.customer_name || "-"
  const amount = Number(data.amount || data.dr_amount || data.total_balance || data.net_balance || data.mtd_invoices || 0)
  const balance = Number(data.balance_amount || data.net_balance || 0)

  // Isolated Iframe Print Engine
  const handlePrint = () => {
    const printId = "ar-isolated-print-iframe"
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
          <title>${docTitle} - ${docNo}</title>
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
            <div class="title">${docTitle}</div>
            <div class="meta">
              <span>รหัสโปรแกรม: ${programCode} (ISZLIB/ARSRC)</span>
              <span>วันที่พิมพ์: ${new Date().toLocaleDateString('th-TH')}</span>
            </div>
          </div>

          <table class="grid">
            <tr>
              <th style="width: 25%;">เลขที่เอกสาร / เช็ค</th>
              <td style="width: 25%; font-family: monospace; font-weight: bold;">${docNo}</td>
              <th style="width: 25%;">วันที่เอกสาร / รับเช็ค</th>
              <td style="width: 25%; font-family: monospace;">${docDate}</td>
            </tr>
            <tr>
              <th>รหัสลูกหนี้</th>
              <td style="font-family: monospace; font-weight: bold; color: #b91c1c;">${custCode}</td>
              <th>วันครบกำหนดชำระ</th>
              <td style="font-family: monospace;">${dueDate}</td>
            </tr>
            <tr>
              <th>ชื่อลูกค้า / ลูกหนี้</th>
              <td colspan="3" style="font-weight: bold;">${custName}</td>
            </tr>
            ${data.bank_code ? `
              <tr>
                <th>ธนาคาร</th>
                <td>${data.bank_code}</td>
                <th>อ้างอิงเช็ค</th>
                <td>${data.cheque_ref || '-'}</td>
              </tr>
            ` : ''}
            ${data.narration ? `
              <tr>
                <th>คำอธิบายรายการ</th>
                <td colspan="3">${data.narration}</td>
              </tr>
            ` : ''}
            <tr>
              <th>ยอดเงินรวม</th>
              <td class="amount">${formatCurrency(amount)} บาท</td>
              <th>ยอดคงค้างสุทธิ</th>
              <td class="amount" style="color: #b91c1c;">${formatCurrency(balance)} บาท</td>
            </tr>
          </table>

          <div class="signatures">
            <div class="sig-box">ผู้จัดทำ<br><br><br>(....................................)</div>
            <div class="sig-box">ผู้ตรวจสอบ<br><br><br>(....................................)</div>
            <div class="sig-box">ผู้จัดการแผนกบัญชี<br><br><br>(....................................)</div>
            <div class="sig-box">ผู้รับเงิน / ผู้รับมอบ<br><br><br>(....................................)</div>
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
      <DialogContent className="max-w-2xl bg-background border-border shadow-2xl p-0 gap-0 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center font-mono font-bold text-xs">
              AR
            </div>
            <div>
              <h2 className="text-sm font-semibold leading-tight">{docTitle}</h2>
              <div className="text-[11px] text-slate-300">
                99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สำนักงานใหญ่)
              </div>
            </div>
          </div>
          <Badge variant="outline" className="bg-white/10 text-white border-white/20 text-xs font-mono">
            {programCode}
          </Badge>
        </div>

        {/* Content Card */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Main Key-Value Box */}
          <div className="p-4 rounded-lg bg-card border border-border space-y-3">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground block text-[11px]">เลขที่เอกสาร / เช็ค:</span>
                <span className="font-mono font-bold text-sm text-primary">{docNo}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[11px]">วันที่เอกสาร / รับ:</span>
                <span className="font-mono font-semibold text-foreground">{docDate}</span>
              </div>
            </div>

            <div className="border-t border-border/60 pt-2 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-muted-foreground block text-[11px]">รหัสลูกหนี้:</span>
                <span className="font-mono font-bold text-red-700 dark:text-red-400">{custCode}</span>
              </div>
              <div>
                <span className="text-muted-foreground block text-[11px]">วันครบกำหนดชำระ:</span>
                <span className="font-mono font-semibold text-foreground">{dueDate}</span>
              </div>
            </div>

            <div className="border-t border-border/60 pt-2 text-xs">
              <span className="text-muted-foreground block text-[11px]">ชื่อลูกค้า / ลูกหนี้:</span>
              <span className="font-semibold text-foreground text-sm">{custName}</span>
            </div>

            {data.bank_code && (
              <div className="border-t border-border/60 pt-2 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground block text-[11px]">ธนาคาร:</span>
                  <span className="font-semibold text-foreground">{data.bank_code}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">อ้างอิงเช็ค:</span>
                  <span className="font-mono text-muted-foreground">{data.cheque_ref || "-"}</span>
                </div>
              </div>
            )}

            {data.narration && (
              <div className="border-t border-border/60 pt-2 text-xs">
                <span className="text-muted-foreground block text-[11px]">คำอธิบายรายการ:</span>
                <span className="text-foreground">{data.narration}</span>
              </div>
            )}

            {/* Financial Totals */}
            <div className="border-t border-border/60 pt-3 flex items-center justify-between bg-muted/40 p-3 rounded">
              <div>
                <span className="text-muted-foreground block text-[11px]">ยอดเงินเอกสาร:</span>
                <span className="text-base font-bold font-mono text-foreground">{formatCurrency(amount)} ฿</span>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground block text-[11px]">ยอดคงค้างสุทธิ:</span>
                <span className="text-base font-bold font-mono text-red-700 dark:text-red-400">
                  {formatCurrency(balance)} ฿
                </span>
              </div>
            </div>
          </div>

          {/* AS/400 Source Verification Tag */}
          <div className="text-[11px] text-muted-foreground/80 flex items-center justify-between px-1">
            <span>ฐานข้อมูล AS/400: iszdta."BIKAM1" / "BIKRT2"</span>
            <span>สถานะระบบ: เชื่อมต่อปกติ (Company 99)</span>
          </div>
        </div>

        {/* Action Footer */}
        <div className="px-5 py-3 border-t border-border bg-muted/30 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs px-3"
          >
            ปิดหน้าต่าง (Esc)
          </Button>

          <Button
            size="sm"
            onClick={handlePrint}
            className="h-8 text-xs px-3 bg-blue-600 hover:bg-blue-700 text-white font-medium"
          >
            <Printer className="h-3.5 w-3.5 mr-1.5" />
            พิมพ์เอกสาร (Ctrl+P)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
