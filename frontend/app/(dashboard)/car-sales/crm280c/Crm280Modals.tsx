"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, Check, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"
import {
  BankOption,
  BookingOrderLookupItem,
  CustomerLookupItem,
  EmployeeLookupItem,
} from "./types"

interface OrderLookupModalProps {
  open: boolean
  companyCode: string
  branchCode: string
  onClose: () => void
  onSelect: (order: BookingOrderLookupItem) => void
}

export function OrderLookupModal({
  open,
  companyCode,
  branchCode,
  onClose,
  onSelect,
}: OrderLookupModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<BookingOrderLookupItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          company_code: companyCode,
          branch_code: branchCode,
          search,
          limit: "30",
        })
        const res = await fetch(`/api/car/crm280c/lookups/booking-orders?${params}`)
        if (res.ok) {
          const data = await res.json()
          setItems(data.items || [])
        }
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, companyCode, branchCode, search])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[82vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold">ค้นหาใบสั่งจองรถยนต์</DialogTitle>
        </DialogHeader>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์เลขที่ใบสั่งจอง / รหัสลูกค้า / ชื่อลูกค้า / เลขตัวถัง..."
              className="pl-9 pr-8 h-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow>
                <TableHead className="py-2 px-3">ปี/เลขที่จอง</TableHead>
                <TableHead className="py-2 px-3">วันที่จอง</TableHead>
                <TableHead className="py-2 px-3">ลูกค้า</TableHead>
                <TableHead className="py-2 px-3">เลขตัวถัง / แบบรถ</TableHead>
                <TableHead className="py-2 px-3 text-center w-20">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                    กำลังค้นหา...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                    ไม่พบข้อมูลใบสั่งจอง
                  </TableCell>
                </TableRow>
              ) : (
                items.map((o) => (
                  <TableRow
                    key={`${o.order_year}-${o.order_no}`}
                    onDoubleClick={() => {
                      onSelect(o)
                      onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/70"
                  >
                    <TableCell className="py-1.5 px-3 font-mono font-bold">
                      {o.order_year}/{String(o.order_no).padStart(6, "0")}
                    </TableCell>
                    <TableCell className="py-1.5 px-3 font-mono">{o.order_date}</TableCell>
                    <TableCell className="py-1.5 px-3">
                      <span className="font-mono text-slate-500 mr-1.5">{o.customer_code}</span>
                      {o.customer_name}
                    </TableCell>
                    <TableCell className="py-1.5 px-3">
                      <div className="font-mono">{o.chassis_no || "-"}</div>
                      <div className="text-[11px] text-slate-500">{o.model_name}</div>
                    </TableCell>
                    <TableCell className="py-1.5 px-3 text-center">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onSelect(o)
                          onClose()
                        }}
                        className="h-6 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                      >
                        <Check className="w-3 h-3 mr-1" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface PayerLookupModalProps {
  open: boolean
  customerType: string
  companyCode: string
  branchCode: string
  onClose: () => void
  onSelect: (item: { code: string; name: string; address: string }) => void
}

export function PayerLookupModal({
  open,
  customerType,
  companyCode,
  branchCode,
  onClose,
  onSelect,
}: PayerLookupModalProps) {
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("ALL")
  const [items, setItems] = useState<(CustomerLookupItem | EmployeeLookupItem)[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        if (customerType === "1") {
          const params = new URLSearchParams({ company_code: companyCode, branch_code: branchCode, search, limit: "30" })
          const res = await fetch(`/api/car/crm280c/lookups/employees?${params}`)
          if (res.ok) {
            const d = await res.json()
            setItems(d.items || [])
          }
        } else {
          const params = new URLSearchParams({ search, category, limit: "30" })
          const res = await fetch(`/api/car/crm280c/lookups/customers?${params}`)
          if (res.ok) {
            const d = await res.json()
            setItems(d.items || [])
          }
        }
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, customerType, companyCode, branchCode, search, category])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-3xl max-h-[82vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-blue-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold">
            {customerType === "1" ? "ค้นหารหัสพนักงาน" : "ค้นหารหัสลูกค้า / ลูกหนี้"}
          </DialogTitle>
        </DialogHeader>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
          {customerType !== "1" && (
            <div className="flex items-center gap-1.5 text-xs">
              {[
                { v: "ALL", l: "ทั้งหมด" },
                { v: "1", l: "1 — บุคคลธรรมดา" },
                { v: "2", l: "2 — บริษัท / นิติบุคคล" },
              ].map((b) => (
                <button
                  key={b.v}
                  type="button"
                  onClick={() => setCategory(b.v)}
                  className={cn(
                    "px-2.5 py-1 rounded font-semibold border transition-colors",
                    category === b.v
                      ? "bg-blue-900 text-white border-blue-900"
                      : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700"
                  )}
                >
                  {b.l}
                </button>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={customerType === "1" ? "พิมพ์รหัสหรือชื่อพนักงาน..." : "พิมพ์รหัสหรือชื่อลูกค้า..."}
              className="pl-9 pr-8 h-7 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow>
                <TableHead className="py-2 px-3 w-28">รหัส</TableHead>
                <TableHead className="py-2 px-3">ชื่อ - นามสกุล / ชื่อบริษัท</TableHead>
                <TableHead className="py-2 px-3">ที่อยู่</TableHead>
                <TableHead className="py-2 px-3 text-center w-20">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-6 text-slate-500">กำลังค้นหา...</TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-6 text-slate-500">ไม่พบข้อมูล</TableCell>
                </TableRow>
              ) : (
                items.map((it) => (
                  <TableRow
                    key={it.code}
                    onDoubleClick={() => {
                      onSelect({ code: it.code, name: it.name, address: it.address1 || "" })
                      onClose()
                    }}
                    className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/70"
                  >
                    <TableCell className="py-1.5 px-3 font-mono font-bold">{it.code}</TableCell>
                    <TableCell className="py-1.5 px-3 font-semibold">{it.name}</TableCell>
                    <TableCell className="py-1.5 px-3 text-slate-500 truncate max-w-[240px]">
                      {it.address1} {it.address2}
                    </TableCell>
                    <TableCell className="py-1.5 px-3 text-center">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          onSelect({ code: it.code, name: it.name, address: it.address1 || "" })
                          onClose()
                        }}
                        className="h-6 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                      >
                        <Check className="w-3 h-3 mr-1" />
                        เลือก
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface BankLookupModalProps {
  open: boolean
  banks: BankOption[]
  onClose: () => void
  onSelect: (bank: BankOption) => void
}

export function BankLookupModal({ open, banks, onClose, onSelect }: BankLookupModalProps) {
  const [search, setSearch] = useState("")
  const filtered = banks.filter((b) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return b.code.toLowerCase().includes(q) || b.name.toLowerCase().includes(q)
  })

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl max-h-[80vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold">ค้นหารหัสธนาคาร</DialogTitle>
        </DialogHeader>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อธนาคาร..."
              className="pl-9 pr-8 h-7 text-xs"
            />
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <Table className="text-xs">
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
              <TableRow>
                <TableHead className="py-2 px-3 w-24">รหัส</TableHead>
                <TableHead className="py-2 px-3">ชื่อบัญชี / ธนาคาร</TableHead>
                <TableHead className="py-2 px-3 text-center w-20">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((b) => (
                <TableRow
                  key={b.code}
                  onDoubleClick={() => {
                    onSelect(b)
                    onClose()
                  }}
                  className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/70"
                >
                  <TableCell className="py-1.5 px-3 font-mono font-bold">{b.code}</TableCell>
                  <TableCell className="py-1.5 px-3">{b.name}</TableCell>
                  <TableCell className="py-1.5 px-3 text-center">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        onSelect(b)
                        onClose()
                      }}
                      className="h-6 px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                    >
                      เลือก
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface CancelConfirmModalProps {
  open: boolean
  docNo: number | null
  submitting: boolean
  onClose: () => void
  onConfirm: () => void
}

export function CancelConfirmModal({
  open,
  docNo,
  submitting,
  onClose,
  onConfirm,
}: CancelConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-rose-600 text-sm font-bold">
            <AlertTriangle className="w-5 h-5" />
            ยืนยันการยกเลิกใบรับเงินอื่นๆ
          </DialogTitle>
        </DialogHeader>
        <div className="text-xs text-slate-600 dark:text-slate-300 py-2 space-y-1">
          <p>
            คุณต้องการยกเลิกใบรับเงินอื่นๆ เลขที่{" "}
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {docNo ? String(docNo).padStart(6, "0") : ""}
            </span>{" "}
            ใช่หรือไม่?
          </p>
          <p className="text-rose-600 font-semibold">
            ระบบจะปรับสถานะเอกสารเป็นยกเลิก และล้างรายการลงบัญชีที่เกี่ยวข้องทั้งหมด
          </p>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting} className="h-7 text-xs">
            ปิด (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onConfirm}
            disabled={submitting}
            className="h-7 bg-rose-600 hover:bg-rose-700 text-white text-xs"
          >
            {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
