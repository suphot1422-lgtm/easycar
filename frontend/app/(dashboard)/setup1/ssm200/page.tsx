"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { CreditCard, Plus, Search, ChevronLeft, ChevronRight, X, Save, Loader2, RefreshCw } from "lucide-react"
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
  company: string
  branch: string
  cust_no: string
  doc_no: string
  cust_name?: string | null
  cust_type?: string | null
  period?: string | null
  dep_code?: string | null
  dep_name?: string | null
  ship_no?: string | null
  ship_name?: string | null
  sales_order?: number | null
  serial_no?: string | null
  doc_date?: string | null
  due_date?: string | null
  doc_type?: string | null
  orig_amt: number
  paid_amt: number
  balance: number
  currency?: string | null
  exchange_rate?: number | null
  amt_cy?: number | null
  status: string
}

const fmtAmt = (n?: number | null) => (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDateDMY = (d?: string | null) => {
  if (!d) return "—"
  try {
    const dt = new Date(d)
    if (isNaN(dt.getTime())) return d
    const day = String(dt.getDate()).padStart(2, "0")
    const month = String(dt.getMonth() + 1).padStart(2, "0")
    const year = dt.getFullYear()
    return `${day}/${month}/${year}`
  } catch {
    return d
  }
}

const custTypeBadge = (t?: string | null) => {
  if (t === "2") return <span className="text-[10px] px-1 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">นิติบุคคล</span>
  if (t === "3") return <span className="text-[10px] px-1 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">ต่างประเทศ</span>
  return <span className="text-[10px] px-1 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">บุคคลทั่วไป</span>
}

const emptyForm = (): Partial<ArOutstanding> => ({
  company: "01",
  branch: "01",
  cust_no: "",
  doc_no: "",
  cust_name: "",
  cust_type: "1",
  period: "",
  dep_code: "",
  ship_no: "",
  sales_order: 0,
  serial_no: "",
  doc_date: null,
  due_date: null,
  doc_type: "125",
  orig_amt: 0,
  paid_amt: 0,
  balance: 0,
  currency: "THB",
  exchange_rate: 1.0,
  amt_cy: 0,
  status: "A",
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
      setItems(data.items)
      setTotal(data.total)
      setSelected(prev => {
        if (!prev) return null
        return data.items.find((i: ArOutstanding) => rowKey(i) === rowKey(prev)) || null
      })
    } catch {
      setError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm())
    setError("")
    setDialogOpen(true)
  }

  const openEdit = (t: ArOutstanding) => {
    setEditTarget(t)
    setForm({ ...t })
    setError("")
    setDialogOpen(true)
  }

  const setF = (k: keyof ArOutstanding, v: any) => setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true)
    setError("")
    try {
      const url = editTarget
        ? `${API}/api/v1/setup1/ar-outstanding/${editTarget.company}/${editTarget.branch}/${editTarget.cust_no}/${editTarget.doc_no}`
        : `${API}/api/v1/setup1/ar-outstanding`
      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.detail || "บันทึกล้มเหลว")
      }
      setDialogOpen(false)
      fetchData()
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
    } finally {
      setSaving(false)
    }
  }

  // Keyboard Shortcuts (F1, F3, F12)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        openAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else {
          router.push("/setup1")
        }
      } else if (e.key === "F12" || e.key === "Escape") {
        e.preventDefault()
        if (dialogOpen) {
          setDialogOpen(false)
        } else {
          router.push("/setup1")
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [dialogOpen, router])

  const totalPages = Math.ceil(total / PAGE_SIZE)
  const grandBalance = items.reduce((s, i) => s + (i.balance || 0), 0)

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden space-y-2 pb-1">
      {/* Header — SSM200 (AS/400 BIKAM1) */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM200</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            บันทึก/แก้ไข ยอดค้างชำระลูกหนี้ (BIKAM1)
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Accounts Receivable Outstanding Balance)
          </span>
        </div>
      </div>

      <Card className="border shadow-sm bg-white flex-1 flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b p-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center">
              <CreditCard className="h-4 w-4 text-teal-600" />
            </div>
            <div>
              <CardTitle className="text-sm font-bold tracking-tight">
                บันทึก/แก้ไข ยอดค้างชำระลูกหนี้ (BIKAM1)
              </CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                โปรแกรม SSM200 · ยอดค้างชำระลูกหนี้ยกมา · {total} รายการ
                <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-72">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหารหัส/ชื่อลูกค้า, เลขที่เอกสาร, แผนก..."
                className="pl-8 h-7 text-xs bg-slate-50/50"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={fetchData}>
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white"
              onClick={openAdd}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              เพิ่มข้อมูล (F1)
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0 flex-1 flex flex-col overflow-hidden">
          {/* Main Table Area */}
          <div className="flex-1 overflow-auto">
            <Table className="text-xs">
              <TableHeader className="bg-muted/40 sticky top-0">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="font-semibold text-foreground w-24">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold text-foreground w-20 text-center">ประเภท</TableHead>
                  <TableHead className="font-semibold text-foreground">ชื่อลูกค้า</TableHead>
                  <TableHead className="font-semibold text-foreground w-32">เลขที่เอกสาร</TableHead>
                  <TableHead className="font-semibold text-foreground w-16 text-center">ประเภท</TableHead>
                  <TableHead className="font-semibold text-foreground w-24 text-center">วันที่ (D/M/Y)</TableHead>
                  <TableHead className="font-semibold text-foreground w-24 text-center">ครบกำหนด</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">ยอดเดิม</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">ชำระแล้ว</TableHead>
                  <TableHead className="font-semibold text-foreground text-right w-28">คงค้าง</TableHead>
                  <TableHead className="font-semibold text-foreground text-center w-20">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                  </TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={11} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, idx) => {
                  const isSelected = selected && rowKey(selected) === rowKey(t)
                  return (
                    <TableRow
                      key={`${t.company}-${t.branch}-${t.cust_no}-${t.doc_no}-${idx}`}
                      onClick={() => setSelected(t)}
                      onDoubleClick={() => openEdit(t)}
                      className={cn(
                        "cursor-pointer border-b transition-colors text-xs",
                        isSelected
                          ? "bg-teal-500/5 hover:bg-teal-500/10 border-l-2 border-l-teal-600"
                          : "hover:bg-muted/20"
                      )}
                    >
                      <TableCell className="font-mono font-bold text-slate-800">{t.cust_no}</TableCell>
                      <TableCell className="text-center">{custTypeBadge(t.cust_type)}</TableCell>
                      <TableCell className="text-muted-foreground max-w-[200px] truncate">{t.cust_name || "—"}</TableCell>
                      <TableCell className="font-mono font-medium">{t.doc_no}</TableCell>
                      <TableCell className="text-center font-mono text-[10px] text-muted-foreground">{t.doc_type || "—"}</TableCell>
                      <TableCell className="font-mono text-center text-xs">{fmtDateDMY(t.doc_date)}</TableCell>
                      <TableCell className="font-mono text-center text-xs">{fmtDateDMY(t.due_date)}</TableCell>
                      <TableCell className="text-right font-mono">{fmtAmt(t.orig_amt)}</TableCell>
                      <TableCell className="text-right font-mono text-emerald-700">{fmtAmt(t.paid_amt)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-rose-600">{fmtAmt(t.balance)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={cn("text-[9px] px-1.5 py-0.5 font-bold border-none",
                          t.status === "A" ? "bg-emerald-500/10 text-emerald-700" : "bg-rose-500/10 text-rose-700")}>
                          {t.status === "A" ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {items.length > 0 && (
                  <TableRow className="bg-muted/10 font-bold border-t-2">
                    <TableCell colSpan={9} className="text-right text-xs font-semibold">รวมยอดคงค้างทั้งหมด (ในหน้านี้)</TableCell>
                    <TableCell className="text-right font-mono text-rose-600 font-bold">{fmtAmt(grandBalance)}</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer Bar */}
          <div className="flex items-center justify-between p-2.5 border-t shrink-0 bg-muted/5">
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                className="h-7 text-[11px] font-semibold bg-teal-600 hover:bg-teal-700 text-white"
                onClick={openAdd}
              >
                <Plus className="mr-1 h-3 w-3" />เพิ่มข้อมูล (F1)
              </Button>
            </div>

            {/* Right: Pagination + ออก (F3) pinned to far right */}
            <div className="flex items-center gap-3">
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-muted-foreground mr-2">
                    แสดง {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} จาก {total}
                  </span>
                  <Button variant="outline" size="icon" className="h-7 w-7" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="text-xs px-2 font-medium">{page} / {totalPages}</span>
                  <Button variant="outline" size="icon" className="h-7 w-7" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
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

      {/* Add/Edit Dialog — Fixed Header & Footer, Scrollable Content */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1 rounded-md bg-teal-600 text-white">
                <CreditCard className="h-3.5 w-3.5" />
              </span>
              {editTarget ? "แก้ไขยอดค้างชำระลูกหนี้ (SSM200 - BIKAM1)" : "เพิ่มยอดค้างชำระลูกหนี้ใหม่ (SSM200 - BIKAM1)"}
            </DialogTitle>
            <DialogDescription className="text-[10px]">
              บันทึกและปรับปรุงยอดค้างชำระลูกหนี้ต้นงวด รายละเอียดเอกสาร และแผนก
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="p-2 text-xs bg-red-50 text-red-600 border border-red-200 rounded">
                {error}
              </div>
            )}

            <div className="grid grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">บริษัท</Label>
                <Input
                  className={cn("h-7 text-xs font-mono", editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                  value={form.company || ""}
                  onChange={e => setF("company", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={2}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">สาขา</Label>
                <Input
                  className={cn("h-7 text-xs font-mono", editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                  value={form.branch || ""}
                  onChange={e => setF("branch", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={2}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">ประเภทลูกค้า</Label>
                <select
                  className="h-7 text-xs rounded border border-input bg-transparent px-2 w-full font-medium"
                  value={form.cust_type || "1"}
                  onChange={e => setF("cust_type", e.target.value)}
                >
                  <option value="1">1 — บุคคลทั่วไป</option>
                  <option value="2">2 — นิติบุคคล</option>
                  <option value="3">3 — ต่างประเทศ</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสลูกค้า</Label>
                <Input
                  className={cn("h-7 text-xs font-mono", editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                  value={form.cust_no || ""}
                  onChange={e => setF("cust_no", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={7}
                />
              </div>

              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้า</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.cust_name || ""}
                  onChange={e => setF("cust_name", e.target.value)}
                  maxLength={50}
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">เลขที่เอกสาร</Label>
                <Input
                  className={cn("h-7 text-xs font-mono", editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                  value={form.doc_no || ""}
                  onChange={e => setF("doc_no", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={30}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">ประเภทเอกสาร</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.doc_type || ""}
                  onChange={e => setF("doc_type", e.target.value)}
                  maxLength={5}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสแผนก</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.dep_code || ""}
                  onChange={e => setF("dep_code", e.target.value)}
                  maxLength={4}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">วันที่เอกสาร (D/M/Y)</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  type="date"
                  value={form.doc_date ? form.doc_date.split("T")[0] : ""}
                  onChange={e => setF("doc_date", e.target.value || null)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">วันครบกำหนด (D/M/Y)</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  type="date"
                  value={form.due_date ? form.due_date.split("T")[0] : ""}
                  onChange={e => setF("due_date", e.target.value || null)}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">ส่งสินค้าให้ (Ship To)</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.ship_no || ""}
                  onChange={e => setF("ship_no", e.target.value)}
                  maxLength={7}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">เลขที่ใบสั่งขาย</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  type="number"
                  value={form.sales_order || 0}
                  onFocus={e => e.target.select()}
                  onChange={e => setF("sales_order", Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">หมายเลขเครื่อง/คัน</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.serial_no || ""}
                  onChange={e => setF("serial_no", e.target.value)}
                  maxLength={20}
                />
              </div>

              {/* Amounts Section */}
              <div className="col-span-4 grid grid-cols-3 gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border">
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ยอดเดิม (บาท)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono"
                    type="number"
                    step={0.01}
                    value={form.orig_amt || 0}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const v = Number(e.target.value) || 0
                      setForm(f => ({ ...f, orig_amt: v, balance: v - (f.paid_amt || 0) }))
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ชำระแล้ว (บาท)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono"
                    type="number"
                    step={0.01}
                    value={form.paid_amt || 0}
                    onFocus={e => e.target.select()}
                    onChange={e => {
                      const v = Number(e.target.value) || 0
                      setForm(f => ({ ...f, paid_amt: v, balance: (f.orig_amt || 0) - v }))
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-semibold text-muted-foreground">ยอดคงค้าง (คำนวณอัตโนมัติ)</Label>
                  <Input
                    className="h-7 text-xs text-right font-mono font-bold text-rose-600 bg-white"
                    type="number"
                    step={0.01}
                    value={form.balance || 0}
                    readOnly
                  />
                </div>
              </div>

              {/* Currency & Status */}
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">สกุลเงิน</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.currency || "THB"}
                  onChange={e => setF("currency", e.target.value)}
                  maxLength={3}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">อัตราแลกเปลี่ยน</Label>
                <Input
                  className="h-7 text-xs font-mono text-right"
                  type="number"
                  step={0.0001}
                  value={form.exchange_rate || 1.0}
                  onFocus={e => e.target.select()}
                  onChange={e => setF("exchange_rate", Number(e.target.value) || 1.0)}
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">สถานะ</Label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setF("status", "A")}
                    className={cn(
                      "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                      form.status === "A"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                    )}
                  >
                    Active (ใช้งาน)
                  </button>
                  <button
                    type="button"
                    onClick={() => setF("status", "I")}
                    className={cn(
                      "flex-1 h-7 text-xs font-medium rounded border transition-colors",
                      form.status === "I"
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-white text-muted-foreground hover:bg-slate-50 border-slate-200"
                    )}
                  >
                    Inactive (ปิดใช้งาน)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Fixed Modal Footer */}
          <DialogFooter className="p-3 border-t bg-muted/10 shrink-0 flex justify-between items-center sm:justify-between">
            <Button variant="outline" size="sm" className="h-7 text-xs font-semibold" onClick={() => setDialogOpen(false)} disabled={saving}>
              <X className="mr-1 h-3 w-3" />ยกเลิก (F12)
            </Button>
            <Button size="sm" className="h-7 text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
              บันทึกข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
