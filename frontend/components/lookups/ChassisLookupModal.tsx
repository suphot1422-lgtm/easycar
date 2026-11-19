"use client"

import React, { useState, useEffect, useCallback } from "react"
import { Search, Car } from "lucide-react"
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

export interface ChassisLookupItem {
  chassis_no: string
  engine_no: string
  status?: string
  customer_code?: string
  customer_name?: string
  model_name?: string
  product_code?: string
  product_name?: string
  color_code?: string
  unit_cost1?: number
}

export async function lookupExactChassis(
  chassisNo: string
): Promise<ChassisLookupItem | null> {
  const clean = (chassisNo || "").trim()
  if (!clean) return null
  try {
    const res = await fetch(
      `${API_BASE}/api/purchasing/apm150/chassis-lookup?search=${encodeURIComponent(clean)}&limit=10`
    )
    if (!res.ok) return null
    const data = await res.json()
    const list: ChassisLookupItem[] = data.items || data.vehicles || []
    const exact = list.find(
      (v) => (v.chassis_no || "").trim().toUpperCase() === clean.toUpperCase()
    )
    return exact || null
  } catch {
    return null
  }
}

interface ChassisLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (vehicle: ChassisLookupItem) => void
  initialSearch?: string
}

export function ChassisLookupModal({
  open,
  onOpenChange,
  onSelect,
  initialSearch = "",
}: ChassisLookupModalProps) {
  const [search, setSearch] = useState(initialSearch)
  const [items, setItems] = useState<ChassisLookupItem[]>([])
  const [loading, setLoading] = useState(false)

  const fetchChassis = useCallback(async (q: string) => {
    try {
      setLoading(true)
      const params = new URLSearchParams({ limit: "60" })
      if (q.trim()) params.set("search", q.trim())
      const res = await fetch(
        `${API_BASE}/api/purchasing/apm150/chassis-lookup?${params.toString()}`
      )
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || data.vehicles || [])
      }
    } catch (err) {
      console.error("Failed to fetch chassis lookup:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setSearch(initialSearch)
  }, [open, initialSearch])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      fetchChassis(search)
    }, 150)
    return () => clearTimeout(timer)
  }, [open, search, fetchChassis])

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (v) =>
        (v.chassis_no || "").toLowerCase().includes(q) ||
        (v.engine_no || "").toLowerCase().includes(q) ||
        (v.color_code || "").toLowerCase().includes(q) ||
        (v.product_code || "").toLowerCase().includes(q) ||
        (v.product_name || "").toLowerCase().includes(q) ||
        (v.model_name || "").toLowerCase().includes(q)
    )
  }, [items, search])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
        <DialogHeader>
          <DialogTitle className="text-base font-bold flex items-center gap-2">
            <Car className="w-5 h-5 text-emerald-600" />
            <span>ค้นหาคัสซี / เลขตัวถัง (ดึงเลขเครื่องอัตโนมัติ)</span>
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3 text-xs my-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && filteredItems.length === 1) {
                    onSelect(filteredItems[0])
                    onOpenChange(false)
                  }
                }}
                className="pl-8 text-xs h-8 bg-white dark:bg-slate-800 border-emerald-500 focus-visible:ring-emerald-500"
                autoFocus
              />
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
              {filteredItems.length} รายการ
            </span>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded max-h-80 overflow-y-auto">
            <Table>
              <TableHeader className="bg-slate-100 dark:bg-slate-800 text-[11px] sticky top-0">
                <TableRow>
                  <TableHead>คัสซี / เลขตัวถัง</TableHead>
                  <TableHead>เลขเครื่อง</TableHead>
                  <TableHead className="w-24 text-center">รหัสสี</TableHead>
                  <TableHead>รุ่น / สินค้า</TableHead>
                  <TableHead className="w-16 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                      กำลังค้นหาคัสซี / เลขตัวถัง...
                    </TableCell>
                  </TableRow>
                ) : filteredItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-6 text-slate-500">
                      ไม่พบข้อมูลคัสซี / เลขตัวถัง
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredItems.map((v, idx) => (
                    <TableRow
                      key={`${v.chassis_no}-${idx}`}
                      onClick={() => {
                        onSelect(v)
                        onOpenChange(false)
                      }}
                      className="cursor-pointer hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                        {v.chassis_no}
                      </TableCell>
                      <TableCell className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {v.engine_no || "-"}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {v.color_code || "-"}
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate">
                        {v.product_code ? `${v.product_code} ` : ""}
                        {v.product_name || v.model_name || "-"}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white"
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
