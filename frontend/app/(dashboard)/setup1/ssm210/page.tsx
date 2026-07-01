"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { Search, RefreshCw, ChevronLeft, ChevronRight, Loader2, Plus, Pencil, Trash2, X, Save } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

interface ArPayment {
  id: string
  company: string
  branch: string
  cust_no: string | null
  doc_no: string
  pay_date: string | null
  pay_method: string | null
  pay_amt: number
  adj_amt: number
  bank_code: string | null
  cheque_no: string | null
  note: string | null
  status: string
}

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateCell = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

// Extract year/doctype from id format: "99-26-115-010001-0"
const extractYear = (id: string) => id.split("-")[1] || "—"
const extractDocType = (id: string) => id.split("-")[2] || "—"

const PAGE_SIZE = 18

const emptyForm = () => ({
  company: "99",
  branch: "00",
  doc_no: "",
  cust_no: "",
  pay_date: "",
  pay_method: "L",
  pay_amt: 0,
  adj_amt: 0,
  bank_code: "",
  cheque_no: "",
  note: "",
  status: "A",
})

const PAY_METHODS = [
  { code: "C", label: "เงินสด (Cash)" },
  { code: "Q", label: "เช็ค (Cheque)" },
  { code: "L", label: "โอนเงิน (Transfer)" },
]

