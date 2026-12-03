"use client"

import { useState, useMemo } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search, AlertTriangle, X, Check } from "lucide-react"
import { LookupItem } from "./types"

interface RejectLookupModalProps {
  open: boolean
  onClose: () => void
  reasons: LookupItem[]
  onSelect: (item: LookupItem) => void
}

export function RejectLookupModal({ open, onClose, reasons, onSelect }: RejectLookupModalProps) {
  const [q, setQ] = useState("")
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return reasons
    return reasons.filter((r) => r.code.toLowerCase().includes(s) || r.name.toLowerCase().includes(s))
  }, [q, reasons])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 w-full max-w-lg shadow-xl overflow-hidden flex flex-col max-h-[80vh]">
        <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between">
          <span className="text-sm font-bold">ค้นหารหัสเหตุผลการไม่อนุมัติ</span>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 border-b border-slate-200 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="พิมพ์รหัสหรือคำอธิบายเหตุผล..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>
        <div className="flex-1 overflow-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">ไม่พบข้อมูลรหัสเหตุผล</div>
          ) : (
            filtered.map((r) => (
              <div
                key={r.code}
                onClick={() => {
                  onSelect(r)
                  onClose()
                }}
                className="px-4 py-2 flex items-center justify-between hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400 w-12">{r.code}</span>
                  <span className="text-slate-800 dark:text-slate-200">{r.name}</span>
                </div>
                <Button type="button" size="sm" className="h-6 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  เลือก
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

interface ReleaseModalProps {
  open: boolean
  onClose: () => void
  orderNo: number
  approvalNo: number
  submitting: boolean
  onConfirm: (note1: string, note2: string, note3: string) => void
}

export function ReleaseApprovalModal({
  open,
  onClose,
  orderNo,
  approvalNo,
  submitting,
  onConfirm,
}: ReleaseModalProps) {
  const [n1, setN1] = useState("")
  const [n2, setN2] = useState("")
  const [n3, setN3] = useState("")

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 w-full max-w-md shadow-xl overflow-hidden">
        <div className="bg-rose-700 text-white px-4 py-2.5 flex items-center justify-between">
          <span className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            ยืนยันการปล่อยอนุมัติขายรถยนต์
          </span>
          <button type="button" onClick={onClose} className="text-rose-100 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            ต้องการปล่อยการอนุมัติใบสั่งจองเลขที่ <strong className="font-mono text-slate-900 dark:text-white">{orderNo}</strong>{" "}
            {approvalNo > 0 ? `(เลขที่อนุมัติ ${approvalNo})` : ""} ใช่หรือไม่? ระบบจะคืนสต็อกรถยนต์และยกเลิกรายการบัญชีที่เชื่อมโยงทั้งหมด
          </p>
          <div className="space-y-1.5">
            <label className="font-semibold text-slate-600 dark:text-slate-300">หมายเหตุการปล่อยอนุมัติ (ถ้ามี)</label>
            <Input value={n1} onChange={(e) => setN1(e.target.value)} maxLength={30} placeholder="หมายเหตุบรรทัดที่ 1" className="h-7 text-xs" />
            <Input value={n2} onChange={(e) => setN2(e.target.value)} maxLength={30} placeholder="หมายเหตุบรรทัดที่ 2" className="h-7 text-xs" />
            <Input value={n3} onChange={(e) => setN3(e.target.value)} maxLength={30} placeholder="หมายเหตุบรรทัดที่ 3" className="h-7 text-xs" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={() => onConfirm(n1, n2, n3)}
              className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              {submitting ? "กำลังดำเนินการ..." : "ยืนยันปล่อยอนุมัติ"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

interface OverrideConfirmModalProps {
  open: boolean
  onClose: () => void
  warnings: string[]
  submitting: boolean
  onConfirm: () => void
}

export function OverrideConfirmModal({
  open,
  onClose,
  warnings,
  submitting,
  onConfirm,
}: OverrideConfirmModalProps) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-amber-300 dark:border-amber-700 w-full max-w-md shadow-xl overflow-hidden">
        <div className="bg-amber-600 text-white px-4 py-2.5 flex items-center justify-between">
          <span className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            พบเงื่อนไขแจ้งเตือนก่อนอนุมัติ
          </span>
          <button type="button" onClick={onClose} className="text-amber-100 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <ul className="list-disc pl-4 space-y-1 text-amber-800 dark:text-amber-300 font-medium">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
          <p className="text-slate-600 dark:text-slate-300">
            ต้องการใช้สิทธิ์อนุมัติพิเศษเพื่อดำเนินการอนุมัติต่อหรือไม่?
          </p>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
              ยกเลิก
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={onConfirm}
              className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{submitting ? "กำลังบันทึก..." : "ยืนยันอนุมัติพิเศษ"}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
