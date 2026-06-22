"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Target, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface SalesTarget {
  company: string; branch: string; year: number; product_type: string
  description: string | null
  qty01: number; qty02: number; qty03: number; qty04: number
  qty05: number; qty06: number; qty07: number; qty08: number
  qty09: number; qty10: number; qty11: number; qty12: number
  amt01: number; amt02: number; amt03: number; amt04: number
  amt05: number; amt06: number; amt07: number; amt08: number
  amt09: number; amt10: number; amt11: number; amt12: number
  status: string
}

const MONTHS_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]

const emptyForm = (): Partial<SalesTarget> => ({
  company: "", branch: "", year: new Date().getFullYear() + 543, product_type: "", description: "",
  qty01: 0, qty02: 0, qty03: 0, qty04: 0, qty05: 0, qty06: 0,
  qty07: 0, qty08: 0, qty09: 0, qty10: 0, qty11: 0, qty12: 0,
  amt01: 0, amt02: 0, amt03: 0, amt04: 0, amt05: 0, amt06: 0,
  amt07: 0, amt08: 0, amt09: 0, amt10: 0, amt11: 0, amt12: 0,
  status: "A",
})

const fmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 0 })
const sumQty = (t: SalesTarget) =>
  [t.qty01,t.qty02,t.qty03,t.qty04,t.qty05,t.qty06,t.qty07,t.qty08,t.qty09,t.qty10,t.qty11,t.qty12].reduce((a,b)=>a+b,0)
const sumAmt = (t: SalesTarget) =>
  [t.amt01,t.amt02,t.amt03,t.amt04,t.amt05,t.amt06,t.amt07,t.amt08,t.amt09,t.amt10,t.amt11,t.amt12].reduce((a,b)=>a+b,0)

