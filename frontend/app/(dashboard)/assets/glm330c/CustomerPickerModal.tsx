"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { CustomerCandidate } from "./types"

interface CustomerPickerModalProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSelect: (cus: CustomerCandidate) => void
}

export function CustomerPickerModal({ open, onOpenChange, onSelect }: CustomerPickerModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<CustomerCandidate[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    setLoading(true)
    fetch(`/api/v1/assets/glm330/customers?search=${encodeURIComponent(search)}&limit=500`)
      .then((r) => r.json())
      .then((json) => {
        if (active) setItems(json.items || [])
      })
      .catch(() => {
        if (active) setItems([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [open, search])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setSearch("")
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showClose={false}
        className="max-w-3xl bg-white dark:bg-slate-900 p-0 overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
      >
        <DialogHeader className="bg-slate-900 text-white p-3 px-4 shrink-0">
          <DialogTitle className="text-xs font-bold text-white tracking-wide">
            ค้นหารหัสผู้ซื้อ / ลูกค้า (F2)
          </DialogTitle>
        </DialogHeader>

        <div className="p-3 space-y-2 text-xs flex-1 overflow-hidden flex flex-col">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="พิมพ์รหัสหรือชื่อผู้ซื้อเพื่อค้นหา"
            autoFocus
            className="h-8 text-xs shrink-0"
          />

          <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px] font-bold">
                <tr>
                  <th className="p-2 text-left w-28">รหัสลูกค้า</th>
                  <th className="p-2 text-left">ชื่อผู้ซื้อ / นิติบุคคล</th>
                  <th className="p-2 text-left">ที่อยู่</th>
                  <th className="p-2 w-20 text-center">เลือก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      กำลังโหลดรายชื่อผู้ซื้อ...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-400">
                      ไม่พบข้อมูลผู้ซื้อที่ตรงกับการค้นหา
                    </td>
                  </tr>
                ) : (
                  items.map((c) => (
                    <tr
                      key={c.code}
                      onDoubleClick={() => { onSelect(c); onOpenChange(false) }}
                      className="hover:bg-rose-50/40 dark:hover:bg-rose-950/20 cursor-pointer"
                    >
                      <td className="p-2 font-mono font-bold text-rose-700">{c.code}</td>
                      <td className="p-2 font-medium">{c.name}</td>
                      <td className="p-2 text-slate-500 truncate max-w-64">{c.address1}</td>
                      <td className="p-2 text-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => { onSelect(c); onOpenChange(false) }}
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
        </div>

        <DialogFooter className="p-2.5 px-4 bg-slate-50 dark:bg-slate-900 border-t flex items-center justify-between sm:justify-between">
          <span className="text-[11px] text-slate-500">
            แสดง {items.length.toLocaleString("en-US")} รายการ
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => handleOpenChange(false)} className="h-7 text-xs">
            ปิด (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
