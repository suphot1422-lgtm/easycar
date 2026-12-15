"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { formatCurrency } from "@/lib/utils"

export interface ActiveAssetCandidate {
  asset_code: string
  barcode: string
  asset_name: string
  group_code: string
  type_code: string
  serial_no: number
  branch_code: string
  dept_code: string
  start_date: string
  cost: number
  acc_dep: number
  nbv: number
}

interface AssetPickerModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  assets: ActiveAssetCandidate[]
  onSelect: (asset: ActiveAssetCandidate) => void
}

const GROUP_LABELS: Record<string, string> = {
  "21": "21 อาคาร",
  "22": "22 สิ่งก่อสร้าง",
  "23": "23 เครื่องมือฯ",
  "24": "24 รถยนต์",
  "25": "25 เครื่องตกแต่งฯ",
  "26": "26 ที่ดิน",
  "27": "27 ส่วนเพิ่มที่ดิน",
  "28": "28 ปรับปรุงที่ดิน",
  "32": "32 ค่าลิขสิทธิ์",
}

export function AssetPickerModal({ open, onOpenChange, assets, onSelect }: AssetPickerModalProps) {
  const [search, setSearch] = useState("")
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL")

  const groups = Array.from(new Set(assets.map((a) => a.group_code).filter(Boolean))).sort()
  const q = search.trim().toLowerCase()
  const filtered = assets.filter((a) => {
    const matchGroup = selectedGroup === "ALL" || a.group_code === selectedGroup
    if (!matchGroup) return false
    if (!q) return true
    return (
      a.barcode.toLowerCase().includes(q) ||
      a.asset_code.toLowerCase().includes(q) ||
      a.asset_name.toLowerCase().includes(q) ||
      a.group_code.toLowerCase().includes(q)
    )
  })

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSearch("")
      setSelectedGroup("ALL")
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-4xl bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
      >
        <DialogHeader className="bg-slate-900 text-white p-3 px-4 shrink-0">
          <DialogTitle className="text-xs font-bold text-white tracking-wide">
            ค้นหาทรัพย์สินที่ใช้งานอยู่ (F2)
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="พิมพ์รหัสบาร์โค้ด รหัสทรัพย์สิน หรือชื่อทรัพย์สิน..."
            aria-label="ค้นหารหัสบาร์โค้ดหรือชื่อทรัพย์สิน"
            className="h-8 text-xs shrink-0"
            autoFocus
          />

          {groups.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedGroup("ALL")}
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                  selectedGroup === "ALL"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                }`}
              >
                ทั้งหมด ({assets.length})
              </button>
              {groups.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGroup(g)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                    selectedGroup === g
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {GROUP_LABELS[g] || g}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] font-bold">
                <tr>
                  <th className="text-left p-2">รหัสบาร์โค้ด</th>
                  <th className="text-left p-2">ชื่อทรัพย์สิน</th>
                  <th className="text-center p-2">วันที่ได้มา</th>
                  <th className="text-right p-2">ราคาทุน</th>
                  <th className="text-right p-2">ค่าเสื่อมสะสม</th>
                  <th className="text-right p-2">มูลค่าสุทธิ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-400">
                      ไม่พบทรัพย์สินที่ตรงกับคำค้นหา
                    </td>
                  </tr>
                ) : (
                  filtered.map((a) => (
                    <tr
                      key={a.barcode}
                      onClick={() => {
                        onSelect(a)
                        handleOpenChange(false)
                      }}
                      className="hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <td className="p-2 font-mono font-bold text-rose-700 dark:text-rose-400">
                        {a.barcode}
                      </td>
                      <td className="p-2 font-medium text-slate-800 dark:text-slate-200 max-w-[260px] truncate">
                        {a.asset_name}
                      </td>
                      <td className="p-2 text-center font-mono">{a.start_date}</td>
                      <td className="p-2 text-right font-mono">{formatCurrency(a.cost)}</td>
                      <td className="p-2 text-right font-mono text-rose-600">{formatCurrency(a.acc_dep)}</td>
                      <td className="p-2 text-right font-mono font-bold text-emerald-700">
                        {formatCurrency(a.nbv)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <DialogFooter className="p-2.5 px-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0 flex items-center justify-between sm:justify-between">
          <span className="text-[11px] text-slate-500">
            แสดง {filtered.length.toLocaleString("en-US")} จากทั้งหมด {assets.length.toLocaleString("en-US")} รายการ
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-7.5 px-3 text-xs"
          >
            ปิดหน้าต่าง (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
