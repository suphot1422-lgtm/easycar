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
import { Search, RefreshCw, ChevronLeft, ChevronRight, Check, Car, User, CreditCard } from "lucide-react"
import { formatCurrency, cn, as400SortCompare } from "@/lib/utils"

const PAGE_SIZE = 10

// ─────────────────────────────────────────────────────────────────────────────
// 1. Customer Lookup Modal (BIKCM1)
// ─────────────────────────────────────────────────────────────────────────────
export interface CustomerLookupItem {
  customer_code: string
  customer_name: string
  customer_eng_name?: string
  customer_type: string
  status: string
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
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<CustomerLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [page, setPage] = useState(1)

  const fetchCustomers = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (query.trim()) params.append("q", query.trim())
      params.append("limit", "100")
      const res = await fetch(`/api/v1/registration/lookups/customers?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
      } else {
        setItems([])
      }
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, query])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  useEffect(() => {
    if (open) {
      setSelectedIdx(null)
      setPage(1)
    }
  }, [open])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleSelect = (item: CustomerLookupItem) => {
    onSelect(item)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={true}
        className="max-w-3xl p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900"
      >
        <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-sm font-bold text-white tracking-tight">
                ค้นหารหัสลูกค้า / ผู้ครอบครอง (Customer Lookup — F4)
              </DialogTitle>
              <DialogDescription className="text-[11px] text-slate-400">
                ดึงข้อมูลจากทะเบียนลูกค้า BIKCM1 (แยกประเภทบุคคลธรรมดา / นิติบุคคล)
              </DialogDescription>
            </div>
          </div>
          <span className="font-mono text-xs font-bold text-emerald-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
            BIKCM1
          </span>
        </DialogHeader>

        {/* Filter bar */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="พิมพ์รหัสลูกค้า หรือชื่อ เพื่อค้นหา..."
              className="h-8 pl-8 text-xs bg-white border-slate-300"
              autoFocus
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchCustomers}
            className="h-8 text-xs gap-1 border-slate-300"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        {/* Table */}
        <div className="max-h-[360px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-28">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700">
                  ชื่อ-นามสกุล / นิติบุคคล
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-32">
                  ประเภท
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-20">
                  เลือก
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-xs text-slate-400">
                    ไม่พบข้อมูลลูกค้าที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => (
                  <TableRow
                    key={item.customer_code}
                    onClick={() => setSelectedIdx(idx)}
                    onDoubleClick={() => handleSelect(item)}
                    className={cn(
                      "cursor-pointer text-xs transition-colors hover:bg-emerald-50/70 border-b border-slate-100",
                      selectedIdx === idx && "bg-emerald-100/60 font-semibold"
                    )}
                  >
                    <TableCell className="py-2 px-3 text-center font-mono font-bold text-slate-900">
                      {item.customer_code}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-slate-800">
                      {item.customer_name}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] font-semibold px-2 py-0.5",
                          item.customer_type === "บุคคลธรรมดา"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-purple-50 text-purple-700 border-purple-200"
                        )}
                      >
                        {item.customer_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-xs text-emerald-700 hover:text-emerald-800 hover:bg-emerald-100"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleSelect(item)
                        }}
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 text-[11px]">
            พบทั้งหมด <strong className="text-slate-800 font-mono">{items.length}</strong> รายการ
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="text-[11px] font-mono px-1">
              {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Chassis / Frame No Lookup Modal (BIKSTY / BIKAM6)
// ─────────────────────────────────────────────────────────────────────────────
export interface ChassisLookupItem {
  chassis_no: string
  model_code: string
  model_name: string
  customer_code: string
  customer_name: string
  engine_no?: string
  status: string
}

interface ChassisLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (chassis: ChassisLookupItem) => void
}

export function ChassisLookupModal({
  open,
  onOpenChange,
  onSelect,
}: ChassisLookupModalProps) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<ChassisLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [page, setPage] = useState(1)

  const fetchChassis = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (query.trim()) params.append("q", query.trim())
      params.append("limit", "100")
      const res = await fetch(`/api/v1/registration/lookups/chassis?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
      } else {
        setItems([])
      }
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, query])

  useEffect(() => {
    fetchChassis()
  }, [fetchChassis])

  useEffect(() => {
    if (open) {
      setSelectedIdx(null)
      setPage(1)
    }
  }, [open])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleSelect = (item: ChassisLookupItem) => {
    onSelect(item)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={true}
        className="max-w-4xl p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900"
      >
        <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-blue-500/20 text-blue-400 flex items-center justify-center">
              <Car className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-sm font-bold text-white tracking-tight">
                ค้นหาหมายเลขตัวถัง / คัสซีรถยนต์ (Chassis Lookup — F4)
              </DialogTitle>
              <DialogDescription className="text-[11px] text-slate-400">
                ดึงข้อมูลจากสต็อกรถและใบจอง BIKSTY / BIKAM6 พร้อมข้อมูลรุ่นรถและลูกค้า
              </DialogDescription>
            </div>
          </div>
          <span className="font-mono text-xs font-bold text-blue-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
            BIKSTY
          </span>
        </DialogHeader>

        {/* Filter bar */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="พิมพ์เลขตัวถัง, รุ่นรถ, หรือชื่อลูกค้า เพื่อค้นหา..."
              className="h-8 pl-8 text-xs bg-white border-slate-300"
              autoFocus
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchChassis}
            className="h-8 text-xs gap-1 border-slate-300"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        {/* Table */}
        <div className="max-h-[360px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 w-44">
                  เลขตัวถัง (Chassis No)
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 w-32">
                  รุ่นรถ (Model)
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-24">
                  รหัสลูกค้า
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700">
                  ชื่อลูกค้า
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-20">
                  เลือก
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-xs text-slate-400">
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-xs text-slate-400">
                    ไม่พบข้อมูลเลขตัวถังที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => (
                  <TableRow
                    key={item.chassis_no}
                    onClick={() => setSelectedIdx(idx)}
                    onDoubleClick={() => handleSelect(item)}
                    className={cn(
                      "cursor-pointer text-xs transition-colors hover:bg-blue-50/70 border-b border-slate-100",
                      selectedIdx === idx && "bg-blue-100/60 font-semibold"
                    )}
                  >
                    <TableCell className="py-2 px-3 font-mono font-bold text-slate-900">
                      {item.chassis_no}
                    </TableCell>
                    <TableCell className="py-2 px-3 font-mono text-slate-700">
                      {item.model_code}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center font-mono text-slate-600">
                      {item.customer_code || "-"}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-slate-800">
                      {item.customer_name || "ยังไม่มีข้อมูลลูกค้า"}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-xs text-blue-700 hover:text-blue-800 hover:bg-blue-100"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleSelect(item)
                        }}
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 text-[11px]">
            พบทั้งหมด <strong className="text-slate-800 font-mono">{items.length}</strong> รายการ
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="text-[11px] font-mono px-1">
              {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Cheque Lookup Modal (BIKRT7)
// ─────────────────────────────────────────────────────────────────────────────
export interface ChequeLookupItem {
  cheque_no: string
  bank_code: string
  customer_code: string
  customer_name: string
  amount: number
  cheque_date: string
  due_date: string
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
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<ChequeLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)
  const [page, setPage] = useState(1)

  const fetchCheques = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (query.trim()) params.append("q", query.trim())
      params.append("limit", "100")
      const res = await fetch(`/api/v1/registration/lookups/cheques?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
      } else {
        setItems([])
      }
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, query])

  useEffect(() => {
    fetchCheques()
  }, [fetchCheques])

  useEffect(() => {
    if (open) {
      setSelectedIdx(null)
      setPage(1)
    }
  }, [open])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paginatedItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const handleSelect = (item: ChequeLookupItem) => {
    onSelect(item)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={true}
        className="max-w-4xl p-0 overflow-hidden rounded-xl border border-slate-300 shadow-2xl bg-white text-slate-900"
      >
        <DialogHeader className="px-5 py-3.5 bg-slate-900 text-white flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded bg-purple-500/20 text-purple-400 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle className="text-sm font-bold text-white tracking-tight">
                ค้นหาเช็คที่รอหักบัญชีธนาคาร (Pending Cheque Lookup — F4)
              </DialogTitle>
              <DialogDescription className="text-[11px] text-slate-400">
                ดึงข้อมูลเช็คเงินทดรองจ่ายที่รอหักบัญชีจาก BIKRT7 (บริษัท 99)
              </DialogDescription>
            </div>
          </div>
          <span className="font-mono text-xs font-bold text-purple-400 bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
            BIKRT7
          </span>
        </DialogHeader>

        {/* Filter bar */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder="พิมพ์เลขที่เช็ค, ธนาคาร, หรือชื่อลูกค้า..."
              className="h-8 pl-8 text-xs bg-white border-slate-300"
              autoFocus
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchCheques}
            className="h-8 text-xs gap-1 border-slate-300"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        {/* Table */}
        <div className="max-h-[360px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-28">
                  เลขที่เช็ค
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-20">
                  ธนาคาร
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700">
                  ลูกค้า / ผู้สั่งจ่าย
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-28">
                  วันครบกำหนด
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-right w-28">
                  ยอดเงินตามเช็ค
                </TableHead>
                <TableHead className="h-8 py-1 px-3 text-[11px] font-bold text-slate-700 text-center w-20">
                  เลือก
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-xs text-slate-400">
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-xs text-slate-400">
                    ไม่พบข้อมูลเช็คที่รอหักบัญชี
                  </TableCell>
                </TableRow>
              ) : (
                paginatedItems.map((item, idx) => (
                  <TableRow
                    key={item.cheque_no}
                    onClick={() => setSelectedIdx(idx)}
                    onDoubleClick={() => handleSelect(item)}
                    className={cn(
                      "cursor-pointer text-xs transition-colors hover:bg-purple-50/70 border-b border-slate-100",
                      selectedIdx === idx && "bg-purple-100/60 font-semibold"
                    )}
                  >
                    <TableCell className="py-2 px-3 text-center font-mono font-bold text-slate-900">
                      {item.cheque_no}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center font-mono text-slate-700">
                      {item.bank_code}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-slate-800">
                      {item.customer_name}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center font-mono text-slate-600">
                      {item.due_date || "-"}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(item.amount)}
                    </TableCell>
                    <TableCell className="py-2 px-3 text-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-xs text-purple-700 hover:text-purple-800 hover:bg-purple-100"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleSelect(item)
                        }}
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 text-[11px]">
            พบทั้งหมด <strong className="text-slate-800 font-mono">{items.length}</strong> ฉบับ
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="text-[11px] font-mono px-1">
              {page} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-7 p-0"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
