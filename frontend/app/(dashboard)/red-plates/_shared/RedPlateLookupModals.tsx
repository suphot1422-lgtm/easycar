"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Check, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react"
import { fmtThaiMoney, RED_API_BASE } from "./redUtils"

const PAGE_SIZE = 10

export interface ProvinceLookupItem {
  code: string
  name: string
  eng_name?: string
}

export interface BankLookupItem {
  code: string
  name: string
  eng_name?: string
  abb?: string
}

export interface OrderCustomerLookupItem {
  chassis_no: string
  engine_no: string
  order_no: string | number
  order_year?: string | number
  order_date?: string
  customer_code: string
  customer_name: string
  product_code?: string
  product_name?: string
  company_code?: string
  branch_code?: string
}

export interface CustomerLookupItem {
  customer_code: string
  customer_code_formatted?: string
  customer_group?: string
  customer_group_label?: string
  customer_name: string
  address?: string
  status?: string
}

export interface AvailablePlateLookupItem {
  company_code: string
  branch_code: string
  prefix: string
  plate_no: string
  full_plate: string
  province_code: string
  province_name?: string
  deposit_amount: number
  other_amount?: number
  book_no?: string
}

export interface GlAccountLookupItem {
  acct_code: string
  thai_name: string
  eng_name?: string
  acct_type?: string
}

interface ColumnDef<T> {
  header: string
  className?: string
  render: (row: T) => React.ReactNode
}

interface LookupShellProps<T> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  searchPlaceholder: string
  fetchItems: (query: string) => Promise<T[]>
  getRowKey: (row: T, idx: number) => string
  columns: ColumnDef<T>[]
  onSelect: (row: T) => void
  maxWidthClass?: string
  filterBar?: React.ReactNode
  headerClassName?: string
}

