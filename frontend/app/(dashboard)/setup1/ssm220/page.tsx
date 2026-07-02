"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight, Plus, Pencil, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// ── AS/400 BIKYM1 row (ap-outstanding) ──────────────────────────────────
interface ApOutstanding {
  company: string
  branch: string
  vend_no: string    // VNDOM1
  doc_no: string     // DOCOM1
  vend_name: string | null
  doc_date: string | null  // TRDT#
  due_date: string | null  // DDT#
  doc_type: string | null  // TYP# (1=Invoice, 2=Credit Note)
  orig_amt: number   // AMT#
  paid_amt: number
  balance: number    // BALOM1
  currency: string | null
  status: string     // STS# (A/I)
  year_as400?: number | null
  dep_code?: string | null
  vtp_code?: string | null
  po_no?: number | null
  chassis_no?: string | null
}

// SCRN02 form data
interface FormData {
  company: string
  branch: string
  vend_no: string
  doc_type: string        // "1"=Invoice, "2"=Credit Note
  doc_no: string          // INV# (Tax Invoice No.)
  doc_date: string        // TRDT# DDMMYY
  due_date: string        // DDT# DDMMYY
  vend_type: string       // VTYP#
  dep_code: string        // DEP#
  po_no: string           // PO#
  chassis_no: string      // SNO# Frame No.
  status: string          // STS# A/I
  orig_amt: string        // AMT#
  vat_flag: string        // VAT# Y/N
  vat_amt: string         // VATAT#
}

