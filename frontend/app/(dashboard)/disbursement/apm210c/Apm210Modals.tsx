"use client"

import React, { useState, useEffect } from "react"
import { Search, Ban, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { LookupOption, formatDocNo6 } from "./types"

interface LookupModalProps {
  open: boolean
  title: string
  items: LookupOption[]
  asyncSearchUrl?: string
  onSelect: (item: LookupOption) => void
  onClose: () => void
}

export function Apm210LookupModal({
  open,
  title,
  items,
  asyncSearchUrl,
  onSelect,
  onClose,
}: LookupModalProps) {
  const [query, setQuery] = useState("")
  const [asyncItems, setAsyncItems] = useState<LookupOption[]>([])
  const [loadingAsync, setLoadingAsync] = useState(false)

  useEffect(() => {
    if (!open) {
      setQuery("")
      return
    }
    if (!asyncSearchUrl) return
    let active = true
    setLoadingAsync(true)
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${asyncSearchUrl}?q=${encodeURIComponent(query.trim())}&limit=80`)
        if (res.ok && active) {
          const data = await res.json()
          setAsyncItems(data.items || [])
        }
      } finally {
        if (active) setLoadingAsync(false)
      }
    }, 150)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, query, asyncSearchUrl])

  if (!open) return null

  const sourceList = asyncSearchUrl ? asyncItems : items
  const q = query.trim().toLowerCase()
  const filtered = q
    ? sourceList.filter(
        (it) =>
          it.code.toLowerCase().includes(q) ||
          it.name.toLowerCase().includes(q) ||
          (it.chassis || "").toLowerCase().includes(q)
      )
    : sourceList.slice(0, 120)

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-600" />
            <span>{title}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600 shrink-0">คำค้นหา:</span>
            <Input
              autoFocus
              value={query}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setQuery(e.target.value)}
              className="h-7 text-xs bg-white dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {loadingAsync ? (
            <div className="py-8 text-center text-xs text-slate-400">
              <RefreshCw className="w-4 h-4 animate-spin mx-auto mb-1 text-blue-500" />
              กำลังค้นหาข้อมูล...
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">ไม่พบข้อมูลที่ค้นหา</div>
          ) : (
            filtered.map((it) => (
              <button
                key={it.code}
                type="button"
                onClick={() => {
                  onSelect(it)
                  onClose()
                }}
                className="w-full px-4 py-2 text-left hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center justify-between text-xs cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400 w-24 shrink-0 truncate">
                    {it.code}
                  </span>
                  <span className="text-slate-800 dark:text-slate-200 truncate">{it.name}</span>
                </div>
                <span className="text-[11px] text-blue-600 shrink-0 ml-2">เลือก</span>
              </button>
            ))
          )}
        </div>

        <DialogFooter className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            แสดง {filtered.length} จาก {sourceList.length} รายการ
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            ปิดหน้าต่าง
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CancelModalProps {
  open: boolean
  paymentNo: number | null
  canceling: boolean
  onConfirm: () => void
  onClose: () => void
}

export function Apm210CancelConfirmModal({
  open,
  paymentNo,
  canceling,
  onConfirm,
  onClose,
}: CancelModalProps) {
  if (!open || !paymentNo) return null

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !canceling && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
        <DialogHeader className="px-5 py-4 border-b border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30">
          <DialogTitle className="text-sm font-bold text-rose-800 dark:text-rose-300 flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-600" />
            ยืนยันการยกเลิกใบจ่ายเงินสด
          </DialogTitle>
        </DialogHeader>

        <div className="p-5 text-xs space-y-2 text-slate-700 dark:text-slate-300">
          <p>
            ต้องการยกเลิกใบจ่ายเงินสดเลขที่{" "}
            <strong className="font-mono text-rose-700 dark:text-rose-400">
              {formatDocNo6(paymentNo)}
            </strong>{" "}
            ใช่หรือไม่?
          </p>
          <p className="text-slate-500">
            ระบบจะทำการปรับสถานะเอกสารเป็นยกเลิก คืนยอดหนี้เจ้าหนี้ที่ถูกตัดจ่าย และยกเลิกรายการลงบัญชีที่เกี่ยวข้องทั้งหมด
          </p>
        </div>

        <DialogFooter className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={canceling}
            onClick={onClose}
            className="h-7 text-xs"
          >
            ปิดหน้าต่าง
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={canceling}
            onClick={onConfirm}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
          >
            {canceling ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
