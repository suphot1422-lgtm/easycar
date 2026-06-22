"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import {
  Hash, ArrowLeft, Search, Plus, Pencil, Trash2,
  ChevronLeft, ChevronRight, RefreshCw, X, Check, Loader2
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1"

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
const N_KEYS = ["n01","n02","n03","n04","n05","n06","n07","n08","n09","n10","n11","n12"] as const
type NKey = typeof N_KEYS[number]

interface DocNumber {
  company: string
  branch: string
  doc_code: string
  year: number
  status: string | null
  n01: number; n02: number; n03: number; n04: number
  n05: number; n06: number; n07: number; n08: number
  n09: number; n10: number; n11: number; n12: number
  created_by: string | null
  created_date: string | null
  modified_by: string | null
  modified_date: string | null
}

interface ListResponse {
  total: number
  page: number
  page_size: number
  items: DocNumber[]
}

type Toast = { id: number; msg: string; variant?: "error" | "ok" }

function statusBadge(s: string | null) {
  if (s === "A") return (
    <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 border text-[10px] font-semibold px-1.5 py-0">Active</Badge>
  )
  if (s === "I") return (
    <Badge className="bg-slate-400/10 text-slate-500 border-slate-400/20 border text-[10px] font-semibold px-1.5 py-0">Inactive</Badge>
  )
  return <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">{s ?? "—"}</Badge>
}

const DEFAULT_FORM = {
  company: "99", branch: "", doc_code: "", year: new Date().getFullYear(),
  status: "A",
  n01: 0, n02: 0, n03: 0, n04: 0, n05: 0, n06: 0,
  n07: 0, n08: 0, n09: 0, n10: 0, n11: 0, n12: 0,
}