function LookupModalShell<T>({
  open,
  onOpenChange,
  title,
  searchPlaceholder,
  fetchItems,
  getRowKey,
  columns,
  onSelect,
  maxWidthClass = "max-w-2xl",
  filterBar,
  headerClassName = "bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100",
}: LookupShellProps<T>) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)

  const load = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const rows = await fetchItems(query.trim())
      setItems(rows)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, query, fetchItems])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(load, 150)
    return () => clearTimeout(timer)
  }, [open, load])

  useEffect(() => {
    if (open) setPage(1)
  }, [open, query, fetchItems])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paged = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const pick = (row: T) => {
    onSelect(row)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className={`${maxWidthClass} p-0 overflow-hidden rounded-xl bg-white border border-slate-300 shadow-2xl text-slate-900`}
      >
        <DialogHeader className={`px-5 py-3 ${headerClassName}`}>
          <DialogTitle className="text-sm font-bold">{title}</DialogTitle>
        </DialogHeader>

        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 space-y-2">
          {filterBar}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              className="h-7 pl-8 text-xs bg-white border-slate-300"
              autoFocus
            />
          </div>
        </div>

        <div className="max-h-[340px] overflow-y-auto">
          <Table>
            <TableHeader className="bg-slate-100 sticky top-0 z-10">
              <TableRow className="h-8 border-b border-slate-200">
                {columns.map((c, idx) => (
                  <TableHead key={idx} className={`text-xs font-bold text-slate-700 ${c.className || ""}`}>
                    {c.header}
                  </TableHead>
                ))}
                <TableHead className="w-20 text-center text-xs font-bold text-slate-700">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="text-center py-8 text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-1.5" />
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paged.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 1} className="text-center py-8 text-xs text-slate-400">
                    ไม่พบข้อมูลที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((row, idx) => (
                  <TableRow
                    key={getRowKey(row, idx)}
                    onDoubleClick={() => pick(row)}
                    className="cursor-pointer hover:bg-rose-50/70 text-xs border-b border-slate-100"
                  >
                    {columns.map((c, ci) => (
                      <TableCell key={ci} className={`py-1.5 ${c.className || ""}`}>
                        {c.render(row)}
                      </TableCell>
                    ))}
                    <TableCell className="py-1.5 text-center">
                      <Button
                        type="button"
                        size="sm"
                        className="h-6 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => pick(row)}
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

        <DialogFooter className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between sm:justify-between text-xs">
          <span className="text-slate-500">
            พบทั้งหมด <strong className="text-slate-800 font-mono">{items.length}</strong> รายการ · ดับเบิลคลิกที่แถวเพื่อเลือก
          </span>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <span className="font-mono px-1 text-slate-600">
                {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onOpenChange(false)}
            >
              ปิด (F12)
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ProvinceLookupModal({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (item: ProvinceLookupItem) => void
}) {
  const fetchItems = useCallback(async (q: string) => {
    const qs = new URLSearchParams()
    if (q) qs.set("search", q)
    const res = await fetch(`${RED_API_BASE}/lookup/provinces?${qs.toString()}`)
    const data = res.ok ? await res.json() : { items: [] }
    return (data.items || []) as ProvinceLookupItem[]
  }, [])

  return (
    <LookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสจังหวัด"
      searchPlaceholder="พิมพ์รหัสจังหวัด หรือชื่อจังหวัด..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.code}-${i}`}
      onSelect={onSelect}
      maxWidthClass="max-w-lg"
      columns={[
        { header: "รหัส", className: "w-24 text-center font-mono font-bold text-slate-900", render: (r) => r.code },
        { header: "ชื่อจังหวัด (ไทย)", className: "font-medium text-slate-800", render: (r) => r.name || r.eng_name || "-" },
      ]}
    />
  )
}

export function BankLookupModal({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (item: BankLookupItem) => void
}) {
  const fetchItems = useCallback(async (q: string) => {
    const qs = new URLSearchParams()
    if (q) qs.set("search", q)
    const res = await fetch(`${RED_API_BASE}/lookup/banks?${qs.toString()}`)
    const data = res.ok ? await res.json() : { items: [] }
    return (data.items || []) as BankLookupItem[]
  }, [])

  return (
    <LookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสธนาคาร / บัญชีเงินฝาก"
      searchPlaceholder="พิมพ์รหัสธนาคาร ชื่อย่อ หรือชื่อธนาคาร..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.code}-${i}`}
      onSelect={onSelect}
      maxWidthClass="max-w-xl"
      columns={[
        { header: "รหัส", className: "w-24 text-center font-mono font-bold text-slate-900", render: (r) => r.code },
        { header: "ชื่อย่อ", className: "w-24 text-center font-mono text-slate-600", render: (r) => r.abb || "-" },
        { header: "ชื่อธนาคาร / บัญชี", className: "font-medium text-slate-800", render: (r) => r.name || r.eng_name || "-" },
      ]}
    />
  )
}

export function OrderCustomerLookupModal({
  open,
  onOpenChange,
  companyCode,
  branchCode,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode?: string
  branchCode?: string
  onSelect: (item: OrderCustomerLookupItem) => void
}) {
  const fetchItems = useCallback(
    async (q: string) => {
      const qs = new URLSearchParams({ limit: "80" })
      if (q) qs.set("search", q)
      if (companyCode && companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode && branchCode !== "ALL") qs.set("branch_code", branchCode)
      const res = await fetch(`${RED_API_BASE}/lookup/chassis?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return (data.items || []) as OrderCustomerLookupItem[]
    },
    [companyCode, branchCode]
  )

  return (
    <LookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหาใบจอง / เลขตัวถัง / ลูกค้า"
      searchPlaceholder="พิมพ์เลขใบจอง เลขตัวถัง เลขเครื่อง หรือชื่อลูกค้า..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.chassis_no}-${r.order_no}-${i}`}
      onSelect={onSelect}
      maxWidthClass="max-w-4xl"
      columns={[
        {
          header: "เลขใบจอง",
          className: "w-28 text-center font-mono font-bold text-slate-900",
          render: (r) => (r.order_no ? `${r.order_year ? `${r.order_year}-` : ""}${String(r.order_no).padStart(6, "0")}` : "-"),
        },
        {
          header: "เลขตัวถัง / เลขเครื่อง",
          className: "w-48 font-mono text-slate-800",
          render: (r) => (
            <div>
              <div className="font-bold">{r.chassis_no || "-"}</div>
              {r.engine_no && <div className="text-[11px] text-slate-500">{r.engine_no}</div>}
            </div>
          ),
        },
        {
          header: "รุ่นรถ",
          className: "w-40 text-slate-700",
          render: (r) => r.product_name || r.product_code || "-",
        },
        {
          header: "ลูกค้า",
          className: "text-slate-800",
          render: (r) => (
            <div>
              <div className="font-medium">{r.customer_name || "-"}</div>
              {r.customer_code && <div className="text-[11px] font-mono text-slate-500">{r.customer_code}</div>}
            </div>
          ),
        },
      ]}
    />
  )
}

export function CustomerLookupModal({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (item: CustomerLookupItem) => void
}) {
  const [customerGroup, setCustomerGroup] = useState<"ALL" | "1" | "2">("ALL")

  const fetchItems = useCallback(
    async (q: string) => {
      const qs = new URLSearchParams({ limit: "80" })
      if (q) qs.set("search", q)
      if (customerGroup !== "ALL") qs.set("customer_group", customerGroup)
      const res = await fetch(`${RED_API_BASE}/lookup/customers?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return (data.items || []) as CustomerLookupItem[]
    },
    [customerGroup]
  )

  const groupTabs = (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[11px] font-semibold text-slate-600 mr-1">ประเภทลูกค้า:</span>
      {(
        [
          { value: "ALL", label: "ทั้งหมด" },
          { value: "1", label: "1 — บุคคลธรรมดา" },
          { value: "2", label: "2 — บริษัท / นิติบุคคล" },
        ] as const
      ).map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => setCustomerGroup(opt.value)}
          className={`h-7 px-2.5 rounded text-xs font-semibold border transition-colors ${
            customerGroup === opt.value
              ? "bg-blue-700 text-white border-blue-700"
              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )

  return (
    <LookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสลูกค้า"
      searchPlaceholder="พิมพ์รหัสลูกค้า หรือชื่อลูกค้า..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.customer_code}-${i}`}
      onSelect={onSelect}
      maxWidthClass="max-w-3xl"
      filterBar={groupTabs}
      columns={[
        {
          header: "รหัสลูกค้า",
          className: "w-32 text-center font-mono font-bold text-slate-900",
          render: (r) => r.customer_code_formatted || r.customer_code,
        },
        { header: "ชื่อลูกค้า", className: "font-medium text-slate-800", render: (r) => r.customer_name || "-" },
        { header: "ประเภท", className: "w-36 text-center text-slate-600", render: (r) => r.customer_group_label || "-" },
      ]}
    />
  )
}

export function AvailablePlateLookupModal({
  open,
  onOpenChange,
  companyCode,
  branchCode,
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode?: string
  branchCode?: string
  onSelect: (item: AvailablePlateLookupItem) => void
}) {
  const fetchItems = useCallback(
    async (q: string) => {
      const qs = new URLSearchParams({ limit: "100" })
      if (q) qs.set("search", q)
      if (companyCode && companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode && branchCode !== "ALL") qs.set("branch_code", branchCode)
      const res = await fetch(`${RED_API_BASE}/lookup/available-plates?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return (data.items || []) as AvailablePlateLookupItem[]
    },
    [companyCode, branchCode]
  )

  return (
    <LookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="เลือกทะเบียนป้ายแดงที่พร้อมใช้งาน"
      searchPlaceholder="พิมพ์หมวดอักษร หรือเลขทะเบียนป้ายแดง..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.company_code}-${r.branch_code}-${r.province_code}-${r.full_plate}-${i}`}
      onSelect={onSelect}
      maxWidthClass="max-w-2xl"
      columns={[
        { header: "ทะเบียนป้ายแดง", className: "w-32 text-center font-mono font-bold text-rose-700", render: (r) => r.full_plate },
        {
          header: "จังหวัด",
          className: "w-36 text-slate-700",
          render: (r) => (r.province_name ? `${r.province_code} — ${r.province_name}` : r.province_code),
        },
        { header: "ค่ามัดจำ", className: "w-28 text-right font-mono text-slate-800", render: (r) => fmtThaiMoney(r.deposit_amount) },
        { header: "เลขที่ใบอนุญาต", className: "text-center font-mono text-slate-600", render: (r) => r.book_no || "-" },
      ]}
    />
  )
}

export function GlAccountLookupModal({
  open,
  onOpenChange,
  companyCode = "99",
  onSelect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode?: string
  onSelect: (item: GlAccountLookupItem) => void
}) {
  const fetchItems = useCallback(
    async (q: string) => {
      const qs = new URLSearchParams({ company_code: companyCode, limit: "80" })
      if (q) qs.set("search", q)
      const res = await fetch(`${RED_API_BASE}/lookup/gl-accounts?${qs.toString()}`)
      const data = res.ok ? await res.json() : { items: [] }
      return (data.items || []) as GlAccountLookupItem[]
    },
    [companyCode]
  )

  return (
    <LookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสบัญชีแยกประเภท"
      searchPlaceholder="พิมพ์รหัสบัญชี หรือชื่อบัญชี..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.acct_code}-${i}`}
      onSelect={onSelect}
      maxWidthClass="max-w-2xl"
      columns={[
        { header: "รหัสบัญชี", className: "w-32 text-center font-mono font-bold text-slate-900", render: (r) => r.acct_code },
        { header: "ชื่อบัญชี (ไทย)", className: "font-medium text-slate-800", render: (r) => r.thai_name || r.eng_name || "-" },
        { header: "หมวด", className: "w-20 text-center font-mono text-slate-600", render: (r) => r.acct_type || "-" },
      ]}
    />
  )
}
