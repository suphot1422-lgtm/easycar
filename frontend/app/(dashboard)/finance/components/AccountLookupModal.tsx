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
import { Search, RefreshCw, ChevronLeft, ChevronRight, Check } from "lucide-react"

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
  title = "ค้นหาผังบัญชี (Chart of Accounts Lookup - F4)",
}: AccountLookupModalProps) {
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<AccountLookupItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null)

  const fetchAccounts = useCallback(async () => {
    if (!open) return
    setLoading(true)
    try {
      const offset = (page - 1) * PAGE_SIZE
      const params = new URLSearchParams({
        company_code: companyCode,
        limit: String(PAGE_SIZE),
        offset: String(offset),
      })
      if (query.trim()) {
        params.append("q", query.trim())
      }
      const res = await fetch(`/api/v1/finance/lookup/accounts?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
        setTotal(json.total || 0)
      } else {
        setItems([])
        setTotal(0)
      }
    } catch {
      setItems([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [open, companyCode, query, page])

  useEffect(() => {
    fetchAccounts()
  }, [fetchAccounts])

  // Reset page when query changes
  const handleSearchChange = (val: string) => {
    setQuery(val)
    setPage(1)
    setSelectedIdx(null)
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white">
        <DialogHeader className="px-5 pt-4 pb-2 border-b border-slate-200">
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-900 text-rose-400">
                  F4
                </span>
                {title}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500 mt-0.5">
                เลือกผังบัญชีจากฐานข้อมูลจริง AS/400 GSKAC1 (บริษัท {companyCode}) รวม {total.toLocaleString()} บัญชี
              </DialogDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs bg-slate-50 border-slate-300">
              ISZDTA.GSKAC1
            </Badge>
          </div>
        </DialogHeader>

        {/* Search Bar */}
        <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="พิมพ์รหัสบัญชี หรือชื่อบัญชีภาษาไทย/อังกฤษ เพื่อค้นหา..."
              className="pl-9 h-9 text-xs bg-white border-slate-300 shadow-sm"
              autoFocus
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchAccounts}
            disabled={loading}
            className="h-9 px-3 text-xs"
          >
            <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          </Button>
        </div>

        {/* Table Area */}
        <div className="flex-1 overflow-auto p-3">
          <div className="border border-slate-200 rounded overflow-hidden shadow-sm">
            <Table>
              <TableHeader className="bg-slate-100">
                <TableRow className="h-8">
                  <TableHead className="w-10 text-center text-xs font-bold text-slate-700">#</TableHead>
                  <TableHead className="w-16 text-center text-xs font-bold text-slate-700">หมวด</TableHead>
                  <TableHead className="w-36 text-xs font-bold text-slate-700">รหัสบัญชี</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">ชื่อบัญชี (ภาษาไทย)</TableHead>
                  <TableHead className="w-44 text-xs font-bold text-slate-700">ชื่อบัญชี (English)</TableHead>
                  <TableHead className="w-16 text-center text-xs font-bold text-slate-700">สถานะ</TableHead>
                  <TableHead className="w-16 text-center text-xs font-bold text-slate-700">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-44 text-center text-xs text-slate-400">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-rose-500" />
                      กำลังค้นหาผังบัญชีจาก GSKAC1...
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
                        key={idx}
                        onClick={() => setSelectedIdx(idx)}
                        onDoubleClick={() => {
                          onSelect(acc)
                          onOpenChange(false)
                        }}
                        className={`h-8 cursor-pointer text-xs border-b border-slate-100 transition-colors ${
                          isSelected ? "bg-rose-50/80 font-medium" : "hover:bg-slate-50"
                        }`}
                      >
                        <TableCell className="text-center text-slate-400 font-mono text-[11px]">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-slate-700">
                          {acc.acc_grp}
                        </TableCell>
                        <TableCell className="font-mono font-bold text-red-700">
                          {acc.account_code}
                        </TableCell>
                        <TableCell className="text-slate-900">
                          {acc.account_name}
                        </TableCell>
                        <TableCell className="text-slate-500 text-[11px]">
                          {acc.eng_name || "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            className={`text-[10px] px-1 py-0.2 ${
                              acc.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {acc.status === "A" ? "ปกติ" : "ยกเลิก"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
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

        {/* Modal Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <div className="text-slate-600">
            พบทั้งหมด <span className="font-mono font-bold text-slate-900">{total.toLocaleString()}</span> บัญชี
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500">
              หน้า {page} จาก {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7 w-7 p-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7 w-7 p-0"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
