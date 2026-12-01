"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import { AlertCircle, Ban, Check, FileSpreadsheet, RotateCcw, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { formatCurrency } from "@/lib/utils"
import { Arm210BillingNoteItem } from "./types"

export interface Arm210LookupRow {
  code: string
  name: string
  extra?: string
  group?: string
  address1?: string
  address2?: string
  rate?: number
  income_type?: string
  income_type_name?: string
  wht_rate?: number
}

interface Arm210SearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  items: Arm210LookupRow[]
  loading?: boolean
  isCustomerMode?: boolean
  customerGroupFilter?: "ALL" | "1" | "2"
  onCustomerGroupFilterChange?: (g: "ALL" | "1" | "2") => void
  onRemoteSearch?: (q: string) => void
  onSelect: (item: Arm210LookupRow) => void
}

export function Arm210SearchDialog({
  open, onOpenChange, title, items, loading = false,
  isCustomerMode = false, customerGroupFilter = "ALL", onCustomerGroupFilterChange,
  onRemoteSearch, onSelect,
}: Arm210SearchDialogProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setSearchTerm("")
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }, [open])

  const onRemoteSearchRef = useRef(onRemoteSearch)
  onRemoteSearchRef.current = onRemoteSearch

  useEffect(() => {
    if (!open || !onRemoteSearchRef.current) return
    const timer = setTimeout(() => {
      onRemoteSearchRef.current?.(searchTerm.trim())
    }, 150)
    return () => clearTimeout(timer)
  }, [open, searchTerm])

  const filtered = useMemo(() => {
    let list = items
    if (isCustomerMode && customerGroupFilter !== "ALL") {
      list = list.filter((it) => it.group === customerGroupFilter)
    }
    const q = searchTerm.trim().toLowerCase()
    if (!q) return list.slice(0, 200)
    const cleanQ = q.replace(/-/g, "")
    return list
      .filter(
        (it) =>
          it.code.toLowerCase().includes(q) ||
          (cleanQ && it.code.replace(/-/g, "").toLowerCase().includes(cleanQ)) ||
          it.name.toLowerCase().includes(q) ||
          (it.extra && it.extra.toLowerCase().includes(q))
      )
      .slice(0, 200)
  }, [items, searchTerm, isCustomerMode, customerGroupFilter])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="px-5 py-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <DialogTitle className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
            <span>{title}</span>
            <span className="text-xs font-normal text-slate-500">พบ {filtered.length} รายการ</span>
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2">
          {isCustomerMode && onCustomerGroupFilterChange && (
            <div className="flex items-center gap-1.5">
              {(["ALL", "2", "1"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    onCustomerGroupFilterChange(g)
                    setSelectedIndex(0)
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors ${
                    customerGroupFilter === g
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-white dark:bg-slate-800 text-slate-600 border-slate-300"
                  }`}
                >
                  {g === "ALL" ? "ทั้งหมด" : g === "2" ? "นิติบุคคล / บริษัท" : "บุคคลธรรมดา"}
                </button>
              ))}
            </div>
          )}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              ref={inputRef}
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setSelectedIndex(0)
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault()
                  setSelectedIndex((p) => Math.min(p + 1, Math.max(0, filtered.length - 1)))
                } else if (e.key === "ArrowUp") {
                  e.preventDefault()
                  setSelectedIndex((p) => Math.max(p - 1, 0))
                } else if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault()
                  const sel = filtered[selectedIndex]
                  if (sel) {
                    onSelect(sel)
                    onOpenChange(false)
                  }
                }
              }}
              placeholder="พิมพ์รหัสหรือชื่อเพื่อค้นหา..."
              className="pl-9 bg-white dark:bg-slate-950 text-xs h-9 border-slate-300"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-[280px] max-h-[400px]">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800/80 sticky top-0 z-10 text-xs">
              <TableRow>
                <TableHead className="w-32 font-bold">รหัส</TableHead>
                <TableHead className="font-bold">ชื่อ / รายละเอียด</TableHead>
                <TableHead className="w-40 font-bold">ข้อมูลเพิ่มเติม</TableHead>
                <TableHead className="w-16 text-center font-bold">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-10 text-xs text-slate-400">กำลังโหลดข้อมูล...</TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-10 text-xs text-slate-400">ไม่พบข้อมูลที่ตรงกับคำค้นหา</TableCell>
                </TableRow>
              ) : (
                filtered.map((item, idx) => (
                  <TableRow
                    key={`${item.code}-${idx}`}
                    onClick={() => {
                      onSelect(item)
                      onOpenChange(false)
                    }}
                    className={`cursor-pointer text-xs ${
                      idx === selectedIndex ? "bg-emerald-50 dark:bg-emerald-950/40 font-medium" : "hover:bg-slate-50"
                    }`}
                  >
                    <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{item.code}</TableCell>
                    <TableCell>{item.name}</TableCell>
                    <TableCell className="text-slate-500 text-[11px]">{item.extra || "-"}</TableCell>
                    <TableCell className="text-center">
                      <Button type="button" size="sm" variant="ghost" className="h-6 w-6 p-0 text-emerald-600">
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="px-4 py-2 bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center text-[11px] text-slate-500">
          <span>ลูกศรขึ้น/ลง เพื่อเลื่อน • กดเพื่อเลือก • ออกเพื่อปิด</span>
          <Button type="button" size="sm" variant="outline" onClick={() => onOpenChange(false)} className="h-7 text-xs bg-white">
            ปิดหน้าต่าง
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface Arm210BillingModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customerCode: string
  customerName: string
  items: Arm210BillingNoteItem[]
  loading: boolean
  onSelectBillingNote: (bn: Arm210BillingNoteItem) => void
}

export function Arm210BillingModal({
  open, onOpenChange, customerCode, customerName, items, loading, onSelectBillingNote,
}: Arm210BillingModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900">
        <DialogHeader className="px-5 py-3 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-600" />
            <span>เลือกใบวางบิลเพื่อดึงรายการใบกำกับภาษี</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            ลูกหนี้: <strong>{customerCode}</strong> — {customerName}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-3 min-h-[220px]">
          <Table>
            <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
              <TableRow>
                <TableHead className="w-28 text-center">เลขที่ใบวางบิล</TableHead>
                <TableHead className="w-24 text-center">วันที่วางบิล</TableHead>
                <TableHead className="w-20 text-center">จำนวนฉบับ</TableHead>
                <TableHead>เลขที่ใบกำกับในใบวางบิล</TableHead>
                <TableHead className="w-28 text-right">ยอดเงินรวม</TableHead>
                <TableHead className="w-16 text-center">เลือก</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-400">กำลังโหลดข้อมูลใบวางบิล...</TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-400">ไม่พบใบวางบิลของลูกหนี้รายนี้</TableCell>
                </TableRow>
              ) : (
                items.map((bn) => (
                  <TableRow
                    key={`${bn.fiscal_year}-${bn.billing_no}`}
                    onClick={() => {
                      onSelectBillingNote(bn)
                      onOpenChange(false)
                    }}
                    className="cursor-pointer hover:bg-blue-50/60"
                  >
                    <TableCell className="text-center font-mono font-bold text-blue-700">{bn.billing_no}</TableCell>
                    <TableCell className="text-center font-mono">{bn.billing_date || "-"}</TableCell>
                    <TableCell className="text-center font-mono">{bn.items_count}</TableCell>
                    <TableCell className="font-mono text-[11px] truncate max-w-[200px]">{bn.invoice_nos.join(", ")}</TableCell>
                    <TableCell className="text-right font-mono font-bold">{formatCurrency(bn.total_amount)}</TableCell>
                    <TableCell className="text-center">
                      <Button type="button" size="sm" variant="ghost" className="h-6 w-6 p-0 text-blue-600">
                        <Check className="w-3.5 h-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 border-t">
          <Button type="button" size="sm" variant="outline" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ปิดหน้าต่าง
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface Arm210CancelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  receiptNo: string
  customerCode: string
  customerName: string
  netAmount: number
  loading: boolean
  errorMsg: string | null
  onConfirm: () => void
}

export function Arm210CancelDialog({
  open, onOpenChange, receiptNo, customerCode, customerName, netAmount, loading, errorMsg, onConfirm,
}: Arm210CancelDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-600" />
            <span>ยืนยันการยกเลิกใบเสร็จรับเงิน เลขที่ {receiptNo}</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 pt-1 space-y-1.5">
            <span className="block">ลูกหนี้: <strong className="text-slate-900 dark:text-slate-100">{customerCode} {customerName}</strong></span>
            <span className="block">ยอดรับสุทธิ: <strong className="font-mono text-rose-700">{formatCurrency(netAmount)} บาท</strong></span>
            <span className="block rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
              เมื่อยืนยันยกเลิก ระบบจะปรับสถานะใบเสร็จรับเงิน การลงบัญชีแยกประเภท เช็ครับ ภาษีขาย และหัก ณ ที่จ่ายเป็นยกเลิก พร้อมคืนยอดหนี้คงค้างของใบกำกับภาษีกลับเข้าสู่ระบบโดยอัตโนมัติ
            </span>
          </DialogDescription>
        </DialogHeader>
        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => onOpenChange(false)} className="h-8 text-xs">
            ปิดหน้าต่าง
          </Button>
          <Button type="button" variant="destructive" size="sm" disabled={loading} onClick={onConfirm} className="h-8 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5">
            <Ban className="w-3.5 h-3.5" />
            <span>{loading ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบเสร็จ"}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface Arm210ResetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isEditMode: boolean
  receiptNo: string
  onConfirm: () => void
}

export function Arm210ResetDialog({ open, onOpenChange, isEditMode, receiptNo, onConfirm }: Arm210ResetDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm bg-white dark:bg-slate-900">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-blue-600" />
            <span>ยืนยันการคืนค่าข้อมูล</span>
          </DialogTitle>
          <DialogDescription className="text-xs pt-1">
            {isEditMode && receiptNo
              ? `ต้องการคืนค่าข้อมูลเดิมของใบเสร็จรับเงินเลขที่ ${receiptNo} ใช่หรือไม่?`
              : "ต้องการล้างค่าและเริ่มต้นแบบฟอร์มใบเสร็จรับเงินใหม่ใช่หรือไม่?"}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs">ปิด</Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
            className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
          >
            ยืนยันคืนค่า
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
