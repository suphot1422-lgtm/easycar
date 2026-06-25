"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ShoppingCart, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2, RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface InputTax {
  company: string; branch: string; vend_no: string; doc_no: string
  vend_name: string | null; tax_inv_no: string | null; doc_date: string | null
  base_amt: number; tax_amt: number; total_amt: number; tax_pct: number
  claimed: string; claim_date: string | null; acc_code: string | null; status: string
}

const fmtAmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = (d: string | null) => d ? d.split("T")[0] : "—"

const emptyForm = (): Partial<InputTax> => ({
  company: "88", branch: "00", vend_no: "", doc_no: "", vend_name: "", tax_inv_no: "",
  doc_date: null, base_amt: 0, tax_amt: 0, total_amt: 0, tax_pct: 7,
  claimed: "N", claim_date: null, acc_code: "", status: "A",
})

function rowKey(r: InputTax) {
  return `${r.company}|${r.branch}|${r.vend_no}|${r.doc_no}`
}

export default function SSM250Page() {
  const router = useRouter()
  const [items, setItems] = useState<InputTax[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [claimedFilter, setClaimedFilter] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<InputTax | null>(null)
  const [editTarget, setEditTarget] = useState<InputTax | null>(null)
  const [form, setForm] = useState<Partial<InputTax>>(emptyForm())
  const [error, setError] = useState("")
  const [selected, setSelected] = useState<InputTax | null>(null)
  const PAGE_SIZE = 30

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (claimedFilter) params.set("claimed", claimedFilter)
      const res = await fetch(`${API}/api/v1/setup1/input-tax-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items); setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: InputTax) => rowKey(i) === rowKey(prev)) || null
      })
    } catch { setError("โหลดข้อมูลล้มเหลว") } finally { setLoading(false) }
  }, [page, search, claimedFilter])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: InputTax) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }

  const setF = (k: keyof InputTax, v: string | number | null) => {
    setForm(f => {
      const next = { ...f, [k]: v }
      if (k === "base_amt" || k === "tax_pct") {
        const base = Number(next.base_amt) || 0
        const pct = Number(next.tax_pct) || 0
        next.tax_amt = Math.round(base * pct / 100 * 100) / 100
        next.total_amt = Math.round((base + next.tax_amt) * 100) / 100
      }
      return next
    })
  }

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/input-tax-outstanding/${editTarget.company}/${editTarget.branch}/${editTarget.vend_no}/${editTarget.doc_no}`
        : `${API}/api/v1/setup1/input-tax-outstanding`
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail || "บันทึกล้มเหลว") }
      setDialogOpen(false); fetchData()
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "บันทึกล้มเหลว") }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await fetch(`${API}/api/v1/setup1/input-tax-outstanding/${deleteTarget.company}/${deleteTarget.branch}/${deleteTarget.vend_no}/${deleteTarget.doc_no}`, { method: "DELETE" })
      setDeleteTarget(null); setSelected(null); fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  // Keyboard Shortcuts (F1, F3, F5, F12)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        openAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/setup1")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selected) {
          openEdit(selected)
        } else {
          fetchData()
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        setDialogOpen(false)
        setDeleteTarget(null)
      } else if (e.key === "Enter" && !dialogOpen && !deleteTarget && selected) {
        e.preventDefault()
        openEdit(selected)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selected, dialogOpen, deleteTarget, router, fetchData])

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandTax = items.reduce((s, i) => s + i.tax_amt, 0)
  const grandTotal = items.reduce((s, i) => s + i.total_amt, 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Header — SSM250 */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">SSM250</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold text-foreground">บันทึก/แก้ไข ยอดค้างภาษีซื้อ</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(Input Tax Outstanding)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหาผู้ขาย, เลขที่เอกสาร..."
                className="pl-8 h-7 text-xs w-64"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
            <select className="h-7 text-xs border rounded-md px-2 bg-background" value={claimedFilter}
              onChange={e => { setClaimedFilter(e.target.value); setPage(1) }}>
              <option value="">ทั้งหมด</option>
              <option value="N">ยังไม่ใช้สิทธิ์</option>
              <option value="Y">ใช้สิทธิ์แล้ว</option>
            </select>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchData}>
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* Subfile Table */}
      <div className="flex-1 overflow-auto">
        <Table className="text-xs">
          <TableHeader className="bg-muted/90 sticky top-0 z-10 backdrop-blur-sm">
            <TableRow>
              <TableHead className="w-6 text-[10px]"></TableHead>
              <TableHead className="font-semibold w-24">รหัสผู้ขาย</TableHead>
              <TableHead className="font-semibold">ชื่อผู้ขาย</TableHead>
              <TableHead className="font-semibold w-32">เลขที่เอกสาร</TableHead>
              <TableHead className="font-semibold w-32">เลขที่ใบกำกับ</TableHead>
              <TableHead className="font-semibold w-24 text-center">วันที่</TableHead>
              <TableHead className="font-semibold text-right w-28">ฐานภาษี</TableHead>
              <TableHead className="font-semibold text-right w-28">VAT</TableHead>
              <TableHead className="font-semibold text-right w-28">รวม</TableHead>
              <TableHead className="font-semibold text-center w-24">ใช้สิทธิ์</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล
                </TableCell>
              </TableRow>
            ) : (
              items.map((t, idx) => {
                const isSelected = selected && rowKey(selected) === rowKey(t)
                return (
                  <TableRow
                    key={`${t.company}-${t.branch}-${t.vend_no}-${t.doc_no}-${idx}`}
                    onClick={() => setSelected(t)}
                    onDoubleClick={() => { setSelected(t); openEdit(t) }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-xs",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40",
                      t.status !== "A" && !isSelected && "opacity-60"
                    )}
                  >
                    <TableCell className="text-center text-[11px] py-1 px-1 font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    <TableCell className="font-mono font-medium">{t.vend_no}</TableCell>
                    <TableCell className={cn("max-w-[200px] truncate", isSelected ? "text-primary-foreground/90" : "text-muted-foreground")}>{t.vend_name || "—"}</TableCell>
                    <TableCell className="font-mono">{t.doc_no}</TableCell>
                    <TableCell className={cn("font-mono font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>{t.tax_inv_no || "—"}</TableCell>
                    <TableCell className="font-mono text-center">{fmtDate(t.doc_date)}</TableCell>
                    <TableCell className="text-right font-mono">{fmtAmt(t.base_amt)}</TableCell>
                    <TableCell className={cn("text-right font-mono", isSelected ? "text-primary-foreground" : "text-pink-600")}>{fmtAmt(t.tax_amt)}</TableCell>
                    <TableCell className={cn("text-right font-mono font-bold", isSelected ? "text-primary-foreground" : "")}>{fmtAmt(t.total_amt)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={cn("text-[10px] font-semibold border-none",
                        isSelected ? "bg-primary-foreground/10 text-primary-foreground" :
                        t.claimed === "Y" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600")}>
                        {t.claimed === "Y" ? "ใช้แล้ว" : "รอใช้สิทธิ์"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
            {items.length > 0 && (
              <TableRow className="bg-muted/25 border-t-2 font-bold">
                <TableCell colSpan={6} className="text-right text-xs font-semibold">รวมทั้งหมด (ในหน้านี้)</TableCell>
                <TableCell className="text-right font-mono">{fmtAmt(items.reduce((s, i) => s + i.base_amt, 0))}</TableCell>
                <TableCell className="text-right font-mono text-pink-600">{fmtAmt(grandTax)}</TableCell>
                <TableCell className="text-right font-mono text-foreground">{fmtAmt(grandTotal)}</TableCell>
                <TableCell></TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Action Panel & Pagination */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">
            แสดง {items.length} จาก {total.toLocaleString()} รายการ
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-5 w-5" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-3 w-3" /></Button>
              <span className="text-[10px] text-muted-foreground px-1">{page}/{totalPages}</span>
              <Button variant="outline" size="icon" className="h-5 w-5" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-3 w-3" /></Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 px-3 py-2">
          <Button size="sm" className="h-7 text-[11px]" onClick={openAdd}>
            <Plus className="h-3 w-3 mr-1" />เพิ่ม (F1)
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => { if (selected) openEdit(selected) }} disabled={!selected}>
            <Pencil className="h-3 w-3 mr-1" />แก้ไข (F5)
          </Button>
          <div className="h-4 w-px bg-border mx-0.5" />
          <Button variant="outline" size="sm" className="h-7 text-[11px] text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive" onClick={() => { if (selected) setDeleteTarget(selected) }} disabled={!selected}>
            <Trash2 className="h-3 w-3 mr-1" />ลบ
          </Button>
          <div className="flex-1" />
          <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">
            F3=ออก (กลับหน้าหลัก Setup1) · Double-click หรือ Enter เพื่อแก้ไข · F12=ยกเลิก
          </span>
        </div>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-pink-500 to-rose-600 text-white"><ShoppingCart className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขยอดค้างภาษีซื้อ" : "เพิ่มยอดค้างภาษีซื้อ"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM250 — บันทึกยอดค้างภาษีซื้อที่ยังไม่ได้ใช้สิทธิ์</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1"><Label className="text-xs font-semibold">รหัสบริษัท * (CMPIT1)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2} value={form.company || ""} onChange={e => setF("company", e.target.value.slice(0, 2).toUpperCase())} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">รหัสสาขา * (BRNIT1)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2} value={form.branch || ""} onChange={e => setF("branch", e.target.value.slice(0, 2).toUpperCase())} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">รหัสผู้ขาย * (VNDIT1)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={7} value={form.vend_no || ""} onChange={e => setF("vend_no", e.target.value.slice(0, 7).toUpperCase())} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">เลขที่เอกสาร * (DNOIT1)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={30} value={form.doc_no || ""} onChange={e => setF("doc_no", e.target.value.slice(0, 30))} disabled={!!editTarget} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ชื่อผู้ขาย</Label>
              <Input className="h-8 text-xs" value={form.vend_name || ""} onChange={e => setF("vend_name", e.target.value)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">เลขที่ใบกำกับภาษี (TAXIT1)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={30} value={form.tax_inv_no || ""} onChange={e => setF("tax_inv_no", e.target.value.slice(0, 30))} /></div>
            <div className="space-y-1"><Label className="text-xs">วันที่เอกสาร</Label>
              <Input className="h-8 text-xs font-mono" type="date" value={form.doc_date ? form.doc_date.split("T")[0] : ""} onChange={e => setF("doc_date", e.target.value || null)} /></div>
            <div className="space-y-1"><Label className="text-xs">อัตราภาษี %</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} max={100} step={0.01} value={form.tax_pct || 7} onChange={e => setF("tax_pct", Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">ยอดฐานภาษี *</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.base_amt || 0} onChange={e => setF("base_amt", Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">ยอด VAT (คำนวณอัตโนมัติ)</Label>
              <Input className="h-8 text-xs text-right font-mono bg-muted/50" readOnly value={fmtAmt(form.tax_amt || 0)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs font-semibold">ยอดรวม (คำนวณอัตโนมัติ)</Label>
              <Input className="h-8 text-xs text-right font-mono bg-muted/50" readOnly value={fmtAmt(form.total_amt || 0)} /></div>
            <div className="space-y-1"><Label className="text-xs">ใช้สิทธิ์แล้ว</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background" value={form.claimed || "N"} onChange={e => setF("claimed", e.target.value)}>
                <option value="N">ยังไม่ใช้สิทธิ์</option><option value="Y">ใช้สิทธิ์แล้ว</option>
              </select></div>
            <div className="space-y-1"><Label className="text-xs">วันที่ใช้สิทธิ์</Label>
              <Input className="h-8 text-xs font-mono" type="date" value={form.claim_date ? form.claim_date.split("T")[0] : ""} onChange={e => setF("claim_date", e.target.value || null)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">รหัสบัญชี (ACCIT1)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={12} value={form.acc_code || ""} onChange={e => setF("acc_code", e.target.value.slice(0, 12).toUpperCase())} /></div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDialogOpen(false)} disabled={saving}>
              <X className="mr-1.5 h-3.5 w-3.5" />ยกเลิก (F12)</Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}บันทึก (Enter)</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">ต้องการลบยอดค้างภาษีซื้อ เลขที่ <strong>{deleteTarget?.doc_no}</strong>?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDeleteTarget(null)}>ยกเลิก (F12)</Button>
            <Button variant="destructive" size="sm" className="h-8 text-xs" onClick={handleDelete}>ลบ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
