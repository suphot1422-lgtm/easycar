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
import { GL_API_BASE } from "./glUtils"

const PAGE_SIZE = 10

export interface SimpleLookupItem {
  code: string
  thai_name: string
  eng_name?: string
  short_name?: string
  display_name: string
}

interface LookupColumn {
  header: string
  className?: string
  render: (row: SimpleLookupItem) => React.ReactNode
}

interface SimpleLookupModalProps {
  open: boolean
  onOpenChange: (o: boolean) => void
  onSelect: (item: SimpleLookupItem) => void
}

interface LinkingLookupShellProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  subtitle: string
  searchPlaceholder: string
  endpoint: string
  columns: LookupColumn[]
  onSelect: (item: SimpleLookupItem) => void
  maxWidthClass?: string
}

function LinkingLookupModalShell({
  open,
  onOpenChange,
  title,
  subtitle,
  searchPlaceholder,
  endpoint,
  columns,
  onSelect,
  maxWidthClass = "max-w-3xl",
}: LinkingLookupShellProps) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<SimpleLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedIdx, setSelectedIdx] = useState(0)

  const load = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const qs = new URLSearchParams({ limit: "200" })
      if (query.trim()) qs.set("search", query.trim())
      const res = await fetch(`${GL_API_BASE}${endpoint}?${qs.toString()}`)
      if (!res.ok) {
        setItems([])
        return
      }
      const json = await res.json()
      const raw: Record<string, unknown>[] = Array.isArray(json?.items) ? json.items : []
      const mapped: SimpleLookupItem[] = raw
        .map((r) => {
          const code = String(r.code ?? "").trim()
          const thaiName = String(r.thai_name ?? "").trim()
          const engName = String(r.eng_name ?? "").trim()
          const shortName = String(r.short_name ?? "").trim()
          const displayName = String(r.display_name ?? thaiName ?? engName ?? code).trim()
          return {
            code,
            thai_name: thaiName,
            eng_name: engName || undefined,
            short_name: shortName || undefined,
            display_name: displayName || code,
          }
        })
        .filter((r) => Boolean(r.code))
        .sort((a, b) => as400SortCompare(a.code, b.code))
      setItems(mapped)
      setSelectedIdx(0)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [open, query, endpoint])

  useEffect(() => {
    if (!open) {
      setQuery("")
      setPage(1)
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
        e.stopPropagation()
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

  const pick = (row: SimpleLookupItem) => {
    onSelect(row)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className={cn(
          maxWidthClass,
          "w-[95vw] max-h-[88vh] flex flex-col overflow-hidden p-0 gap-0"
        )}
      >
        <DialogHeader className="shrink-0 px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {title}
          </DialogTitle>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </DialogHeader>

        <div className="shrink-0 px-4 py-2 border-b bg-white dark:bg-background flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
              placeholder={searchPlaceholder}
              className="h-7 pl-8 text-xs"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={load}
            className="h-7 px-2.5 text-xs shrink-0"
          >
            <RefreshCw className={cn("w-3.5 h-3.5 mr-1", loading && "animate-spin")} />
            ค้นหา
          </Button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-background">
          <Table containerClassName="flex-1 min-h-0 overflow-auto">
            <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 z-10">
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
                  <TableCell
                    colSpan={columns.length + 2}
                    className="h-44 text-center text-xs text-slate-400"
                  >
                    <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                    กำลังค้นหาข้อมูล...
                  </TableCell>
                </TableRow>
              ) : paged.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 2}
                    className="h-44 text-center text-xs text-slate-400"
                  >
                    ไม่พบข้อมูลตามเงื่อนไขที่ค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                paged.map((row, idx) => {
                  const globalIdx = (safePage - 1) * PAGE_SIZE + idx
                  const isSel = selectedIdx === globalIdx
                  return (
                    <TableRow
                      key={`${row.code}-${globalIdx}`}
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

        <DialogFooter className="shrink-0 px-4 py-2 border-t bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-between sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>
              ทั้งหมด{" "}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {items.length.toLocaleString()}
              </strong>{" "}
              รายการ
              <span className="ml-1.5 text-[11px] text-slate-400">
                (ดับเบิลคลิกที่แถวเพื่อเลือก)
              </span>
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

export function GlCustomerLookupModal({
  open,
  onOpenChange,
  onSelect,
}: SimpleLookupModalProps) {
  return (
    <LinkingLookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสลูกหนี้"
      subtitle="พิมพ์รหัสลูกหนี้หรือชื่อลูกหนี้เพื่อค้นหาทันที"
      searchPlaceholder="ค้นหารหัสลูกหนี้ หรือชื่อลูกหนี้..."
      endpoint="/lookups/customers"
      onSelect={onSelect}
      columns={[
        {
          header: "รหัสลูกหนี้",
          className: "w-28 font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => r.code,
        },
        {
          header: "ชื่อลูกหนี้ (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อลูกหนี้ (ภาษาอังกฤษ)",
          className: "text-slate-500",
          render: (r) => r.eng_name || "-",
        },
      ]}
    />
  )
}

export function GlVendorLookupModal({
  open,
  onOpenChange,
  onSelect,
}: SimpleLookupModalProps) {
  return (
    <LinkingLookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสเจ้าหนี้"
      subtitle="พิมพ์รหัสเจ้าหนี้หรือชื่อเจ้าหนี้เพื่อค้นหาทันที"
      searchPlaceholder="ค้นหารหัสเจ้าหนี้ หรือชื่อเจ้าหนี้..."
      endpoint="/lookups/vendors"
      onSelect={onSelect}
      columns={[
        {
          header: "รหัสเจ้าหนี้",
          className: "w-28 font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => r.code,
        },
        {
          header: "ชื่อเจ้าหนี้ (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อเจ้าหนี้ (ภาษาอังกฤษ)",
          className: "text-slate-500",
          render: (r) => r.eng_name || "-",
        },
      ]}
    />
  )
}

export function GlItemLookupModal({
  open,
  onOpenChange,
  onSelect,
}: SimpleLookupModalProps) {
  return (
    <LinkingLookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสสินค้า"
      subtitle="พิมพ์รหัสสินค้าหรือชื่อสินค้าเพื่อค้นหาทันที"
      searchPlaceholder="ค้นหารหัสสินค้า หรือชื่อสินค้า..."
      endpoint="/lookups/items"
      onSelect={onSelect}
      maxWidthClass="max-w-4xl"
      columns={[
        {
          header: "รหัสสินค้า",
          className: "w-44 font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => r.code,
        },
        {
          header: "ชื่อสินค้า (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อสินค้า (ภาษาอังกฤษ)",
          className: "text-slate-500",
          render: (r) => r.eng_name || "-",
        },
      ]}
    />
  )
}

export function GlDocCodeLookupModal({
  open,
  onOpenChange,
  onSelect,
}: SimpleLookupModalProps) {
  return (
    <LinkingLookupModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="ค้นหารหัสเอกสาร"
      subtitle="พิมพ์รหัสเอกสารหรือชื่อประเภทเอกสารเพื่อค้นหาทันที"
      searchPlaceholder="ค้นหารหัสเอกสาร หรือชื่อประเภทเอกสาร..."
      endpoint="/lookups/doc-codes"
      onSelect={onSelect}
      columns={[
        {
          header: "รหัสเอกสาร",
          className: "w-28 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400",
          render: (r) => r.code,
        },
        {
          header: "ชื่อเอกสาร (ภาษาไทย)",
          render: (r) => r.thai_name || r.display_name || "-",
        },
        {
          header: "ชื่อย่อ",
          className: "w-24 text-center font-mono text-slate-600 dark:text-slate-300",
          render: (r) => r.short_name || "-",
        },
      ]}
    />
  )
}
