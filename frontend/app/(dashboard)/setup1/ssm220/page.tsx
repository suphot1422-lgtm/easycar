"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { FileText, Plus, Search, Pencil, Trash2, ChevronLeft, ChevronRight, X, Save, Loader2, RefreshCw, Building2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ApOutstanding {
  company: string; branch: string; vend_no: string; doc_no: string
  vend_name: string | null; doc_date: string | null; due_date: string | null
  doc_type: string | null; orig_amt: number; paid_amt: number; balance: number
  currency: string | null; status: string; year_as400?: number | null
  dep_code?: string | null; vtp_code?: string | null; po_no?: number | null; chassis_no?: string | null
}

const fmtAmt = (n: number) => n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtDate = (d: string | null) => d ? d.split("T")[0] : "—"
function rowKey(r: ApOutstanding) { return `${r.company}|${r.branch}|${r.vend_no}|${r.doc_no}` }
function currentAs400Year() { return (new Date().getFullYear() + 543) % 100 }
function docTypeLabel(t: string | null) {
  if (t === "1" || t === "602") return { label: "Invoice", color: "text-blue-600 bg-blue-500/10" }
  if (t === "2" || t === "251") return { label: "Credit Note", color: "text-violet-600 bg-violet-500/10" }
  return { label: t || "—", color: "text-muted-foreground bg-muted/40" }
}
function emptyForm(): Partial<ApOutstanding> {
  return { company: "88", branch: "00", vend_no: "", doc_no: "", vend_name: "", doc_date: null, due_date: null, doc_type: "1", orig_amt: 0, paid_amt: 0, balance: 0, currency: "THB", status: "A", dep_code: "", vtp_code: "", po_no: null, chassis_no: "" }
}

