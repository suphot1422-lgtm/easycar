"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Check, ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react"

interface PlateLookupItem {
  company_code: string
  branch_code: string
  plate_no_full: string
  province_code: string
  province_name: string
  status_label: string
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode: string
  branchCode: string
  onSelect: (plateNo: string) => void
}

const PAGE_SIZE = 10

export function RedReportPlateLookupModal({ open, onOpenChange, companyCode, branchCode, onSelect }: Props) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<PlateLookupItem[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)

  const loadPlates = useCallback(async (q: string) => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (companyCode && companyCode !== "ALL") qs.set("company_code", companyCode)
      if (branchCode && branchCode !== "ALL") qs.set("branch_code", branchCode)
      if (q.trim()) qs.set("search", q.trim())
      qs.set("limit", "100")
      const res = await fetch(`/api/v1/red-plates/reports/lookup-plates?${qs.toString()}`)
      if (!res.ok) return
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setPage(1)
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => { loadPlates(query) }, 160)
    return () => clearTimeout(t)
  }, [open, query, loadPlates])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        onOpenChange(false)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onOpenChange])

  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const paged = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-2xl p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
        <DialogHeader className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ค้นหาเลขที่ป้ายแดง
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 space-y-2.5">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คำค้นหา</label>
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="พิมพ์หมวดหรือเลขป้ายแดง..."
                className="h-7 w-full pl-7 pr-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800">
                <TableRow className="h-7">
                  <TableHead className="px-2 text-center text-[11px] font-bold">เลขที่ป้ายแดง</TableHead>
                  <TableHead className="px-2 text-[11px] font-bold">จังหวัด</TableHead>
                  <TableHead className="px-2 text-center text-[11px] font-bold">สาขา</TableHead>
                  <TableHead className="px-2 text-center text-[11px] font-bold">สถานะ</TableHead>
                  <TableHead className="px-2 text-center text-[11px] font-bold w-16">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-slate-400">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-1.5" />กำลังค้นหา...
                    </TableCell>
                  </TableRow>
                ) : paged.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-24 text-center text-slate-400">ไม่พบเลขที่ป้ายแดง</TableCell>
                  </TableRow>
                ) : (
                  paged.map((it, idx) => (
                    <TableRow
                      key={`${it.company_code}-${it.branch_code}-${it.plate_no_full}-${idx}`}
                      className="h-7 cursor-pointer hover:bg-blue-50 dark:hover:bg-slate-800"
                      onClick={() => {
                        onSelect(it.plate_no_full)
                        onOpenChange(false)
                      }}
                    >
                      <TableCell className="px-2 text-center font-mono font-semibold text-slate-900 dark:text-slate-100">{it.plate_no_full}</TableCell>
                      <TableCell className="px-2 text-slate-700 dark:text-slate-300">{it.province_name}</TableCell>
                      <TableCell className="px-2 text-center font-mono text-slate-600 dark:text-slate-400">{it.branch_code}</TableCell>
                      <TableCell className="px-2 text-center text-slate-700 dark:text-slate-300">{it.status_label}</TableCell>
                      <TableCell className="px-2 text-center">
                        <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px] gap-1">
                          <Check className="w-3 h-3" />เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <DialogFooter className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between sm:justify-between">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
            <Button type="button" size="sm" variant="outline" className="h-7 w-7 p-0" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-3.5 h-3.5" />
            </Button>
            <span className="font-mono px-1">หน้า {page} / {totalPages}</span>
            <Button type="button" size="sm" variant="outline" className="h-7 w-7 p-0" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs px-3" onClick={() => onOpenChange(false)}>
            ปิด (F3)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
