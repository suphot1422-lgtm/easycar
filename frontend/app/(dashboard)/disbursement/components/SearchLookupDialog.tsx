"use client"

import React, { useState, useMemo, useEffect, useRef } from "react"
import { Search, Check } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { as400SortCompare } from "@/lib/utils"

export interface LookupItem {
  code: string
  name: string
  extra?: string
  full_label?: string
}

interface SearchLookupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  items: LookupItem[]
  onSelect: (item: LookupItem) => void
}

export function SearchLookupDialog({
  open,
  onOpenChange,
  title,
  items,
  onSelect,
}: SearchLookupDialogProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setSearchTerm("")
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open])

  const filteredItems = useMemo(() => {
    let result = [...items]
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim()
      const cleanQ = q.replace(/-/g, "")
      result = result.filter(
        (it) =>
          it.code.toLowerCase().includes(q) ||
          (cleanQ && it.code.replace(/-/g, "").toLowerCase().includes(cleanQ)) ||
          it.name.toLowerCase().includes(q) ||
          (it.extra && it.extra.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => as400SortCompare(a.code, b.code))
  }, [items, searchTerm])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setSelectedIndex((prev) => Math.min(prev + 1, filteredItems.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setSelectedIndex((prev) => Math.max(prev - 1, 0))
    } else if (e.key === "Enter" && filteredItems.length > 0) {
      e.preventDefault()
      const sel = filteredItems[selectedIndex]
      if (sel) {
        onSelect(sel)
        onOpenChange(false)
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="px-5 py-3.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <DialogTitle className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
            <span>{title}</span>
            <span className="text-xs font-normal text-slate-500">
              พบ {filteredItems.length} รายการ
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              ref={inputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setSelectedIndex(0)
              }}
              onKeyDown={handleKeyDown}
              className="pl-9 bg-white dark:bg-slate-950 text-sm h-9 border-slate-300 dark:border-slate-700 focus-visible:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-[300px] max-h-[420px]">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800/80 sticky top-0 z-10 text-xs">
              <TableRow>
                <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-300">รหัส</TableHead>
                <TableHead className="font-bold text-slate-700 dark:text-slate-300">ชื่อ / รายละเอียด</TableHead>
                {filteredItems.some((i) => i.extra) && (
                  <TableHead className="w-36 font-bold text-slate-700 dark:text-slate-300">ข้อมูลเสริม</TableHead>
                )}
                <TableHead className="w-16 text-center font-bold text-slate-700 dark:text-slate-300">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={filteredItems.some((i) => i.extra) ? 4 : 3}
                    className="text-center py-10 text-sm text-slate-400"
                  >
                    ไม่พบข้อมูลที่ตรงกับคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((item, idx) => (
                  <TableRow
                    key={`${item.code}-${idx}`}
                    onClick={() => {
                      onSelect(item)
                      onOpenChange(false)
                    }}
                    className={`cursor-pointer transition-colors text-xs ${
                      idx === selectedIndex
                        ? "bg-indigo-50 dark:bg-indigo-950/40 font-medium"
                        : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <TableCell className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {item.code}
                    </TableCell>
                    <TableCell className="text-slate-800 dark:text-slate-200">
                      {item.name}
                    </TableCell>
                    {filteredItems.some((i) => i.extra) && (
                      <TableCell className="text-slate-500 text-[11px]">
                        {item.extra || "-"}
                      </TableCell>
                    )}
                    <TableCell className="text-center">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0 text-indigo-600 hover:text-indigo-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs text-slate-500">
          <div>
            <span>[ลูกศรขึ้น/ลง] เลื่อนแถว</span>
            <span className="mx-2">•</span>
            <span>[Enter] เลือกรายการ</span>
            <span className="mx-2">•</span>
            <span>[Esc] ปิด</span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="h-7 text-xs bg-white dark:bg-slate-900 border-slate-300"
          >
            ปิด
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
