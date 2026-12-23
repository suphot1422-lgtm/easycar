"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { BookOpen, Check, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react"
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
  subtitle?: string | ((total: number) => string)
  searchLabel?: string
  searchPlaceholder: string
  unitLabel?: string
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
  searchLabel = "ค้นหา",
  searchPlaceholder,
  unitLabel = "รายการ",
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
      setPage(1)
      setSelectedIdx(0)
      return
    }
    const timer = setTimeout(load, 150)
    return () => clearTimeout(timer)
  }, [open, load])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paged = useMemo(
    () => items.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [items, safePage]
  )

  const pick = useCallback(
    (row: T) => {
      onSelect(row)
      onOpenChange(false)
    },
    [onSelect, onOpenChange]
  )

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        onOpenChange(false)
        return
      }
      if (paged.length === 0) return
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedIdx((prev) => Math.min(paged.length - 1, prev + 1))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedIdx((prev) => Math.max(0, prev - 1))
      } else if (e.key === "Enter") {
        const chosen = paged[selectedIdx]
        if (chosen) {
          e.preventDefault()
          pick(chosen)
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange, paged, selectedIdx, pick])

  const resolvedSubtitle = typeof subtitle === "function" ? subtitle(items.length) : subtitle

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className={cn(
          maxWidthClass,
          "max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
        )}
      >
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-rose-400" />
            <span>{title}</span>
          </DialogTitle>
          {resolvedSubtitle && (
            <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
              {resolvedSubtitle}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-10 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                {searchLabel}
              </label>
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(1)
                    setSelectedIdx(0)
                  }}
                  placeholder={searchPlaceholder}
                  className="pl-8 h-7 text-xs bg-white dark:bg-slate-950 border-slate-300"
                />
              </div>
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={load}
                disabled={loading}
                className="h-7 px-3 text-xs w-full"
              >
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
                รีเฟรช
              </Button>
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-10 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">#</TableHead>
                  {columns.map((col, idx) => (
                    <TableHead key={idx} className={cn("text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1", col.className)}>
                      {col.header}
                    </TableHead>
                  ))}
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={columns.length + 2} className="h-40 text-center text-xs text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังค้นหาข้อมูล...
                    </TableCell>
                  </TableRow>
                ) : paged.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length + 2} className="h-32 text-center text-xs text-slate-400">
                      ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((row, idx) => {
                    const globalIdx = (safePage - 1) * PAGE_SIZE + idx
                    const isSel = selectedIdx === idx
                    return (
                      <TableRow
                        key={getRowKey(row, globalIdx)}
                        onClick={() => setSelectedIdx(idx)}
                        onDoubleClick={() => pick(row)}
                        className={cn(
                          "h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors",
                          isSel
                            ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900"
                        )}
                      >
                        <TableCell className="text-center text-slate-400 font-mono text-[11px] py-1">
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
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              pick(row)
                            }}
                            className="h-6 w-6 p-0 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700"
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

        <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-end gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              พบทั้งหมด{" "}
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {items.length.toLocaleString()}
              </span>{" "}
              {unitLabel}
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1))
                  setSelectedIdx(0)
                }}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-[11px] font-mono px-1.5">
                หน้า {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1))
                  setSelectedIdx(0)
                }}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-7 px-3 text-xs font-semibold shrink-0"
          >
            ปิดหน้าต่าง
          </Button>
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
      subtitle={(total) =>
        `ผังบัญชีบริษัท ${companyCode || "99"} รวม ${total.toLocaleString()} บัญชี (ดับเบิลคลิกหรือกด Enter เพื่อเลือก)`
      }
      searchLabel="ค้นหาบัญชี"
      searchPlaceholder="พิมพ์รหัสบัญชี หรือชื่อบัญชีภาษาไทย/อังกฤษ..."
      unitLabel="บัญชี"
      fetchItems={fetchItems}
      getRowKey={(r, i) => `${r.account_code}-${i}`}
      onSelect={onSelect}
      columns={[
        {
          header: "หมวด",
          className: "w-14 text-center font-mono font-bold text-slate-700 dark:text-slate-300",
          render: (r) => (r.account_code || "").trim().slice(0, 1) || "-",
        },
        {
          header: "รหัสบัญชี",
          className: "w-32 font-mono font-bold text-red-700 dark:text-red-400",
          render: (r) => r.full_account_code || formatGlAccountCode(r.account_code),
        },
        {
          header: "ชื่อบัญชีภาษาไทย",
          className: "text-slate-900 dark:text-slate-100",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อภาษาอังกฤษ",
          className: "w-44 text-slate-500 dark:text-slate-400 text-[11px]",
          render: (r) => r.eng_name || "-",
        },
        {
          header: "สถานะ",
          className: "w-16 text-center whitespace-nowrap",
          render: () => (
            <Badge className="text-[10px] px-1.5 py-0 whitespace-nowrap bg-emerald-100 text-emerald-800 hover:bg-emerald-100">
              ใช้งาน
            </Badge>
          ),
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
