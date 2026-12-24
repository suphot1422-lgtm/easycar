"use client"

import React, { useEffect, useState } from "react"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

export interface CustomerHit {
  customer_code: string
  customer_code_formatted?: string
  customer_name: string
  customer_group: string
  customer_type?: string
}

interface CustModalProps {
  open: boolean
  companyCode: string
  initialGroup: string
  onClose: () => void
  onSelect: (c: CustomerHit) => void
}

export function Rgm260CustomerModal({ open, companyCode, initialGroup, onClose, onSelect }: CustModalProps) {
  const lockedIndividual = companyCode === "88"
  const [group, setGroup] = useState(lockedIndividual ? "INDIVIDUAL" : initialGroup || "ALL")
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<CustomerHit[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    setGroup(lockedIndividual ? "INDIVIDUAL" : initialGroup || "ALL")
  }, [open, lockedIndividual, initialGroup])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/v1/registration/lookups/customers?q=${encodeURIComponent(query)}&customer_group=${group}&limit=50`
        )
        const d = await res.json()
        setItems(d.items || [])
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, query, group])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12") { e.preventDefault(); onClose() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <span className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-400" /> ค้นหารหัสลูกค้า
          </span>
          <button onClick={onClose} className="p-1 text-slate-300 hover:text-white"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-3 border-b bg-slate-50 space-y-2 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-600 mr-1">ประเภทลูกค้า:</span>
            {!lockedIndividual && (
              <Button size="sm" variant={group === "ALL" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setGroup("ALL")}>ทั้งหมด</Button>
            )}
            <Button size="sm" variant={group === "INDIVIDUAL" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setGroup("INDIVIDUAL")}>1 — บุคคลธรรมดา</Button>
            {!lockedIndividual && (
              <Button size="sm" variant={group === "CORPORATE" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setGroup("CORPORATE")}>2 — บริษัท / นิติบุคคล</Button>
            )}
          </div>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="พิมพ์รหัสลูกค้า หรือชื่อลูกค้า..." className="h-7 text-xs bg-white" autoFocus />
        </div>

        <div className="overflow-y-auto flex-1 min-h-0 divide-y divide-slate-100 text-xs">
          {loading ? (
            <div className="p-6 text-center text-slate-400">กำลังค้นหา...</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center text-slate-400">ไม่พบข้อมูลลูกค้าที่ตรงกัน</div>
          ) : items.map((c) => (
            <div
              key={c.customer_code}
              onDoubleClick={() => onSelect(c)}
              className="px-4 py-2 hover:bg-emerald-50 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-mono font-bold text-slate-800 shrink-0">{c.customer_code_formatted || c.customer_code}</span>
                <Badge variant="outline" className="text-[10px] shrink-0">
                  {c.customer_group === "CORPORATE" ? "นิติบุคคล" : "บุคคลธรรมดา"}
                </Badge>
                <span className="truncate text-slate-700">{c.customer_name}</span>
              </div>
              <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shrink-0" onClick={() => onSelect(c)}>เลือก</Button>
            </div>
          ))}
        </div>

        <div className="px-4 py-2 border-t bg-slate-50 flex justify-end shrink-0">
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>ปิด (F12)</Button>
        </div>
      </div>
    </div>
  )
}

interface GlModalProps {
  open: boolean
  companyCode: string
  initialQuery: string
  onClose: () => void
  onSelect: (acc: { acct_code: string; acct_name: string }) => void
}

export function Rgm260GlAccountModal({ open, companyCode, initialQuery, onClose, onSelect }: GlModalProps) {
  const [query, setQuery] = useState(initialQuery)
  const [items, setItems] = useState<{ acct_code: string; acct_name: string }[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (open) setQuery(initialQuery)
  }, [open, initialQuery])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(
          `/api/v1/registration/rgm260c/gl-accounts?company_code=${companyCode}&q=${encodeURIComponent(query)}&limit=50`
        )
        const d = await res.json()
        setItems(d.items || [])
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, query, companyCode])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "F12") { e.preventDefault(); onClose() }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <span className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-400" /> ค้นหาผังบัญชี (บริษัท {companyCode})
          </span>
          <button onClick={onClose} className="p-1 text-slate-300 hover:text-white"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3 border-b bg-slate-50 shrink-0">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="พิมพ์รหัสบัญชี (ขึ้นต้นด้วยตัวเลข) หรือชื่อบัญชี..." className="h-7 text-xs bg-white" autoFocus />
        </div>
        <div className="overflow-y-auto flex-1 min-h-0 divide-y divide-slate-100 text-xs">
          {loading ? (
            <div className="p-6 text-center text-slate-400">กำลังค้นหา...</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center text-slate-400">ไม่พบผังบัญชีที่ตรงกัน</div>
          ) : items.map((acc) => (
            <div
              key={acc.acct_code}
              onDoubleClick={() => onSelect(acc)}
              className="px-4 py-2 hover:bg-emerald-50 flex items-center justify-between cursor-pointer"
            >
              <span><strong className="font-mono text-slate-800">{acc.acct_code}</strong> — {acc.acct_name}</span>
              <Button size="sm" className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => onSelect(acc)}>เลือก</Button>
            </div>
          ))}
        </div>
        <div className="px-4 py-2 border-t bg-slate-50 flex justify-end shrink-0">
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}>ปิด (F12)</Button>
        </div>
      </div>
    </div>
  )
}
