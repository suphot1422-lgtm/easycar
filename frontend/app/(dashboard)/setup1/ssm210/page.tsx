"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Receipt, ArrowLeft, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2, RefreshCw } from "lucide-react"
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
  id: string
  company: string
  branch: string
  year_as400: number
  doc_type: string
  pay_doc_no: string
  seq: number
  cust_no: string | null
  pay_date: string | null
  pay_method: string | null
  pay_amt: number
  adj_amt: number
  bank_code: string | null
  cheque_no: string | null
  note: string | null
  orig_doc_type: string | null
  orig_doc_no_n: number | null
  orig_seq: number | null
  status: string
}

const fmtAmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = (d: string | null) => d ? d.split("T")[0] : "—"

const emptyForm = (): Partial<ArPayment> => ({
  company: "99", branch: "00", year_as400: 26, doc_type: "125", pay_doc_no: "", seq: 0,
  cust_no: "", pay_date: null, pay_method: "L", pay_amt: 0, adj_amt: 0,
  bank_code: "", cheque_no: "", note: "", orig_doc_type: "171", orig_doc_no_n: 0, orig_seq: 0, status: "A",
})

const PAY_METHODS = [
  { code: "C", name: "C = CASH (เงินสด)" },
  { code: "Q", name: "Q = CHEQUE (เช็ค)" },
  { code: "L", name: "L = TRANSFER (โอนเงิน)" }
]

function rowKey(r: ArPayment) {
  return String(r.id)
}

