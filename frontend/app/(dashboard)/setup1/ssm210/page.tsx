"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Receipt, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ArPayment {
  id: number; company: string; branch: string; cust_no: string; doc_no: string
  pay_doc_no: string | null; pay_date: string | null; pay_method: string | null
  pay_amt: number; bank_code: string | null; cheque_no: string | null; note: string | null; status: string
}

const fmtAmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = (d: string | null) => d ? d.split("T")[0] : "—"

const emptyForm = (): Partial<ArPayment> => ({
  company: "", branch: "", cust_no: "", doc_no: "", pay_doc_no: "", pay_date: null,
  pay_method: "CASH", pay_amt: 0, bank_code: "", cheque_no: "", note: "", status: "A",
})

const PAY_METHODS = ["CASH", "CHEQUE", "TRANSFER"]

export default function SSM210Page() {
  const [items, setItems] = useState<ArPayment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ArPayment | null>(null)
  const [editTarget, setEditTarget] = useState<ArPayment | null>(null)
  const [form, setForm] = useState<Partial<ArPayment>>(emptyForm())
  const [error, setError] = useState("")
  const PAGE_SIZE = 30

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      const res = await fetch(`${API}/api/v1/setup1/ar-payments?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items); setTotal(data.total)
    } catch { setError("โหลดข้อมูลล้มเหลว") } finally { setLoading(false) }
  }, [page, search])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: ArPayment) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }
  const setF = (k: keyof ArPayment, v: string | number | null) => setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      const url = editTarget ? `${API}/api/v1/setup1/ar-payments/${editTarget.id}` : `${API}/api/v1/setup1/ar-payments`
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
      await fetch(`${API}/api/v1/setup1/ar-payments/${deleteTarget.id}`, { method: "DELETE" })
      setDeleteTarget(null); fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandAmt = items.reduce((s, i) => s + i.pay_amt, 0)

  const methodBadge = (m: string | null) => {
    if (!m) return null
    const cls = m === "CASH" ? "bg-emerald-500/10 text-emerald-600" : m === "CHEQUE" ? "bg-blue-500/10 text-blue-600" : "bg-violet-500/10 text-violet-600"
    const label = m === "CASH" ? "เงินสด" : m === "CHEQUE" ? "เช็ค" : "โอน"
    return <Badge variant="outline" className={cn("text-[10px] font-semibold border-none", cls)}>{label}</Badge>
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Link href="/dashboard" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> หน้าหลัก
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <Link href="/setup1" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Setup1</Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-xs font-medium">บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้</span>
      </div>

      <Card className="border-none shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-green-500/10 border border-green-500/20 flex items-center justify-center">
              <Receipt className="h-4.5 w-4.5 text-green-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้</CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">SSM210 — AR Payment Entry · {total} รายการ</p>
            </div>
          </div>
          <Button size="sm" className="h-8 text-xs font-medium" onClick={openAdd}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> บันทึกการชำระ
          </Button>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          <div className="relative max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input placeholder="ค้นหารหัสลูกค้า, เลขที่เอกสาร..." className="pl-8 h-8 text-xs" value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }} />
          </div>

          <div className="rounded-md border overflow-auto max-h-[650px]">
            <Table className="text-xs">
              <TableHeader className="bg-muted sticky top-0 z-10">
                <TableRow>
                  <TableHead className="font-semibold">#</TableHead>
                  <TableHead className="font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold">เลขที่ AR</TableHead>
                  <TableHead className="font-semibold">เลขที่ใบรับเงิน</TableHead>
                  <TableHead className="font-semibold">วันที่รับชำระ</TableHead>
                  <TableHead className="font-semibold text-center">วิธีชำระ</TableHead>
                  <TableHead className="font-semibold">เลขที่เช็ค</TableHead>
                  <TableHead className="font-semibold text-right">ยอดรับชำระ</TableHead>
                  <TableHead className="w-16"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, idx) => (
                  <TableRow key={`${t.id}-${idx}`} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-mono text-muted-foreground">{t.id}</TableCell>
                    <TableCell className="font-mono font-medium">{t.cust_no}</TableCell>
                    <TableCell className="font-mono">{t.doc_no}</TableCell>
                    <TableCell className="font-mono font-medium text-primary">{t.pay_doc_no || "—"}</TableCell>
                    <TableCell className="font-mono">{fmtDate(t.pay_date)}</TableCell>
                    <TableCell className="text-center">{methodBadge(t.pay_method)}</TableCell>
                    <TableCell className="font-mono">{t.cheque_no || "—"}</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-600">{fmtAmt(t.pay_amt)}</TableCell>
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
                    <TableCell colSpan={7} className="text-right text-xs font-semibold">รวมยอดรับชำระทั้งหมด</TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-600">{fmtAmt(grandAmt)}</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-muted-foreground">แสดง {Math.min((page-1)*PAGE_SIZE+1,total)}–{Math.min(page*PAGE_SIZE,total)} จาก {total} รายการ</span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                <span className="text-xs px-2">{page}/{totalPages}</span>
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page>=totalPages} onClick={()=>setPage(p=>p+1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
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
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 text-white"><Receipt className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขการชำระลูกหนี้" : "บันทึกการชำระลูกหนี้"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM210 — บันทึกการชำระยอดค้างชำระลูกหนี้</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1"><Label className="text-xs">รหัสบริษัท *</Label>
              <Input className="h-8 text-xs font-mono" value={form.company||""} onChange={e=>setF("company",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสสาขา *</Label>
              <Input className="h-8 text-xs font-mono" value={form.branch||""} onChange={e=>setF("branch",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสลูกค้า *</Label>
              <Input className="h-8 text-xs font-mono" value={form.cust_no||""} onChange={e=>setF("cust_no",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">เลขที่ AR เดิม *</Label>
              <Input className="h-8 text-xs font-mono" value={form.doc_no||""} onChange={e=>setF("doc_no",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">เลขที่ใบรับเงิน</Label>
              <Input className="h-8 text-xs font-mono" value={form.pay_doc_no||""} onChange={e=>setF("pay_doc_no",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">วันที่รับชำระ</Label>
              <Input className="h-8 text-xs" type="date" value={form.pay_date?.split("T")[0]||""} onChange={e=>setF("pay_date",e.target.value||null)} /></div>
            <div className="space-y-1"><Label className="text-xs">วิธีชำระ</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background" value={form.pay_method||"CASH"} onChange={e=>setF("pay_method",e.target.value)}>
                {PAY_METHODS.map(m => <option key={m} value={m}>{m === "CASH" ? "เงินสด" : m === "CHEQUE" ? "เช็ค" : "โอนเงิน"}</option>)}
              </select></div>
            <div className="space-y-1"><Label className="text-xs">ยอดรับชำระ *</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.pay_amt||0} onChange={e=>setF("pay_amt",Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสธนาคาร</Label>
              <Input className="h-8 text-xs font-mono" value={form.bank_code||""} onChange={e=>setF("bank_code",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">เลขที่เช็ค</Label>
              <Input className="h-8 text-xs font-mono" value={form.cheque_no||""} onChange={e=>setF("cheque_no",e.target.value)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">หมายเหตุ</Label>
              <Input className="h-8 text-xs" value={form.note||""} onChange={e=>setF("note",e.target.value)} /></div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={()=>setDialogOpen(false)} disabled={saving}>
              <X className="mr-1.5 h-3.5 w-3.5" />ยกเลิก</Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSave} disabled={saving}>
              {saving?<Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/>:<Save className="mr-1.5 h-3.5 w-3.5"/>}บันทึก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={()=>setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">ต้องการลบรายการชำระ #<strong>{deleteTarget?.id}</strong>?</DialogDescription>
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
