"use client"

import React, { useMemo, useState } from "react"
import { Check, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { App210ChequeItem, LookupOption, formatDocNo6, formatMoney } from "./types"

interface LookupModalProps {
  open: boolean
  title: string
  items: LookupOption[]
  onClose: () => void
  onPick: (item: LookupOption) => void
}

export function App210LookupModal({ open, title, items, onClose, onPick }: LookupModalProps) {
  const [query, setQuery] = useState("")

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter(
      (it) => it.code.toLowerCase().includes(q) || it.name.toLowerCase().includes(q)
    )
  }, [items, query])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showClose={false} className="max-w-xl p-0 overflow-hidden gap-0">
        <div className="px-4 py-3 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {title}
          </DialogTitle>
          <span className="text-xs text-slate-500 font-medium">พบ {filtered.length} รายการ</span>
        </div>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">ค้นหารหัสหรือชื่อ:</span>
            <Input
              value={query}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 text-xs flex-1"
            />
          </div>
        </div>

        <div className="max-h-80 overflow-auto bg-white dark:bg-slate-950">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-3 py-2 font-semibold text-slate-700 dark:text-slate-300 w-28">รหัส</th>
                <th className="text-left px-3 py-2 font-semibold text-slate-700 dark:text-slate-300">รายละเอียด</th>
                <th className="text-center px-3 py-2 font-semibold text-slate-700 dark:text-slate-300 w-20">เลือก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="text-center py-8 text-slate-500">
                    ไม่พบรายการที่ค้นหา
                  </td>
                </tr>
              ) : (
                filtered.slice(0, 150).map((it) => (
                  <tr
                    key={it.code}
                    onDoubleClick={() => {
                      onPick(it)
                      onClose()
                    }}
                    className="hover:bg-blue-50/70 dark:hover:bg-blue-950/30 cursor-pointer"
                  >
                    <td className="px-3 py-2 font-mono font-bold text-blue-700 dark:text-blue-400">{it.code}</td>
                    <td className="px-3 py-2 text-slate-800 dark:text-slate-200">{it.name}</td>
                    <td className="px-3 py-1.5 text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onPick(it)
                          onClose()
                        }}
                        className="h-6 px-2 text-[11px]"
                      >
                        เลือก
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs gap-1">
            <X className="w-3.5 h-3.5" /> ปิดหน้าต่าง
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface ChequePickerModalProps {
  open: boolean
  items: App210ChequeItem[]
  onClose: () => void
  onPick: (item: App210ChequeItem) => void
}

export function App210ChequePickerModal({ open, items, onClose, onPick }: ChequePickerModalProps) {
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"ALL" | "N" | "Y">("ALL")

  const counts = useMemo(() => {
    const uncleared = items.filter((it) => it.clear_status !== "Y").length
    const cleared = items.length - uncleared
    return { all: items.length, uncleared, cleared }
  }, [items])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter((it) => {
      if (statusFilter === "N" && it.clear_status === "Y") return false
      if (statusFilter === "Y" && it.clear_status !== "Y") return false
      if (!q) return true
      return (
        it.cheque_no.toLowerCase().includes(q) ||
        it.vendor_code.toLowerCase().includes(q) ||
        it.vendor_name.toLowerCase().includes(q) ||
        it.bank_code.toLowerCase().includes(q) ||
        String(it.payment_voucher_no || "").includes(q)
      )
    })
  }, [items, query, statusFilter])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent showClose={false} className="max-w-3xl p-0 overflow-hidden gap-0">
        <div className="px-4 py-3 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">
            ค้นหาและเลือกรายการเช็ค
          </DialogTitle>
          <span className="text-xs text-slate-500 font-medium">พบ {filtered.length} ฉบับ</span>
        </div>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">คำค้นหาเช็ค / ผู้ขาย / ใบจ่าย:</span>
            <Input
              value={query}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 text-xs flex-1"
            />
          </div>
          <div className="flex items-center rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden shrink-0">
            {[
              { id: "ALL" as const, label: `ทั้งหมด (${counts.all})` },
              { id: "N" as const, label: `ยังไม่ขึ้นเงิน (${counts.uncleared})` },
              { id: "Y" as const, label: `ขึ้นเงินแล้ว (${counts.cleared})` },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`h-8 px-2.5 text-[11px] font-medium cursor-pointer transition-colors ${
                  statusFilter === opt.id
                    ? "bg-blue-600 text-white"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-80 overflow-auto bg-white dark:bg-slate-950">
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left px-2.5 py-2 font-semibold">สถานะ</th>
                <th className="text-left px-2.5 py-2 font-semibold">เลขที่เช็ค</th>
                <th className="text-left px-2.5 py-2 font-semibold">วันที่เช็ค</th>
                <th className="text-left px-2.5 py-2 font-semibold">ธนาคาร</th>
                <th className="text-left px-2.5 py-2 font-semibold">ใบสำคัญจ่าย</th>
                <th className="text-left px-2.5 py-2 font-semibold">ผู้รับเงิน / เจ้าหนี้</th>
                <th className="text-right px-2.5 py-2 font-semibold">ยอดเงินตามเช็ค</th>
                <th className="text-center px-2.5 py-2 font-semibold">เลือก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-500">ไม่พบรายการเช็ค</td>
                </tr>
              ) : (
                filtered.slice(0, 120).map((it) => (
                  <tr
                    key={it.row_key}
                    onDoubleClick={() => {
                      onPick(it)
                      onClose()
                    }}
                    className="hover:bg-blue-50/70 dark:hover:bg-blue-950/30 cursor-pointer"
                  >
                    <td className="px-2.5 py-1.5">
                      <Badge
                        variant="outline"
                        className={
                          it.clear_status === "Y"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]"
                            : "bg-amber-50 text-amber-700 border-amber-200 text-[10px]"
                        }
                      >
                        {it.status_label}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5 font-mono font-bold text-blue-700 dark:text-blue-400">{it.cheque_no}</td>
                    <td className="px-2.5 py-1.5 font-mono">{it.cheque_date}</td>
                    <td className="px-2.5 py-1.5">{it.bank_code}</td>
                    <td className="px-2.5 py-1.5 font-mono">{it.payment_voucher_no ? formatDocNo6(it.payment_voucher_no) : "-"}</td>
                    <td className="px-2.5 py-1.5 truncate max-w-[180px]">{it.vendor_name}</td>
                    <td className="px-2.5 py-1.5 text-right font-mono font-bold">{formatMoney(it.amount)}</td>
                    <td className="px-2.5 py-1.5 text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          onPick(it)
                          onClose()
                        }}
                        className="h-6 px-2 text-[11px]"
                      >
                        เลือก
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs gap-1">
            <X className="w-3.5 h-3.5" /> ปิดหน้าต่าง
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface ConfirmModalProps {
  open: boolean
  title: string
  description: string
  details: Array<{ label: string; value: string }>
  confirmLabel: string
  variant?: "emerald" | "amber" | "rose"
  submitting?: boolean
  onClose: () => void
  onConfirm: () => void
}

export function App210ConfirmModal({
  open,
  title,
  description,
  details,
  confirmLabel,
  variant = "emerald",
  submitting = false,
  onClose,
  onConfirm,
}: ConfirmModalProps) {
  const btnCls =
    variant === "rose"
      ? "bg-rose-600 hover:bg-rose-700 text-white"
      : variant === "amber"
      ? "bg-amber-600 hover:bg-amber-700 text-white"
      : "bg-emerald-600 hover:bg-emerald-700 text-white"

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !submitting && onClose()}>
      <DialogContent showClose={false} className="max-w-md p-0 overflow-hidden gap-0">
        <div className="px-4 py-3 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <DialogTitle className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</DialogTitle>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{description}</p>
        </div>

        <div className="p-4 space-y-2 bg-white dark:bg-slate-950 text-xs">
          {details.map((d, idx) => (
            <div key={idx} className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <span className="text-slate-600 dark:text-slate-400 font-medium">{d.label}</span>
              <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{d.value}</span>
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose} className="h-7 text-xs">
            ยกเลิก
          </Button>
          <Button type="button" size="sm" disabled={submitting} onClick={onConfirm} className={`h-7 text-xs gap-1 font-semibold ${btnCls}`}>
            <Check className="w-3.5 h-3.5" />
            {submitting ? "กำลังบันทึกข้อมูล..." : confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
