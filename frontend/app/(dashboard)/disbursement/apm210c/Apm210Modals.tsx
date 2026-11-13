"use client"

import React, { useState, useMemo } from "react"
import { Search, X, AlertTriangle, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { LookupOption, formatDocNo } from "./types"

interface LookupModalProps {
  open: boolean
  title: string
  items: LookupOption[]
  onSelect: (item: LookupOption) => void
  onClose: () => void
}

export function Apm210LookupModal({ open, title, items, onSelect, onClose }: LookupModalProps) {
  const [q, setQ] = useState("")

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return items.slice(0, 100)
    return items
      .filter((it) => it.code.toLowerCase().includes(s) || it.name.toLowerCase().includes(s))
      .slice(0, 100)
  }, [items, q])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
            <Search className="h-4 w-4 text-blue-600" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">คำค้นหา:</span>
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-8 text-xs"
            />
          </div>
        </div>

        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2 text-left w-32">รหัส</th>
                <th className="px-3 py-2 text-left">ชื่อรายการ</th>
                <th className="px-3 py-2 text-center w-20">เลือก</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-slate-400">
                    ไม่พบข้อมูลที่ตรงกับคำค้นหา
                  </td>
                </tr>
              ) : (
                filtered.map((it, idx) => (
                  <tr
                    key={`${it.code}-${idx}`}
                    onDoubleClick={() => {
                      onSelect(it)
                      setQ("")
                    }}
                    className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                  >
                    <td className="px-3 py-1.5 font-mono font-semibold text-blue-700 dark:text-blue-400">{it.code}</td>
                    <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">{it.name}</td>
                    <td className="px-3 py-1.5 text-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => {
                          onSelect(it)
                          setQ("")
                        }}
                      >
                        <Check className="h-3 w-3 mr-1" /> เลือก
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-4 py-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            ปิดหน้าต่าง (ย้อนกลับ)
          </Button>
        </div>
      </div>
    </div>
  )
}

interface CancelModalProps {
  open: boolean
  paymentNo: number
  payeeName: string
  submitting: boolean
  onConfirm: () => void
  onClose: () => void
}

export function Apm210CancelModal({ open, paymentNo, payeeName, submitting, onConfirm, onClose }: CancelModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 border-b border-rose-100 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <span className="text-sm font-bold">ยืนยันการยกเลิกใบจ่ายเงินสด</span>
        </div>
        <div className="p-4 text-xs text-slate-700 dark:text-slate-300 space-y-2">
          <p>
            คุณต้องการยกเลิกใบจ่ายเงินสดเลขที่{" "}
            <span className="font-mono font-bold text-rose-700 dark:text-rose-400">{formatDocNo(paymentNo)}</span>{" "}
            ({payeeName}) ใช่หรือไม่?
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            ระบบจะทำการคืนยอดหนี้ค้างชำระ ลบรายการบัญชีแยกประเภท และปรับสถานะเอกสารเป็นยกเลิกโดยอัตโนมัติ
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 px-4 py-2.5">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting} className="h-7 text-xs">
            ไม่ยกเลิก
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onConfirm}
            disabled={submitting}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
          >
            {submitting ? "กำลังดำเนินการ..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </div>
      </div>
    </div>
  )
}

