"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { CreditCard, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2, RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ArOutstanding {
  company: string; branch: string; cust_no: string; doc_no: string
  cust_name: string | null; doc_date: string | null; due_date: string | null
  doc_type: string | null; orig_amt: number; paid_amt: number; balance: number
  currency: string | null; status: string
}

const fmtAmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = (d: string | null) => d ? d.split("T")[0] : "—"

const emptyForm = (): Partial<ArOutstanding> => ({
  company: "88", branch: "00", cust_no: "", doc_no: "", cust_name: "",
  doc_date: null, due_date: null, doc_type: "", orig_amt: 0, paid_amt: 0, balance: 0,
  currency: "THB", status: "A",
})

function rowKey(r: ArOutstanding) {
  return `${r.company}|${r.branch}|${r.cust_no}|${r.doc_no}`
}

export default function SSM200Page() {
  const router = useRouter()
  const [items, setItems] = useState<ArOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ArOutstanding | null>(null)
  const [editTarget, setEditTarget] = useState<ArOutstanding | null>(null)
  const [form, setForm] = useState<Partial<ArOutstanding>>(emptyForm())
  const [error, setError] = useState("")
  const [selected, setSelected] = useState<ArOutstanding | null>(null)
  const PAGE_SIZE = 12

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      const res = await fetch(`${API}/api/v1/setup1/ar-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items); setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ArOutstanding) => rowKey(i) === rowKey(prev)) || null
      })
    } catch { setError("โหลดข้อมูลล้มเหลว") } finally { setLoading(false) }
  }, [page, search])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: ArOutstanding) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }
  const setF = (k: keyof ArOutstanding, v: string | number | null) => setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/ar-outstanding/${editTarget.company}/${editTarget.branch}/${editTarget.cust_no}/${editTarget.doc_no}`
        : `${API}/api/v1/setup1/ar-outstanding`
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
      await fetch(`${API}/api/v1/setup1/ar-outstanding/${deleteTarget.company}/${deleteTarget.branch}/${deleteTarget.cust_no}/${deleteTarget.doc_no}`, { method: "DELETE" })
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
  const grandBalance = items.reduce((s, i) => s + i.balance, 0)

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden">
      {/* Header — SSM200 (DSPF Control Format) */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">SSM200</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold text-foreground">บันทึก/แก้ไข ยอดค้างชำระลูกหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(Accounts Receivable Outstanding Balance)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัส/ชื่อลูกค้า, เลขที่เอกสาร..."
                className="pl-8 h-7 text-xs w-64"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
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
              <TableHead className="font-semibold w-24">รหัสลูกค้า</TableHead>
              <TableHead className="font-semibold">ชื่อลูกค้า</TableHead>
              <TableHead className="font-semibold w-32">เลขที่เอกสาร</TableHead>
              <TableHead className="font-semibold w-16 text-center">ประเภท</TableHead>
              <TableHead className="font-semibold w-24 text-center">วันที่เอกสาร</TableHead>
              <TableHead className="font-semibold w-24 text-center">ครบกำหนด</TableHead>
              <TableHead className="font-semibold text-right w-28">ยอดเดิม</TableHead>
              <TableHead className="font-semibold text-right w-28">ชำระแล้ว</TableHead>
              <TableHead className="font-semibold text-right w-28">คงค้าง</TableHead>
              <TableHead className="font-semibold text-center w-20">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={11} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={11} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล
                </TableCell>
              </TableRow>
            ) : (
              items.map((t, idx) => {
                const isSelected = selected && rowKey(selected) === rowKey(t)
                return (
                  <TableRow
                    key={`${t.company}-${t.branch}-${t.cust_no}-${t.doc_no}-${idx}`}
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
                    <TableCell className="font-mono font-medium">{t.cust_no}</TableCell>
                    <TableCell className={cn("max-w-[200px] truncate", isSelected ? "text-primary-foreground/90" : "text-muted-foreground")}>{t.cust_name || "—"}</TableCell>
                    <TableCell className="font-mono font-medium">{t.doc_no}</TableCell>
                    <TableCell className="text-center"><Badge variant="outline" className={cn("font-mono text-[9px]", isSelected ? "border-primary-foreground/30 text-primary-foreground" : "")}>{t.doc_type || "—"}</Badge></TableCell>
                    <TableCell className="font-mono text-center">{fmtDate(t.doc_date)}</TableCell>
                    <TableCell className="font-mono text-center">{fmtDate(t.due_date)}</TableCell>
                    <TableCell className="text-right font-mono">{fmtAmt(t.orig_amt)}</TableCell>
                    <TableCell className={cn("text-right font-mono", isSelected ? "text-primary-foreground" : "text-emerald-600")}>{fmtAmt(t.paid_amt)}</TableCell>
                    <TableCell className={cn("text-right font-mono font-bold", isSelected ? "text-primary-foreground" : "text-rose-600")}>{fmtAmt(t.balance)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={cn("text-[10px] font-semibold border-none",
                        isSelected ? "bg-primary-foreground/10 text-primary-foreground" :
                        t.status === "A" ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-500/10 text-slate-600")}>
                        {t.status === "A" ? "ใช้งาน" : "ระงับ"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
            {items.length > 0 && (
              <TableRow className="bg-muted/25 border-t-2 font-bold">
                <TableCell colSpan={9} className="text-right text-xs font-semibold">รวมยอดคงค้างทั้งหมด (ในหน้านี้)</TableCell>
                <TableCell className="text-right font-mono text-rose-600">{fmtAmt(grandBalance)}</TableCell>
                <TableCell></TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Action Panel & Pagination (DSPF Bottom Panel) */}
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

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-teal-500 to-green-600 text-white"><CreditCard className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขยอดค้างชำระลูกหนี้" : "เพิ่มยอดค้างชำระลูกหนี้"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM200 — บันทึกยอดค้างชำระลูกหนี้ยกมา</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1"><Label className="text-xs font-semibold">รหัสบริษัท</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2} value={form.company || ""} onChange={e => setF("company", e.target.value.slice(0, 2).toUpperCase())} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">รหัสสาขา</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2} value={form.branch || ""} onChange={e => setF("branch", e.target.value.slice(0, 2).toUpperCase())} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">รหัสลูกค้า</Label>
              <Input className="h-8 text-xs font-mono" maxLength={7} value={form.cust_no || ""} onChange={e => setF("cust_no", e.target.value.slice(0, 7).toUpperCase())} disabled={!!editTarget} /></div>
            <div className="space-y-1"><Label className="text-xs font-semibold">เลขที่เอกสาร</Label>
              <Input className="h-8 text-xs font-mono" maxLength={30} value={form.doc_no || ""} onChange={e => setF("doc_no", e.target.value.slice(0, 30))} disabled={!!editTarget} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ชื่อลูกค้า</Label>
              <Input className="h-8 text-xs" value={form.cust_name || ""} onChange={e => setF("cust_name", e.target.value)} /></div>
            <div className="space-y-1"><Label className="text-xs">วันที่เอกสาร</Label>
              <Input className="h-8 text-xs font-mono" type="date" value={form.doc_date ? form.doc_date.split("T")[0] : ""} onChange={e => setF("doc_date", e.target.value || null)} /></div>
            <div className="space-y-1"><Label className="text-xs">วันครบกำหนด</Label>
              <Input className="h-8 text-xs font-mono" type="date" value={form.due_date ? form.due_date.split("T")[0] : ""} onChange={e => setF("due_date", e.target.value || null)} /></div>
            <div className="space-y-1"><Label className="text-xs">ประเภทเอกสาร</Label>
              <Input className="h-8 text-xs font-mono" maxLength={3} value={form.doc_type || ""} onChange={e => setF("doc_type", e.target.value.slice(0, 3).toUpperCase())} /></div>
            <div className="space-y-1"><Label className="text-xs">สกุลเงิน</Label>
              <Input className="h-8 text-xs font-mono" maxLength={3} value={form.currency || "THB"} onChange={e => setF("currency", e.target.value.slice(0, 3).toUpperCase())} /></div>
            <div className="space-y-1"><Label className="text-xs">ยอดเดิม</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.orig_amt || 0} onFocus={(e) => e.target.select()} onChange={e => setF("orig_amt", Number(e.target.value))} /></div>
            <div className="space-y-1"><Label className="text-xs">ยอดชำระแล้ว</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.paid_amt || 0} onFocus={(e) => e.target.select()} onChange={e => setF("paid_amt", Number(e.target.value))} /></div>
            <div className="space-y-1 col-span-2"><Label className="text-xs">ยอดคงค้าง</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.balance || 0} onFocus={(e) => e.target.select()} onChange={e => setF("balance", Number(e.target.value))} /></div>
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
            <DialogDescription className="text-xs">ต้องการลบยอดค้างชำระ เลขที่ <strong>{deleteTarget?.doc_no}</strong> ลูกค้า <strong>{deleteTarget?.cust_no}</strong>?</DialogDescription>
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
