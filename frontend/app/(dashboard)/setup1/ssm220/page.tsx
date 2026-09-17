"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw, Loader2, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, Calendar } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AS400DatePicker, parseAS400Date, formatAS400Date2Digit } from "@/components/ui/as400-date-picker"
import { cn } from "@/lib/utils"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

// ── AS/400 BIKYM1 row (ap-outstanding) ──────────────────────────────────
interface ApOutstanding {
  company: string
  branch: string
  vend_no: string
  doc_no: string
  doc_date: string | null
  due_date: string | null
  doc_type: string | null
  orig_amt: number
  balance: number
  status: string
  year_as400?: number | null
  dep_code?: string | null
  vtp_code?: string | null
  po_no?: number | null
  chassis_no?: string | null
  paid_amt?: number
}

// SCRN02 form data — โครงสร้างตาม AS/400 DSPF SSM220S
interface FormData {
  company: string
  branch: string
  trans_date: string      // TRDT# (วันที่ทำรายการ)
  status: string          // STS# (A/I)
  doc_type: string        // TYP# (1=Invoice, 2=Credit Note)
  doc_no: string          // INV# (เลขที่ใบกำกับภาษี)
  doc_date: string        // IDT# (วันที่ใบกำกับภาษี — ฟิลด์ตาม AS/400)
  vend_no: string         // VNO# (รหัสเจ้าหนี้)
  vend_type: string       // VTYP# (ประเภทเจ้าหนี้)
  dep_code: string        // DEP# (รหัสแผนก)
  po_no: string           // PO# (เลขที่ใบสั่งซื้อ P.O.)
  chassis_no: string      // SNO# (เลขตัวถัง/คัสซี)
  due_date: string        // DDT# (วันครบกำหนดชำระ)
  orig_amt: string        // AMT# (จำนวนเงิน)
  vat_flag: string        // VAT# (ภาษีมูลค่าเพิ่ม Y/N)
  vat_amt: string         // VATAT# (จำนวนเงินภาษีมูลค่าเพิ่ม)
}

