"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Warehouse, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface OpeningInventory {
  company: string; branch: string; year: number
  whs_code: string; item_no: string; item_name: string | null
  unit: string | null; qty: number; unit_cost: number; total_amt: number
  status: string
}

const fmtAmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmt = (n: number) => n.toLocaleString("th-TH")

const emptyForm = (): Partial<OpeningInventory> => ({
  company: "99", branch: "01", year: 2568,
  whs_code: "", item_no: "", item_name: "", unit: "", qty: 0, unit_cost: 0, total_amt: 0, status: "A",
})

export default function SSM170Page() {
  const router = useRouter()
  const [items, setItems] = useState<OpeningInventory[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [yearFilter, setYearFilter] = useState("")
  const [whsFilter, setWhsFilter] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<OpeningInventory | null>(null)
  
  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<OpeningInventory | null>(null)
  const [editTarget, setEditTarget] = useState<OpeningInventory | null>(null)
  const [form, setForm] = useState<Partial<OpeningInventory>>(emptyForm())
  const [error, setError] = useState("")
  
  const PAGE_SIZE = 12

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (yearFilter) params.set("year", yearFilter)
      if (whsFilter) params.set("whs_code", whsFilter)
      const res = await fetch(`${API}/api/v1/setup1/opening-inventory?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
      
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: any) => 
          i.company === prev.company && 
          i.branch === prev.branch && 
          i.year === prev.year && 
          i.whs_code === prev.whs_code && 
          i.item_no === prev.item_no
        ) || null
      })
    } catch { 
      setError("โหลดข้อมูลล้มเหลว") 
    } finally { 
      setLoading(false) 
    }
  }, [page, search, yearFilter, whsFilter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: OpeningInventory) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }

  // Keyboard Shortcuts Listener (F1, F3, F5, F12)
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
      } else if (e.key === "F12") {
        e.preventDefault()
        setDialogOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selected, router, fetchData, openAdd, openEdit])

  // Auto-calc total_amt when qty or unit_cost changes
  const setF = (k: keyof OpeningInventory, v: string | number) => {
    setForm(f => {
      const next = { ...f, [k]: v }
      if (k === "qty" || k === "unit_cost") {
        next.total_amt = (Number(next.qty) || 0) * (Number(next.unit_cost) || 0)
      }
      return next
    })
  }

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/opening-inventory/${editTarget.company}/${editTarget.branch}/${editTarget.year}/${editTarget.whs_code}/${editTarget.item_no}`
        : `${API}/api/v1/setup1/opening-inventory`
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
      await fetch(`${API}/api/v1/setup1/opening-inventory/${deleteTarget.company}/${deleteTarget.branch}/${deleteTarget.year}/${deleteTarget.whs_code}/${deleteTarget.item_no}`, { method: "DELETE" })
      setDeleteTarget(null); setSelected(null); fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandTotal = items.reduce((s, i) => s + i.total_amt, 0)

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden space-y-2 pb-1">
      {/* Header Panel */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM170</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Maintain Opening Inventory Values)
          </span>
        </div>
      </div>

      <Card className="border-none shadow-sm flex-1 flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 border-b shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
              <Warehouse className="h-4.5 w-4.5 text-orange-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">กำหนดมูลค่าเริ่มต้นของสินค้าคงคลัง</CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">SSM170 — Opening Inventory Values · {total} รายการ</p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-2 flex-1 flex flex-col overflow-hidden space-y-2">
          <div className="flex gap-2 flex-wrap shrink-0">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input placeholder="ค้นหารหัส/ชื่อสินค้า..." className="pl-8 h-8 text-xs" value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }} />
            </div>
            <Input placeholder="ปี พ.ศ." className="h-8 text-xs w-28 font-mono" value={yearFilter}
              onChange={e => { setYearFilter(e.target.value); setPage(1) }} />
            <Input placeholder="รหัสคลัง" className="h-8 text-xs w-28 font-mono" value={whsFilter}
              onChange={e => { setWhsFilter(e.target.value); setPage(1) }} />
          </div>

          <div className="rounded-md border flex-1 overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted sticky top-0 z-10">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-semibold text-slate-800">บ./สาขา</TableHead>
                  <TableHead className="font-semibold text-slate-800">ปี</TableHead>
                  <TableHead className="font-semibold text-slate-800">คลัง</TableHead>
                  <TableHead className="font-semibold text-slate-800">รหัสสินค้า</TableHead>
                  <TableHead className="font-semibold text-slate-800">ชื่อสินค้า</TableHead>
                  <TableHead className="font-semibold text-right text-slate-800">จำนวน</TableHead>
                  <TableHead className="font-semibold text-slate-800">หน่วย</TableHead>
                  <TableHead className="font-semibold text-right text-slate-800">ต้นทุน/หน่วย</TableHead>
                  <TableHead className="font-semibold text-right text-slate-800">มูลค่ารวม</TableHead>
                  <TableHead className="font-semibold text-center text-slate-800">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                  </TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, i) => {
                  const isSelected = selected && selected.company === t.company && selected.branch === t.branch && selected.year === t.year && selected.whs_code === t.whs_code && selected.item_no === t.item_no
                  return (
                    <TableRow 
                      key={i} 
                      onClick={() => setSelected(t)}
                      onDoubleClick={() => { setSelected(t); openEdit(t) }}
                      className={cn(
                        "cursor-pointer border-b transition-colors text-xs",
                        isSelected 
                          ? "bg-primary/10 text-primary hover:bg-primary/15" 
                          : "hover:bg-muted/30"
                      )}
                    >
                      <TableCell className="font-mono font-medium">{t.company}/{t.branch}</TableCell>
                      <TableCell className="font-mono">{t.year}</TableCell>
                      <TableCell className="font-mono font-medium">{t.whs_code}</TableCell>
                      <TableCell className="font-mono font-semibold">{t.item_no}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[200px] truncate">{t.item_name || "—"}</TableCell>
                      <TableCell className="text-right font-mono">{fmt(t.qty)}</TableCell>
                      <TableCell className="text-muted-foreground">{t.unit || "—"}</TableCell>
                      <TableCell className="text-right font-mono">{fmtAmt(t.unit_cost)}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{fmtAmt(t.total_amt)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={cn("text-[10px] font-semibold border-none",
                          t.status === "A" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600")}>
                          {t.status === "A" ? "ใช้งาน" : "ระงับ"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {items.length > 0 && (
                  <TableRow className="bg-muted/20 font-semibold border-t-2">
                    <TableCell colSpan={8} className="text-right text-xs font-semibold">รวมมูลค่าทั้งหมด</TableCell>
                    <TableCell className="text-right font-mono font-bold text-primary">{fmtAmt(grandTotal)}</TableCell>
                    <TableCell colSpan={1}></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer Bar showing shortcuts & pagination */}
          <div className="flex items-center justify-between border-t pt-2 shrink-0">
            {/* Shortcuts Panel */}
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" className="h-7 text-[10px] font-semibold" onClick={openAdd}>
                เพิ่ม (F1)
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-[10px] font-semibold" onClick={() => { if (selected) openEdit(selected) }} disabled={!selected}>
                แก้ไข (F5)
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-[10px] font-semibold text-rose-600 border-rose-200" onClick={() => { if (selected) setDeleteTarget(selected) }} disabled={!selected}>
                ลบข้อมูล
              </Button>
            </div>

            {/* Right: Pagination + ออก (F3) pinned to far right */}
            <div className="flex items-center gap-3">
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground mr-1">แสดง {Math.min((page-1)*PAGE_SIZE+1,total)}–{Math.min(page*PAGE_SIZE,total)} จาก {total}</span>
                  <Button variant="outline" size="icon" className="h-7 w-7" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                  <span className="text-xs px-1.5 font-medium">{page}/{totalPages}</span>
                  <Button variant="outline" size="icon" className="h-7 w-7" disabled={page>=totalPages} onClick={()=>setPage(p=>p+1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs font-medium text-slate-700 dark:text-slate-200"
                onClick={() => router.push("/setup1")}
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-orange-500 to-amber-600 text-white"><Warehouse className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขรายการสินค้าคงคลังต้นงวด" : "เพิ่มรายการสินค้าคงคลังต้นงวด"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM170 — กำหนดมูลค่าเริ่มต้นสินค้าคงคลัง</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1"><Label className="text-xs">รหัสบริษัท *</Label>
              <Input className="h-8 text-xs font-mono" value={form.company||""} onChange={e=>setF("company",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสสาขา *</Label>
              <Input className="h-8 text-xs font-mono" value={form.branch||""} onChange={e=>setF("branch",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs">ปี พ.ศ. *</Label>
              <Input className="h-8 text-xs font-mono" type="number" value={form.year||""} onChange={e=>setF("year",Number(e.target.value))} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสคลัง *</Label>
              <Input className="h-8 text-xs font-mono" value={form.whs_code||""} onChange={e=>setF("whs_code",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">รหัสสินค้า *</Label>
              <Input className="h-8 text-xs font-mono" value={form.item_no||""} onChange={e=>setF("item_no",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ชื่อสินค้า</Label>
              <Input className="h-8 text-xs" value={form.item_name||""} onChange={e=>setF("item_name",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">จำนวน</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} value={form.qty||0} onChange={e=>setF("qty",Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="text-xs">หน่วย</Label>
              <Input className="h-8 text-xs" value={form.unit||""} onChange={e=>setF("unit",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">ต้นทุน/หน่วย</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.unit_cost||0} onChange={e=>setF("unit_cost",Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="text-xs">มูลค่ารวม (คำนวณอัตโนมัติ)</Label>
              <Input className="h-8 text-xs text-right font-mono bg-muted/50" readOnly value={fmtAmt(form.total_amt||0)} /></div>
          </div>

          <DialogFooter>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={()=>setDialogOpen(false)} disabled={saving}>
                <X className="mr-1.5 h-3.5 w-3.5" />ยกเลิก (F12)</Button>
              <Button size="sm" className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white" onClick={handleSave} disabled={saving}>
                {saving?<Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/>:<Save className="mr-1.5 h-3.5 w-3.5"/>}บันทึก</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={()=>setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">ต้องการลบรายการ <strong>{deleteTarget?.item_no}</strong> — {deleteTarget?.item_name}?</DialogDescription>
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
