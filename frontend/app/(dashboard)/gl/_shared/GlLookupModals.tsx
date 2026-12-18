"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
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
import { cn, as400SortCompare } from "@/lib/utils"
import { formatGlAccountCode, formatGlPrefix, GL_API_BASE } from "./glUtils"

const PAGE_SIZE = 10

export interface GlAccountLookupItem {
  account_code: string
  full_account_code: string
  thai_name: string
  eng_name: string
  display_name: string
  act_code?: string
  stt_code?: string
}

export interface GlPrefixLookupItem {
  prefix_code: string
  div_code: string
  dep_code: string
  sec_code: string
  thai_name: string
  eng_name: string
  display_name: string
}

export interface ColumnDef<T> {
  header: string
  className?: string
  render: (row: T) => React.ReactNode
}

interface LookupShellProps<T> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  subtitle?: string
  searchPlaceholder: string
  fetchItems: (query: string) => Promise<T[]>
  getRowKey: (row: T, idx: number) => string
  columns: ColumnDef<T>[]
  onSelect: (row: T) => void
  maxWidthClass?: string
}

export function GlLookupModalShell<T>({
  open,
  onOpenChange,
  title,
  subtitle,
  searchPlaceholder,
  fetchItems,
  getRowKey,
  columns,
  onSelect,
  maxWidthClass = "max-w-3xl",
}: LookupShellProps<T>) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState<number>(0)

  const load = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const rows = await fetchItems(query.trim())
      setItems(rows)
      setSelectedIdx(0)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, query, fetchItems])

  useEffect(() => {
    if (!open) {
      setQuery("")
      return
    }
    const timer = setTimeout(load, 120)
    return () => clearTimeout(timer)
  }, [open, load])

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
  const safePage = Math.min(page, totalPages)
  const paged = useMemo(
    () => items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [items, safePage]
  )

  const pick = (row: T) => {
    onSelect(row)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className={cn(
          maxWidthClass,
          "w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0"
        )}
      >
        <DialogHeader className="shrink-0 px-4 py-3 border-b bg-slate-50 dark:bg-slate-900">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {title}
          </DialogTitle>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </DialogHeader>

        <div className="shrink-0 px-4 py-2.5 border-b bg-white dark:bg-background flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder={searchPlaceholder}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={load}
            className="h-8 px-2.5 text-xs"
          >
            <RefreshCw className={cn("w-3.5 h-3.5 mr-1", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-background">
          <Table>
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-900 z-10">
              <TableRow className="h-8 border-b">
                <TableHead className="w-10 text-center text-xs font-semibold">#</TableHead>
                {columns.map((col, idx) => (
                  <TableHead key={idx} className={cn("text-xs font-semibold", col.className)}>
                    {col.header}
                  </TableHead>
                ))}
                <TableHead className="w-20 text-center text-xs font-semibold">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 2} className="h-44 text-center text-xs text-slate-400">
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paged.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length + 2} className="h-44 text-center text-xs text-slate-400">
                    ไม่พบข้อมูลตามเงื่อนไขที่ค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((row, idx) => {
                  const globalIdx = (safePage - 1) * PAGE_SIZE + idx
                  const isSel = selectedIdx === globalIdx
                  return (
                    <TableRow
                      key={getRowKey(row, globalIdx)}
                      onClick={() => setSelectedIdx(globalIdx)}
                      onDoubleClick={() => pick(row)}
                      className={cn(
                        "h-8 cursor-pointer text-xs border-b transition-colors",
                        isSel
                          ? "bg-emerald-50 dark:bg-emerald-950/30 font-medium"
                          : "hover:bg-slate-50 dark:hover:bg-slate-900/50"
                      )}
                      title="ดับเบิลคลิกเพื่อเลือกรายการ"
                    >
                      <TableCell className="text-center font-mono text-slate-500 text-[11px] py-1">
                        {globalIdx + 1}
                      </TableCell>
                      {columns.map((col, cIdx) => (
                        <TableCell key={cIdx} className={cn("py-1", col.className)}>
                          {col.render(row)}
                        </TableCell>
                      ))}
                      <TableCell className="text-center py-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={(e) => {
                            e.stopPropagation()
                            pick(row)
                          }}
                          className="h-6 px-2 text-[11px] border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                        >
                          <Check className="w-3 h-3 mr-0.5" />
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="shrink-0 px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-between sm:justify-between">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              ทั้งหมด <strong className="font-mono text-slate-900 dark:text-slate-100">{items.length.toLocaleString()}</strong> รายการ
              <span className="ml-1.5 text-[11px] text-slate-400">(ดับเบิลคลิกที่แถวเพื่อเลือก)</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </Button>
              <span className="text-xs font-mono px-1.5">
                หน้า {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-3 text-xs"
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

export function GlAccountLookupModal({
  open,
  onOpenChange,
  companyCode,
  detailOnly = true,
  onSelect,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  companyCode: string
  detailOnly?: boolean
  onSelect: (item: GlAccountLookupItem) => void
}) {
  const fetchItems = useCallback(
    async (q: string): Promise<GlAccountLookupItem[]> => {
      const qs = new URLSearchParams({
        company_code: companyCode || "99",
        detail_only: detailOnly ? "true" : "false",
      })
      if (q) qs.set("search", q)
      const res = await fetch(`${GL_API_BASE}/lookups/accounts?${qs.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      const rows: GlAccountLookupItem[] = Array.isArray(json?.items) ? json.items : []
      return rows.sort((a, b) => as400SortCompare(a.account_code, b.account_code))
    },
    [companyCode, detailOnly]
  )

  return (
    <GlLookupModalShell<GlAccountLookupItem>
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสบัญชี"
      subtitle={`บริษัท ${companyCode || "99"} · พิมพ์รหัสบัญชีหรือชื่อบัญชีเพื่อค้นหาทันที`}
      searchPlaceholder="ค้นหารหัสบัญชี หรือชื่อบัญชี (ภาษาไทย/อังกฤษ)..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.account_code}-${i}`}
      onSelect={onSelect}
      columns={[
        {
          header: "รหัสบัญชี",
          className: "w-32 font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => r.full_account_code || formatGlAccountCode(r.account_code),
        },
        {
          header: "ชื่อบัญชี (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อบัญชี (ภาษาอังกฤษ)",
          className: "text-slate-500",
          render: (r) => r.eng_name || "-",
        },
        {
          header: "งบ",
          className: "w-24 text-center",
          render: (r) => (r.stt_code === "P" ? "กำไรขาดทุน" : r.stt_code === "B" ? "งบดุล" : "-"),
        },
      ]}
    />
  )
}

export function GlPrefixLookupModal({
  open,
  onOpenChange,
  companyCode,
  onSelect,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  companyCode: string
  onSelect: (item: GlPrefixLookupItem) => void
}) {
  const fetchItems = useCallback(
    async (q: string): Promise<GlPrefixLookupItem[]> => {
      const qs = new URLSearchParams({ company_code: companyCode || "99" })
      if (q) qs.set("search", q)
      const res = await fetch(`${GL_API_BASE}/lookups/prefixes?${qs.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      const rows: GlPrefixLookupItem[] = Array.isArray(json?.items) ? json.items : []
      return rows.sort((a, b) => as400SortCompare(a.prefix_code, b.prefix_code))
    },
    [companyCode]
  )

  return (
    <GlLookupModalShell<GlPrefixLookupItem>
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสแผนก/หน่วยงาน"
      subtitle={`บริษัท ${companyCode || "99"} · พิมพ์รหัสแผนก/หน่วยงานหรือชื่อเพื่อค้นหาทันที`}
      searchPlaceholder="ค้นหารหัสแผนก/หน่วยงาน หรือชื่อหน่วยงาน..."
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.prefix_code}-${i}`}
      onSelect={onSelect}
      columns={[
        {
          header: "รหัสแผนก/หน่วยงาน",
          className: "w-32 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => formatGlPrefix(r.prefix_code) || r.prefix_code || "-",
        },
        {
          header: "ชื่อหน่วยงาน (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อหน่วยงาน (ภาษาอังกฤษ)",
          className: "text-slate-500",
          render: (r) => r.eng_name || "-",
        },
      ]}
    />
  )
}
