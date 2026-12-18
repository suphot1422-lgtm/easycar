"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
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
import {
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Check,
  AlertCircle,
  BookOpen,
} from "lucide-react"

export interface AccountLookupItem {
  account_code: string
  acc_grp: string
  acc_subgrp: string
  acc_type: string
  acc_run: string
  account_name: string
  eng_name: string
  status: string
}

interface AccountLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (account: AccountLookupItem) => void
  companyCode?: string
  title?: string
}

const PAGE_SIZE = 10

export function AccountLookupModal({
  open,
  onOpenChange,
  onSelect,
  companyCode = "99",
  title = "ค้นหาผังบัญชี",
}: AccountLookupModalProps) {
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  const [items, setItems] = useState<AccountLookupItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedIdx, setSelectedIdx] = useState<number>(0)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim())
    }, 200)
    return () => clearTimeout(timer)
  }, [query])

  const fetchAccounts = useCallback(async () => {
    if (!open) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const offset = (page - 1) * PAGE_SIZE
      const params = new URLSearchParams({
        company_code: companyCode,
        limit: String(PAGE_SIZE),
        offset: String(offset),
      })
      if (debouncedQuery) {
        params.append("q", debouncedQuery)
      }
      const res = await fetch(`/api/v1/finance/lookup/accounts?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!res.ok) {
        throw new Error("ไม่สามารถโหลดข้อมูลผังบัญชีได้")
      }
      const json = await res.json()
      setItems(json.items || [])
      setTotal(json.total || 0)
      setSelectedIdx(0)
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการค้นหาผังบัญชี")
      setItems([])
      setTotal(0)
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }, [open, companyCode, debouncedQuery, page])

  useEffect(() => {
    fetchAccounts()
    return () => abortRef.current?.abort()
  }, [fetchAccounts])

  const handleSearchChange = (val: string) => {
    setQuery(val)
    setPage(1)
    setSelectedIdx(0)
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (items.length === 0) return
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setSelectedIdx((prev) => Math.min(items.length - 1, prev + 1))
      } else if (e.key === "ArrowUp") {
        e.preventDefault()
        setSelectedIdx((prev) => Math.max(0, prev - 1))
      } else if (e.key === "Enter") {
        const chosen = items[selectedIdx]
        if (chosen) {
          e.preventDefault()
          onSelect(chosen)
          onOpenChange(false)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, items, selectedIdx, onSelect, onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-3xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden bg-white dark:bg-slate-950"
      >
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <DialogTitle className="text-sm font-bold text-white flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-rose-400" />
            <span>{title}</span>
          </DialogTitle>
          <DialogDescription className="text-[11px] text-slate-300 mt-0.5">
            ผังบัญชีบริษัท {companyCode} รวม {total.toLocaleString()} บัญชี (ดับเบิลคลิกหรือกด Enter เพื่อเลือก)
          </DialogDescription>
        </DialogHeader>

        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-10 flex items-center gap-2 min-w-0">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                ค้นหาบัญชี
              </label>
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-2.5 top-1.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={query}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="พิมพ์รหัสบัญชี หรือชื่อบัญชีภาษาไทย/อังกฤษ..."
                  className="pl-8 h-7 text-xs bg-white dark:bg-slate-950 border-slate-300"
                  autoFocus
                />
              </div>
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={fetchAccounts}
                disabled={loading}
                className="h-7 px-3 text-xs w-full"
              >
                <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin mr-1" : "h-3.5 w-3.5 mr-1"} />
                รีเฟรช
              </Button>
            </div>
          </div>

          {error && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-3">
          <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow className="h-8 border-b border-slate-200 dark:border-slate-700">
                  <TableHead className="w-10 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">#</TableHead>
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">หมวด</TableHead>
                  <TableHead className="w-32 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">รหัสบัญชี</TableHead>
                  <TableHead className="text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ชื่อบัญชีภาษาไทย</TableHead>
                  <TableHead className="w-44 text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">ชื่อภาษาอังกฤษ</TableHead>
                  <TableHead className="w-16 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">สถานะ</TableHead>
                  <TableHead className="w-14 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200 py-1">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center text-xs text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังค้นหาข้อมูลผังบัญชี...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-slate-400">
                      ไม่พบรหัสบัญชีที่ตรงกับเงื่อนไขการค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((acc, idx) => {
                    const isSelected = selectedIdx === idx
                    return (
                      <TableRow
                        key={`${acc.account_code}-${idx}`}
                        onClick={() => setSelectedIdx(idx)}
                        onDoubleClick={() => {
                          onSelect(acc)
                          onOpenChange(false)
                        }}
                        className={`h-8 cursor-pointer text-xs border-b border-slate-100 dark:border-slate-800 transition-colors ${
                          isSelected
                            ? "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                            : "hover:bg-slate-50 dark:hover:bg-slate-900"
                        }`}
                      >
                        <TableCell className="text-center text-slate-400 font-mono text-[11px] py-1">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-slate-700 dark:text-slate-300 py-1">
                          {acc.acc_grp}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-700 dark:text-red-400 py-1">
                          {acc.account_code}
                        </TableCell>
                        <TableCell className="text-slate-900 dark:text-slate-100 py-1">
                          {acc.account_name}
                        </TableCell>
                        <TableCell className="text-slate-500 dark:text-slate-400 text-[11px] py-1">
                          {acc.eng_name || "-"}
                        </TableCell>
                        <TableCell className="text-center py-1 whitespace-nowrap">
                          <Badge
                            className={`text-[10px] px-1.5 py-0 whitespace-nowrap ${
                              acc.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {acc.status === "A" ? "ใช้งาน" : "ยกเลิก"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center py-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation()
                              onSelect(acc)
                              onOpenChange(false)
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

        <DialogFooter className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-row items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              พบทั้งหมด{" "}
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {total.toLocaleString()}
              </span>{" "}
              บัญชี
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1))
                  setSelectedIdx(0)
                }}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-[11px] font-mono px-1.5">
                หน้า {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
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