const fmtAmt = (n: number | undefined | null) =>
  (n ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtDate = (d: string | null | undefined) => {
  if (!d) return "—"
  try {
    const dt = new Date(d)
    return `${String(dt.getDate()).padStart(2, "0")}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getFullYear()).slice(-2)}`
  } catch {
    return "—"
  }
}

const parseDMY = (s: string): string | null => {
  const parsed = parseAS400Date(s)
  if (!parsed) return null
  const dd = String(parsed.day).padStart(2, "0")
  const mm = String(parsed.month).padStart(2, "0")
  return `${parsed.year}-${mm}-${dd}`
}

const toDMY = (d: string | null | undefined): string => {
  if (!d) return ""
  const parsed = parseAS400Date(d)
  if (!parsed) return ""
  return formatAS400Date2Digit(parsed.day, parsed.month, parsed.year)
}

const getTodayAS400 = () => {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function emptyForm(company = "99", branch = "00"): FormData {
  const today = getTodayAS400()
  return {
    company,
    branch,
    trans_date: today,
    status: "A",
    doc_type: "1",
    doc_no: "",
    doc_date: today,
    vend_no: "",
    vend_type: "",
    dep_code: "",
    po_no: "",
    chassis_no: "",
    due_date: "",
    orig_amt: "",
    vat_flag: "N",
    vat_amt: "",
  }
}

type ScreenStep = "filter" | "list" | "form" | "confirm"

const PAGE_SIZE = 15

export default function SSM220Page() {
  const router = useRouter()

  // ─── Screen Step ────────────────────────────────────────────
  const [screenStep, setScreenStep] = useState<ScreenStep>("filter")

  // ─── SCRN01: Filter ─────────────────────────────────────────
  const [filterCompany, setFilterCompany] = useState("99")
  const [filterBranch, setFilterBranch] = useState("00")
  const companyRef = useRef<HTMLInputElement>(null)
  const branchRef = useRef<HTMLInputElement>(null)

  // ─── List ───────────────────────────────────────────────────
  const [items, setItems] = useState<ApOutstanding[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<ApOutstanding | null>(null)
  const [listError, setListError] = useState("")

  // ─── SCRN02: Form ───────────────────────────────────────────
  const [form, setForm] = useState<FormData>(emptyForm())
  const [editTarget, setEditTarget] = useState<ApOutstanding | null>(null)
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const [vendorName, setVendorName] = useState("")

  // ─── Delete confirm ─────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<ApOutstanding | null>(null)

  // Refs for form fields (ตามลำดับ AS/400)
  const docNoRef = useRef<HTMLInputElement>(null)
  const docDateRef = useRef<HTMLInputElement>(null)
  const vendRef = useRef<HTMLInputElement>(null)
  const amtRef = useRef<HTMLInputElement>(null)
  const vatAmtRef = useRef<HTMLInputElement>(null)

  // ─── Vendor Lookup ──────────────────────────────────────────
  const fetchVendorName = useCallback(async (code: string) => {
    if (!code.trim()) {
      setVendorName("")
      return
    }
    try {
      const res = await fetch(`${API}/api/v1/setup1/lookup/vendors?search=${encodeURIComponent(code.trim())}&limit=5`)
      if (res.ok) {
        const data = await res.json()
        const found = data.items?.find((v: { code: string; name: string }) => v.code.toUpperCase() === code.trim().toUpperCase())
        setVendorName(found ? found.name : "")
      }
    } catch {
      setVendorName("")
    }
  }, [])

  // ─── Fetch Data ─────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    if (screenStep !== "list") return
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
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setItems(Array.isArray(data.items) ? data.items : [])
      setTotal(typeof data.total === "number" ? data.total : 0)
    } catch (err) {
      console.error("SSM220 fetch error:", err)
      setListError("โหลดข้อมูลล้มเหลว")
    } finally {
      setLoading(false)
    }
  }, [screenStep, page, filterCompany, filterBranch])

  useEffect(() => { fetchData() }, [fetchData])

  // ─── Focus Management ───────────────────────────────────────
  useEffect(() => {
    if (screenStep === "filter") setTimeout(() => companyRef.current?.focus(), 100)
    if (screenStep === "form") setTimeout(() => docNoRef.current?.focus(), 100)
  }, [screenStep])

  // ─── Keyboard Handler ───────────────────────────────────────
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"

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
        if (!inInput && e.key === "Enter") { e.preventDefault(); setScreenStep("confirm") }
      } else if (screenStep === "confirm") {
        if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
        if (e.key === "F12") { e.preventDefault(); setScreenStep("form") }
        if (e.key === "Enter") { e.preventDefault(); handleSave() }
      }
    }
    window.addEventListener("keydown", handle)
    return () => window.removeEventListener("keydown", handle)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenStep, selected, form])

  // ─── Open Add ──────────────────────────────────────────────
  const openAdd = () => {
    setEditTarget(null)
    setForm(emptyForm(filterCompany, filterBranch))
    setVendorName("")
    setFormError("")
    setScreenStep("form")
  }

  // ─── Open Edit ─────────────────────────────────────────────
  const openEdit = (t: ApOutstanding) => {
    setEditTarget(t)
    const formDocDate = toDMY(t.doc_date) || getTodayAS400()
    const formDueDate = toDMY(t.due_date)
    const baseAmt = fmtAmt(t.orig_amt ?? 0)
    setForm({
      company: t.company,
      branch: t.branch,
      trans_date: getTodayAS400(),
      status: t.status || "A",
      doc_type: t.doc_type === "602" || t.doc_type === "1" ? "1" : "2",
      doc_no: (t.doc_no ?? "").trim(),
      doc_date: formDocDate,
      vend_no: (t.vend_no ?? "").trim(),
      vend_type: (t.vtp_code ?? "").trim(),
      dep_code: (t.dep_code ?? "").trim(),
      po_no: t.po_no ? String(t.po_no) : "",
      chassis_no: (t.chassis_no ?? "").trim(),
      due_date: formDueDate,
      orig_amt: baseAmt,
      vat_flag: "N",
      vat_amt: "",
    })
    fetchVendorName(t.vend_no ?? "")
    setFormError("")
    setScreenStep("form")
  }

  // ─── Save ──────────────────────────────────────────────────
  const handleSave = async () => {
    setSaving(true)
    setFormError("")
    try {
      if (!form.doc_no.trim()) {
        throw new Error("กรุณาระบุเลขที่ใบกำกับภาษี (Tax Invoice No.)")
      }
      if (!form.doc_date.trim()) {
        throw new Error("กรุณาระบุวันที่ใบกำกับภาษี (Date DMY)")
      }
      const isoDocDate = parseDMY(form.doc_date)
      if (!isoDocDate) {
        throw new Error("รูปแบบวันที่ใบกำกับภาษีไม่ถูกต้อง (วัน/เดือน/ปี)")
      }
      if (!form.vend_no.trim()) {
        throw new Error("กรุณาระบุรหัสเจ้าหนี้ (Vendor Code)")
      }
      const isoDueDate = form.due_date ? parseDMY(form.due_date) : null
      const baseAmt = parseFloat(form.orig_amt.replace(/,/g, "")) || 0
      if (baseAmt <= 0) {
        throw new Error("จำนวนเงินต้องเป็นตัวเลขมากกว่า 0")
      }
      const vatAmt = form.vat_flag === "Y" ? (parseFloat(form.vat_amt.replace(/,/g, "")) || 0) : 0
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
        dep_code: form.dep_code ? form.dep_code.trim() : null,
        vtp_code: form.vend_type ? form.vend_type.trim() : null,
        po_no: form.po_no ? parseInt(form.po_no) : null,
        chassis_no: form.chassis_no ? form.chassis_no.trim() : null,
        currency: "THB",
      }
      Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k])

      const url = editTarget
        ? `${API}/api/v1/setup1/ap-outstanding/${editTarget.company}/${editTarget.branch}/${encodeURIComponent((editTarget.vend_no ?? "").trim())}/${encodeURIComponent((editTarget.doc_no ?? "").trim())}`
        : `${API}/api/v1/setup1/ap-outstanding`

      const res = await fetch(url, {
        method: editTarget ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        let errText = "บันทึกล้มเหลว"
        try {
          const e = await res.json()
          errText = typeof e.detail === "string" ? e.detail : JSON.stringify(e.detail)
        } catch {
          errText = await res.text().catch(() => "บันทึกล้มเหลว")
        }
        throw new Error(errText)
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

  // ─── Delete ────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await fetch(
        `${API}/api/v1/setup1/ap-outstanding/${deleteTarget.company}/${deleteTarget.branch}/${encodeURIComponent((deleteTarget.vend_no ?? "").trim())}/${encodeURIComponent((deleteTarget.doc_no ?? "").trim())}`,
        { method: "DELETE" }
      )
      setDeleteTarget(null)
      setSelected(null)
      fetchData()
    } catch {
      setListError("ลบข้อมูลล้มเหลว")
    }
  }

  const setF = (k: keyof FormData, v: string) => setForm(f => ({ ...f, [k]: v }))
  const totalPages = Math.ceil(total / PAGE_SIZE)

  // ════════════════════════════════════════════════════════════
  // SCRN01 — Filter (บันทึกข้อมูลหัวเอกสารเจ้าหนี้เข้าแฟ้มหลัก)
  // ════════════════════════════════════════════════════════════
  if (screenStep === "filter") {
    return (
      <div className="flex flex-col h-full bg-background items-center justify-center">
        <div className="w-[600px] border border-border rounded-lg bg-card shadow-lg overflow-hidden">
          <div className="bg-primary/10 border-b px-6 py-3 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold">บันทึกข้อมูลหัวเอกสารเจ้าหนี้เข้าแฟ้มหลัก</div>
              <div className="text-[11px] text-muted-foreground mt-0.5">บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้ยกมา</div>
            </div>
            <span className="text-xs font-bold text-primary font-mono">SSM220</span>
          </div>

          <div className="p-8 space-y-4">
            <div className="flex items-center gap-4">
              <span className="text-sm w-44 text-right shrink-0">รหัสบริษัท</span>
              <Input
                ref={companyRef}
                className="w-36 h-8 text-sm font-mono"
                maxLength={2}
                value={filterCompany}
                onChange={e => setFilterCompany(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    branchRef.current?.focus()
                  }
                  if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
                }}
              />
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm w-44 text-right shrink-0">รหัสสาขา</span>
              <Input
                ref={branchRef}
                className="w-36 h-8 text-sm font-mono"
                maxLength={2}
                value={filterBranch}
                onChange={e => setFilterBranch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    setPage(1)
                    setItems([])
                    setSelected(null)
                    setListError("")
                    setScreenStep("list")
                  }
                  if (e.key === "F3") { e.preventDefault(); router.push("/setup1") }
                }}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                className="flex-1 h-8 text-xs"
                onClick={() => {
                  setPage(1)
                  setItems([])
                  setSelected(null)
                  setListError("")
                  setScreenStep("list")
                }}
              >
                ตกลงและดำเนินการต่อ (Enter)
              </Button>
            </div>

            <div className="border-t pt-3 flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/setup1")}>
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // SCRN02 — Form (Add / Edit / Confirm) — โครงสร้าง AS/400 แท้ 100%
  // ════════════════════════════════════════════════════════════
  if (screenStep === "form" || screenStep === "confirm") {
    const baseAmt = parseFloat(form.orig_amt.replace(/,/g, "")) || 0
    const vatAmt = form.vat_flag === "Y" ? (parseFloat(form.vat_amt.replace(/,/g, "")) || 0) : 0
    const totalAmt = baseAmt + vatAmt
    const isConfirm = screenStep === "confirm"

    const handleVatToggle = (flag: string) => {
      if (isConfirm) return
      setF("vat_flag", flag)
      if (flag === "Y") {
        if (!form.vat_amt || parseFloat(form.vat_amt) === 0) {
          const calc = Math.round(baseAmt * 0.07 * 100) / 100
          setF("vat_amt", fmtAmt(calc))
        }
      } else {
        setF("vat_amt", "0.00")
      }
    }

    return (
      <div className="flex flex-col h-full bg-background overflow-hidden">
        {/* Header แถบบน: ข้อมูลระบบและสถานะตาม AS/400 DSPHDR + SCRN02 */}
        <div className="border-b bg-card px-4 py-2 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold font-mono">SSM220</span>
              <div className="h-3 w-px bg-border" />
              <span className="text-xs font-semibold">
                {editTarget ? "แก้ไข" : "เพิ่ม"}ยอดค้างชำระเจ้าหนี้ (บันทึกข้อมูลหัวเอกสารเจ้าหนี้เข้าแฟ้มหลัก)
              </span>
              {isConfirm && (
                <Badge variant="outline" className="text-[9px] h-4 border-amber-500/40 text-amber-600">
                  ยืนยัน — ตรวจสอบและบันทึกข้อมูล
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-4 text-[11px]">
              <span>
                บริษัท: <strong className="font-mono text-foreground">{form.company}</strong>
                &nbsp;สาขา: <strong className="font-mono text-foreground">{form.branch}</strong>
              </span>
            </div>
          </div>

          {/* แถบ Header ย่อย: วันที่ทำรายการ, สถานะ, รหัสเอกสาร (ตามหน้าจอ AS/400 บนขวา) */}
          <div className="mt-2 pt-2 border-t flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-muted-foreground">วันที่ทำรายการ:</span>
              <span className="font-mono font-bold text-foreground bg-muted/30 px-2 py-0.5 rounded border">
                {form.trans_date}
              </span>
            </div>

            <div className="flex items-center gap-6">
              {/* Status Toggle (A / I) */}
              <div className="flex items-center gap-2">
                <span className="font-semibold text-muted-foreground">สถานะ:</span>
                <div className="flex gap-1">
                  {["A", "I"].map(v => (
                    <Button
                      key={v}
                      type="button"
                      size="sm"
                      variant={form.status === v ? "default" : "outline"}
                      className="h-6 text-[10px] px-2.5 font-mono"
                      onClick={() => !isConfirm && setF("status", v)}
                      disabled={isConfirm}
                    >
                      {v} = {v === "A" ? "ใช้งาน (Active)" : "ไม่ใช้งาน (Inactive)"}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Document Type (1 = Invoice, 2 = Credit Note) */}
              <div className="flex items-center gap-2">
                <span className="font-semibold text-muted-foreground">ประเภทเอกสาร:</span>
                <div className="flex gap-1">
                  {[
                    { v: "1", l: "ใบกำกับภาษี (Invoice)" },
                    { v: "2", l: "ใบลดหนี้ (Credit Note)" }
                  ].map(({ v, l }) => (
                    <Button
                      key={v}
                      type="button"
                      size="sm"
                      variant={form.doc_type === v ? "default" : "outline"}
                      className="h-6 text-[10px] px-2.5"
                      onClick={() => !isConfirm && setF("doc_type", v)}
                      disabled={isConfirm || !!editTarget}
                    >
                      {v} — {l}
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ฟอร์มกรอกข้อมูลตามลำดับ AS/400 SCRN02 เป๊ะ 100% */}
        <div className="flex-1 overflow-auto p-6 max-w-4xl">
          {formError && (
            <div className="text-[11px] text-rose-700 dark:text-rose-300 mb-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded px-3 py-2 font-medium">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-[220px_280px_1fr] gap-x-6 gap-y-3.5 items-center text-[11px]">

            {/* 1. Tax Invoice No. (เลขที่ใบกำกับภาษี) */}
            <span className="text-right font-semibold">เลขที่ใบกำกับภาษี</span>
            <Input
              ref={docNoRef}
              className={cn(
                "h-8 text-xs font-mono",
                editTarget ? "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" :
                isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
              )}
              value={form.doc_no}
              onChange={e => !isConfirm && setF("doc_no", e.target.value)}
              disabled={isConfirm || !!editTarget}
              maxLength={15}
            />
            <span className="text-[10px] text-muted-foreground" />

            {/* 2. Date (DMY) (วันที่ใบกำกับภาษี) — ฟิลด์ตาม AS/400 ที่หายไป */}
            <span className="text-right font-semibold">วันที่ใบกำกับภาษี (วัน/เดือน/ปี)</span>
            <AS400DatePicker
              ref={docDateRef}
              inputClassName={cn(
                "h-8 text-xs font-mono",
                isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
              )}
              value={form.doc_date}
              onChange={val => !isConfirm && setF("doc_date", val)}
              disabled={isConfirm}
              maxLength={8}
            />
            <span className="text-[10px] text-muted-foreground font-mono">
              (DD/MM/YY เช่น 17/09/26)
            </span>

            {/* 3. Vendor Code (รหัสเจ้าหนี้) */}
            <span className="text-right font-semibold">รหัสเจ้าหนี้</span>
            <Input
              ref={vendRef}
              className={cn(
                "h-8 text-xs font-mono",
                editTarget ? "bg-muted/40 font-bold text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" :
                isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
              )}
              value={form.vend_no}
              onChange={e => {
                if (!isConfirm) {
                  const val = e.target.value
                  setF("vend_no", val)
                  fetchVendorName(val)
                }
              }}
              onBlur={() => fetchVendorName(form.vend_no)}
              disabled={isConfirm || !!editTarget}
              maxLength={5}
            />
            <span className="text-xs font-medium text-foreground truncate">
              {vendorName && <span className="text-primary font-semibold">{vendorName}</span>}
            </span>

            {/* 4. Vendor Type (ประเภทเจ้าหนี้) */}
            <span className="text-right font-semibold">ประเภทเจ้าหนี้</span>
            <Input
              className={cn("h-8 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-background")}
              value={form.vend_type}
              onChange={e => !isConfirm && setF("vend_type", e.target.value)}
              disabled={isConfirm}
              maxLength={2}
            />
            <span className="text-[10px] text-muted-foreground" />

            {/* 5. Department Code (รหัสแผนก) */}
            <span className="text-right font-semibold">รหัสแผนก</span>
            <Input
              className={cn("h-8 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-background")}
              value={form.dep_code}
              onChange={e => !isConfirm && setF("dep_code", e.target.value)}
              disabled={isConfirm}
              maxLength={2}
            />
            <span className="text-[10px] text-muted-foreground" />

            {/* 6. P.O. No. (เลขที่ใบสั่งซื้อ P.O.) */}
            <span className="text-right font-semibold">เลขที่ใบสั่งซื้อ (P.O.)</span>
            <Input
              className={cn("h-8 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-background")}
              value={form.po_no}
              onChange={e => !isConfirm && setF("po_no", e.target.value.replace(/\D/g, ""))}
              disabled={isConfirm}
              maxLength={5}
            />
            <span className="text-[10px] text-muted-foreground" />

            {/* 7. Frame No. (เลขตัวถัง / คัสซีรถ) */}
            <span className="text-right font-semibold">เลขตัวถัง (เลขคัสซี)</span>
            <Input
              className={cn("h-8 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-background")}
              value={form.chassis_no}
              onChange={e => !isConfirm && setF("chassis_no", e.target.value)}
              disabled={isConfirm}
              maxLength={20}
            />
            <span className="text-[10px] text-muted-foreground" />

            {/* 8. Due Date (วันครบกำหนดชำระ) */}
            <span className="text-right font-semibold">วันครบกำหนดชำระ (วัน/เดือน/ปี)</span>
            <AS400DatePicker
              inputClassName={cn("h-8 text-xs font-mono", isConfirm ? "bg-muted/30" : "bg-background")}
              value={form.due_date}
              onChange={val => !isConfirm && setF("due_date", val)}
              disabled={isConfirm}
              maxLength={8}
            />
            <span className="text-[10px] text-muted-foreground font-mono">
              (DD/MM/YY เช่น 31/01/26)
            </span>

            {/* 9. Amount (จำนวนเงิน) */}
            <span className="text-right font-semibold">จำนวนเงิน</span>
            <Input
              ref={amtRef}
              className={cn(
                "h-8 text-xs font-mono text-right",
                isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
              )}
              value={form.orig_amt}
              onChange={e => {
                if (!isConfirm) {
                  setF("orig_amt", e.target.value)
                  if (form.vat_flag === "Y") {
                    const b = parseFloat(e.target.value.replace(/,/g, "")) || 0
                    setF("vat_amt", fmtAmt(Math.round(b * 0.07 * 100) / 100))
                  }
                }
              }}
              onFocus={(e) => e.target.select()}
              onBlur={() => {
                if (form.orig_amt.trim()) {
                  const val = parseFloat(form.orig_amt.replace(/,/g, ""))
                  if (!isNaN(val)) {
                    setF("orig_amt", fmtAmt(val))
                    if (form.vat_flag === "Y") {
                      setF("vat_amt", fmtAmt(Math.round(val * 0.07 * 100) / 100))
                    }
                  }
                }
              }}
              disabled={isConfirm}
            />
            <span className="text-[11px] font-mono text-muted-foreground">
              {baseAmt > 0 ? fmtAmt(baseAmt) : ""}
            </span>

            {/* 10. V.A.T. (ภาษีมูลค่าเพิ่ม Y/N) */}
            <span className="text-right font-semibold">ภาษีมูลค่าเพิ่ม</span>
            <div className="flex gap-2 h-8 items-center">
              {[
                { v: "Y", l: "Y = มีภาษีมูลค่าเพิ่ม" },
                { v: "N", l: "N = ไม่มีภาษีมูลค่าเพิ่ม" }
              ].map(({ v, l }) => (
                <Button
                  key={v}
                  type="button"
                  size="sm"
                  variant={form.vat_flag === v ? "default" : "outline"}
                  className="h-7 text-xs px-3"
                  onClick={() => handleVatToggle(v)}
                  disabled={isConfirm}
                >
                  {l}
                </Button>
              ))}
            </div>
            <span className="text-[10px] text-muted-foreground">คำนวณอัตรา 7%</span>

            {/* 11. V.A.T. Amount (จำนวนเงินภาษีมูลค่าเพิ่ม) */}
            {form.vat_flag === "Y" && (
              <>
                <span className="text-right font-semibold">จำนวนเงินภาษีมูลค่าเพิ่ม (7%)</span>
                <Input
                  ref={vatAmtRef}
                  className={cn(
                    "h-8 text-xs font-mono text-right",
                    isConfirm ? "bg-muted/30" : "border-primary ring-1 ring-primary bg-primary/5 focus:bg-background"
                  )}
                  value={form.vat_amt}
                  onChange={e => !isConfirm && setF("vat_amt", e.target.value)}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => {
                    if (form.vat_amt.trim()) {
                      const val = parseFloat(form.vat_amt.replace(/,/g, ""))
                      if (!isNaN(val)) setF("vat_amt", fmtAmt(val))
                    }
                  }}
                  disabled={isConfirm}
                />
                <span className="text-[11px] font-mono text-muted-foreground">
                  {vatAmt > 0 ? fmtAmt(vatAmt) : ""}
                </span>
              </>
            )}

            {/* 12. Total Amount (จำนวนเงินรวมสุทธิ) */}
            <span className="text-right font-bold text-emerald-700 dark:text-emerald-400 text-xs">
              จำนวนเงินรวมสุทธิ
            </span>
            <div className="h-8 flex items-center">
              <span className="font-mono font-bold text-base text-emerald-700 dark:text-emerald-400">
                {fmtAmt(totalAmt)}
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground">
              (จำนวนเงิน + ภาษีมูลค่าเพิ่ม)
            </span>

          </div>
        </div>

        {/* Footer Function Keys */}
        <div className="border-t bg-muted/5 px-4 py-2.5 shrink-0">
          <div className="flex items-center gap-2">
            {isConfirm ? (
              <Button
                size="sm"
                className="h-7 text-xs px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                ยืนยันบันทึกข้อมูล (Enter)
              </Button>
            ) : (
              <Button
                size="sm"
                className="h-7 text-xs px-4"
                onClick={() => setScreenStep("confirm")}
              >
                ตรวจสอบข้อมูลนำเข้า (Enter)
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-4"
              onClick={() => isConfirm ? setScreenStep("form") : setScreenStep("list")}
            >
              {isConfirm ? "กลับไปแก้ไข (F12)" : "เลือกใหม่ (F12)"}
            </Button>

            <div className="flex-1" />

            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-4"
              onClick={() => router.push("/setup1")}
            >
              ออกจากโปรแกรม (F3)
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════
  // List Screen (Subfile Table)
  // ════════════════════════════════════════════════════════════
  if (screenStep !== "list") return null

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* Header */}
      <div className="border-b bg-card px-4 py-1.5 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold font-mono">SSM220</span>
            <div className="h-3 w-px bg-border" />
            <span className="text-xs font-semibold">บันทึก/แก้ไข ยอดค้างชำระเจ้าหนี้</span>
            <span className="text-[10px] text-muted-foreground hidden lg:inline">
              (บันทึกข้อมูลหัวเอกสารเจ้าหนี้เข้าแฟ้มหลัก BIKYM1)
            </span>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-mono text-muted-foreground">
            <span>บริษัท: <strong className="text-foreground">{filterCompany}</strong></span>
            <span>สาขา: <strong className="text-foreground">{filterBranch}</strong></span>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={fetchData}>
              <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* Delete Confirm Banner */}
      {deleteTarget && (
        <div className="bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 px-4 py-2 shrink-0 flex items-center justify-between">
          <span className="text-xs text-rose-700 dark:text-rose-300 font-medium">
            ยืนยันการลบ: รหัสเจ้าหนี้ <strong>{(deleteTarget.vend_no ?? "").trim()}</strong> เลขที่ใบกำกับ <strong>{(deleteTarget.doc_no ?? "").trim()}</strong> ?
          </span>
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" className="h-6 text-[10px] px-3" onClick={handleDelete}>ยืนยันลบ</Button>
            <Button variant="outline" size="sm" className="h-6 text-[10px] px-3" onClick={() => setDeleteTarget(null)}>ยกเลิก (F12)</Button>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {listError && (
        <div className="px-4 py-1 shrink-0">
          <p className="text-[10px] text-rose-500 bg-rose-50 border border-rose-200 rounded px-2 py-1">{listError}</p>
        </div>
      )}

      {/* Table (Subfile) — หัวคอลัมน์ภาษาไทยทั้งหมด */}
      <div className="flex-1 overflow-auto min-h-0">
        <table className="w-full text-[10px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-muted/95 backdrop-blur-sm border-b h-7">
              <th className="font-semibold px-2 text-left w-10">ลำดับ</th>
              <th className="font-semibold px-1 text-left w-20">รหัสเจ้าหนี้</th>
              <th className="font-semibold px-1 text-center w-16">ประเภท</th>
              <th className="font-semibold px-2 text-left w-44">เลขที่ใบกำกับภาษี</th>
              <th className="font-semibold px-1 text-center w-20">วันที่ใบกำกับภาษี</th>
              <th className="font-semibold px-1 text-center w-20">วันครบกำหนด</th>
              <th className="font-semibold px-1 text-center w-12">รหัสแผนก</th>
              <th className="font-semibold px-2 text-right w-28">จำนวนเงิน</th>
              <th className="font-semibold px-2 text-right w-28">ยอดคงค้าง</th>
              <th className="font-semibold px-1 text-center w-14">สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10} className="h-32 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลด...</span>
                  </div>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={10} className="h-32 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูลยอดค้างชำระเจ้าหนี้
                </td>
              </tr>
            ) : (
              items.map((t, idx) => {
                const isSel = selected?.doc_no === t.doc_no && selected?.vend_no === t.vend_no
                const docTypeLabel = (t.doc_type === "602" || t.doc_type === "1") ? "ใบกำกับ" : "ใบลดหนี้"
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
                      {(t.vend_no ?? "").trim() || "—"}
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
                      {(t.doc_no ?? "").trim() || "—"}
                    </td>
                    <td className="px-1 text-center font-mono">{fmtDate(t.doc_date)}</td>
                    <td className="px-1 text-center font-mono">{fmtDate(t.due_date)}</td>
                    <td className="px-1 text-center font-mono">{(t.dep_code ?? "").trim() || "—"}</td>
                    <td className={cn("px-2 text-right font-mono font-bold", isSel ? "text-primary-foreground" : "text-emerald-600")}>
                      {fmtAmt(t.orig_amt)}
                    </td>
                    <td className={cn("px-2 text-right font-mono", isSel ? "text-primary-foreground" : (t.balance ?? 0) > 0 ? "text-rose-600 font-bold" : "text-muted-foreground")}>
                      {fmtAmt(t.balance)}
                    </td>
                    <td className="px-1 text-center">
                      <Badge variant="outline" className={cn(
                        "text-[9px] border-none",
                        isSel ? "bg-primary-foreground/10 text-primary-foreground" :
                        t.status === "A" ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-500/10 text-slate-600"
                      )}>
                        {t.status === "A" ? "ใช้งาน" : "ไม่ใช้งาน"}
                      </Badge>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="border-t-2 border-border/70 bg-muted/20 shrink-0 px-3 py-0.5 flex items-center justify-between">
        <span className="text-[9px] text-muted-foreground font-mono">
          แสดง {items.length} จาก {total.toLocaleString()} รายการ
          {items.some(i => (i.balance ?? 0) > 0) && (
            <span className="ml-2 text-rose-600 font-bold">
              · คงค้างรวม: {fmtAmt(items.reduce((s, i) => s + (i.balance ?? 0), 0))}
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
            <Plus className="h-3 w-3 mr-1" />เพิ่ม (F1)
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => selected && openEdit(selected)}
            disabled={!selected}
          >
            <Pencil className="h-3 w-3 mr-1" />แก้ไข (F5)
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
            กลับตั้งค่า (F12)
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-6 text-[10px] px-3"
            onClick={() => router.push("/setup1")}
          >
            ออกจากโปรแกรม (F3)
          </Button>
        </div>
      </div>

    </div>
  )
}
