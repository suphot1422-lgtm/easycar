"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Check, Search } from "lucide-react"
import { GlAccountLookup } from "./types"

interface Crm220GlAccountModalProps {
  open: boolean
  companyCode: string
  onClose: () => void
  onSelect: (acc: GlAccountLookup) => void
}

export function Crm220GlAccountModal({
  open,
  companyCode,
  onClose,
  onSelect,
}: Crm220GlAccountModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<GlAccountLookup[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ company_code: companyCode || "99", limit: "80" })
        if (search.trim()) qs.set("search", search.trim())
        const res = await fetch(`/api/car/crm220c/lookups/accounts?${qs}`)
        if (res.ok) {
          const data = await res.json()
          setItems(data.items || [])
        }
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, companyCode, search])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-blue-900 text-white">
          <DialogTitle className="text-sm font-bold">ค้นหารหัสบัญชีแยกประเภท</DialogTitle>
        </DialogHeader>
        <div className="p-3 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสบัญชี หรือชื่อบัญชีเพื่อค้นหาทันที..."
              className="h-7 pl-8 text-xs"
            />
          </div>
          <div className="max-h-[340px] overflow-auto border rounded">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100 sticky top-0">
                <TableRow>
                  <TableHead className="py-1.5 w-36">รหัสบัญชี</TableHead>
                  <TableHead className="py-1.5">ชื่อบัญชี</TableHead>
                  <TableHead className="py-1.5 w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-6 text-slate-400">กำลังโหลด...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={3} className="text-center py-6 text-slate-400">ไม่พบผังบัญชีที่ตรงกับคำค้นหา</TableCell></TableRow>
                ) : (
                  items.map((a) => (
                    <TableRow
                      key={a.account_code}
                      onDoubleClick={() => { onSelect(a); onClose() }}
                      className="cursor-pointer hover:bg-blue-50/70"
                    >
                      <TableCell className="py-1 font-mono font-semibold text-blue-700">{a.account_code}</TableCell>
                      <TableCell className="py-1">{a.account_name}</TableCell>
                      <TableCell className="py-1 text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => { onSelect(a); onClose() }}
                          className="h-6 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <Check className="w-3 h-3 mr-0.5" /> เลือก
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