export default function SSM220Page() {
  const router = useRouter()
  const [items, setItems] = useState<ApOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 15
  const [filterCompany, setFilterCompany] = useState("88")
  const [filterBranch, setFilterBranch] = useState("00")
  const [filterYear, setFilterYear] = useState<string>(String(currentAs400Year()))
  const [filterVend, setFilterVend] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<ApOutstanding | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ApOutstanding | null>(null)
  const [editTarget, setEditTarget] = useState<ApOutstanding | null>(null)
  const [form, setForm] = useState<Partial<ApOutstanding>>(emptyForm())
  const [error, setError] = useState("")
  const [vatFlag, setVatFlag] = useState<"Y" | "N">("N")
  const [vatAmt, setVatAmt] = useState<string>("")
  const vendRef = useRef<HTMLInputElement>(null)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (filterCompany) params.set("company", filterCompany)
      if (filterBranch) params.set("branch", filterBranch)
      if (filterYear) params.set("year", filterYear)
      if (filterVend.trim()) params.set("vend_no", filterVend.trim())
      const res = await fetch(`${API}/api/v1/setup1/ap-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items); setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ApOutstanding) => rowKey(i) === rowKey(prev)) || null
      })
    } catch { setError("โหลดข้อมูลล้มเหลว") } finally { setLoading(false) }
  }, [page, filterCompany, filterBranch, filterYear, filterVend])

  useEffect(() => { fetchData() }, [fetchData])

  const openAdd = () => {
    setEditTarget(null)
    const f = emptyForm(); f.company = filterCompany; f.branch = filterBranch
    setForm(f); setVatFlag("N"); setVatAmt(""); setError(""); setDialogOpen(true)
  }
  const openEdit = (t: ApOutstanding) => {
    setEditTarget(t); setForm({ ...t }); setVatFlag("N"); setVatAmt(""); setError(""); setDialogOpen(true)
  }
  const setF = (k: keyof ApOutstanding, v: string | number | null) => setForm(f => ({ ...f, [k]: v }))

  const handleVatToggle = (v: "Y" | "N") => {
    setVatFlag(v)
    if (v === "Y" && (!vatAmt || parseFloat(vatAmt) === 0)) {
      setVatAmt((Math.abs(form.orig_amt || 0) * 0.07).toFixed(2))
    }
    if (v === "N") setVatAmt("")
  }

  const validate = (): string | null => {
    if (!form.vend_no?.trim()) return "กรุณากรอกรหัสเจ้าหนี้ (VNO#)"
    if (!form.doc_no?.trim()) return "กรุณากรอกเลขที่เอกสาร (INV#)"
    if (form.doc_type === "1" && (form.orig_amt || 0) < 0) return "Invoice (ประเภท 1) ยอดต้องเป็นบวก"
    if (form.doc_type === "2" && (form.orig_amt || 0) > 0) return "Credit Note (ประเภท 2) ยอดต้องเป็นลบ"
    return null
  }

  const handleSave = async () => {
    const err = validate(); if (err) { setError(err); return }
    setSaving(true); setError("")
    try {
      const vat = vatFlag === "Y" ? (parseFloat(vatAmt) || 0) : 0
      const totalAmt = (form.orig_amt || 0) + (form.doc_type === "2" ? -vat : vat)
      const payload = { ...form, orig_amt: totalAmt, balance: form.balance !== undefined ? form.balance : totalAmt }
      const url = editTarget
        ? `${API}/api/v1/setup1/ap-outstanding/${editTarget.company}/${editTarget.branch}/${editTarget.vend_no}/${editTarget.doc_no}`
        : `${API}/api/v1/setup1/ap-outstanding`
      const res = await fetch(url, { method: editTarget ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail || "บันทึกล้มเหลว") }
      setDialogOpen(false); fetchData()
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "บันทึกล้มเหลว") }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await fetch(`${API}/api/v1/setup1/ap-outstanding/${deleteTarget.company}/${deleteTarget.branch}/${deleteTarget.vend_no}/${deleteTarget.doc_no}`, { method: "DELETE" })
      setDeleteTarget(null); setSelected(null); fetchData()
    } catch { setError("ลบข้อมูลล้มเหลว") }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") { e.preventDefault(); openAdd() }
      else if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
      else if (e.key === "F5") { e.preventDefault(); if (!dialogOpen && !deleteTarget) { selected ? openEdit(selected) : fetchData() } }
      else if (e.key === "F12" || e.key === "Escape") { e.preventDefault(); setDialogOpen(false); setDeleteTarget(null) }
      else if (e.key === "Enter" && !dialogOpen && !deleteTarget && selected) { e.preventDefault(); openEdit(selected) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [selected, dialogOpen, deleteTarget, router, fetchData]) // eslint-disable-line react-hooks/exhaustive-deps

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandBalance = items.reduce((s, i) => s + i.balance, 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* SCRN01 Header — Filter */}
      <div className="border-b bg-card px-4 py-2 shrink-0 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-rose-600 font-mono border border-rose-500/30 bg-rose-500/5 px-1.5 py-0.5 rounded">SSM220</span>
            <span className="text-xs font-semibold">บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(AP Outstanding Balance)</span>
          </div>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchData}><RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /></Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Building2 className="h-3 w-3 text-muted-foreground" />
            <span className="text-[10px] text-muted-foreground font-mono">บริษัท</span>
            <Input className="h-6 w-14 text-xs font-mono text-center px-1" value={filterCompany} onChange={e => { setFilterCompany(e.target.value); setPage(1) }} maxLength={2} />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-muted-foreground font-mono">สาขา</span>
            <Input className="h-6 w-14 text-xs font-mono text-center px-1" value={filterBranch} onChange={e => { setFilterBranch(e.target.value); setPage(1) }} maxLength={2} />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-muted-foreground font-mono">ปี(YY)</span>
            <Input className="h-6 w-14 text-xs font-mono text-center px-1" value={filterYear} onChange={e => { setFilterYear(e.target.value); setPage(1) }} maxLength={2} placeholder="68" />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-muted-foreground font-mono">เจ้าหนี้</span>
            <div className="relative">
              <Search className="absolute left-1.5 top-1.5 h-3 w-3 text-muted-foreground" />
              <Input ref={vendRef} className="h-6 pl-5 text-xs font-mono w-40" value={filterVend} onChange={e => { setFilterVend(e.target.value); setPage(1) }} placeholder="รหัส/ชื่อ..." />
            </div>
          </div>
          <Button size="sm" variant="outline" className="h-6 text-[11px] px-2" onClick={() => { setPage(1); fetchData() }}><Search className="h-3 w-3 mr-1" />ค้นหา</Button>
          <Button size="sm" variant="ghost" className="h-6 text-[11px] px-2 text-muted-foreground" onClick={() => { setFilterVend(""); setPage(1) }}><X className="h-3 w-3 mr-1" />ล้าง</Button>
        </div>
      </div>

      {/* Subfile Table */}
      <div className="flex-1 overflow-auto">
        <Table className="text-xs">
          <TableHeader className="bg-muted/90 sticky top-0 z-10 backdrop-blur-sm">
            <TableRow>
              <TableHead className="w-5 text-[10px]" />
              <TableHead className="font-semibold w-24">รหัสเจ้าหนี้</TableHead>
              <TableHead className="font-semibold">ชื่อเจ้าหนี้</TableHead>
              <TableHead className="font-semibold w-24 text-center">ประเภท</TableHead>
              <TableHead className="font-semibold w-36">เลขที่เอกสาร</TableHead>
              <TableHead className="font-semibold w-24 text-center">วันที่เอกสาร</TableHead>
              <TableHead className="font-semibold w-24 text-center">ครบกำหนด</TableHead>
              <TableHead className="font-semibold text-right w-28">ยอดเดิม</TableHead>
              <TableHead className="font-semibold text-right w-28">ชำระแล้ว</TableHead>
              <TableHead className="font-semibold text-right w-28">คงค้าง</TableHead>
              <TableHead className="font-semibold text-center w-16">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={11} className="h-40 text-center">
                <div className="flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin text-primary" /><span className="text-xs">กำลังโหลด...</span></div>
              </TableCell></TableRow>
            ) : items.length === 0 ? (
              <TableRow><TableCell colSpan={11} className="h-40 text-center text-xs text-muted-foreground">ไม่พบข้อมูลยอดค้างชำระเจ้าหนี้</TableCell></TableRow>
            ) : items.map((t, idx) => {
              const isSel = selected && rowKey(selected) === rowKey(t)
              const dt = docTypeLabel(t.doc_type)
              return (
                <TableRow key={`${rowKey(t)}-${idx}`}
                  onClick={() => setSelected(t)}
                  onDoubleClick={() => { setSelected(t); openEdit(t) }}
                  className={cn("cursor-pointer transition-colors border-b text-xs",
                    isSel ? "bg-primary text-primary-foreground hover:bg-primary/90" : "hover:bg-muted/40",
                    t.status !== "A" && !isSel && "opacity-60"
                  )}
                >
                  <TableCell className="text-center text-[11px] py-1 px-1 font-mono text-muted-foreground">{isSel ? "▶" : ""}</TableCell>
                  <TableCell className="font-mono font-medium">{t.vend_no}</TableCell>
                  <TableCell className={cn("max-w-[180px] truncate", isSel ? "text-primary-foreground/90" : "text-muted-foreground")}>{t.vend_name || "—"}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant="outline" className={cn("text-[9px] font-semibold border-none px-1.5 py-0", isSel ? "bg-primary-foreground/10 text-primary-foreground" : dt.color)}>{dt.label}</Badge>
                  </TableCell>
                  <TableCell className="font-mono font-medium">{t.doc_no}</TableCell>
                  <TableCell className="font-mono text-center">{fmtDate(t.doc_date)}</TableCell>
                  <TableCell className="font-mono text-center">{fmtDate(t.due_date)}</TableCell>
                  <TableCell className="text-right font-mono">{fmtAmt(t.orig_amt)}</TableCell>
                  <TableCell className={cn("text-right font-mono", isSel ? "text-primary-foreground" : "text-indigo-600")}>{fmtAmt(t.paid_amt)}</TableCell>
                  <TableCell className={cn("text-right font-mono font-bold", isSel ? "text-primary-foreground" : "text-rose-600")}>{fmtAmt(t.balance)}</TableCell>
                  <TableCell className="text-center">
                    <Badge variant="outline" className={cn("text-[9px] font-semibold border-none",
                      isSel ? "bg-primary-foreground/10 text-primary-foreground" :
                      t.status === "A" ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-500/10 text-slate-600")}>
                      {t.status === "A" ? "ใช้งาน" : "ระงับ"}
                    </Badge>
                  </TableCell>
                </TableRow>
              )
            })}
            {items.length > 0 && (
              <TableRow className="bg-muted/25 border-t-2 font-bold">
                <TableCell colSpan={9} className="text-right text-xs font-semibold">รวมยอดคงค้างทั้งหมด (ในหน้านี้)</TableCell>
                <TableCell className="text-right font-mono text-rose-600">{fmtAmt(grandBalance)}</TableCell>
                <TableCell />
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer */}
      <div className="border-t bg-muted/5 shrink-0">
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">แสดง {items.length} จาก {total.toLocaleString()} รายการ</span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-5 w-5" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-3 w-3" /></Button>
              <span className="text-[10px] text-muted-foreground px-1">{page}/{totalPages}</span>
              <Button variant="outline" size="icon" className="h-5 w-5" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-3 w-3" /></Button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 px-3 py-2">
          <Button size="sm" className="h-7 text-[11px]" onClick={openAdd}><Plus className="h-3 w-3 mr-1" />เพิ่ม (F1)</Button>
          <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => selected && openEdit(selected)} disabled={!selected}><Pencil className="h-3 w-3 mr-1" />แก้ไข (F5)</Button>
          <div className="h-4 w-px bg-border mx-0.5" />
          <Button variant="outline" size="sm" className="h-7 text-[11px] text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => selected && setDeleteTarget(selected)} disabled={!selected}><Trash2 className="h-3 w-3 mr-1" />ลบ</Button>
          <div className="flex-1" />
          <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">F1=เพิ่ม · F3=ออก · F5=แก้ไข · F12=ยกเลิก · Enter=เปิดที่เลือก</span>
        </div>
      </div>

      {/* SCRN02 — Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-gradient-to-br from-rose-500 to-orange-600 text-white"><FileText className="h-3.5 w-3.5" /></span>
              {editTarget ? "แก้ไขยอดค้างชำระเจ้าหนี้" : "เพิ่มยอดค้างชำระเจ้าหนี้"}
            </DialogTitle>
            <DialogDescription className="text-[11px]">SSM220 — SCRN02 · บริษัท {form.company} · สาขา {form.branch}</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 dark:bg-rose-950/20 dark:border-rose-900 rounded px-3 py-2">⚠️ {error}</p>}

          {/* § 1 Vendor */}
          <div className="space-y-2">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider border-b pb-1">§ 1 — ข้อมูลเจ้าหนี้ (VNO#)</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">รหัสเจ้าหนี้ * <span className="font-mono text-[10px] text-muted-foreground">(VNO#)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={7} value={form.vend_no || ""} onChange={e => setF("vend_no", e.target.value.toUpperCase())} disabled={!!editTarget} placeholder="รหัสเจ้าหนี้" autoFocus />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">ประเภทเอกสาร * <span className="font-mono text-[10px] text-muted-foreground">(TYP#)</span></Label>
                <select
                  className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs font-mono ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  value={form.doc_type || "1"}
                  onChange={e => setF("doc_type", e.target.value)}
                  disabled={!!editTarget}
                >
                  <option value="1">1 — Invoice (602)</option>
                  <option value="2">2 — Credit Note / DN (251)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ชื่อเจ้าหนี้ <span className="font-mono text-[10px] text-muted-foreground">(VNOTNM)</span></Label>
                <Input className="h-8 text-xs" value={form.vend_name || ""} onChange={e => setF("vend_name", e.target.value)} placeholder="ชื่อเจ้าหนี้" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ประเภทผู้ขาย <span className="font-mono text-[10px] text-muted-foreground">(VTYP#)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={2} value={form.vtp_code || ""} onChange={e => setF("vtp_code", e.target.value.toUpperCase())} placeholder="ประเภทผู้ขาย" />
              </div>
            </div>
          </div>

          {/* § 2 Document */}
          <div className="space-y-2">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider border-b pb-1">§ 2 — ข้อมูลเอกสาร (INV# · TRDT# · DDT#)</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="space-y-1 col-span-2">
                <Label className="text-xs font-semibold">เลขที่เอกสาร * <span className="font-mono text-[10px] text-muted-foreground">(INV# / DNOYM1)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={20} value={form.doc_no || ""} onChange={e => setF("doc_no", e.target.value.toUpperCase())} disabled={!!editTarget} placeholder="เลขที่ Invoice หรือ Credit Note" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">วันที่รับวางบิล <span className="font-mono text-[10px] text-muted-foreground">(TRDT#)</span></Label>
                <Input className="h-8 text-xs font-mono" type="date" value={form.doc_date ? form.doc_date.split("T")[0] : ""} onChange={e => setF("doc_date", e.target.value || null)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">วันครบกำหนด <span className="font-mono text-[10px] text-muted-foreground">(DDT#)</span></Label>
                <Input className="h-8 text-xs font-mono" type="date" value={form.due_date ? form.due_date.split("T")[0] : ""} onChange={e => setF("due_date", e.target.value || null)} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">รหัสบริษัท <span className="font-mono text-[10px] text-muted-foreground">(CMP#)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={2} value={form.company || ""} onChange={e => setF("company", e.target.value)} disabled={!!editTarget} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">รหัสสาขา <span className="font-mono text-[10px] text-muted-foreground">(BRN#)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={2} value={form.branch || ""} onChange={e => setF("branch", e.target.value)} disabled={!!editTarget} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">รหัสแผนก <span className="font-mono text-[10px] text-muted-foreground">(DEP#)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={2} value={form.dep_code || ""} onChange={e => setF("dep_code", e.target.value.toUpperCase())} placeholder="รหัสแผนก" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">เลขที่ใบสั่งซื้อ <span className="font-mono text-[10px] text-muted-foreground">(PO#)</span></Label>
                <Input className="h-8 text-xs font-mono" type="number" value={form.po_no || ""} onChange={e => setF("po_no", e.target.value ? parseInt(e.target.value) : null)} placeholder="PO No" />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-xs">เลขตัวถัง <span className="font-mono text-[10px] text-muted-foreground">(SNO# / Frame No)</span></Label>
                <Input className="h-8 text-xs font-mono" maxLength={20} value={form.chassis_no || ""} onChange={e => setF("chassis_no", e.target.value.toUpperCase())} placeholder="เลขตัวถัง / คัสซี" />
              </div>
            </div>
          </div>

          {/* § 3 Amount + VAT */}
          <div className="space-y-2">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider border-b pb-1">§ 3 — ยอดเงิน & VAT (AMT# · VAT# · VATAT#)</p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">ยอดเงิน * <span className="font-mono text-[10px] text-muted-foreground">(AMT#)</span></Label>
                <div className="relative">
                  <Input className={cn("h-8 text-xs text-right font-mono pr-8", form.doc_type === "2" && "text-violet-600")} type="number" step={0.01} value={form.orig_amt || 0}
                    onChange={e => { const v = Number(e.target.value); setF("orig_amt", v); if (vatFlag === "Y") setVatAmt((Math.abs(v) * 0.07).toFixed(2)) }} />
                  <span className="absolute right-2 top-2 text-[10px] text-muted-foreground">฿</span>
                </div>
                {form.doc_type === "2" && <p className="text-[9px] text-violet-500">Credit Note: กรอกยอดลบ (เช่น -5000)</p>}
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">VAT <span className="font-mono text-[10px] text-muted-foreground">(VAT#)</span></Label>
                <div className="flex gap-2 items-center h-8">
                  <Button type="button" size="sm" variant={vatFlag === "Y" ? "default" : "outline"} className={cn("h-7 text-xs w-16", vatFlag === "Y" && "bg-emerald-600 hover:bg-emerald-700")} onClick={() => handleVatToggle("Y")}>Y — มี</Button>
                  <Button type="button" size="sm" variant={vatFlag === "N" ? "secondary" : "outline"} className="h-7 text-xs w-16" onClick={() => handleVatToggle("N")}>N — ไม่มี</Button>
                </div>
              </div>
              {vatFlag === "Y" && (
                <div className="space-y-1 col-span-2">
                  <Label className="text-xs font-semibold">ยอด VAT <span className="font-mono text-[10px] text-muted-foreground">(VATAT# = AMT# × 7%)</span></Label>
                  <div className="relative">
                    <Input className="h-8 text-xs text-right font-mono pr-8 border-emerald-500/50" type="number" step={0.01} value={vatAmt} onChange={e => setVatAmt(e.target.value)} />
                    <span className="absolute right-2 top-2 text-[10px] text-muted-foreground">฿</span>
                  </div>
                  <p className="text-[9px] text-emerald-600">ยอดรวมสุทธิ = {fmtAmt((form.orig_amt || 0) + (parseFloat(vatAmt) || 0))} ฿</p>
                </div>
              )}
              <div className="space-y-1">
                <Label className="text-xs">ยอดคงค้าง <span className="font-mono text-[10px] text-muted-foreground">(BAL)</span></Label>
                <div className="relative">
                  <Input className="h-8 text-xs text-right font-mono pr-8 bg-muted/30" type="number" step={0.01} value={form.balance || 0} onChange={e => setF("balance", Number(e.target.value))} />
                  <span className="absolute right-2 top-2 text-[10px] text-muted-foreground">฿</span>
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">สกุลเงิน</Label>
                <Input className="h-8 text-xs font-mono" maxLength={3} value={form.currency || "THB"} onChange={e => setF("currency", e.target.value.toUpperCase())} />
              </div>
            </div>
          </div>

          {/* § 4 Status */}
          <div className="space-y-2">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider border-b pb-1">§ 4 — สถานะ (STS#)</p>
            <div className="flex gap-2">
              {([{ v: "A", label: "A — รอชำระ (Active)", cls: "bg-emerald-600 hover:bg-emerald-700" }, { v: "I", label: "I — ระงับ (Inactive)", cls: "bg-slate-500 hover:bg-slate-600" }] as { v: string; label: string; cls: string }[]).map(({ v, label, cls }) => (
                <Button key={v} type="button" size="sm" variant={form.status === v ? "default" : "outline"} className={cn("h-7 text-[11px] flex-1", form.status === v && cls)} onClick={() => setF("status", v)}>{label}</Button>
              ))}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDialogOpen(false)} disabled={saving}><X className="mr-1.5 h-3.5 w-3.5" />ยกเลิก (F12)</Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}บันทึก (Enter)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">ต้องการลบยอดค้างชำระเจ้าหนี้ เลขที่ <strong>{deleteTarget?.doc_no}</strong> ของเจ้าหนี้ <strong>{deleteTarget?.vend_no}</strong>?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDeleteTarget(null)}>ยกเลิก (F12)</Button>
            <Button variant="destructive" size="sm" className="h-8 text-xs" onClick={handleDelete}>ยืนยันลบ</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