export default function SSM210Page() {
  const router = useRouter()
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
  const [selected, setSelected] = useState<ArPayment | null>(null)
  const PAGE_SIZE = 12

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      const res = await fetch(`${API}/api/v1/setup1/ar-payments?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items); setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ArPayment) => rowKey(i) === rowKey(prev)) || null
      })
    } catch { setError("โหลดข้อมูลล้มเหลว") } finally { setLoading(false) }
  }, [page, search])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => { setEditTarget(null); setForm(emptyForm()); setDialogOpen(true) }
  const openEdit = (t: ArPayment) => { setEditTarget(t); setForm({ ...t }); setDialogOpen(true) }
  const setF = (k: keyof ArPayment, v: string | number | null) => setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true); setError("")
    try {
      // Map doc_no required by Backend Schema SetupArPaymentCreate
      const payload = {
        ...form,
        doc_no: form.pay_doc_no,
      }
      const url = editTarget ? `${API}/api/v1/setup1/ar-payments/${editTarget.id}` : `${API}/api/v1/setup1/ar-payments`
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
  const grandAmt = items.reduce((s, i) => s + i.pay_amt, 0)

  const methodBadge = (m: string | null, isSelected: boolean) => {
    if (!m) return null
    const code = m.trim()
    const cls = isSelected
      ? "bg-primary-foreground/10 text-primary-foreground"
      : code === "C" ? "bg-emerald-500/10 text-emerald-600" : code === "Q" ? "bg-blue-500/10 text-blue-600" : "bg-violet-500/10 text-violet-600"
    const label = code === "C" ? "เงินสด" : code === "Q" ? "เช็ค" : "โอน"
    return <Badge variant="outline" className={cn("text-[10px] font-semibold border-none", cls)}>{label}</Badge>
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Header — SSM210 */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">SSM210</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold text-foreground">บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(Accounts Receivable Payment Entry)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัสลูกค้า, เลขที่เอกสาร..."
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
        <Table className="text-[10px]">
          <TableHeader className="bg-muted/95 sticky top-0 z-10 backdrop-blur-sm">
            <TableRow className="h-8">
              <TableHead className="w-5 p-1 text-[9px]"></TableHead>
              <TableHead className="font-semibold p-1 w-12 text-center">บ./สาขา</TableHead>
              <TableHead className="font-semibold p-1 w-8 text-center">ปี</TableHead>
              <TableHead className="font-semibold p-1 w-14 text-center">ประเภทใบรับ</TableHead>
              <TableHead className="font-semibold p-1 w-24">เลขที่ใบรับเงิน</TableHead>
              <TableHead className="font-semibold p-1 w-10 text-center">ลำดับ</TableHead>
              <TableHead className="font-semibold p-1 w-16">รหัสลูกค้า</TableHead>
              <TableHead className="font-semibold p-1 w-20 text-center">วันที่รับชำระ</TableHead>
              <TableHead className="font-semibold p-1 w-14 text-center">ประเภท AR</TableHead>
              <TableHead className="font-semibold p-1 w-16 text-center">เลขที่ AR</TableHead>
              <TableHead className="font-semibold p-1 w-14 text-center">วิธีชำระ</TableHead>
              <TableHead className="font-semibold p-1 w-10 text-center">ธนาคาร</TableHead>
              <TableHead className="font-semibold p-1 w-20">เลขที่เช็ค</TableHead>
              <TableHead className="font-semibold p-1 text-right w-24">ยอดรับชำระ</TableHead>
              <TableHead className="font-semibold p-1 text-right w-20">ส่วนลด</TableHead>
              <TableHead className="font-semibold p-1 text-center w-10">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={16} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={16} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล
                </TableCell>
              </TableRow>
            ) : (
              items.map((t, idx) => {
                const isSelected = selected && rowKey(selected) === rowKey(t)
                return (
                  <TableRow
                    key={`${t.id}-${idx}`}
                    onClick={() => setSelected(t)}
                    onDoubleClick={() => { setSelected(t); openEdit(t) }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-[10px] h-8",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40",
                      t.status !== "A" && !isSelected && "opacity-60"
                    )}
                  >
                    <TableCell className="text-center text-[9px] p-1 font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    <TableCell className="font-mono p-1 text-center">{t.company}/{t.branch}</TableCell>
                    <TableCell className="font-mono p-1 text-center">{String(t.year_as400 || 0).padStart(2, "0")}</TableCell>
                    <TableCell className="font-mono p-1 text-center">{t.doc_type}</TableCell>
                    <TableCell className={cn("font-mono font-medium p-1", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.pay_doc_no || "—"}
                    </TableCell>
                    <TableCell className="font-mono p-1 text-center">{t.seq}</TableCell>
                    <TableCell className="font-mono font-medium p-1">{t.cust_no || "—"}</TableCell>
                    <TableCell className="font-mono p-1 text-center">{fmtDate(t.pay_date)}</TableCell>
                    <TableCell className="font-mono p-1 text-center">{t.orig_doc_type || "—"}</TableCell>
                    <TableCell className="font-mono p-1 text-center">{t.orig_doc_no_n || "—"}</TableCell>
                    <TableCell className="p-1 text-center">{methodBadge(t.pay_method, !!isSelected)}</TableCell>
                    <TableCell className="font-mono p-1 text-center">{t.bank_code || "—"}</TableCell>
                    <TableCell className="font-mono p-1">{t.cheque_no || "—"}</TableCell>
                    <TableCell className={cn("text-right font-mono font-bold p-1", isSelected ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.pay_amt)}
                    </TableCell>
                    <TableCell className="text-right font-mono p-1">{fmtAmt(t.adj_amt)}</TableCell>
                    <TableCell className="text-center p-1">
                      <Badge variant="outline" className={cn(
                        "text-[9px] font-semibold border-none px-1 py-0 h-4",
                        t.status === "A" 
                          ? (isSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-emerald-500/10 text-emerald-600")
                          : (isSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-rose-500/10 text-rose-600")
                      )}>
                        {t.status === "A" ? "Active" : "Void"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
            {items.length > 0 && (
              <TableRow className="bg-muted/25 border-t-2 font-bold h-8 text-[10px]">
                <TableCell colSpan={13} className="text-right p-1 font-semibold">รวมยอดรับชำระทั้งหมด (ในหน้านี้)</TableCell>
                <TableCell className="text-right p-1 font-mono text-emerald-600">{fmtAmt(grandAmt)}</TableCell>
                <TableCell colSpan={2}></TableCell>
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
            <Plus className="h-3 w-3 mr-1" />บันทึกการชำระ (F1)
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
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 text-white"><Receipt className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขการชำระลูกหนี้" : "บันทึกการชำระลูกหนี้"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM210 — บันทึกการชำระยอดค้างชำระลูกหนี้</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{error}</p>}

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">รหัสบริษัท * (CMPAM2)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2} value={form.company || ""} onChange={e => setF("company", e.target.value.slice(0, 2).toUpperCase())} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">รหัสสาขา * (BRNAM2)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2} value={form.branch || ""} onChange={e => setF("branch", e.target.value.slice(0, 2).toUpperCase())} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ปี * (YARAM2)</Label>
              <Input className="h-8 text-xs font-mono" type="number" min={0} max={99} value={form.year_as400 ?? 26} onChange={e => setF("year_as400", Number(e.target.value))} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ประเภทใบรับเงิน * (RDCAM2)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={3} value={form.doc_type || ""} onChange={e => setF("doc_type", e.target.value.slice(0, 3))} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">เลขที่ใบรับเงิน * (RDNAM2)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={30} value={form.pay_doc_no || ""} onChange={e => setF("pay_doc_no", e.target.value.slice(0, 30))} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ลำดับที่ใบรับ * (RSQAM2)</Label>
              <Input className="h-8 text-xs font-mono" type="number" min={0} value={form.seq ?? 0} onChange={e => setF("seq", Number(e.target.value))} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">รหัสลูกค้า * (CNOAM2)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={7} value={form.cust_no || ""} onChange={e => setF("cust_no", e.target.value.slice(0, 7).toUpperCase())} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">วันที่รับชำระ</Label>
              <Input className="h-8 text-xs font-mono" type="date" value={form.pay_date ? form.pay_date.split("T")[0] : ""} onChange={e => setF("pay_date", e.target.value || null)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ประเภท AR * (DCDAM2)</Label>
              <Input className="h-8 text-xs font-mono" maxLength={3} value={form.orig_doc_type || ""} onChange={e => setF("orig_doc_type", e.target.value.slice(0, 3))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">เลขที่ AR * (DNOAM2)</Label>
              <Input className="h-8 text-xs font-mono" type="number" min={0} value={form.orig_doc_no_n ?? 0} onChange={e => setF("orig_doc_no_n", Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ลำดับที่รายการ AR * (SEQAM2)</Label>
              <Input className="h-8 text-xs font-mono" type="number" min={0} value={form.orig_seq ?? 0} onChange={e => setF("orig_seq", Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">วิธีชำระ</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background font-mono" value={form.pay_method || "L"} onChange={e => setF("pay_method", e.target.value)}>
                {PAY_METHODS.map(m => <option key={m.code} value={m.code}>{m.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ยอดรับชำระ *</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.pay_amt || 0} onChange={e => setF("pay_amt", Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">ส่วนลด (ACYAM2)</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01} value={form.adj_amt || 0} onChange={e => setF("adj_amt", Number(e.target.value))} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">รหัสธนาคาร</Label>
              <Input className="h-8 text-xs font-mono" maxLength={3} value={form.bank_code || ""} onChange={e => setF("bank_code", e.target.value.slice(0, 3).toUpperCase())} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">เลขที่เช็ค</Label>
              <Input className="h-8 text-xs font-mono" maxLength={20} value={form.cheque_no || ""} onChange={e => setF("cheque_no", e.target.value.slice(0, 20))} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label className="text-[11px]">หมายเหตุ</Label>
              <Input className="h-8 text-xs" maxLength={8} value={form.note || ""} onChange={e => setF("note", e.target.value.slice(0, 8))} />
            </div>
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
            <DialogDescription className="text-xs">ต้องการลบรายการชำระ ID: <strong>{deleteTarget?.id}</strong>?</DialogDescription>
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
