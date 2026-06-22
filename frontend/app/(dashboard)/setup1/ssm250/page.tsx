"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { ShoppingCart, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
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
  company: "", branch: "", vend_no: "", doc_no: "", vend_name: "", tax_inv_no: "",
  doc_date: null, base_amt: 0, tax_amt: 0, total_amt: 0, tax_pct: 7,
  claimed: "N", claim_date: null, acc_code: "", status: "A",
})

export default function SSM250Page() {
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
    } catch { setError("โหลดข้อมูลล้มเหลว") } finally { setLoading(false) }
  }, [page, search, claimedFilter])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: InputTax) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }

  // Auto-calc tax and total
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
      setDeleteTarget(null); fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandTax = items.reduce((s, i) => s + i.tax_amt, 0)
  const grandTotal = items.reduce((s, i) => s + i.total_amt, 0)

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Link href="/dashboard" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> หน้าหลัก
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <Link href="/setup1" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Setup1</Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-xs font-medium">ยอดค้างภาษีซื้อ</span>
      </div>

      <Card className="border-none shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
              <ShoppingCart className="h-4.5 w-4.5 text-pink-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">บันทึก/แก้ไข ยอดค้างภาษีซื้อ</CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">SSM250 — Input Tax Outstanding · {total} รายการ</p>
            </div>
          </div>
          <Button size="sm" className="h-8 text-xs font-medium" onClick={openAdd}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> เพิ่มรายการ
          </Button>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input placeholder="ค้นหาผู้ขาย, เลขที่เอกสาร, เลขที่ใบกำกับ..." className="pl-8 h-8 text-xs" value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }} />
            </div>
            <select className="h-8 text-xs border rounded-md px-2 bg-background" value={claimedFilter}
              onChange={e => { setClaimedFilter(e.target.value); setPage(1) }}>
              <option value="">ใช้สิทธิ์: ทั้งหมด</option>
              <option value="N">ยังไม่ใช้สิทธิ์</option>
              <option value="Y">ใช้สิทธิ์แล้ว</option>
            </select>
          </div>

          <div className="rounded-md border max-h-[650px] overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="font-semibold">รหัสผู้ขาย</TableHead>
                  <TableHead className="font-semibold">ชื่อผู้ขาย</TableHead>
                  <TableHead className="font-semibold">เลขที่เอกสาร</TableHead>
                  <TableHead className="font-semibold">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="font-semibold">วันที่</TableHead>
                  <TableHead className="font-semibold text-right">ฐานภาษี</TableHead>
                  <TableHead className="font-semibold text-right">VAT</TableHead>
                  <TableHead className="font-semibold text-right">รวม</TableHead>
                  <TableHead className="font-semibold text-center">ใช้สิทธิ์</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, idx) => (
                  <TableRow key={`${t.company}-${t.branch}-${t.vend_no}-${t.doc_no}-${idx}`} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-mono font-medium">{t.vend_no}</TableCell>
                    <TableCell className="text-muted-foreground max-w-[130px] truncate">{t.vend_name || "—"}</TableCell>
                    <TableCell className="font-mono">{t.doc_no}</TableCell>
                    <TableCell className="font-mono text-primary">{t.tax_inv_no || "—"}</TableCell>
                    <TableCell className="font-mono">{fmtDate(t.doc_date)}</TableCell>
                    <TableCell className="text-right font-mono">{fmtAmt(t.base_amt)}</TableCell>
                    <TableCell className="text-right font-mono text-pink-600">{fmtAmt(t.tax_amt)}</TableCell>
                    <TableCell className="text-right font-mono font-bold">{fmtAmt(t.total_amt)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={cn("text-[10px] font-semibold border-none",
                        t.claimed === "Y" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600")}>
                        {t.claimed === "Y" ? "ใช้แล้ว" : "รอใช้สิทธิ์"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => openEdit(t)}><Pencil className="h-3 w-3" /></Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-rose-500 hover:text-rose-600 hover:bg-rose-50" onClick={() => setDeleteTarget(t)}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length > 0 && (
                  <TableRow className="bg-muted/20 border-t-2">
                    <TableCell colSpan={5} className="text-right text-xs font-semibold">รวมทั้งหมด</TableCell>
                    <TableCell className="text-right font-mono font-bold">{fmtAmt(items.reduce((s,i)=>s+i.base_amt,0))}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-pink-600">{fmtAmt(grandTax)}</TableCell>
                    <TableCell className="text-right font-mono font-bold">{fmtAmt(grandTotal)}</TableCell>
                    <TableCell colSpan={2}></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-muted-foreground">แสดง {Math.min((page-1)*PAGE_SIZE+1,total)}–{Math.min(page*PAGE_SIZE,total)} จาก {total} รายการ</span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft className="h-3.5 w-3.5"/></Button>
                <span className="text-xs px-2">{page}/{totalPages}</span>
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page>=totalPages} onClick={()=>setPage(p=>p+1)}><ChevronRight className="h-3.5 w-3.5"/></Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-pink-500 to-rose-600 text-white"><ShoppingCart className="h-3.5 w-3.5"/></span>
              {editTarget ? "แก้ไขยอดค้างภาษีซื้อ" : "เพิ่มยอดค้างภาษีซื้อ"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM250 — บันทึกยอดค้างภาษีซื้อที่ยังไม่ได้ใช้สิทธิ์</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1"><Label className="text-xs">รหัสบริษัท *</Label>
              <Input className="h-8 text-xs font-mono" value={form.company||""} onChange={e=>setF("company",e.target.value)} disabled={!!editTarget}/></div>
            <div className="space-y-1"><Label className="text-xs">รหัสสาขา *</Label>
              <Input className="h-8 text-xs font-mono" value={form.branch||""} onChange={e=>setF("branch",e.target.value)} disabled={!!editTarget}/></div>
            <div className="space-y-1"><Label className="text-xs">รหัสผู้ขาย *</Label>
              <Input className="h-8 text-xs font-mono" value={form.vend_no||""} onChange={e=>setF("vend_no",e.target.value)} disabled={!!editTarget}/></div>
            <div className="space-y-1"><Label className="text-xs">เลขที่เอกสาร *</Label>
              <Input className="h-8 text-xs font-mono" value={form.doc_no||""} onChange={e=>setF("doc_no",e.target.value)} disabled={!!editTarget}/></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ชื่อผู้ขาย</Label>
              <Input className="h-8 text-xs" value={form.vend_name||""} onChange={e=>setF("vend_name",e.target.value)}/></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">เลขที่ใบกำกับภาษี</Label>
              <Input className="h-8 text-xs font-mono" value={form.tax_inv_no||""} onChange={e=>setF("tax_inv_no",e.target.value)}/></div>
            <div className="space-y-1"><Label className="text-xs">วันที่เอกสาร</Label>
              <Input className="h-8 text-xs" type="date" value={form.doc_date?.split("T")[0]||""} onChange={e=>setF("doc_date",e.target.value||null)}/></div>
            <div className="space-y-1"><Label className="text-xs">อัตราภาษี %</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} max={100} step={0.01} value={form.tax_pct||7} onChange={e=>setF("tax_pct",Number(e.target.value))}/></div>
            <div className="space-y-1"><Label className="text-xs">ยอดฐานภาษี</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.base_amt||0} onChange={e=>setF("base_amt",Number(e.target.value))}/></div>
            <div className="space-y-1"><Label className="text-xs">ยอด VAT (คำนวณอัตโนมัติ)</Label>
              <Input className="h-8 text-xs text-right font-mono bg-muted/50" readOnly value={fmtAmt(form.tax_amt||0)}/></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ยอดรวม (คำนวณอัตโนมัติ)</Label>
              <Input className="h-8 text-xs text-right font-mono bg-muted/50" readOnly value={fmtAmt(form.total_amt||0)}/></div>
            <div className="space-y-1"><Label className="text-xs">ใช้สิทธิ์แล้ว</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background" value={form.claimed||"N"} onChange={e=>setF("claimed",e.target.value)}>
                <option value="N">ยังไม่ใช้สิทธิ์</option><option value="Y">ใช้สิทธิ์แล้ว</option>
              </select></div>
            <div className="space-y-1"><Label className="text-xs">วันที่ใช้สิทธิ์</Label>
              <Input className="h-8 text-xs" type="date" value={form.claim_date?.split("T")[0]||""} onChange={e=>setF("claim_date",e.target.value||null)}/></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">รหัสบัญชี</Label>
              <Input className="h-8 text-xs font-mono" value={form.acc_code||""} onChange={e=>setF("acc_code",e.target.value)}/></div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={()=>setDialogOpen(false)} disabled={saving}>
              <X className="mr-1.5 h-3.5 w-3.5"/>ยกเลิก</Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSave} disabled={saving}>
              {saving?<Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/>:<Save className="mr-1.5 h-3.5 w-3.5"/>}บันทึก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={()=>setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">ต้องการลบยอดค้างภาษีซื้อ เลขที่ <strong>{deleteTarget?.doc_no}</strong>?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={()=>setDeleteTarget(null)}>ยกเลิก</Button>
            <Button variant="destructive" size="sm" className="h-8 text-xs" onClick={handleDelete}>ลบ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
