"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Car, Plus, Search, ChevronLeft, ChevronRight, X, Save, Loader2 } from "lucide-react"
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
  company?: string
  branch?: string
  frame_no: string
  engine_no?: string | null
  cust_no?: string | null
  cust_name?: string | null
  cust_name_th?: string | null
  acc_code?: string | null
  model_name?: string | null
  model_name_th?: string | null
  status?: string
}

const emptyForm = (): Partial<FrameNumber> => ({
  company: "01",
  branch: "01",
  frame_no: "",
  engine_no: "",
  cust_no: "",
  cust_name: "",
  cust_name_th: "",
  acc_code: "",
  model_name: "",
  model_name_th: "",
  status: "A",
})

export default function SSM180Page() {
  const router = useRouter()
  const [items, setItems] = useState<FrameNumber[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<FrameNumber | null>(null)

  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false)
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
      const res = await fetch(`${API}/api/v1/setup1/frame-numbers?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items)
      setTotal(data.total)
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

  const openEdit = (t: FrameNumber) => {
    setEditTarget(t)
    setForm({ ...t })
    setError("")
    setDialogOpen(true)
  }

  // Keyboard Shortcuts Listener (F1, F3, F12)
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
      } else if (e.key === "F12") {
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

  const setF = (k: keyof FrameNumber, v: string) => setForm(f => ({ ...f, [k]: v }))

  const handleSave = async () => {
    setSaving(true)
    setError("")
    try {
      const company = form.company || "01"
      const branch = form.branch || "01"
      const url = editTarget
        ? `${API}/api/v1/setup1/frame-numbers/${company}/${branch}/${encodeURIComponent(editTarget.frame_no)}`
        : `${API}/api/v1/setup1/frame-numbers`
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

  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="flex flex-col h-[calc(100vh-theme(spacing.16))] bg-background overflow-hidden space-y-2 pb-1">
      {/* Header Panel */}
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/20 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-foreground tracking-wide">SSM180</span>
          <div className="h-4 w-px bg-border" />
          <span className="text-xs font-semibold text-foreground">
            ปรับปรุงรหัสและรายละเอียด Frame No. (BIKSTY)
          </span>
          <span className="text-[10px] text-muted-foreground hidden sm:inline">
            (Maintain Frame No. & Fixed Master)
          </span>
        </div>
      </div>

      <Card className="border shadow-sm bg-white flex-1 flex flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3 border-b p-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
              <Car className="h-4 w-4 text-cyan-600" />
            </div>
            <div>
              <CardTitle className="text-sm font-bold tracking-tight">
                ปรับปรุงรหัสและรายละเอียด Frame No. (BIKSTY)
              </CardTitle>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                โปรแกรม SSM180 · หมายเลขตัวถัง/เครื่องยนต์ และลูกค้ารายคัน · {total} รายการ
                <span className="text-amber-600 dark:text-amber-400 font-medium ml-1.5">(ดับเบิลคลิกที่แถวเพื่อแก้ไขข้อมูล)</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-72">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="ค้นหาหมายเลขตัวถัง, เครื่องยนต์, ลูกค้า..."
                className="pl-8 h-7 text-xs bg-slate-50/50"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white"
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
                  <TableHead className="font-semibold text-foreground w-40">หมายเลขตัวถัง (Frame No.)</TableHead>
                  <TableHead className="font-semibold text-foreground w-36">หมายเลขเครื่องยนต์</TableHead>
                  <TableHead className="font-semibold text-foreground w-28">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold text-foreground">ชื่อลูกค้า</TableHead>
                  <TableHead className="font-semibold text-foreground w-28">ประเภทบัญชี</TableHead>
                  <TableHead className="font-semibold text-foreground">คำอธิบายรุ่น</TableHead>
                  <TableHead className="font-semibold text-foreground text-center w-20">สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลด...
                  </TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">ไม่พบข้อมูล</TableCell></TableRow>
                ) : items.map((t, idx) => {
                  const isSelected = selected?.frame_no === t.frame_no
                  return (
                    <TableRow
                      key={`${t.frame_no}-${idx}`}
                      onClick={() => setSelected(t)}
                      onDoubleClick={() => openEdit(t)}
                      className={cn(
                        "cursor-pointer border-b transition-colors text-xs",
                        isSelected
                          ? "bg-cyan-500/5 hover:bg-cyan-500/10 border-l-2 border-l-cyan-600"
                          : "hover:bg-muted/20"
                      )}
                    >
                      <TableCell className="font-mono font-bold text-slate-800">{t.frame_no}</TableCell>
                      <TableCell className="font-mono">{t.engine_no || "—"}</TableCell>
                      <TableCell className="font-mono font-medium">{t.cust_no || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{t.cust_name_th || t.cust_name || "—"}</TableCell>
                      <TableCell className="font-mono">{t.acc_code || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{t.model_name_th || t.model_name || "—"}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={cn("text-[9px] px-1.5 py-0.5 font-bold border-none",
                          t.status === "A" ? "bg-emerald-500/10 text-emerald-700" : "bg-rose-500/10 text-rose-700")}>
                          {t.status === "A" ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {/* Bottom Action Footer & Pagination */}
          <div className="flex items-center justify-between p-2.5 border-t shrink-0 bg-muted/5">
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                className="h-7 text-[11px] font-semibold bg-cyan-600 hover:bg-cyan-700 text-white"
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
        <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 pb-2 border-b shrink-0">
            <DialogTitle className="text-sm font-bold flex items-center gap-2">
              <span className="p-1 rounded-md bg-cyan-600 text-white">
                <Car className="h-3.5 w-3.5" />
              </span>
              {editTarget ? "แก้ไขข้อมูล Frame No. (SSM180 - BIKSTY)" : "เพิ่มข้อมูล Frame No. ใหม่ (SSM180 - BIKSTY)"}
            </DialogTitle>
            <DialogDescription className="text-[10px]">
              บันทึกและปรับปรุงข้อมูลหมายเลขตัวถัง หมายเลขเครื่องยนต์ และข้อมูลลูกค้า
            </DialogDescription>
          </DialogHeader>

          {/* Scrollable Form Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {error && (
              <div className="p-2 text-xs bg-red-50 text-red-600 border border-red-200 rounded">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">หมายเลขตัวถัง</Label>
                <Input
                  className={cn("h-7 text-xs font-mono", editTarget && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                  value={form.frame_no || ""}
                  onChange={e => setF("frame_no", e.target.value)}
                  disabled={!!editTarget}
                  maxLength={15}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">หมายเลขเครื่องยนต์</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.engine_no || ""}
                  onChange={e => setF("engine_no", e.target.value)}
                  maxLength={15}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">รหัสลูกค้า</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.cust_no || ""}
                  onChange={e => setF("cust_no", e.target.value)}
                  maxLength={7}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">ประเภทบัญชี</Label>
                <Input
                  className="h-7 text-xs font-mono"
                  value={form.acc_code || ""}
                  onChange={e => setF("acc_code", e.target.value)}
                  maxLength={4}
                />
              </div>

              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้า (ภาษาไทย)</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.cust_name_th || ""}
                  onChange={e => setF("cust_name_th", e.target.value)}
                  maxLength={40}
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">ชื่อลูกค้า (ภาษาอังกฤษ)</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.cust_name || ""}
                  onChange={e => setF("cust_name", e.target.value)}
                  maxLength={30}
                />
              </div>

              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">คำอธิบายรุ่น (ภาษาไทย)</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.model_name_th || ""}
                  onChange={e => setF("model_name_th", e.target.value)}
                  maxLength={40}
                />
              </div>
              <div className="space-y-1 col-span-2">
                <Label className="text-[10px] font-semibold text-muted-foreground">คำอธิบายรุ่น (ภาษาอังกฤษ)</Label>
                <Input
                  className="h-7 text-xs"
                  value={form.model_name || ""}
                  onChange={e => setF("model_name", e.target.value)}
                  maxLength={30}
                />
              </div>

              {/* Status Toggle */}
              <div className="space-y-1 col-span-2 pt-1">
                <Label className="text-[10px] font-semibold text-muted-foreground">สถานะ</Label>
                <div className="flex gap-2 w-72">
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
            <Button size="sm" className="h-7 text-xs font-semibold bg-cyan-600 hover:bg-cyan-700 text-white" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Save className="mr-1 h-3 w-3" />}
              บันทึกข้อมูล
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