export default function SSM111Page() {
  // ── Toast (inline) ────────────────────────────────────────────
  const [toasts, setToasts] = useState<Toast[]>([])
  let toastId = 0
  function addToast(msg: string, variant: "ok" | "error" = "ok") {
    const id = ++toastId
    setToasts(t => [...t, { id, msg, variant }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000)
  }

  // ── List state ────────────────────────────────────────────────
  const [items, setItems] = useState<DocNumber[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 25
  const [loading, setLoading] = useState(false)

  // ── Filters ───────────────────────────────────────────────────
  const [search, setSearch] = useState("")
  const [filterCompany, setFilterCompany] = useState("")
  const [filterYear, setFilterYear] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350)
    return () => clearTimeout(t)
  }, [search])

  // ── Inline edit ───────────────────────────────────────────────
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValues, setEditValues] = useState<Partial<DocNumber & { [k: string]: unknown }>>({})
  const [saving, setSaving] = useState(false)

  // ── Add dialog ────────────────────────────────────────────────
  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState({ ...DEFAULT_FORM })
  const [addSaving, setAddSaving] = useState(false)

  // ── Delete confirm ────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<DocNumber | null>(null)
  const [deleting, setDeleting] = useState(false)

  const rowKey = (d: DocNumber) => `${d.company}|${d.branch}|${d.doc_code}|${d.year}`

  // ── Fetch ─────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page), page_size: String(PAGE_SIZE),
        ...(debouncedSearch && { search: debouncedSearch }),
        ...(filterCompany && { company: filterCompany }),
      })
      const res = await fetch(`${API}/doc-numbers?${params}`)
      if (!res.ok) throw new Error()
      const data: ListResponse = await res.json()
      let filtered = data.items
      if (filterYear) filtered = filtered.filter(i => String(i.year) === filterYear)
      setItems(filtered)
      setTotal(filterYear ? filtered.length : data.total)
    } catch {
      addToast("โหลดข้อมูลล้มเหลว", "error")
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch, filterCompany, filterYear])

  useEffect(() => { fetchData() }, [fetchData])
  useEffect(() => { setPage(1) }, [debouncedSearch, filterCompany, filterYear])

  // ── Inline Edit ───────────────────────────────────────────────
  function startEdit(d: DocNumber) {
    setEditingKey(rowKey(d))
    setEditValues({
      status: d.status ?? "A",
      n01: d.n01, n02: d.n02, n03: d.n03, n04: d.n04,
      n05: d.n05, n06: d.n06, n07: d.n07, n08: d.n08,
      n09: d.n09, n10: d.n10, n11: d.n11, n12: d.n12,
    })
  }

  function cancelEdit() { setEditingKey(null); setEditValues({}) }

  async function saveEdit(d: DocNumber) {
    setSaving(true)
    try {
      const res = await fetch(
        `${API}/doc-numbers/${encodeURIComponent(d.company)}/${encodeURIComponent(d.branch)}/${encodeURIComponent(d.doc_code)}/${d.year}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: editValues.status,
            n01: editValues.n01, n02: editValues.n02, n03: editValues.n03,
            n04: editValues.n04, n05: editValues.n05, n06: editValues.n06,
            n07: editValues.n07, n08: editValues.n08, n09: editValues.n09,
            n10: editValues.n10, n11: editValues.n11, n12: editValues.n12,
          }),
        }
      )
      if (!res.ok) throw new Error()
      addToast(`บันทึก ${d.doc_code}/${d.year} สำเร็จ`)
      cancelEdit()
      fetchData()
    } catch {
      addToast("บันทึกล้มเหลว", "error")
    } finally {
      setSaving(false)
    }
  }

  // ── Add ───────────────────────────────────────────────────────
  async function handleAdd() {
    if (!addForm.doc_code.trim()) { addToast("กรุณากรอกรหัสเอกสาร", "error"); return }
    setAddSaving(true)
    try {
      const res = await fetch(`${API}/doc-numbers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addForm),
      })
      if (res.status === 409) { addToast("รหัสนี้มีอยู่แล้วในระบบ", "error"); return }
      if (!res.ok) throw new Error()
      addToast(`เพิ่ม ${addForm.doc_code}/${addForm.year} สำเร็จ`)
      setAddOpen(false)
      setAddForm({ ...DEFAULT_FORM })
      fetchData()
    } catch {
      addToast("เพิ่มล้มเหลว", "error")
    } finally {
      setAddSaving(false)
    }
  }

  // ── Delete ────────────────────────────────────────────────────
  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const d = deleteTarget
      const res = await fetch(
        `${API}/doc-numbers/${encodeURIComponent(d.company)}/${encodeURIComponent(d.branch)}/${encodeURIComponent(d.doc_code)}/${d.year}`,
        { method: "DELETE" }
      )
      if (!res.ok) throw new Error()
      addToast(`ลบ ${d.doc_code}/${d.year} สำเร็จ`)
      setDeleteTarget(null)
      fetchData()
    } catch {
      addToast("ลบล้มเหลว", "error")
    } finally {
      setDeleting(false)
    }
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="space-y-4">
      {/* ── Toast Stack ── */}
      <div className="fixed top-4 right-4 z-50 space-y-2 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id}
            className={`px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium border pointer-events-auto transition-all
              ${t.variant === "error"
                ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800"
                : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800"}`}>
            {t.msg}
          </div>
        ))}
      </div>

      {/* Breadcrumb */}
      <div className="flex items-center gap-2">
        <Link href="/setup1" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> กำหนดค่าเริ่มต้นระบบ
        </Link>
        <span className="text-muted-foreground/40">/</span>
        <span className="text-xs font-medium text-foreground">SSM111</span>
      </div>

      {/* ── Main Card ── */}
      <Card className="border-none shadow-sm">
        <CardHeader className="pb-3 border-b flex flex-row items-center justify-between space-y-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
              <Hash className="h-4 w-4 text-blue-500" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">ปรับปรุงเลขที่เอกสาร</CardTitle>
              <p className="text-[11px] text-muted-foreground mt-0.5">SSM111 — Document Running Numbers</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={fetchData} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              รีเฟรช
            </Button>
            <Button size="sm" className="h-8 text-xs bg-blue-600 hover:bg-blue-700"
              onClick={() => setAddOpen(true)}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> เพิ่มรายการ
            </Button>
          </div>
        </CardHeader>

        <CardContent className="pt-3 space-y-3">
          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input id="ssm111-search" placeholder="ค้นหารหัสเอกสาร, Prefix..."
                className="pl-8 h-8 text-xs" value={search}
                onChange={e => setSearch(e.target.value)} />
              {search && (
                <button onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <Input id="ssm111-filter-company" placeholder="บริษัท"
              className="w-24 h-8 text-xs font-mono" value={filterCompany}
              onChange={e => setFilterCompany(e.target.value)} />
            <Input id="ssm111-filter-year" placeholder="ปี (ค.ศ.)"
              className="w-28 h-8 text-xs font-mono" value={filterYear}
              onChange={e => setFilterYear(e.target.value)} />
          </div>

          {/* Stats */}
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>พบ <strong className="text-foreground font-mono">{total.toLocaleString()}</strong> รายการ</span>
            {totalPages > 1 && <span>หน้า {page} / {totalPages}</span>}
          </div>

          {/* Table */}
          <div className="rounded-md border overflow-x-auto">
            <Table className="text-xs min-w-max">
              <TableHeader className="bg-muted/50 sticky top-0">
                <TableRow>
                  <TableHead className="font-semibold w-16 text-center">บ.</TableHead>
                  <TableHead className="font-semibold w-14">สาขา</TableHead>
                  <TableHead className="font-semibold w-28">รหัสเอกสาร</TableHead>
                  <TableHead className="font-semibold w-16 text-center">ปี</TableHead>
                  {MONTHS.map((m, i) => (
                    <TableHead key={i} className="font-semibold text-right px-1 w-10">{m}</TableHead>
                  ))}
                  <TableHead className="font-semibold w-20 text-center">สถานะ</TableHead>
                  <TableHead className="w-20 text-right pr-3">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={21} className="text-center py-10 text-muted-foreground">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
                      กำลังโหลด...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={21} className="text-center py-10 text-muted-foreground">
                      ไม่พบข้อมูล
                    </TableCell>
                  </TableRow>
                ) : items.map(d => {
                  const key = rowKey(d)
                  const isEditing = editingKey === key

                  return (
                    <TableRow key={key}
                      className={`hover:bg-muted/30 transition-colors ${isEditing ? "bg-blue-50/40 dark:bg-blue-950/20" : ""}`}>

                      <TableCell className="font-mono text-center text-muted-foreground">{d.company}</TableCell>
                      <TableCell className="font-mono text-muted-foreground">{d.branch || "—"}</TableCell>
                      <TableCell className="font-mono font-medium text-blue-600">{d.doc_code}</TableCell>
                      <TableCell className="font-mono text-center">{d.year}</TableCell>

                      {/* Monthly running numbers */}
                      {N_KEYS.map(n => (
                        <TableCell key={n} className="text-right font-mono px-1">
                          {isEditing
                            ? <Input type="number" min={0}
                                className="h-6 text-xs px-1 w-12 text-right font-mono"
                                value={Number(editValues[n] ?? 0)}
                                onChange={e => setEditValues(v => ({ ...v, [n]: parseInt(e.target.value) || 0 }))} />
                            : <span className={d[n as NKey] > 0 ? "text-foreground font-medium" : "text-muted-foreground/40"}>
                                {d[n as NKey] > 0 ? d[n as NKey].toLocaleString() : "—"}
                              </span>}
                        </TableCell>
                      ))}

                      {/* Status */}
                      <TableCell className="text-center">
                        {isEditing
                          ? <select
                              className="h-6 text-xs px-1 rounded border border-input bg-background w-20 font-medium"
                              value={String(editValues.status ?? "A")}
                              onChange={e => setEditValues(v => ({ ...v, status: e.target.value }))}>
                              <option value="A">Active</option>
                              <option value="I">Inactive</option>
                            </select>
                          : statusBadge(d.status)}
                      </TableCell>

                      {/* Actions */}
                      <TableCell className="text-right pr-3">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1">
                            <Button size="icon" variant="ghost"
                              className="h-6 w-6 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                              onClick={() => saveEdit(d)} disabled={saving}>
                              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            </Button>
                            <Button size="icon" variant="ghost"
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                              onClick={cancelEdit} disabled={saving}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <Button size="icon" variant="ghost"
                              className="h-6 w-6 text-blue-500 hover:text-blue-700 hover:bg-blue-50"
                              onClick={() => startEdit(d)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button size="icon" variant="ghost"
                              className="h-6 w-6 text-rose-400 hover:text-rose-600 hover:bg-rose-50"
                              onClick={() => setDeleteTarget(d)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="outline" size="icon" className="h-7 w-7"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1 || loading}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs text-muted-foreground">หน้า {page} / {totalPages}</span>
              <Button variant="outline" size="icon" className="h-7 w-7"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || loading}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Add Dialog ── */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm flex items-center gap-2">
              <Hash className="h-4 w-4 text-blue-500" /> เพิ่มรายการเลขที่เอกสาร
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            <div className="space-y-1">
              <Label htmlFor="add-company" className="text-xs">รหัสบริษัท *</Label>
              <Input id="add-company" className="h-8 text-xs font-mono" value={addForm.company}
                onChange={e => setAddForm(f => ({ ...f, company: e.target.value.toUpperCase() }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="add-branch" className="text-xs">รหัสสาขา</Label>
              <Input id="add-branch" className="h-8 text-xs font-mono" value={addForm.branch}
                onChange={e => setAddForm(f => ({ ...f, branch: e.target.value.toUpperCase() }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="add-doc-code" className="text-xs">รหัสเอกสาร *</Label>
              <Input id="add-doc-code" className="h-8 text-xs font-mono" placeholder="เช่น INV, PO, GR"
                value={addForm.doc_code}
                onChange={e => setAddForm(f => ({ ...f, doc_code: e.target.value.toUpperCase() }))} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="add-year" className="text-xs">ปี (ค.ศ.)</Label>
              <Input id="add-year" type="number" className="h-8 text-xs font-mono" value={addForm.year}
                onChange={e => setAddForm(f => ({ ...f, year: parseInt(e.target.value) || new Date().getFullYear() }))} />
            </div>
            <div className="col-span-2 space-y-1">
              <Label htmlFor="add-status" className="text-xs">สถานะ</Label>
              <select id="add-status"
                className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-xs font-medium ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={addForm.status}
                onChange={e => setAddForm(f => ({ ...f, status: e.target.value }))}>
                <option value="A">A — Active</option>
                <option value="I">I — Inactive</option>
              </select>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="text-xs h-8"
              onClick={() => setAddOpen(false)} disabled={addSaving}>ยกเลิก</Button>
            <Button size="sm" className="text-xs h-8 bg-blue-600 hover:bg-blue-700"
              onClick={handleAdd} disabled={addSaving}>
              {addSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm ── */}
      <Dialog open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm flex items-center gap-2 text-rose-600">
              <Trash2 className="h-4 w-4" /> ยืนยันการลบ
            </DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground py-2">
            ต้องการลบ{" "}
            <strong className="font-mono text-foreground">{deleteTarget?.doc_code}</strong>{" "}
            ปี <strong className="font-mono text-foreground">{deleteTarget?.year}</strong>{" "}
            บริษัท <strong className="font-mono text-foreground">{deleteTarget?.company}</strong>{" "}
            ใช่หรือไม่?
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" className="text-xs h-8"
              onClick={() => setDeleteTarget(null)} disabled={deleting}>ยกเลิก</Button>
            <Button size="sm" className="text-xs h-8 bg-rose-600 hover:bg-rose-700"
              onClick={handleDelete} disabled={deleting}>
              {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Trash2 className="h-3.5 w-3.5 mr-1.5" />}
              ลบ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