export default function SSM210Page() {
  const router = useRouter()

  const [items, setItems] = useState<ArPayment[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<ArPayment | null>(null)

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<ArPayment | null>(null)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<ArPayment | null>(null)

  const searchRef = useRef<HTMLInputElement>(null)

  // ─── Fetch Data ───────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      const res = await fetch(`${API}/api/v1/setup1/ar-payments?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ArPayment) => i.id === prev.id) || null
      })
    } catch {
      setSaveError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { fetchData() }, [fetchData])

  // ─── Dialog Handlers ──────────────────────────────────────
  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm())
    setSaveError("")
    setDialogOpen(true)
  }

  const openEdit = (t: ArPayment) => {
    setEditTarget(t)
    setForm({
      company: t.company || "99",
      branch: t.branch || "00",
      doc_no: t.doc_no || "",
      cust_no: t.cust_no || "",
      pay_date: t.pay_date ? t.pay_date.split("T")[0] : "",
      pay_method: t.pay_method || "L",
      pay_amt: t.pay_amt,
      adj_amt: t.adj_amt,
      bank_code: t.bank_code || "",
      cheque_no: t.cheque_no || "",
      note: t.note || "",
      status: t.status || "A",
    })
    setSaveError("")
    setDialogOpen(true)
  }

  const setF = (k: string, v: string | number) =>
    setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true)
    setSaveError("")
    try {
      const payload = { ...form, pay_amt: Number(form.pay_amt), adj_amt: Number(form.adj_amt) }
      const url = editTarget
        ? `${API}/api/v1/setup1/ar-payments/${editTarget.id}`
        : `${API}/api/v1/setup1/ar-payments`
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail || "บันทึกล้มเหลว") }
      setDialogOpen(false)
      fetchData()
    } catch (e: unknown) {
      setSaveError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await fetch(`${API}/api/v1/setup1/ar-payments/${deleteTarget.id}`, { method: "DELETE" })
      setDeleteTarget(null)
      setSelected(null)
      fetchData()
    } catch {
      setSaveError("ลบข้อมูลล้มเหลว")
    }
  }

  // ─── Keyboard Shortcuts ───────────────────────────────────
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (dialogOpen || deleteTarget) return
      if (e.key === "F1") { e.preventDefault(); openAdd() }
      if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
      if (e.key === "F5") { e.preventDefault(); if (selected) openEdit(selected) }
      if (e.key === "F12" || e.key === "Escape") { e.preventDefault(); setDialogOpen(false); setDeleteTarget(null) }
      if (e.key === "Enter" && selected) { e.preventDefault(); openEdit(selected) }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, dialogOpen, deleteTarget])

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandTotal = items.reduce((s, i) => s + i.pay_amt, 0)

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* ── Header ── */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">SSM210</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold">บันทึก/แก้ไข การชำระยอดค้างชำระลูกหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">
              (Accounts Receivable Payment)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                ref={searchRef}
                placeholder="ค้นหาเลขที่เอกสาร, รหัสลูกค้า..."
                className="pl-8 h-7 text-xs w-56"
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

      {/* ── Table ── */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[10px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted/95 backdrop-blur-sm border-b h-7">
              <th className="font-semibold px-1 text-left w-6"></th>
              <th className="font-semibold px-2 text-center w-10">ลำดับ</th>
              <th className="font-semibold px-1 text-center w-12">บ./สาขา</th>
              <th className="font-semibold px-1 text-center w-8">ปี</th>
              <th className="font-semibold px-1 text-center w-10">ประเภท</th>
              <th className="font-semibold px-2 text-left w-32">เลขที่เอกสาร</th>
              <th className="font-semibold px-1 text-center w-20">วันที่รับเงิน</th>
              <th className="font-semibold px-1 text-left w-24">รหัสลูกค้า</th>
              <th className="font-semibold px-1 text-center w-14">วิธีชำระ</th>
              <th className="font-semibold px-1 text-center w-12">ธนาคาร</th>
              <th className="font-semibold px-2 text-right w-32">ยอดเงิน</th>
              <th className="font-semibold px-2 text-right w-28">ยอดคงเหลือ</th>
              <th className="font-semibold px-1 text-center w-10">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={13} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={13} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล
                </td>
              </tr>
            ) : (
              items.map((t, idx) => {
                const isSelected = selected?.id === t.id
                const rcNo = String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")
                const methodLabel = t.pay_method === "C" ? "เงินสด" : t.pay_method === "Q" ? "เช็ค" : "โอน"
                return (
                  <tr
                    key={t.id}
                    onClick={() => setSelected(t)}
                    onDoubleClick={() => { setSelected(t); openEdit(t) }}
                    className={cn(
                      "cursor-pointer border-b h-7 transition-colors text-[10px]",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted/40",
                      t.status !== "A" && !isSelected && "opacity-60"
                    )}
                  >
                    <td className="px-1 text-center text-[9px] font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </td>
                    <td className={cn("px-2 text-center font-mono", isSelected ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {rcNo}
                    </td>
                    <td className="px-1 text-center font-mono">{t.company}/{t.branch}</td>
                    <td className="px-1 text-center font-mono">{extractYear(t.id)}</td>
                    <td className="px-1 text-center font-mono">{extractDocType(t.id)}</td>
                    <td className={cn("px-2 font-mono font-medium", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDateCell(t.pay_date)}</td>
                    <td className="px-1 font-mono">{t.cust_no || "—"}</td>
                    <td className="px-1 text-center">
                      <span className={cn(
                        "text-[9px] font-semibold px-1 rounded",
                        isSelected ? "bg-primary-foreground/20" :
                        t.pay_method === "C" ? "bg-emerald-500/10 text-emerald-600" :
                        t.pay_method === "Q" ? "bg-blue-500/10 text-blue-600" :
                        "bg-violet-500/10 text-violet-600"
                      )}>
                        {methodLabel}
                      </span>
                    </td>
                    <td className="px-1 text-center font-mono">{t.bank_code || "—"}</td>
                    <td className={cn("px-2 text-right font-mono font-bold", isSelected ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.pay_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono", isSelected ? "text-primary-foreground" : "text-amber-600")}>
                      {fmtAmt(t.adj_amt)}
                    </td>
                    <td className="px-1 text-center">
                      <Badge variant="outline" className={cn(
                        "text-[9px] font-semibold border-none px-1 py-0 h-4",
                        t.status === "A"
                          ? (isSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-emerald-500/10 text-emerald-600")
                          : (isSelected ? "bg-primary-foreground/20 text-primary-foreground" : "bg-rose-500/10 text-rose-600")
                      )}>
                        {t.status === "A" ? "Active" : "Void"}
                      </Badge>
                    </td>
                  </tr>
                )
              })
            )}
            {/* Grand Total row */}
            {items.length > 0 && (
              <tr className="bg-muted/25 border-t-2 font-bold h-7 text-[10px]">
                <td colSpan={10} className="text-right px-2 font-semibold">รวมยอดทั้งหมด (ในหน้านี้)</td>
                <td className="text-right px-2 font-mono text-emerald-600">{fmtAmt(grandTotal)}</td>
                <td colSpan={2}></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ── Footer ── */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination row */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">
            แสดง {items.length} จาก {total.toLocaleString()} รายการ
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-5 w-5" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <span className="text-[10px] text-muted-foreground px-1">{page}/{totalPages}</span>
              <Button variant="outline" size="icon" className="h-5 w-5" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Action buttons row */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button size="sm" className="h-7 text-[11px]" onClick={openAdd}>
            <Plus className="h-3 w-3 mr-1" />บันทึกใหม่ (F1)
          </Button>
          <Button variant="outline" size="sm" className="h-7 text-[11px]"
            onClick={() => { if (selected) openEdit(selected) }} disabled={!selected}>
            <Pencil className="h-3 w-3 mr-1" />แก้ไข (F5)
          </Button>
          <div className="h-4 w-px bg-border mx-0.5" />
          <Button variant="outline" size="sm"
            className="h-7 text-[11px] text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            onClick={() => { if (selected) setDeleteTarget(selected) }} disabled={!selected}>
            <Trash2 className="h-3 w-3 mr-1" />ลบ
          </Button>
          <div className="flex-1" />
          <span className="text-[10px] text-muted-foreground font-mono hidden sm:inline">
            Double-click หรือ Enter เพื่อแก้ไข · F3=กลับหน้าหลัก · F12=ยกเลิก
          </span>
        </div>
      </div>

      {/* ── Add/Edit Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              {editTarget ? "แก้ไขรายการชำระลูกหนี้" : "บันทึกรายการชำระลูกหนี้ใหม่"}
            </DialogTitle>
            <DialogDescription className="text-xs">SSM210 — การชำระยอดค้างชำระลูกหนี้</DialogDescription>
          </DialogHeader>

          {saveError && (
            <p className="text-xs text-rose-500 bg-rose-50 border border-rose-200 rounded px-3 py-2">{saveError}</p>
          )}

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">รหัสบริษัท</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2}
                value={form.company} onChange={e => setF("company", e.target.value)} disabled={!!editTarget} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">รหัสสาขา</Label>
              <Input className="h-8 text-xs font-mono" maxLength={2}
                value={form.branch} onChange={e => setF("branch", e.target.value)} disabled={!!editTarget} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label className="text-[11px] font-semibold">เลขที่เอกสาร *</Label>
              <Input className="h-8 text-xs font-mono" maxLength={30}
                value={form.doc_no} onChange={e => setF("doc_no", e.target.value)} disabled={!!editTarget}
                placeholder="เลขที่ใบรับเงิน / เลขที่เอกสาร" />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">รหัสลูกค้า</Label>
              <Input className="h-8 text-xs font-mono" maxLength={7}
                value={form.cust_no} onChange={e => setF("cust_no", e.target.value)}
                placeholder="เช่น 2406010" />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">วันที่รับเงิน</Label>
              <Input className="h-8 text-xs font-mono" type="date"
                value={form.pay_date} onChange={e => setF("pay_date", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">วิธีชำระเงิน</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background font-mono"
                value={form.pay_method} onChange={e => setF("pay_method", e.target.value)}>
                {PAY_METHODS.map(m => <option key={m.code} value={m.code}>{m.label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] font-semibold">ยอดรับชำระ *</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01}
                value={form.pay_amt} onChange={e => setF("pay_amt", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">ยอดคงเหลือ / Adj</Label>
              <Input className="h-8 text-xs text-right font-mono" type="number" min={0} step={0.01}
                value={form.adj_amt} onChange={e => setF("adj_amt", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">รหัสธนาคาร</Label>
              <Input className="h-8 text-xs font-mono" maxLength={3}
                value={form.bank_code} onChange={e => setF("bank_code", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">เลขที่เช็ค</Label>
              <Input className="h-8 text-xs font-mono" maxLength={20}
                value={form.cheque_no} onChange={e => setF("cheque_no", e.target.value)} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label className="text-[11px]">หมายเหตุ</Label>
              <Input className="h-8 text-xs" maxLength={30}
                value={form.note} onChange={e => setF("note", e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">สถานะ</Label>
              <select className="h-8 text-xs border rounded-md px-2 w-full bg-background"
                value={form.status} onChange={e => setF("status", e.target.value)}>
                <option value="A">Active (ใช้งาน)</option>
                <option value="I">Inactive (ไม่ใช้งาน)</option>
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs"
              onClick={() => setDialogOpen(false)} disabled={saving}>
              <X className="mr-1.5 h-3.5 w-3.5" />ยกเลิก (F12)
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={handleSave} disabled={saving}>
              {saving
                ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />กำลังบันทึก...</>
                : <><Save className="mr-1.5 h-3.5 w-3.5" />บันทึก (Enter)</>
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm Dialog ── */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-600">ยืนยันการลบ</DialogTitle>
            <DialogDescription className="text-xs">
              ต้องการลบรายการชำระ เลขที่ <strong>{deleteTarget?.doc_no || deleteTarget?.id}</strong> ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setDeleteTarget(null)}>
              ยกเลิก
            </Button>
            <Button variant="destructive" size="sm" className="h-8 text-xs" onClick={handleDelete}>
              ลบ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  )
}
