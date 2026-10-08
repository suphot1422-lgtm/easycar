"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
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
import { Search, RefreshCw, Printer, ChevronLeft, ChevronRight, User, Car, Tag } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"

// ─── 1. Customer Lookup Modal (F4 BIKCM1) ────────────────────────────────────
export interface CustomerLookupItem {
  customer_code: string
  customer_name: string
  address: string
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
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<CustomerLookupItem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const PAGE_SIZE = 10

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      q.set("limit", String(PAGE_SIZE))
      q.set("offset", String((page - 1) * PAGE_SIZE))

      const res = await fetch(`/api/v1/red-plates/lookup/customers?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
      }
    } catch (e) {
      console.error("Error fetching customers:", e)
    } finally {
      setLoading(false)
    }
  }, [search, page])

  useEffect(() => {
    if (open) {
      fetchCustomers()
    }
  }, [open, fetchCustomers])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center">
                <User className="w-4 h-4" />
              </div>
              <DialogTitle className="text-sm font-bold text-slate-900">
                ค้นหาข้อมูลลูกค้า (Prompt F4 — BIKCM1)
              </DialogTitle>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              พบ {total.toLocaleString()} รายการ
            </span>
          </div>
        </DialogHeader>

        {/* Toolbar */}
        <div className="p-3 border-b border-slate-200 bg-slate-50/50 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="ค้นหารหัสลูกค้า, ชื่อลูกค้า, หรือที่อยู่..."
              className="h-8 pl-8 text-xs bg-white border-slate-300"
              autoFocus
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchCustomers}
            disabled={loading}
            className="h-8 text-xs px-2.5 border-slate-300"
          >
            <RefreshCw className={cn("h-3 w-3 mr-1", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        {/* Table */}
        <div className="max-h-[360px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100/80 sticky top-0 z-10">
              <TableRow className="h-7 text-[11px]">
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead className="w-24 text-center">รหัสลูกค้า</TableHead>
                <TableHead>ชื่อลูกค้า</TableHead>
                <TableHead className="w-48">ที่อยู่</TableHead>
                <TableHead className="w-20 text-center">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-28 text-center text-xs text-slate-400">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-blue-600" />
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-28 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลลูกค้าที่ค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                items.map((c, idx) => (
                  <TableRow
                    key={c.customer_code + idx}
                    onClick={() => {
                      onSelect(c)
                      onOpenChange(false)
                    }}
                    className="h-8 text-xs cursor-pointer hover:bg-blue-50/70 transition-colors border-b border-slate-100"
                  >
                    <TableCell className="text-center font-mono text-slate-400 text-[11px]">
                      {(page - 1) * PAGE_SIZE + idx + 1}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-red-700">
                      {c.customer_code}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800">
                      {c.customer_name}
                    </TableCell>
                    <TableCell className="text-[11px] text-slate-600 truncate max-w-[200px]">
                      {c.address || "-"}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-300"
                      >
                        Active
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Footer & Pagination */}
        <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-500 text-[11px]">
            คลิกที่แถวเพื่อเลือกลูกค้าทันที
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="h-7 w-7 p-0 border-slate-300"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="font-mono text-slate-600 text-[11px] px-1">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="h-7 w-7 p-0 border-slate-300"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─── 2. Chassis Lookup Modal (F4 BIKSTY) ──────────────────────────────────────
export interface ChassisLookupItem {
  chassis_no: string
  customer_code: string
  customer_name: string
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
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<ChassisLookupItem[]>([])
  const [loading, setLoading] = useState(false)

  const fetchChassis = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      q.set("limit", "50")

      const res = await fetch(`/api/v1/red-plates/lookup/chassis?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } catch (e) {
      console.error("Error fetching chassis:", e)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    if (open) {
      fetchChassis()
    }
  }, [open, fetchChassis])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-amber-100 text-amber-700 flex items-center justify-center">
              <Car className="w-4 h-4" />
            </div>
            <DialogTitle className="text-sm font-bold text-slate-900">
              ค้นหาเลขตัวถัง / คัสซี (Prompt F4 — BIKSTY)
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="p-3 border-b border-slate-200 bg-slate-50/50 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขคัสซี, รหัสลูกค้า..."
              className="h-8 pl-8 text-xs bg-white border-slate-300 font-mono"
              autoFocus
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchChassis}
            disabled={loading}
            className="h-8 text-xs px-2.5 border-slate-300"
          >
            <RefreshCw className={cn("h-3 w-3 mr-1", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        <div className="max-h-[320px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100/80 sticky top-0 z-10">
              <TableRow className="h-7 text-[11px]">
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead className="text-center">เลขตัวถัง (คัสซี)</TableHead>
                <TableHead className="w-24 text-center">รหัสลูกค้า</TableHead>
                <TableHead>ชื่อลูกค้า</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-xs text-slate-400">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-amber-600" />
                    กำลังค้นหา...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลเลขตัวถัง
                  </TableCell>
                </TableRow>
              ) : (
                items.map((c, idx) => (
                  <TableRow
                    key={c.chassis_no + idx}
                    onClick={() => {
                      onSelect(c)
                      onOpenChange(false)
                    }}
                    className="h-8 text-xs cursor-pointer hover:bg-amber-50/70 transition-colors border-b border-slate-100"
                  >
                    <TableCell className="text-center font-mono text-slate-400 text-[11px]">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="font-mono font-bold text-slate-900 text-center">
                      {c.chassis_no}
                    </TableCell>
                    <TableCell className="text-center font-mono text-red-700">
                      {c.customer_code || "-"}
                    </TableCell>
                    <TableCell className="text-xs text-slate-700">
                      {c.customer_name || "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="p-2.5 bg-slate-50 border-t border-slate-200">
          <span className="text-[11px] text-slate-500 mr-auto">
            คลิกที่แถวเพื่อเลือกเลขตัวถัง
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-xs h-7"
          >
            ปิด
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── 3. Available Plate Lookup Modal (F4 BIKRM1 where AVLRM1='Y') ─────────────
export interface AvailablePlateLookupItem {
  prefix: string
  plate_no: string
  full_plate: string
  province_code: string
  deposit_amount: number
  book_no: string
}

interface PlateLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (plate: AvailablePlateLookupItem) => void
}

export function PlateLookupModal({
  open,
  onOpenChange,
  onSelect,
}: PlateLookupModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<AvailablePlateLookupItem[]>([])
  const [loading, setLoading] = useState(false)

  const fetchPlates = useCallback(async () => {
    setLoading(true)
    try {
      const q = new URLSearchParams()
      if (search.trim()) q.set("search", search.trim())
      q.set("limit", "50")

      const res = await fetch(`/api/v1/red-plates/lookup/available-plates?${q.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
      }
    } catch (e) {
      console.error("Error fetching available plates:", e)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    if (open) {
      fetchPlates()
    }
  }, [open, fetchPlates])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-rose-100 text-rose-700 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <DialogTitle className="text-sm font-bold text-slate-900">
              เลือกทะเบียนป้ายแดงที่ว่าง (Prompt F4 — BIKRM1)
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="p-3 border-b border-slate-200 bg-slate-50/50 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาหมวดอักษร หรือเลขทะเบียนป้ายแดง..."
              className="h-8 pl-8 text-xs bg-white border-slate-300 font-mono"
              autoFocus
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchPlates}
            disabled={loading}
            className="h-8 text-xs px-2.5 border-slate-300"
          >
            <RefreshCw className={cn("h-3 w-3 mr-1", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        <div className="max-h-[320px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100/80 sticky top-0 z-10">
              <TableRow className="h-7 text-[11px]">
                <TableHead className="w-10 text-center">#</TableHead>
                <TableHead className="text-center">หมวดอักษร</TableHead>
                <TableHead className="text-center">เลขทะเบียน</TableHead>
                <TableHead className="text-center">ป้ายทะเบียนเต็ม</TableHead>
                <TableHead className="text-right">เงินมัดจำ</TableHead>
                <TableHead className="text-center">เล่มที่</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-xs text-slate-400">
                    <RefreshCw className="h-4 w-4 animate-spin mx-auto mb-1 text-rose-600" />
                    กำลังโหลดข้อมูลป้ายแดง...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-24 text-center text-xs text-slate-400">
                    ไม่พบป้ายแดงที่ว่างตรงกับเงื่อนไข
                  </TableCell>
                </TableRow>
              ) : (
                items.map((p, idx) => (
                  <TableRow
                    key={p.full_plate + idx}
                    onClick={() => {
                      onSelect(p)
                      onOpenChange(false)
                    }}
                    className="h-8 text-xs cursor-pointer hover:bg-rose-50/70 transition-colors border-b border-slate-100"
                  >
                    <TableCell className="text-center font-mono text-slate-400 text-[11px]">
                      {idx + 1}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-800">
                      {p.prefix}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-slate-900">
                      {p.plate_no}
                    </TableCell>
                    <TableCell className="text-center font-mono font-bold text-red-700">
                      <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 text-xs">
                        {p.full_plate}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-800">
                      {formatCurrency(p.deposit_amount)}
                    </TableCell>
                    <TableCell className="text-center font-mono text-slate-600 text-[11px]">
                      {p.book_no}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="p-2.5 bg-slate-50 border-t border-slate-200">
          <span className="text-[11px] text-slate-500 mr-auto">
            คลิกที่แถวเพื่อเลือกทะเบียนป้ายแดง
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-xs h-7"
          >
            ปิด
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── 4. Universal Red Plate Voucher & Detail Modal ────────────────────────────
export interface RedPlateVoucherModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  programCode: string
  programTitle: string
  item: Record<string, any> | null
  columns?: { header: string; key: string; format?: string }[]
}

export function RedPlateVoucherModal({
  open,
  onOpenChange,
  programCode,
  programTitle,
  item,
  columns,
}: RedPlateVoucherModalProps) {
  if (!item) return null

  const handlePrint = () => {
    const printDocTitle = `${programCode} - ${programTitle}`
    const html = `
      <div style="max-width: 720px; margin: 0 auto; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; font-size: 12px; color: #0f172a;">
        <div style="border: 2px solid #0f172a; padding: 16px; border-radius: 6px;">
          <!-- Header -->
          <div style="text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
            <h2 style="margin: 0; font-size: 16px; font-weight: bold; color: #0f172a;">บริษัท ระยองอีซูซุเซลส์ จำกัด (สำนักงานใหญ่)</h2>
            <p style="margin: 3px 0 0 0; font-size: 11px; color: #475569;">99 หมู่ 1 ต.เชิงเนิน อ.เมืองระยอง จ.ระยอง 21000 | โทร. 038-611111</p>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 10px;">
              <span style="font-family: monospace; font-size: 11px; padding: 2px 6px; border: 1px solid #475569; border-radius: 4px;">รหัสโปรแกรม: ${programCode}</span>
              <h3 style="margin: 0; font-size: 14px; font-weight: bold; text-decoration: underline;">${programTitle}</h3>
              <span style="font-size: 11px; color: #475569;">วันที่พิมพ์: ${new Date().toLocaleDateString("th-TH")}</span>
            </div>
          </div>

          <!-- Document Info Grid -->
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 12px;">
            <tbody>
              ${
                columns
                  ? columns
                      .map((c) => {
                        const val = item[c.key]
                        let displayVal = val !== null && val !== undefined ? String(val) : "-"
                        if (c.format === "currency") displayVal = `฿${formatCurrency(Number(val) || 0)}`
                        return `
                          <tr style="border-bottom: 1px dashed #cbd5e1;">
                            <td style="padding: 5px 8px; font-weight: bold; width: 40%; color: #334155;">${c.header}</td>
                            <td style="padding: 5px 8px; font-family: monospace; color: #0f172a;">${displayVal}</td>
                          </tr>
                        `
                      })
                      .join("")
                  : Object.entries(item)
                      .map(([k, v]) => `
                          <tr style="border-bottom: 1px dashed #cbd5e1;">
                            <td style="padding: 5px 8px; font-weight: bold; width: 40%; color: #334155;">${k}</td>
                            <td style="padding: 5px 8px; font-family: monospace; color: #0f172a;">${String(v)}</td>
                          </tr>
                        `)
                      .join("")
              }
            </tbody>
          </table>

          <!-- Signatures -->
          <div style="margin-top: 36px; display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; text-align: center; font-size: 11px; page-break-inside: avoid;">
            <div>
              <div style="border-bottom: 1px solid #0f172a; height: 36px; margin-bottom: 6px;"></div>
              <p style="margin: 0; font-weight: bold;">ผู้จัดทำ</p>
              <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">(เจ้าหน้าที่ระบบ)</p>
            </div>
            <div>
              <div style="border-bottom: 1px solid #0f172a; height: 36px; margin-bottom: 6px;"></div>
              <p style="margin: 0; font-weight: bold;">ผู้ตรวจสอบ</p>
              <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">(พนักงานบัญชี)</p>
            </div>
            <div>
              <div style="border-bottom: 1px solid #0f172a; height: 36px; margin-bottom: 6px;"></div>
              <p style="margin: 0; font-weight: bold;">สมุห์บัญชี</p>
              <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">(หัวหน้าฝ่ายบัญชี)</p>
            </div>
            <div>
              <div style="border-bottom: 1px solid #0f172a; height: 36px; margin-bottom: 6px;"></div>
              <p style="margin: 0; font-weight: bold;">ผู้จัดการฝ่ายการเงิน</p>
              <p style="margin: 2px 0 0 0; color: #64748b; font-size: 10px;">(ผู้อนุมัติ)</p>
            </div>
          </div>
        </div>
      </div>
    `

    const iframe = document.createElement("iframe")
    iframe.style.position = "fixed"
    iframe.style.left = "-9999px"
    iframe.style.top = "-9999px"
    iframe.style.width = "794px"
    iframe.style.height = "1123px"
    iframe.style.border = "0"
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return
    doc.open()
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${printDocTitle}</title>
          <meta charset="utf-8" />
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            body { margin: 0; padding: 12px; }
          </style>
        </head>
        <body>
          ${html}
        </body>
      </html>
    `)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => {
        try {
          if (document.body.contains(iframe)) document.body.removeChild(iframe)
        } catch (e) {}
      }, 60000)
    }, 400)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white text-slate-900 border border-slate-300 shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-4 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge className="bg-blue-600 text-white text-xs font-mono font-bold px-2 py-0.5">
                {programCode}
              </Badge>
              <DialogTitle className="text-sm font-bold text-slate-800">
                {programTitle}
              </DialogTitle>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">
              99 — บ.ระยองอีซูซุเซลส์ จก.
            </span>
          </div>
        </DialogHeader>

        {/* Content Details */}
        <div className="p-4 max-h-[420px] overflow-y-auto space-y-2.5">
          <div className="bg-slate-50 p-2.5 rounded border border-slate-200 text-xs flex justify-between items-center">
            <span className="text-slate-500 font-medium">บริษัท & สาขา:</span>
            <span className="font-semibold text-slate-800">
              99 — บ.ระยองอีซูซุเซลส์ จก. (00 — สนญ.)
            </span>
          </div>

          <div className="border border-slate-200 rounded overflow-hidden">
            <table className="w-full text-xs">
              <tbody>
                {columns
                  ? columns.map((c, idx) => {
                      const val = item[c.key]
                      let displayVal = val !== null && val !== undefined ? String(val) : "-"
                      if (c.format === "currency") displayVal = `฿${formatCurrency(Number(val) || 0)}`
                      return (
                        <tr
                          key={c.key}
                          className={cn(
                            "border-b border-slate-100 last:border-b-0",
                            idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"
                          )}
                        >
                          <td className="py-2 px-3 text-slate-600 font-medium w-1/3">
                            {c.header}
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                            {displayVal}
                          </td>
                        </tr>
                      )
                    })
                  : Object.entries(item).map(([k, v], idx) => (
                      <tr
                        key={k}
                        className={cn(
                          "border-b border-slate-100 last:border-b-0",
                          idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"
                        )}
                      >
                        <td className="py-2 px-3 text-slate-600 font-medium w-1/3">
                          {k}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-900">
                          {String(v)}
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="text-xs h-8 border-slate-300"
          >
            ปิดหน้าต่าง
          </Button>

          <Button
            size="sm"
            onClick={handlePrint}
            className="text-xs h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium flex items-center gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>พิมพ์ใบสำคัญ / รายการนี้</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
