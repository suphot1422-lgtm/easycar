"use client"

import React, { useEffect, useMemo, useState } from "react"
import { AlertCircle, Car, Search, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, formatDocNo } from "@/lib/utils"
import {
  BranchOption,
  Icm230DocumentSummary,
  LookupOption,
  WorkshopVehicleLookupItem,
} from "./types"

export type Icm230LookupKind = "COMPANY" | "BRANCH" | "WORKSHOP_VEHICLE" | null

interface Icm230LookupModalProps {
  kind: Icm230LookupKind
  onClose: () => void
  companies: LookupOption[]
  branches: BranchOption[]
  warehouses: LookupOption[]
  vehicles: WorkshopVehicleLookupItem[]
  loadingVehicles?: boolean
  selectedFromWhs: string
  onChangeFromWhsFilter: (whs: string) => void
  onSelectCode: (kind: "COMPANY" | "BRANCH", code: string) => void
  onSelectVehicle: (v: WorkshopVehicleLookupItem) => void
}

export function Icm230LookupModal(p: Icm230LookupModalProps) {
  const [search, setSearch] = useState("")
  const q = search.trim().toLowerCase()

  useEffect(() => {
    if (p.kind) setSearch("")
  }, [p.kind])

  const filteredCodes = useMemo(() => {
    const src = p.kind === "COMPANY" ? p.companies : p.kind === "BRANCH" ? p.branches : []
    return src.filter((x) => !q || `${x.code} ${x.name}`.toLowerCase().includes(q))
  }, [p.kind, p.companies, p.branches, q])

  const filteredVehicles = useMemo(() => {
    if (p.kind !== "WORKSHOP_VEHICLE") return []
    const matched = p.vehicles.filter((v) => {
      if (p.selectedFromWhs && p.selectedFromWhs !== "ALL" && v.current_whs !== p.selectedFromWhs) {
        return false
      }
      if (!q) return true
      return `${v.frame_no} ${v.engine_no} ${v.item_code} ${v.item_name} ${v.color_code} ${v.ref_doc}`
        .toLowerCase()
        .includes(q)
    })
    const byChassis = new Map<string, WorkshopVehicleLookupItem>()
    for (const v of matched) {
      const k = `${v.frame_no.trim().toUpperCase()}|${v.current_whs.trim().toUpperCase()}`
      const existing = byChassis.get(k)
      if (!existing) {
        byChassis.set(k, { ...v, stock_line_count: 1 })
      } else {
        existing.unit_cost = Math.round(((Number(existing.unit_cost) || 0) + (Number(v.unit_cost) || 0)) * 100) / 100
        existing.qty = (Number(existing.qty) || 0) + (Number(v.qty) || 0)
        existing.stock_line_count = (existing.stock_line_count || 1) + 1
        existing.is_locked_stock = Boolean(existing.is_locked_stock || v.is_locked_stock)
      }
    }
    return Array.from(byChassis.values())
  }, [p.kind, p.vehicles, p.selectedFromWhs, q])

  useEffect(() => {
    if (!p.kind) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F3" || e.key === "F12") {
        e.preventDefault()
        p.onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [p.kind, p.onClose])

  if (!p.kind) return null

  const title =
    p.kind === "COMPANY"
      ? "ค้นหารหัสบริษัท"
      : p.kind === "BRANCH"
      ? "ค้นหารหัสสาขา"
      : "ค้นหารถยนต์ค้างรับคืนจากอู่ต่อเติม"

  return (
    <Dialog open={Boolean(p.kind)} onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent showClose={false} className="sm:max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-4 py-2.5 border-b bg-slate-50 dark:bg-slate-900 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <DialogTitle className="text-sm font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              {p.kind === "WORKSHOP_VEHICLE" && <Car className="w-4 h-4 text-emerald-600" />}
              <span>{title}</span>
            </DialogTitle>
            <Button type="button" variant="outline" size="sm" onClick={p.onClose} className="h-7 px-2.5 text-xs">
              ปิด (F12)
            </Button>
          </div>
        </DialogHeader>

        <div className="px-4 py-2.5 border-b bg-card flex flex-wrap items-center gap-2 shrink-0">
          {p.kind === "WORKSHOP_VEHICLE" && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-medium text-muted-foreground">คลังอู่ต้นทาง:</span>
              <select
                value={p.selectedFromWhs}
                onChange={(e) => p.onChangeFromWhsFilter(e.target.value)}
                className="h-7 rounded border border-input bg-background px-2 text-xs"
              >
                <option value="ALL">ทุกคลังอู่ต่อเติม</option>
                {p.warehouses.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-7 pl-8 text-xs"
            />
          </div>
          <span className="text-xs font-medium text-muted-foreground shrink-0 tabular-nums">
            {p.kind === "WORKSHOP_VEHICLE" ? filteredVehicles.length : filteredCodes.length} รายการ
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2">
          {p.kind === "WORKSHOP_VEHICLE" ? (
            <div className="border rounded overflow-hidden">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="text-[11px]">
                    <TableHead className="font-bold">เลขคัสซี</TableHead>
                    <TableHead className="font-bold">เลขเครื่อง</TableHead>
                    <TableHead className="font-bold">รุ่นรถยนต์</TableHead>
                    <TableHead className="w-16 text-center font-bold">สี</TableHead>
                    <TableHead className="w-20 text-center font-bold">คลังอู่</TableHead>
                    <TableHead className="w-24 text-center font-bold">เอกสารส่งอู่</TableHead>
                    <TableHead className="w-28 text-right font-bold">มูลค่าทุน</TableHead>
                    <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {p.loadingVehicles ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        กำลังโหลดข้อมูลรถยนต์ในคลังอู่ต่อเติม...
                      </TableCell>
                    </TableRow>
                  ) : filteredVehicles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        ไม่พบรถยนต์ค้างรับคืนในคลังอู่ต่อเติมที่เลือก
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredVehicles.map((v, idx) => (
                      <TableRow
                        key={`${v.frame_no}-${v.current_whs}-${idx}`}
                        onClick={() => {
                          if (!v.is_locked_stock) {
                            p.onSelectVehicle(v)
                            p.onClose()
                          }
                        }}
                        className={
                          v.is_locked_stock
                            ? "opacity-60 bg-rose-50/40 cursor-not-allowed"
                            : "cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                        }
                      >
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {v.frame_no}
                          {v.is_locked_stock && (
                            <Badge variant="destructive" className="ml-1.5 text-[9px] px-1">จองขาย</Badge>
                          )}
                        </TableCell>
                        <TableCell className="font-mono">{v.engine_no || "-"}</TableCell>
                        <TableCell>
                          <span className="font-mono text-muted-foreground mr-1">{v.item_code}</span>
                          <span>{v.item_name}</span>
                          {(v.stock_line_count || 1) > 1 && (
                            <span className="ml-1.5 text-[10px] text-blue-600 font-semibold">
                              (+{(v.stock_line_count || 1) - 1} รายการ)
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-mono">{v.color_code || "-"}</TableCell>
                        <TableCell className="text-center font-mono font-semibold">{v.current_whs}</TableCell>
                        <TableCell className="text-center font-mono">
                          {v.ref_doc ? formatDocNo(v.ref_doc) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(v.unit_cost)}</TableCell>
                        <TableCell className="text-center">
                          <Button
                            type="button"
                            size="sm"
                            disabled={v.is_locked_stock}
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
          ) : (
            <div className="border rounded overflow-hidden">
              <Table className="text-xs">
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="text-[11px]">
                    <TableHead className="w-28 font-bold">รหัส</TableHead>
                    <TableHead className="font-bold">ชื่อรายการ</TableHead>
                    <TableHead className="w-20 text-center font-bold">เลือก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCodes.map((c) => (
                    <TableRow
                      key={c.code}
                      onClick={() => {
                        p.onSelectCode(p.kind as "COMPANY" | "BRANCH", c.code)
                        p.onClose()
                      }}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">{c.code}</TableCell>
                      <TableCell>{c.name}</TableCell>
                      <TableCell className="text-center">
                        <Button type="button" size="sm" className="h-6 px-2.5 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white">
                          เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface Icm230CancelDialogProps {
  target: Icm230DocumentSummary | null
  cancelling: boolean
  errorMsg: string
  onClose: () => void
  onConfirm: () => void
}

export function Icm230CancelDialog(p: Icm230CancelDialogProps) {
  if (!p.target) return null
  return (
    <Dialog open={Boolean(p.target)} onOpenChange={(o) => !o && !p.cancelling && p.onClose()}>
      <DialogContent showClose={false} className="sm:max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b bg-rose-50 dark:bg-rose-950/40">
          <DialogTitle className="text-sm font-bold text-rose-800 dark:text-rose-300 flex items-center gap-2">
            <XCircle className="w-4 h-4 text-rose-600" />
            ยืนยันการยกเลิกเอกสารรับรถจากอู่ต่อเติม
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs">
          <p className="leading-relaxed">
            คุณต้องการยกเลิกเอกสารเลขที่{" "}
            <strong className="font-mono text-blue-700 dark:text-blue-400">{formatDocNo(p.target.doc_no)}</strong>{" "}
            (เลขคัสซี <strong className="font-mono">{p.target.frame_no}</strong>) และโอนสต็อกคืนจากคลัง{" "}
            <strong>{p.target.to_whs}</strong> กลับไปคลัง <strong>{p.target.from_whs}</strong> ใช่หรือไม่?
          </p>
          {p.errorMsg && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{p.errorMsg}</span>
            </div>
          )}
        </div>
        <div className="px-4 py-2.5 border-t bg-slate-50 dark:bg-slate-900 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={p.cancelling} onClick={p.onClose} className="h-7 px-3 text-xs">
            ปิด (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={p.cancelling}
            onClick={p.onConfirm}
            className="h-7 px-3 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {p.cancelling ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