export default function SSM160Page() {
  const [items, setItems] = useState<SalesTarget[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [yearFilter, setYearFilter] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SalesTarget | null>(null)
  const [editTarget, setEditTarget] = useState<SalesTarget | null>(null)
  const [form, setForm] = useState<Partial<SalesTarget>>(emptyForm())
  const [error, setError] = useState("")
  const PAGE_SIZE = 20

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      if (yearFilter) params.set("year", yearFilter)
      const res = await fetch(`${API}/api/v1/setup1/sales-targets?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
    } catch { setError("โหลดข้อมูลล้มเหลว") }
    finally { setLoading(false) }
  }, [page, search, yearFilter])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: SalesTarget) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/sales-targets/${editTarget.company}/${editTarget.branch}/${editTarget.year}/${editTarget.product_type}`
        : `${API}/api/v1/setup1/sales-targets`
      const method = editTarget ? "PUT" : "POST"
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) })
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.detail || "บันทึกล้มเหลว")
      }
      setDialogOpen(false)
      fetchData()
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "บันทึกล้มเหลว") }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await fetch(`${API}/api/v1/setup1/sales-targets/${deleteTarget.company}/${deleteTarget.branch}/${deleteTarget.year}/${deleteTarget.product_type}`, { method: "DELETE" })
      setDeleteTarget(null)
      fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  const setF = (k: keyof SalesTarget, v: string | number) => setForm(f => ({ ...f, [k]: v }))
  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2">
        <Link href="/dashboard" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> หน้าหลัก
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <Link href="/setup1" className="text-xs text-muted-foreground hover:text-foreground transition-colors">Setup1</Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-xs font-medium text-foreground">เป้าหมายขาย</span>
      </div>

      <Card className="border-none shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
              <Target className="h-4.5 w-4.5 text-purple-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">กำหนดเป้าหมายขายสินค้า</CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">SSM160 — Sales Target Analysis · {total} รายการ</p>
            </div>
          </div>
          <Button size="sm" className="h-8 text-xs font-medium" onClick={openAdd}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> เพิ่มเป้าหมาย
          </Button>
        </CardHeader>

        <CardContent className="pt-4 space-y-3">
          {/* Filters */}
          <div className="flex gap-2">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input placeholder="ค้นหาประเภทสินค้า..." className="pl-8 h-8 text-xs" value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }} />
            </div>
            <Input placeholder="ปี พ.ศ." className="h-8 text-xs w-28 font-mono" value={yearFilter}
              onChange={e => { setYearFilter(e.target.value); setPage(1) }} />
          </div>

          {/* Table */}
          <div className="rounded-md border overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted/50 sticky top-0">
                <TableRow>
                  <TableHead className="font-semibold">บ./ สาขา</TableHead>
                  <TableHead className="font-semibold">ปี พ.ศ.</TableHead>
                  <TableHead className="font-semibold">ประเภทสินค้า</TableHead>
                  <TableHead className="font-semibold">คำอธิบาย</TableHead>
                  <TableHead className="font-semibold text-right">รวมเป้า (คัน)</TableHead>
                  <TableHead className="font-semibold text-right">รวมเป้า (฿)</TableHead>
                  <TableHead className="font-semibold text-center">สถานะ</TableHead>
                  <TableHead className="w-20"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                  </TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, idx) => (
                  <TableRow key={`${t.company}-${t.branch}-${t.year}-${t.product_type}-${idx}`} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-mono font-medium">{t.company}/{t.branch}</TableCell>
                    <TableCell className="font-mono">{t.year}</TableCell>
                    <TableCell className="font-semibold">{t.product_type}</TableCell>
                    <TableCell className="text-muted-foreground">{t.description || "—"}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">{fmt(sumQty(t))}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">{fmt(sumAmt(t))}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={cn("text-[10px] font-semibold border-none",
                        t.status === "A" ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600")}>
                        {t.status === "A" ? "ใช้งาน" : "ระงับ"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => openEdit(t)}>
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-rose-500 hover:text-rose-600 hover:bg-rose-50" onClick={() => setDeleteTarget(t)}>
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] text-muted-foreground">แสดง {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} จาก {total} รายการ</span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="text-xs px-2">{page} / {totalPages}</span>
                <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-purple-500 to-violet-600 text-white">
                <Target className="h-3.5 w-3.5" />
              </span>
              {editTarget ? "แก้ไขเป้าหมายขาย" : "เพิ่มเป้าหมายขายใหม่"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM160 — กำหนดเป้าหมายยอดขายสินค้าตามประเภทและสาขา</DialogDescription>
          </DialogHeader>

          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">รหัสบริษัท *</Label>
              <Input className="h-8 text-xs font-mono" value={form.company || ""} onChange={e => setF("company", e.target.value)} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">รหัสสาขา *</Label>
              <Input className="h-8 text-xs font-mono" value={form.branch || ""} onChange={e => setF("branch", e.target.value)} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">ปี พ.ศ. *</Label>
              <Input className="h-8 text-xs font-mono" type="number" value={form.year || ""} onChange={e => setF("year", Number(e.target.value))} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">ประเภทสินค้า/รุ่น *</Label>
              <Input className="h-8 text-xs font-mono" value={form.product_type || ""} onChange={e => setF("product_type", e.target.value)} disabled={!!editTarget} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label className="text-xs">คำอธิบาย</Label>
              <Input className="h-8 text-xs" value={form.description || ""} onChange={e => setF("description", e.target.value)} />
            </div>
          </div>

          {/* Monthly Targets Table */}
          <div className="space-y-2 mt-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">เป้าหมายรายเดือน</p>
            <div className="rounded border overflow-auto">
              <Table className="text-xs">
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="font-semibold w-16">เดือน</TableHead>
                    {MONTHS_TH.map(m => <TableHead key={m} className="font-semibold text-center w-20">{m}</TableHead>)}
                    <TableHead className="font-semibold text-right">รวม</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* Qty row */}
                  <TableRow>
                    <TableCell className="font-semibold text-muted-foreground">คัน</TableCell>
                    {Array.from({ length: 12 }, (_, i) => {
                      const k = `qty${String(i + 1).padStart(2, "0")}` as keyof SalesTarget
                      return (
                        <TableCell key={i} className="p-1">
                          <Input className="h-7 text-xs text-right font-mono w-full" type="number" min={0}
                            value={form[k] as number || 0}
                            onChange={e => setF(k, Number(e.target.value))} />
                        </TableCell>
                      )
                    })}
                    <TableCell className="text-right font-mono font-bold">
                      {fmt([1,2,3,4,5,6,7,8,9,10,11,12].reduce((s,i) => s + (Number(form[`qty${String(i).padStart(2,"0")}` as keyof SalesTarget]) || 0), 0))}
                    </TableCell>
                  </TableRow>
                  {/* Amt row */}
                  <TableRow>
                    <TableCell className="font-semibold text-muted-foreground">฿ บาท</TableCell>
                    {Array.from({ length: 12 }, (_, i) => {
                      const k = `amt${String(i + 1).padStart(2, "0")}` as keyof SalesTarget
                      return (
                        <TableCell key={i} className="p-1">
                          <Input className="h-7 text-xs text-right font-mono w-full" type="number" min={0}
                            value={form[k] as number || 0}
                            onChange={e => setF(k, Number(e.target.value))} />
                        </TableCell>
                      )
                    })}
                    <TableCell className="text-right font-mono font-bold">
                      {fmt([1,2,3,4,5,6,7,8,9,10,11,12].reduce((s,i) => s + (Number(form[`amt${String(i).padStart(2,"0")}` as keyof SalesTarget]) || 0), 0))}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDialogOpen(false)} disabled={saving}>
              <X className="mr-1.5 h-3.5 w-3.5" /> ยกเลิก
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">
              ต้องการลบเป้าหมายขาย <strong>{deleteTarget?.product_type}</strong> ปี <strong>{deleteTarget?.year}</strong>?
              ข้อมูลจะหายถาวร
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDeleteTarget(null)}>ยกเลิก</Button>
            <Button variant="destructive" size="sm" className="h-8 text-xs" onClick={handleDelete}>ลบ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
