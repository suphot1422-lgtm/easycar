"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Search } from "lucide-react"
import { kbFetch, fmtMoney } from "./kb-utils"

export type LookupKind = "customer" | "vehicle" | "product" | "gl-account"

interface KbLookupModalProps {
  open: boolean
  kind: LookupKind
  companyCode?: string
  onClose: () => void
  onSelect: (item: any) => void
}

const TITLES: Record<LookupKind, string> = {
  customer: "ค้นหาลูกค้า / คู่ค้า",
  vehicle: "ค้นหาเลขตัวถังรถยนต์ / รุ่นรถ",
  product: "ค้นหารหัสและชื่อสินค้า",
  "gl-account": "ค้นหารหัสบัญชีแยกประเภท",
}

export function KbLookupModal({ open, kind, companyCode = "99", onClose, onSelect }: KbLookupModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const q = encodeURIComponent(search.trim())
        let url = ""
        if (kind === "customer") url = `/lookups/customers?search=${q}`
        else if (kind === "vehicle") url = `/kbm110/vehicles?search=${q}`
        else if (kind === "product") url = `/lookups/products?search=${q}`
        else url = `/lookups/gl-accounts?company_code=${encodeURIComponent(companyCode)}&search=${q}`
        const res = await kbFetch<{ items: any[] }>(url)
        if (active) setItems(res.items || [])
      } catch {
        if (active) setItems([])
      } finally {
        if (active) setLoading(false)
      }
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, kind, companyCode, search])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col p-4 gap-3">
        <DialogHeader className="pb-2 border-b">
          <DialogTitle className="text-sm font-bold text-slate-900">{TITLES[kind]}</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1.5 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อเพื่อค้นหา..."
              className="h-7 pl-8 text-xs"
              autoFocus
            />
          </div>
          <Button variant="outline" size="sm" onClick={onClose} className="h-7 text-xs">
            ปิด (F12)
          </Button>
        </div>

        <div className="flex-1 overflow-auto border rounded-md">
          <table className="w-full text-xs">
            <thead className="bg-slate-100 sticky top-0 text-slate-700 font-semibold border-b">
              <tr>
                {kind === "vehicle" ? (
                  <>
                    <th className="text-left px-2.5 py-1.5">เลขตัวถัง</th>
                    <th className="text-left px-2.5 py-1.5">รุ่นรถ</th>
                    <th className="text-left px-2.5 py-1.5">สี</th>
                    <th className="text-left px-2.5 py-1.5">เลขเครื่อง</th>
                    <th className="text-right px-2.5 py-1.5">ราคารถ</th>
                  </>
                ) : kind === "product" ? (
                  <>
                    <th className="text-left px-2.5 py-1.5">รหัสสินค้า</th>
                    <th className="text-left px-2.5 py-1.5">ชื่อสินค้า</th>
                    <th className="text-left px-2.5 py-1.5">หน่วย</th>
                    <th className="text-right px-2.5 py-1.5">ราคาต่อหน่วย</th>
                  </>
                ) : (
                  <>
                    <th className="text-left px-2.5 py-1.5 w-32">รหัส</th>
                    <th className="text-left px-2.5 py-1.5">ชื่อภาษาไทย</th>
                    <th className="text-left px-2.5 py-1.5">รายละเอียดเพิ่มเติม</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading ? (
                <tr><td colSpan={5} className="text-center py-6 text-slate-400">กำลังค้นหา...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={5} className="text-center py-6 text-slate-400">ไม่พบข้อมูลที่ตรงกับคำค้นหา</td></tr>
              ) : (
                items.map((it, idx) => (
                  <tr
                    key={idx}
                    onClick={() => {
                      onSelect(it)
                      onClose()
                    }}
                    className="hover:bg-rose-50 cursor-pointer transition-colors"
                  >
                    {kind === "vehicle" ? (
                      <>
                        <td className="px-2.5 py-1.5 font-mono font-semibold text-slate-900">{it.serial_no}</td>
                        <td className="px-2.5 py-1.5">{it.model_code} {it.model_name}</td>
                        <td className="px-2.5 py-1.5">{it.color_code} {it.color_name}</td>
                        <td className="px-2.5 py-1.5 font-mono">{it.engine_no}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(it.unit_price)}</td>
                      </>
                    ) : kind === "product" ? (
                      <>
                        <td className="px-2.5 py-1.5 font-mono font-semibold text-slate-900">{it.code}</td>
                        <td className="px-2.5 py-1.5">{it.name_th}</td>
                        <td className="px-2.5 py-1.5">{it.unit_th}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono">{fmtMoney(it.unit_price)}</td>
                      </>
                    ) : (
                      <>
                        <td className="px-2.5 py-1.5 font-mono font-semibold text-slate-900">{it.code}</td>
                        <td className="px-2.5 py-1.5">{it.name_th}</td>
                        <td className="px-2.5 py-1.5 text-slate-500">{it.name_en || it.addr1 || "-"}</td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  )
}
