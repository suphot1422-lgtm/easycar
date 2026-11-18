"use client"

import React, { useState, useEffect, useMemo } from "react"
import { Search, Palette } from "lucide-react"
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

const API_BASE =
  typeof window !== "undefined"
    ? ""
    : process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

export interface ColorOption {
  code: string
  name: string
}

interface ColorLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (color: ColorOption) => void
  colors?: ColorOption[]
  initialSearch?: string
}

export function ColorLookupModal({
  open,
  onOpenChange,
  onSelect,
  colors: propColors,
  initialSearch = "",
}: ColorLookupModalProps) {
  const [search, setSearch] = useState(initialSearch)
  const [fetchedColors, setFetchedColors] = useState<ColorOption[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setSearch(initialSearch)
    if (propColors && propColors.length > 0) return

    let cancelled = false
    const load = async () => {
      try {
        setLoading(true)
        const res = await fetch(`${API_BASE}/api/purchasing/apm110/lookups`)
        if (res.ok) {
          const data = await res.json()
          if (!cancelled) {
            setFetchedColors(data.colors || [])
          }
        }
      } catch (err) {
        console.error("Failed to fetch color lookups:", err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [open, propColors, initialSearch])

  const allColors = propColors && propColors.length > 0 ? propColors : fetchedColors

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allColors
    return allColors.filter(
      (c) =>
        (c.code || "").toLowerCase().includes(q) ||
        (c.name || "").toLowerCase().includes(q)
    )
  }, [allColors, search])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Palette className="w-5 h-5 text-blue-600" />
            <span>ค้นหารหัสสี</span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 text-xs my-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหารหัสสี หรือ ชื่อสี..."
              className="pl-8 text-xs h-8 bg-white dark:bg-slate-800"
              autoFocus
            />
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded max-h-72 overflow-y-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                <TableRow>
                  <TableHead className="w-24 text-center">รหัสสี</TableHead>
                  <TableHead>ชื่อสี / คำอธิบาย</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                      กำลังโหลดข้อมูลรหัสสี...
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-6 text-slate-500">
                      ไม่พบข้อมูลรหัสสี
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((c) => (
                    <TableRow
                      key={c.code}
                      onClick={() => {
                        onSelect(c)
                        onOpenChange(false)
                      }}
                      className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                    >
                      <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                        {c.code}
                      </TableCell>
                      <TableCell>{c.name}</TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-xs text-blue-600 hover:text-blue-800"
                        >
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
