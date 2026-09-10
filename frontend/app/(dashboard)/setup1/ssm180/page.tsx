"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Car, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface FrameNumber {
  company: string; branch: string; frame_no: string
  item_no: string | null; model_name: string | null
  color_code: string | null; color_name: string | null
  engine_no: string | null; year_model: string | null
  receive_date: string | null; reg_plate: string | null
  allocated: string; sold: string; status: string
}

const emptyForm = (): Partial<FrameNumber> => ({
  company: "99", branch: "01", frame_no: "", item_no: "", model_name: "",
  color_code: "", color_name: "", engine_no: "", year_model: "",
  receive_date: null, reg_plate: "", allocated: "N", sold: "N", status: "A",
})

const statusBadge = (allocated: string, sold: string) => {
  if (sold === "Y") return <Badge variant="outline" className="bg-slate-500/10 text-slate-600 border-none text-[10px] font-semibold">ขายแล้ว</Badge>
  if (allocated === "Y") return <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-none text-[10px] font-semibold">จัดสรรแล้ว</Badge>
  return <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-none text-[10px] font-semibold">ว่าง</Badge>
}

export default function SSM180Page() {
  const router = useRouter()
  const [items, setItems] = useState<FrameNumber[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [allocFilter, setAllocFilter] = useState("")
  const [soldFilter, setSoldFilter] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<FrameNumber | null>(null)
  
  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<FrameNumber | null>(null)
  const [editTarget, setEditTarget] = useState<FrameNumber | null>(null)
  const [form, setForm] = useState<Partial<FrameNumber>>(emptyForm())
  const [error, setError] = useState("")
  
  const PAGE_SIZE = 12

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (allocFilter) params.set("allocated", allocFilter)
      if (soldFilter) params.set("sold", soldFilter)
      const res = await fetch(`${API}/api/v1/setup1/frame-numbers?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
      
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: any) => i.company === prev.company && i.branch === prev.branch && i.frame_no === prev.frame_no) || null
      })
    } catch { 
      setError("โหลดข้อมูลล้มเหลว") 
    } finally { 
      setLoading(false) 
    }
  }, [page, search, allocFilter, soldFilter])

  useEffect(() => { 
    fetchData() 
  }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: FrameNumber) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }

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

  const setF = (k: keyof FrameNumber, v: string) => setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/frame-numbers/${editTarget.company}/${editTarget.branch}/${encodeURIComponent(editTarget.frame_no)}`
        : `${API}/api/v1/setup1/frame-numbers`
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
      await fetch(`${API}/api/v1/setup1/frame-numbers/${deleteTarget.company}/${deleteTarget.branch}/${encodeURIComponent(deleteTarget.frame_no)}`, { method: "DELETE" })
      setDeleteTarget(null); setSelected(null); fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden space-y-2">
      {/* Header Panel */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM180</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            ปรับปรุงรหัสและรายละเอียด Frame No.
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Frame Number Registry — BIKACC)
          </span>
        </div>
      </div>

      <Card className="border-none shadow-sm flex-1 flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 border-b shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
              <Car className="h-4.5 w-4.5 text-cyan-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">ปรับปรุงรหัสและรายละเอียด Frame No.</CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">SSM180 — Frame Number Registry · {total} คัน</p>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-2 flex-1 flex flex-col overflow-hidden space-y-2">
          <div className="flex gap-2 flex-wrap shrink-0">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input placeholder="ค้นหา Frame No., รุ่น, เครื่องยนต์..." className="pl-8 h-8 text-xs" value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }} />
            </div>
            <select className="h-8 text-xs border rounded-md px-2 bg-background font-mono" value={allocFilter}
              onChange={e => { setAllocFilter(e.target.value); setPage(1) }}>
              <option value="">จัดสรร: ทั้งหมด</option>
              <option value="Y">จัดสรรแล้ว</option>
              <option value="N">ยังไม่จัดสรร</option>
            </select>
            <select className="h-8 text-xs border rounded-md px-2 bg-background font-mono" value={soldFilter}
              onChange={e => { setSoldFilter(e.target.value); setPage(1) }}>
              <option value="">ขาย: ทั้งหมด</option>
              <option value="Y">ขายแล้ว</option>
              <option value="N">ยังไม่ขาย</option>
            </select>
          </div>

          <div className="rounded-md border flex-1 overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted sticky top-0 z-10">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-semibold text-slate-800">Frame No.</TableHead>
                  <TableHead className="font-semibold text-slate-800">รหัสรุ่น</TableHead>
                  <TableHead className="font-semibold text-slate-800">ชื่อรุ่น</TableHead>
                  <TableHead className="font-semibold text-slate-800">สี</TableHead>
                  <TableHead className="font-semibold text-slate-800">เครื่องยนต์</TableHead>
                  <TableHead className="font-semibold text-slate-800">ปีรุ่น</TableHead>
                  <TableHead className="font-semibold text-slate-800">ทะเบียน</TableHead>
                  <TableHead className="font-semibold text-center text-slate-800">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, idx) => {
                  const isSelected = selected && selected.company === t.company && selected.branch === t.branch && selected.frame_no === t.frame_no
                  return (
                    <TableRow 
                      key={`${t.company}-${t.branch}-${t.frame_no}-${idx}`} 
                      onClick={() => setSelected(t)}
                      onDoubleClick={() => { setSelected(t); openEdit(t) }}
                      className={cn(
                        "cursor-pointer border-b transition-colors text-xs",
                        isSelected 
                          ? "bg-primary/10 text-primary hover:bg-primary/15" 
                          : "hover:bg-muted/30"
                      )}
                    >
                      <TableCell className="font-mono font-semibold text-primary">{t.frame_no}</TableCell>
                      <TableCell className="font-mono">{t.item_no || "—"}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[180px] truncate">{t.model_name || "—"}</TableCell>
                      <TableCell>
                        {t.color_name && (
                          <span className="flex items-center gap-1">
                            {t.color_code && <span className="text-[10px] font-mono text-muted-foreground">[{t.color_code}]</span>}
                            {t.color_name}
                          </span>
                        )}
                        {!t.color_name && "—"}
                      </TableCell>
                      <TableCell className="font-mono">{t.engine_no || "—"}</TableCell>
                      <TableCell className="font-mono">{t.year_model || "—"}</TableCell>
                      <TableCell className="font-mono">{t.reg_plate || "—"}</TableCell>
                      <TableCell className="text-center">{statusBadge(t.allocated, t.sold)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between border-t pt-2 shrink-0">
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
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-cyan-500 to-sky-600 text-white"><Car className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขข้อมูล Frame No." : "เพิ่ม Frame No. ใหม่"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM180 — บันทึกข้อมูลหมายเลขตัวถัง/ชาสซี</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1"><Label className="text-xs">รหัสบริษัท *</Label>
              <Input className="h-8 text-xs font-mono" value={form.company||""} onChange={e=>setF("company",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสสาขา *</Label>
              <Input className="h-8 text-xs font-mono" value={form.branch||""} onChange={e=>setF("branch",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">Frame No. (หมายเลขตัวถัง) *</Label>
              <Input className="h-8 text-xs font-mono" value={form.frame_no||""} onChange={e=>setF("frame_no",e.target.value)} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสรุ่น</Label>
              <Input className="h-8 text-xs font-mono" value={form.item_no||""} onChange={e=>setF("item_no",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">ปีรุ่น</Label>
              <Input className="h-8 text-xs font-mono" value={form.year_model||""} onChange={e=>setF("year_model",e.target.value)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ชื่อรุ่น</Label>
              <Input className="h-8 text-xs" value={form.model_name||""} onChange={e=>setF("model_name",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">รหัสสี</Label>
              <Input className="h-8 text-xs font-mono" value={form.color_code||""} onChange={e=>setF("color_code",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">ชื่อสี</Label>
              <Input className="h-8 text-xs" value={form.color_name||""} onChange={e=>setF("color_name",e.target.value)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">หมายเลขเครื่องยนต์</Label>
              <Input className="h-8 text-xs font-mono" value={form.engine_no||""} onChange={e=>setF("engine_no",e.target.value)} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ทะเบียนรถ</Label>
              <Input className="h-8 text-xs font-mono" value={form.reg_plate||""} onChange={e=>setF("reg_plate",e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">จัดสรรให้คำสั่งซื้อ</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background" value={form.allocated||"N"} onChange={e=>setF("allocated",e.target.value)}>
                <option value="N">ยังไม่จัดสรร</option><option value="Y">จัดสรรแล้ว</option>
              </select></div>
            <div className="space-y-1"><Label className="text-xs">สถานะการขาย</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background" value={form.sold||"N"} onChange={e=>setF("sold",e.target.value)}>
                <option value="N">ยังไม่ขาย</option><option value="Y">ขายแล้ว</option>
              </select></div>
          </div>

          <DialogFooter>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={()=>setDialogOpen(false)} disabled={saving}>
                <X className="mr-1.5 h-3.5 w-3.5" />ยกเลิก (F12)</Button>
              <Button size="sm" className="h-8 text-xs bg-cyan-600 hover:bg-cyan-700 text-white" onClick={handleSave} disabled={saving}>
                {saving?<Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin"/>:<Save className="mr-1.5 h-3.5 w-3.5"/>}บันทึก</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={()=>setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">ต้องการลบ Frame No. <strong>{deleteTarget?.frame_no}</strong>?</DialogDescription>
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