const fmtAmt = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDate = (d: string | null) => {
  if (!d) return "—"
  const dt = new Date(d)
  return `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
}

const parseDMY = (s: string): string | null => {
  if (!s || s.length !== 6) return null
  const dd = s.slice(0, 2), mm = s.slice(2, 4), yy = s.slice(4, 6)
  const fullYear = parseInt(yy) + 2000
  return `${fullYear}-${mm}-${dd}`
}

function emptyForm(company = "99", branch = "00"): FormData {
  return {
    company, branch,
    vend_no: "", doc_type: "1", doc_no: "",
    doc_date: "", due_date: "",
    vend_type: "", dep_code: "", po_no: "", chassis_no: "",
    status: "A", orig_amt: "", vat_flag: "N", vat_amt: "",
  }
}

type ScreenStep = "filter" | "list" | "form" | "confirm"
type FormField = "vend_no" | "doc_type" | "doc_no" | "doc_date" | "due_date" | "vend_type" | "dep_code" | "po_no" | "chassis_no" | "status" | "orig_amt" | "vat_flag" | "vat_amt"

const FORM_FIELDS: FormField[] = [
  "doc_type", "doc_no", "doc_date", "vend_no", "vend_type",
  "dep_code", "po_no", "chassis_no", "due_date", "orig_amt",
  "vat_flag", "vat_amt",
]

const PAGE_SIZE = 15

export default function SSM220Page() {
  const router = useRouter()

  // ─── Screen Steps ────────────────────────────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("filter")

  // ─── SCRN01: Filter ──────────────────────────────────────────
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch]   = useState("00")
  const companyRef = useRef<HTMLInputElement>(null)

  // ─── List ────────────────────────────────────────────────────
  const [items, setItems]         = useState<ApOutstanding[]>([])
  const [total, setTotal]         = useState(0)
  const [page, setPage]           = useState(1)
  const [loading, setLoading]     = useState(false)
  const [selected, setSelected]   = useState<ApOutstanding | null>(null)
  const [listError, setListError] = useState("")

  // ─── SCRN02: Form ────────────────────────────────────────────
  const [form, setForm]           = useState<FormData>(emptyForm())
  const [editTarget, setEditTarget] = useState<ApOutstanding | null>(null)
  const [fieldIdx, setFieldIdx]   = useState(0)   // sequential form field focus
  const [formError, setFormError] = useState("")
  const [saving, setSaving]       = useState(false)

  // ─── Delete confirm ──────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<ApOutstanding | null>(null)

  // Refs for form fields
  const vendRef   = useRef<HTMLInputElement>(null)
  const invRef    = useRef<HTMLInputElement>(null)
  const dtRef     = useRef<HTMLInputElement>(null)
  const ddtRef    = useRef<HTMLInputElement>(null)
  const amtRef    = useRef<HTMLInputElement>(null)
  const vatRef    = useRef<HTMLInputElement>(null)

  // ─── Fetch Data ───────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setLoading(true)
    setListError("")
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE),
        company: filterCompany,
        branch: filterBranch,
      })
      const res = await fetch(`${API}/api/v1/setup1/ap-outstanding?${params}`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      setItems(data.items || [])
      setTotal(data.total || 0)
    } catch {
      setListError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterCompany, filterBranch])

  // ─── fetch เฉพาะเมื่ออยู่ใน list step เท่านั้น ───────────────
  useEffect(() => {
    if (screenStep === "list") fetchData()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, page, filterCompany, filterBranch])

  // ─── Focus Management ─────────────────────────────────────────
  useEffect(() => {
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "form") setTimeout(() => vendRef.current?.focus(), 100)
  }, [screenStep])

  // ─── Keyboard ─────────────────────────────────────────────────
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (screenStep === "filter") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
      } else if (screenStep === "list") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("filter") }
        if (e.key === "F1") { e.preventDefault(); openAdd() }
        if (e.key === "F5") { e.preventDefault(); if (selected) openEdit(selected) }
      } else if (screenStep === "form") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("list") }
      } else if (screenStep === "confirm") {
        if (e.key === "F12") { e.preventDefault(); setScreenStep("form") }
        if (e.key === "Enter") { e.preventDefault(); handleSave() }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, selected, form])

  // ─── Open Add ─────────────────────────────────────────────────
  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm(filterCompany, filterBranch))
    setFieldIdx(0)
    setFormError("")
    setScreenStep("form")
  }

  // ─── Open Edit ────────────────────────────────────────────────
  const openEdit = (t: ApOutstanding) => {
    setEditTarget(t)
    const docDate = t.doc_date ? new Date(t.doc_date) : null
    const dueDate = t.due_date ? new Date(t.due_date) : null
    const toDMY = (d: Date | null) => d
      ? `${String(d.getDate()).padStart(2,"0")}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getFullYear()).slice(-2)}`
      : ""
    setForm({
      company: t.company, branch: t.branch,
      vend_no: t.vend_no?.trim() || "",
      doc_type: t.doc_type === "602" || t.doc_type === "1" ? "1" : "2",
      doc_no: t.doc_no?.trim() || "",
      doc_date: toDMY(docDate),
      due_date: toDMY(dueDate),
      vend_type: t.vtp_code || "",
      dep_code: t.dep_code || "",
      po_no: t.po_no ? String(t.po_no) : "",
      chassis_no: t.chassis_no || "",
      status: t.status || "A",
      orig_amt: String(t.orig_amt),
      vat_flag: "N", vat_amt: "",
    })
    setFieldIdx(0)
    setFormError("")
    setScreenStep("form")
  }

  // ─── Save ─────────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true); setFormError("")
    try {
      const isoDocDate = parseDMY(form.doc_date)
      const isoDueDate = parseDMY(form.due_date)
      const baseAmt = parseFloat(form.orig_amt.replace(/,/g, "")) || 0
      const vatAmt  = form.vat_flag === "Y" ? (parseFloat(form.vat_amt.replace(/,/g, "")) || 0) : 0
      const totalAmt = baseAmt + vatAmt
      const docTypeCode = form.doc_type === "1" ? "602" : "251"

      const payload: Record<string, unknown> = {
        company: form.company,
        branch: form.branch,
        vend_no: form.vend_no.trim(),
        doc_no: form.doc_no.trim(),
        doc_type: docTypeCode,
        doc_date: isoDocDate,
        due_date: isoDueDate,
        orig_amt: totalAmt,
        balance: editTarget ? undefined : totalAmt,
        paid_amt: editTarget ? undefined : 0,
        status: form.status,
        dep_code: form.dep_code || null,
        vtp_code: form.vend_type || null,
        po_no: form.po_no ? parseInt(form.po_no) : null,
        chassis_no: form.chassis_no || null,
        currency: "THB",
      }
      // Remove undefined
      Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k])

      const url = editTarget
        ? `${API}/api/v1/setup1/ap-outstanding/${editTarget.company}/${editTarget.branch}/${encodeURIComponent(editTarget.vend_no.trim())}/${encodeURIComponent(editTarget.doc_no.trim())}`
        : `${API}/api/v1/setup1/ap-outstanding`

      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const e = await res.json()
        const msg = typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail)
        throw new Error(msg)
      }
      setScreenStep("list")
      fetchData()
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "บันทึกล้มเหลว")
      setScreenStep("form")
    } finally {
      setSaving(false)
    }
  }

  // ─── Delete ───────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await fetch(
        `${API}/api/v1/setup1/ap-outstanding/${deleteTarget.company}/${deleteTarget.branch}/${encodeURIComponent(deleteTarget.vend_no.trim())}/${encodeURIComponent(deleteTarget.doc_no.trim())}`,
        { method: "DELETE" }
      )
      setDeleteTarget(null); setSelected(null); fetchData()
    } catch {
      setListError("ลบข้อมูลล้มเหลว")
    }
  }

  const setF = (k: keyof FormData, v: string) => setForm(f => ({ ...f, [k]: v }))

  const totalPages = Math.ceil(total / PAGE_SIZE)

  // ════════════════════════════════════════════════════════════
  // SCRN01 — Filter (Company / Branch)
  // ════════════════════════════════════════════════════════════
  if (screenStep === "filter") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[600px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold">Post A/P Header Record To Master File</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้ยกมา</div>
            </div>
            <span className="text-xs font-bold text-primary">SSM220</span>
          </div>

          <div className="p-8 space-y-4">
            {[
              { label: "Enter  Company Code", value: filterCompany, ref: companyRef, onChange: setFilterCompany, maxLen: 2 },
              { label: "Branch Code",         value: filterBranch,  ref: undefined,   onChange: setFilterBranch,  maxLen: 2 },
            ].map(({ label, value, ref, onChange, maxLen }) => (
              <div key={label} className="flex items-center gap-4">
                <span className="text-sm w-44 text-right shrink-0">{label}</span>
                <Input
                  ref={ref as React.RefObject<HTMLInputElement> | undefined}
                  className="w-36 h-8 text-sm font-mono"
                  maxLength={maxLen}
                  value={value}
                  onChange={e => onChange(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      e.stopPropagation()
                      setPage(1)
                      setItems([])
                      setSelected(null)
                      setScreenStep("list")
                    }
                  }}
                />
              </div>
            ))}

            <div className="flex gap-3 pt-2">
              <Button className="flex-1 h-8 text-xs" onClick={() => { 
              setPage(1)
              setItems([])
              setSelected(null)
              setScreenStep("list") 
            }}>
                Enter — Accept And Continue To Process
              </Button>
            </div>

            <div className="border-t pt-3 text-[11px] text-muted-foreground grid grid-cols-2 gap-1">
              <div><span className="text-rose-500 font-bold mr-2">F3</span>: End Of Job</div>
              <div><span className="text-amber-500 font-bold mr-2">F2</span>: Search Company Code</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // SCRN02 — Form (Add / Edit)
  // ════════════════════════════════════════════════════════════
  if (screenStep === "form" || screenStep === "confirm") {
    const baseAmt = parseFloat(form.orig_amt.replace(/,/g, "")) || 0
    const vatAmt  = form.vat_flag === "Y" ? (parseFloat(form.vat_amt.replace(/,/g, "")) || 0) : 0
    const totalAmt = baseAmt + vatAmt
    const isConfirm = screenStep === "confirm"

    return (
      <div className="flex flex-col h-full bg-background overflow-hidden">
        {/* Header */}
        <div className="border-b bg-card px-4 py-1.5 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold">SSM220</span>
              <div className="h-3 w-px bg-border" />
              <span className="text-xs font-semibold">
                {editTarget ? "แก้ไข" : "เพิ่ม"}ยอดค้างชำระเจ้าหนี้
              </span>
              {isConfirm && (
                <Badge variant="outline" className="text-[9px] h-4 border-amber-500/40 text-amber-600">
                  ยืนยัน — Accept And Continue To Process
                </Badge>
              )}
            </div>
            <span className="text-[10px] font-mono text-muted-foreground">
              Co: <strong className="text-foreground">{form.company}</strong>
              &nbsp;Br: <strong className="text-foreground">{form.branch}</strong>
            </span>
          </div>
        </div>

        {/* Form Fields — ตาม SCRN02 layout */}
        <div className="flex-1 overflow-auto p-6">
          {formError && (
            <p className="text-[10px] text-rose-500 mb-4 bg-rose-50 border border-rose-200 rounded px-3 py-2">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-[200px_260px_1fr] gap-x-6 gap-y-3 items-center text-[11px]">

            {/* Transaction Date */}
            <span className="text-right font-semibold font-mono">Transaction Date</span>
            <Input
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5")}
              value={form.doc_date}
              onChange={e => setF("doc_date", e.target.value)}
              onKeyDown={e => e.key === "Enter" && dtRef.current?.focus()}
              disabled={isConfirm}
              placeholder="DDMMYY"
              maxLength={6}
            />
            <span className="text-[10px] text-muted-foreground font-mono">
              {form.doc_date.length === 6 ? parseDMY(form.doc_date) || "" : "(DD/MM/YY)"}
            </span>

            {/* Status */}
            <span className="text-right font-semibold font-mono">Status</span>
            <div className="flex gap-2 h-7 items-center">
              {["A", "I"].map(v => (
                <Button
                  key={v}
                  type="button"
                  size="sm"
                  variant={form.status === v ? "default" : "outline"}
                  className="h-6 text-[10px] px-3"
                  onClick={() => !isConfirm && setF("status", v)}
                  disabled={isConfirm}
                >
                  {v}
                </Button>
              ))}
              <span className="text-[10px] text-muted-foreground">(A/I)</span>
            </div>
            <span className="text-[10px] text-muted-foreground">{form.status === "A" ? "Active — รอชำระ" : "Inactive — ระงับ"}</span>

            {/* Doc Code */}
            <span className="text-right font-semibold font-mono">Doc.Code</span>
            <div className="flex gap-2 h-7 items-center">
              {[{v:"1",l:"1-Invoice"},{v:"2",l:"2-Credit Note"}].map(({v,l}) => (
                <Button
                  key={v}
                  type="button"
                  size="sm"
                  variant={form.doc_type === v ? "default" : "outline"}
                  className="h-6 text-[10px] px-3"
                  onClick={() => !isConfirm && setF("doc_type", v)}
                  disabled={isConfirm || !!editTarget}
                >
                  {l}
                </Button>
              ))}
            </div>
            <span className="text-[10px] text-muted-foreground">(1-Invoice 2-Credit Note)</span>

            {/* Tax Invoice No. */}
            <span className="text-right font-semibold font-mono">Tax Invoice No.</span>
            <Input
              ref={invRef}
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5")}
              value={form.doc_no}
              onChange={e => setF("doc_no", e.target.value)}
              disabled={isConfirm || !!editTarget}
              placeholder="เลขที่ใบกำกับภาษี"
              maxLength={15}
            />
            <div />

            {/* Date (DMY) */}
            <span className="text-right font-semibold font-mono">Date (DMY)</span>
            <Input
              ref={dtRef}
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "")}
              value={form.doc_date}
              onChange={e => setF("doc_date", e.target.value)}
              disabled={isConfirm}
              placeholder="DDMMYY"
              maxLength={6}
            />
            <span className="text-[10px] text-muted-foreground font-mono">
              {form.doc_date.length === 6 ? parseDMY(form.doc_date) || "" : ""}
            </span>

            {/* Vendor Code */}
            <span className="text-right font-semibold font-mono">Vendor Code</span>
            <Input
              ref={vendRef}
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "")}
              value={form.vend_no}
              onChange={e => setF("vend_no", e.target.value)}
              disabled={isConfirm || !!editTarget}
              placeholder="รหัสเจ้าหนี้"
              maxLength={5}
            />
            <div />

            {/* Vendor Type */}
            <span className="text-right font-semibold font-mono text-muted-foreground">Vendor Type</span>
            <Input
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-muted/20")}
              value={form.vend_type}
              onChange={e => setF("vend_type", e.target.value)}
              disabled={isConfirm}
              placeholder="ประเภทผู้ขาย"
              maxLength={2}
            />
            <div />

            {/* Department Code */}
            <span className="text-right font-semibold font-mono text-muted-foreground">Department Code</span>
            <Input
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-muted/20")}
              value={form.dep_code}
              onChange={e => setF("dep_code", e.target.value)}
              disabled={isConfirm}
              placeholder="รหัสแผนก"
              maxLength={2}
            />
            <div />

            {/* P.O. No. */}
            <span className="text-right font-semibold font-mono text-muted-foreground">P.O. No.</span>
            <Input
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-muted/20")}
              value={form.po_no}
              onChange={e => setF("po_no", e.target.value)}
              disabled={isConfirm}
              placeholder="เลขที่ใบสั่งซื้อ"
            />
            <div />

            {/* Frame No. */}
            <span className="text-right font-semibold font-mono text-muted-foreground">Frame No.</span>
            <Input
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-muted/20")}
              value={form.chassis_no}
              onChange={e => setF("chassis_no", e.target.value)}
              disabled={isConfirm}
              placeholder="เลขตัวถัง/คัสซี"
              maxLength={20}
            />
            <div />

            {/* Due Date */}
            <span className="text-right font-semibold font-mono">Due Date</span>
            <Input
              ref={ddtRef}
              className={cn("h-7 text-xs font-mono", isConfirm ? "bg-muted/30" : "")}
              value={form.due_date}
              onChange={e => setF("due_date", e.target.value)}
              disabled={isConfirm}
              placeholder="DDMMYY"
              maxLength={6}
            />
            <span className="text-[10px] text-muted-foreground font-mono">
              {form.due_date.length === 6 ? parseDMY(form.due_date) || "" : ""}
            </span>

            {/* Amount */}
            <span className="text-right font-semibold font-mono">Amount</span>
            <Input
              ref={amtRef}
              className={cn("h-7 text-xs font-mono text-right", isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5")}
              value={form.orig_amt}
              onChange={e => setF("orig_amt", e.target.value)}
              disabled={isConfirm}
              placeholder="0.00"
            />
            <div />

            {/* V.A.T. */}
            <span className="text-right font-semibold font-mono">V.A.T.</span>
            <div className="flex gap-2 h-7 items-center">
              {["Y","N"].map(v => (
                <Button
                  key={v}
                  type="button"
                  size="sm"
                  variant={form.vat_flag === v ? "default" : "outline"}
                  className="h-6 text-[10px] px-3"
                  onClick={() => !isConfirm && setF("vat_flag", v)}
                  disabled={isConfirm}
                >
                  {v}
                </Button>
              ))}
              <span className="text-[10px] text-muted-foreground">(Y/N)</span>
            </div>
            <div />

            {/* V.A.T. Amount */}
            {form.vat_flag === "Y" && (
              <>
                <span className="text-right font-semibold font-mono">V.A.T. Amount</span>
                <Input
                  ref={vatRef}
                  className={cn("h-7 text-xs font-mono text-right", isConfirm ? "bg-muted/30" : "")}
                  value={form.vat_amt}
                  onChange={e => setF("vat_amt", e.target.value)}
                  disabled={isConfirm}
                  placeholder="0.00"
                />
                <div />
              </>
            )}

            {/* Summary */}
            {(baseAmt !== 0 || vatAmt !== 0) && (
              <>
                <span className="text-right font-semibold font-mono text-muted-foreground">ยอดรวมสุทธิ</span>
                <div className="h-7 flex items-center">
                  <span className="font-mono font-bold text-emerald-600 text-sm">
                    {fmtAmt(totalAmt)}
                  </span>
                </div>
                <div />
              </>
            )}

          </div>
        </div>

        {/* Footer */}
        <div className="border-t bg-muted/5 px-3 py-2 shrink-0">
          <div className="flex items-center gap-2 text-[10px]">
            {isConfirm ? (
              <Button
                size="sm"
                className="h-6 text-[10px] px-3"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? <><Loader2 className="h-3 w-3 animate-spin mr-1" />กำลังบันทึก...</> : "Enter — Accept And Continue To Process"}
              </Button>
            ) : (
              <Button
                size="sm"
                className="h-6 text-[10px] px-3"
                onClick={() => { setFormError(""); setScreenStep("confirm") }}
              >
                Enter — Edit Input Data
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-6 text-[10px] px-3"
              onClick={() => isConfirm ? setScreenStep("form") : setScreenStep("list")}
            >
              F12 — {isConfirm ? "Return To Edit Input Data" : "Return To Select New Option"}
            </Button>

            <div className="flex-1" />

            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-[10px] px-3 text-muted-foreground"
              onClick={() => router.push("/setup1")}
            >
              F3 — End Of Job
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // List Screen (Subfile) — guard: only render when step === "list"
  // ════════════════════════════════════════════════════════════
  if (screenStep !== "list") return null

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* Header */}
      <div className="border-b bg-card px-4 py-1.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold">SSM220</span>
            <div className="h-3 w-px bg-border" />
            <span className="text-xs font-semibold">บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden lg:inline">
              (Post A/P Header Record To Master File)
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>Company: <strong className="text-foreground">{filterCompany}</strong></span>
            <span>Branch: <strong className="text-foreground">{filterBranch}</strong></span>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchData}>
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* Delete Confirm Banner */}
      {deleteTarget && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 shrink-0 flex items-center justify-between">
          <span className="text-xs text-rose-700">
            ยืนยันการลบ: เจ้าหนี้ <strong>{deleteTarget.vend_no?.trim()}</strong> เลขที่ <strong>{deleteTarget.doc_no?.trim()}</strong> ?
          </span>
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" className="h-6 text-[10px] px-3" onClick={handleDelete}>ยืนยันลบ</Button>
            <Button variant="outline" size="sm" className="h-6 text-[10px] px-3" onClick={() => setDeleteTarget(null)}>ยกเลิก (F12)</Button>
          </div>
        </div>
      )}

      {/* Error */}
      {listError && (
        <div className="px-4 py-1 shrink-0">
          <p className="text-[10px] text-rose-500 bg-rose-50 border border-rose-200 rounded px-2 py-1">{listError}</p>
        </div>
      )}

      {/* Table */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[10px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted/95 backdrop-blur-sm border-b h-7">
              <th className="font-semibold px-2 text-left w-10">ลำดับ</th>
              <th className="font-semibold px-1 text-left w-16">Vendor</th>
              <th className="font-semibold px-1 text-center w-16">ประเภท</th>
              <th className="font-semibold px-2 text-left w-44">Tax Invoice No.</th>
              <th className="font-semibold px-1 text-center w-20">วันที่วางบิล</th>
              <th className="font-semibold px-1 text-center w-20">Due Date</th>
              <th className="font-semibold px-1 text-center w-10">Dept</th>
              <th className="font-semibold px-2 text-right w-28">ยอดเงิน</th>
              <th className="font-semibold px-2 text-right w-28">ชำระแล้ว</th>
              <th className="font-semibold px-2 text-right w-28">คงค้าง</th>
              <th className="font-semibold px-1 text-center w-12">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11} className="h-32 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={11} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลยอดค้างชำระเจ้าหนี้
                </td>
              </tr>
            ) : (
              items.map((t, idx) => {
                const isSel = selected?.doc_no === t.doc_no && selected?.vend_no === t.vend_no
                const docTypeLabel = t.doc_type === "602" || t.doc_type === "1" ? "Invoice" : "Credit Note"
                return (
                  <tr
                    key={`${t.company}-${t.branch}-${t.vend_no}-${t.doc_no}-${idx}`}
                    onClick={() => setSelected(t)}
                    onDoubleClick={() => { setSelected(t); openEdit(t) }}
                    className={cn(
                      "cursor-pointer border-b h-7 transition-colors",
                      isSel ? "bg-primary text-primary-foreground" : "hover:bg-muted/40"
                    )}
                  >
                    <td className={cn("px-2 font-mono", isSel ? "text-primary-foreground/70" : "text-muted-foreground")}>
                      {String((page - 1) * PAGE_SIZE + idx + 1).padStart(3, "0")}
                    </td>
                    <td className={cn("px-1 font-mono", isSel ? "text-primary-foreground" : "text-primary font-medium")}>
                      {t.vend_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">
                      <Badge variant="outline" className={cn(
                        "text-[9px] border-none px-1",
                        isSel ? "bg-primary-foreground/10 text-primary-foreground" :
                        (t.doc_type === "602" || t.doc_type === "1") ? "bg-blue-500/10 text-blue-600" : "bg-violet-500/10 text-violet-600"
                      )}>
                        {docTypeLabel}
                      </Badge>
                    </td>
                    <td className={cn("px-2 font-mono font-medium", isSel ? "text-primary-foreground" : "text-primary")}>
                      {t.doc_no?.trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDate(t.doc_date)}</td>
                    <td className="px-1 text-center font-mono">{fmtDate(t.due_date)}</td>
                    <td className="px-1 text-center font-mono">{t.dep_code?.trim() || "—"}</td>
                    <td className={cn("px-2 text-right font-mono font-bold", isSel ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.orig_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono", isSel ? "text-primary-foreground" : "text-indigo-600")}>
                      {fmtAmt(t.paid_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono", isSel ? "text-primary-foreground" : t.balance > 0 ? "text-rose-600 font-bold" : "text-muted-foreground")}>
                      {fmtAmt(t.balance)}
                    </td>
                    <td className="px-1 text-center">
                      <Badge variant="outline" className={cn(
                        "text-[9px] border-none",
                        isSel ? "bg-primary-foreground/10 text-primary-foreground" :
                        t.status === "A" ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-500/10 text-slate-600"
                      )}>
                        {t.status}
                      </Badge>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination bar */}
      <div className="border-t-2 border-border/70 bg-muted/20 shrink-0 px-3 py-0.5 flex items-center justify-between">
        <span className="text-[9px] text-muted-foreground font-mono">
          แสดง {items.length} จาก {total.toLocaleString()} รายการ
          {items.some(i => i.balance > 0) && (
            <span className="ml-2 text-rose-600 font-bold">
              · คงค้างรวม: {fmtAmt(items.reduce((s, i) => s + i.balance, 0))}
            </span>
          )}
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
            <Button variant="ghost" size="icon" className="h-4 w-4" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-2.5 w-2.5" />
            </Button>
            <span className="font-mono px-1">{page} / {totalPages}</span>
            <Button variant="ghost" size="icon" className="h-4 w-4" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="h-2.5 w-2.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Footer buttons */}
      <div className="border-t bg-muted/5 px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 text-[10px]">
          <Button size="sm" className="h-6 text-[10px] px-3" onClick={openAdd}>
            <Plus className="h-3 w-3 mr-1" />F1 — เพิ่มข้อมูล
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => selected && openEdit(selected)}
            disabled={!selected}
          >
            <Pencil className="h-3 w-3 mr-1" />F5 — แก้ไข
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3 text-destructive border-destructive/30"
            onClick={() => selected && setDeleteTarget(selected)}
            disabled={!selected}
          >
            <Trash2 className="h-3 w-3 mr-1" />ลบ
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => setScreenStep("filter")}
          >
            F12 — Return To Company Code
          </Button>

          <div className="flex-1" />

          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-[10px] px-3 text-muted-foreground"
            onClick={() => router.push("/setup1")}
          >
            F3 — End Of Job
          </Button>
        </div>
      </div>

    </div>
  )
}
