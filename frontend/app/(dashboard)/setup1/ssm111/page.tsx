"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Search, RefreshCw, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, ArrowLeft, Layers } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead,
  TableHeader, TableRow,
} from "@/components/ui/table"
import { cn } from "@/lib/utils"

// ─────────────────────────────────────────────────
// Types (ตรงตาม BIKNB1 AS/400)
// ─────────────────────────────────────────────────
interface DocNumberRow {
  status: string    // STSNB1
  company: string   // CMPNB1
  branch: string    // BRNNB1
  doc_code: string  // DCDNB1
  year: number      // YARNB1
  n01: number; n02: number; n03: number; n04: number
  n05: number; n06: number; n07: number; n08: number
  n09: number; n10: number; n11: number; n12: number
}

interface DocNumberListResponse {
  items: DocNumberRow[]
  total: number
  page: number
  page_size: number
}

interface CompanyItem {
  code: string
  name: string
}

interface BranchItem {
  full_code: string
  company_code: string
  branch_code: string
  name: string
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 18

// ชื่อเดือนภาษาไทย (ตาม AS/400 column header)
const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
const MONTH_KEYS = ["n01","n02","n03","n04","n05","n06","n07","n08","n09","n10","n11","n12"] as const

function rowKey(r: DocNumberRow) {
  return `${r.company}|${r.branch}|${r.doc_code}|${r.year}`
}

// ─────────────────────────────────────────────────
// SSM111 Form Dialog — เพิ่ม/แก้ไข รายการ
// ─────────────────────────────────────────────────
interface SSM111DialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  editTarget: DocNumberRow | null
  companies: CompanyItem[]
  branches: BranchItem[]
  defaultCompany: string
  defaultBranch: string
  defaultYear: number
  onSuccess: (savedKey: string) => void
}

interface FormData {
  status: string
  company: string
  branch: string
  doc_code: string
  year: number
  n01: string; n02: string; n03: string; n04: string
  n05: string; n06: string; n07: string; n08: string
  n09: string; n10: string; n11: string; n12: string
}

const EMPTY_FORM: FormData = {
  status: "A", company: "", branch: "", doc_code: "", year: 26,
  n01:"000000", n02:"000000", n03:"000000", n04:"000000", n05:"000000", n06:"000000",
  n07:"000000", n08:"000000", n09:"000000", n10:"000000", n11:"000000", n12:"000000",
}

function SSM111Dialog({
  open, onOpenChange, editTarget, companies, branches, defaultCompany, defaultBranch, defaultYear, onSuccess
}: SSM111DialogProps) {
  const [form, setForm] = useState<FormData>({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        const loadedForm = { ...editTarget } as any
        MONTH_KEYS.forEach(key => {
          const val = loadedForm[key] || 0
          loadedForm[key] = String(val).padStart(6, '0')
        })
        setForm(loadedForm as FormData)
      } else {
        setForm({
          ...EMPTY_FORM,
          company: defaultCompany || (companies[0]?.code || ""),
          branch: defaultBranch || "",
          year: defaultYear || 26
        })
      }
    }
  }, [open, editTarget, defaultCompany, defaultBranch, defaultYear, companies])

  const setMonthField = (field: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, "").slice(0, 6)
    setForm(f => ({ ...f, [field]: val }))
  }

  const handleBlurMonth = (field: keyof FormData) => () => {
    setForm(f => {
      const val = String(f[field] || "")
      const padded = val.padStart(6, '0')
      return { ...f, [field]: padded }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.company?.trim()) return setError("กรุณาระบุรหัสบริษัท")
    if (!form.doc_code?.trim()) return setError("กรุณาระบุรหัสเอกสาร")
    setSaving(true); setError(null)
    try {
      const payload = { ...form } as any
      MONTH_KEYS.forEach(key => {
        payload[key] = parseInt(payload[key] || "0", 10)
      })

      const url = isEdit
        ? `${API}/api/v1/ssm111/${encodeURIComponent(payload.company)}/${encodeURIComponent(payload.branch)}/${encodeURIComponent(payload.doc_code)}/${payload.year}`
        : `${API}/api/v1/ssm111`
      const resp = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}))
        throw new Error(d.detail || `Error ${resp.status}`)
      }
      onSuccess(`${payload.company}|${payload.branch}|${payload.doc_code}|${payload.year}`)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold">
            {isEdit ? "แก้ไข เลขที่เอกสาร (F5)" : "เพิ่ม เลขที่เอกสาร (F1)"}
          </DialogTitle>
          <p className="text-[10px] text-muted-foreground">
            SSM111 — Maintain Document Running Numbers (BIKNB1)
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          {/* Row 1: Key fields */}
          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">
                บริษัท
              </label>
              <Input
                id="ssm111-company"
                value={form.company}
                onChange={(e) => setForm(f => ({ ...f, company: e.target.value.slice(0, 2).toUpperCase() }))}
                disabled={isEdit}
                maxLength={2}
                autoFocus={!isEdit}
                className={cn(
                  "font-mono h-8 text-sm",
                  isEdit && "disabled:opacity-100 disabled:bg-muted/40 disabled:text-red-700 dark:disabled:text-red-400 disabled:font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">
                สาขา
              </label>
              <Input
                id="ssm111-branch"
                value={form.branch}
                onChange={(e) => setForm(f => ({ ...f, branch: e.target.value.slice(0, 2).toUpperCase() }))}
                disabled={isEdit}
                maxLength={2}
                className={cn(
                  "font-mono h-8 text-sm",
                  isEdit && "disabled:opacity-100 disabled:bg-muted/40 disabled:text-red-700 dark:disabled:text-red-400 disabled:font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">
                รหัสเอกสาร
              </label>
              <Input
                id="ssm111-doccode"
                value={form.doc_code}
                onChange={(e) => setForm(f => ({ ...f, doc_code: e.target.value.slice(0, 3).toUpperCase() }))}
                disabled={isEdit}
                maxLength={3}
                className={cn(
                  "font-mono h-8 text-sm tracking-widest",
                  isEdit && "disabled:opacity-100 disabled:bg-muted/40 disabled:text-red-700 dark:disabled:text-red-400 disabled:font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">
                ปี
              </label>
              <Input
                id="ssm111-year"
                type="number"
                value={form.year}
                onChange={(e) => setForm(f => ({ ...f, year: Math.min(99, Math.max(0, parseInt(e.target.value) || 0)) }))}
                onFocus={(e) => e.target.select()}
                disabled={isEdit}
                min={0}
                max={99}
                className={cn(
                  "font-mono h-8 text-sm",
                  isEdit && "disabled:opacity-100 disabled:bg-muted/40 disabled:text-red-700 dark:disabled:text-red-400 disabled:font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
          </div>

          {/* สถานะ */}
          <div className="flex items-center gap-3">
            <label className="text-[11px] font-semibold">สถานะ:</label>
            {(["A", "I"] as const).map(s => (
              <button
                type="button"
                key={s}
                onClick={() => setForm(f => ({ ...f, status: s }))}
                className={cn("px-3 py-1 rounded border text-[11px] font-medium transition-colors",
                  form.status === s
                    ? s === "A" ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                                : "bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-400"
                    : "bg-muted text-muted-foreground border-border hover:bg-accent"
                )}
              >
                {s === "A" ? "Active" : "Inactive"}
              </button>
            ))}
          </div>

          {/* Running Numbers per Month — เลขที่ปัจจุบัน 12 เดือน */}
          <div className="border rounded-lg p-3 space-y-2">
            <p className="text-[11px] font-semibold text-foreground">เลขที่เอกสารปัจจุบัน (01 - 12)</p>
            <div className="grid grid-cols-6 gap-2">
              {MONTH_KEYS.map((key, i) => (
                <div key={key} className="space-y-0.5">
                  <label className="text-[10px] text-muted-foreground font-medium">{MONTHS[i]}</label>
                  <Input
                    id={`ssm111-${key}`}
                    type="text"
                    value={(form as any)[key]}
                    onChange={setMonthField(key as keyof FormData)}
                    onBlur={handleBlurMonth(key as keyof FormData)}
                    onFocus={(e) => e.target.select()}
                    maxLength={6}
                    className="font-mono h-7 text-xs text-right px-1.5"
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 pt-1">
            <Button
              id="ssm111-cancel"
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              ยกเลิก (F12)
            </Button>
            <Button
              id="ssm111-confirm"
              type="submit"
              size="sm"
              className="h-7 text-xs"
              disabled={saving}
            >
              {saving && <RefreshCw className="h-3 w-3 animate-spin mr-1" />}บันทึก
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// SSM111 F10 Dialog — สร้างรหัสเอกสารทั้งหมด (All Document Code)
// ─────────────────────────────────────────────────
interface SSM111F10DialogProps {
  open: boolean
  onOpenChange: (v: boolean) => void
  companies: CompanyItem[]
  branches: BranchItem[]
  initialCompany: string
  initialBranch: string
  initialYear: number
  onSuccess: (target: { company: string; branch: string; year: number }) => void
}

function SSM111F10Dialog({
  open, onOpenChange, companies, branches, initialCompany, initialBranch, initialYear, onSuccess
}: SSM111F10DialogProps) {
  const [selectedCompany, setSelectedCompany] = useState(initialCompany || "11")
  const [selectedBranch, setSelectedBranch] = useState(initialBranch || "00")
  const [year, setYear] = useState(initialYear || 26)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setError(null)
      setSelectedCompany(initialCompany || (companies[0]?.code || "11"))
      setSelectedBranch(initialBranch || "00")
      setYear(initialYear || 26)
    }
  }, [open, initialCompany, initialBranch, initialYear, companies])

  const companyBranches = useMemo(() => {
    return branches.filter(b => b.company_code === selectedCompany)
  }, [branches, selectedCompany])

  // Update selectedBranch when company changes if branch is not in list
  useEffect(() => {
    if (companyBranches.length > 0 && !companyBranches.some(b => b.branch_code === selectedBranch)) {
      setSelectedBranch(companyBranches[0].branch_code)
    }
  }, [companyBranches, selectedBranch])

  const handleGenerate = async () => {
    if (!selectedCompany) return setError("กรุณาเลือกบริษัท")
    setProcessing(true)
    setError(null)
    try {
      const resp = await fetch(`${API}/api/v1/ssm111/generate-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company: selectedCompany,
          branch: selectedBranch,
          year: Number(year)
        }),
      })
      const data = await resp.json()
      if (!resp.ok) {
        throw new Error(data.detail || "เกิดข้อผิดพลาดในการประมวลผล")
      }
      alert(data.message)
      onSuccess({
        company: selectedCompany,
        branch: selectedBranch,
        year: Number(year)
      })
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการเชื่อมต่อ")
    } finally {
      setProcessing(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            สร้างรหัสเอกสารทั้งหมด (F10 - All Document Code)
          </DialogTitle>
          <p className="text-[11px] text-muted-foreground">
            อ้างอิง AS/400 Routine WRTNB1 & BATNB1 จาก Library ISZLIB (SETSRC)
          </p>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold">บริษัท (CMPNB1)</label>
            <select
              value={selectedCompany}
              onChange={(e) => setSelectedCompany(e.target.value)}
              className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs text-foreground font-medium shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {companies.map(c => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">สาขา (BRNNB1)</label>
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-xs text-foreground font-medium shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {companyBranches.map(b => (
                <option key={b.full_code} value={b.branch_code}>
                  {b.branch_code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">ปี (YARNB1)</label>
            <Input
              type="number"
              value={year}
              onChange={(e) => setYear(Math.min(99, Math.max(0, parseInt(e.target.value) || 0)))}
              onFocus={(e) => e.target.select()}
              min={0}
              max={99}
              className="font-mono h-8 text-xs"
            />
          </div>

          <div className="rounded-md bg-blue-500/10 border border-blue-500/20 p-2.5 text-xs text-blue-900 dark:text-blue-300 space-y-1">
            <p className="font-semibold">รายละเอียดการประมวลผล:</p>
            <ul className="list-disc list-inside space-y-0.5 text-[11px]">
              <li>สร้างเลขที่เริ่มต้นสำหรับรหัสเอกสารทั้งหมด (หมวด DC) ในตาราง BIKCDE</li>
              <li>กำหนดเลขที่เอกสารเดือน 01 - 12 เป็น 010000 - 120000</li>
              <li>สร้างรายการระบบ BAT (000000) อัตโนมัติ</li>
              <li>ข้ามรายการที่มีอยู่แล้วในระบบโดยไม่เขียนทับ</li>
            </ul>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 p-2 text-xs text-destructive">
              {error}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => onOpenChange(false)}
            disabled={processing}
          >
            ยกเลิก (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-7 text-xs font-semibold"
            onClick={handleGenerate}
            disabled={processing}
          >
            {processing && <RefreshCw className="h-3 w-3 animate-spin mr-1" />}
            ยืนยันสร้างข้อมูล (F10)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// SSM111 Main Page — Subfile (SCRDA01)
// ─────────────────────────────────────────────────
export default function SSM111Page() {
  const router = useRouter()
  const [items, setItems] = useState<DocNumberRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [companyFilter, setCompanyFilter] = useState("11")
  const [branchFilter, setBranchFilter] = useState("")
  const [yearFilter, setYearFilter] = useState("26")
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<DocNumberRow | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [f10Open, setF10Open] = useState(false)
  const [editTarget, setEditTarget] = useState<DocNumberRow | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [companies, setCompanies] = useState<CompanyItem[]>([])
  const [branches, setBranches] = useState<BranchItem[]>([])

  // โหลดรายชื่อบริษัทและสาขาเริ่มต้นจาก BIKCDE
  useEffect(() => {
    fetch(`${API}/api/v1/ssm111/meta/companies-branches`)
      .then(r => r.json())
      .then(d => {
        if (d.companies) setCompanies(d.companies)
        if (d.branches) setBranches(d.branches)
      })
      .catch(console.error)
  }, [])

  const availableBranches = useMemo(() => {
    if (!companyFilter) return branches
    return branches.filter(b => b.company_code === companyFilter)
  }, [branches, companyFilter])

  const load = useCallback(async (targetKey?: string) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search.trim()) params.set("search", search.trim())
      if (companyFilter) params.set("company", companyFilter)
      if (branchFilter) params.set("branch", branchFilter)
      if (yearFilter) params.set("year", yearFilter)
      const resp = await fetch(`${API}/api/v1/ssm111?${params}`)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const data: DocNumberListResponse = await resp.json()
      setItems(data.items)
      setTotal(data.total)
      setSelected(prev => {
        const keyToFind = targetKey || (prev ? rowKey(prev) : null)
        if (!keyToFind) return null
        return data.items.find(i => rowKey(i) === keyToFind) || null
      })
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [page, search, companyFilter, branchFilter, yearFilter])

  // รีเซ็ตหน้ากลับหน้า 1 เฉพาะเมื่อมีการค้นหาหรือเปลี่ยนตัวกรอง (Rule 7)
  useEffect(() => {
    setPage(1)
  }, [search, companyFilter, branchFilter, yearFilter])

  useEffect(() => {
    load()
  }, [load])

  // Keyboard Shortcuts Listener (F1, F3, F5, F10, F12)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        setEditTarget(null)
        setDialogOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/setup1")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selected) {
          setEditTarget(selected)
          setDialogOpen(true)
        } else {
          load()
        }
      } else if (e.key === "F10") {
        e.preventDefault()
        setF10Open(true)
      } else if (e.key === "F12") {
        e.preventDefault()
        setDialogOpen(false)
        setF10Open(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [selected, router, load])

  const handleDelete = async () => {
    if (!selected) return
    if (!confirm(`ยืนยันลบ ${selected.company}/${selected.branch}/${selected.doc_code}/${selected.year}?`)) return
    setDeleting(true)
    try {
      await fetch(`${API}/api/v1/ssm111/${encodeURIComponent(selected.company)}/${encodeURIComponent(selected.branch)}/${encodeURIComponent(selected.doc_code)}/${selected.year}`, { method: "DELETE" })
      setSelected(null)
      // ปรับหน้าอัตโนมัติหากลบรายการสุดท้ายในหน้า (Rule 7)
      if (page > 1 && items.length === 1) {
        setPage(p => p - 1)
      } else {
        await load()
      }
    } catch (e: any) {
      alert(e.message)
    } finally {
      setDeleting(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* Header — SSM111 (SCRN00/SCRN01 header) */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide">SSM111</span>
            <div className="h-4 w-px bg-border" />
            <span className="text-xs font-semibold text-foreground">ปรับปรุงเลขที่ระบบเลขเอกสาร</span>
            <span className="text-[10px] text-muted-foreground hidden sm:inline">(Maintain Document Running Numbers)</span>
          </div>

          {/* แถบตัวกรองการค้นหา: บริษัท, สาขา, ค้นหารหัสเอกสาร, ปี */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* ตัวกรองบริษัท (CMPNB1) */}
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-muted-foreground font-medium">บริษัท:</span>
              <select
                id="ssm111-company-filter"
                value={companyFilter}
                onChange={(e) => {
                  setCompanyFilter(e.target.value)
                  setBranchFilter("")
                }}
                className="h-7 text-xs rounded border border-input bg-background px-2 py-0 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">-- ทุกบริษัท --</option>
                {companies.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* ตัวกรองสาขา (BRNNB1) */}
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-muted-foreground font-medium">สาขา:</span>
              <select
                id="ssm111-branch-filter"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="h-7 text-xs rounded border border-input bg-background px-2 py-0 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">-- ทุกสาขา --</option>
                {availableBranches.map(b => (
                  <option key={b.full_code} value={b.branch_code}>
                    {b.branch_code} - {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* ค้นหา — รหัสเอกสาร, Prefix */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                id="ssm111-search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="ค้นหารหัสเอกสาร..."
                className="pl-8 h-7 text-xs w-36"
              />
            </div>

            {/* ตัวกรองปี (YARNB1) */}
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-muted-foreground font-medium">ปี:</span>
              <Input
                id="ssm111-year-filter"
                type="number"
                value={yearFilter}
                onChange={e => setYearFilter(e.target.value)}
                placeholder="ปี (26)"
                className="font-mono h-7 text-xs w-16 text-center"
                min={0}
                max={99}
              />
            </div>

            <Button
              id="ssm111-refresh"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => load()}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* Subfile Table — SCRDA01 (ตาม AS/400 column order)
          บริษัท | สาขา | รหัสเอกสาร | ปี | ม.ค.-ธ.ค. (12 คอล) | สถานะ */}
      <div className="flex-1 overflow-auto">
        <Table className="min-w-full">
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10">
            <TableRow className="border-b hover:bg-transparent">
              <TableHead className="w-6 px-1 text-[10px] text-center"></TableHead>
              <TableHead className="w-12 px-1 text-center font-semibold text-[11px]">บริษัท</TableHead>
              <TableHead className="w-12 px-1 text-center font-semibold text-[11px]">สาขา</TableHead>
              <TableHead className="w-16 px-1 text-center font-semibold text-[11px]">รหัสเอกสาร</TableHead>
              <TableHead className="w-10 px-1 text-center font-semibold text-[11px]">ปี</TableHead>
              {MONTHS.map((m, i) => (
                <TableHead key={i} className="px-1 text-right font-semibold text-[10px]">{m}</TableHead>
              ))}
              <TableHead className="w-16 px-1 text-center font-semibold text-[11px]">สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={18} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลดข้อมูล...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={18} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล{search ? ` "${search}"` : ""}
                </TableCell>
              </TableRow>
            ) : (
              items.map(item => {
                const isSelected = selected && rowKey(selected) === rowKey(item)
                return (
                  <TableRow
                    key={rowKey(item)}
                    onClick={() => setSelected(item)}
                    onDoubleClick={() => { setSelected(item); setEditTarget(item); setDialogOpen(true) }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-xs",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40",
                      item.status !== "A" && !isSelected && "opacity-60"
                    )}
                  >
                    {/* Opt indicator */}
                    <TableCell className="text-center text-[11px] py-1 px-1 font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    {/* CMPNB1 */}
                    <TableCell className={cn("font-mono font-bold text-[11px] py-1 px-1.5 text-center", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {item.company}
                    </TableCell>
                    {/* BRNNB1 */}
                    <TableCell className={cn("font-mono text-[11px] py-1 px-1.5 text-center", isSelected ? "text-primary-foreground/80" : "text-muted-foreground")}>
                      {item.branch || "—"}
                    </TableCell>
                    {/* DCDNB1 */}
                    <TableCell className={cn("font-mono font-semibold text-[11px] py-1 px-1.5 text-center tracking-widest", isSelected ? "text-primary-foreground" : "")}>
                      {item.doc_code}
                    </TableCell>
                    {/* YARNB1 */}
                    <TableCell className={cn("font-mono text-[11px] py-1 px-1.5 text-center", isSelected ? "text-primary-foreground" : "")}>
                      {item.year === 0 ? "—" : String(item.year).padStart(2, "0")}
                    </TableCell>
                    {/* N01–N12 */}
                    {MONTH_KEYS.map(key => {
                      const val = (item as any)[key] as number
                      return (
                        <TableCell
                          key={key}
                          className={cn("font-mono text-[10px] py-1 px-1 text-right",
                            isSelected ? "text-primary-foreground" : ""
                          )}
                        >
                          {String(val || 0).padStart(6, "0")}
                        </TableCell>
                      )
                    })}
                    {/* STSNB1 */}
                    <TableCell className="text-center py-1 px-1.5">
                      <Badge
                        variant={item.status === "A" ? (isSelected ? "outline" : "active") : "inactive"}
                        className={cn("text-[9px] px-1 py-0 h-4", isSelected ? "border-primary-foreground/40 text-primary-foreground" : "")}
                      >
                        {item.status === "A" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Function Keys + Pagination */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">
            แสดง {items.length} จาก {total.toLocaleString()} รายการ
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-5 w-5"
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
              >
                <ChevronLeft className="h-3 w-3" />
              </Button>
              <span className="text-[10px] text-muted-foreground px-1 font-mono">{page} / {totalPages}</span>
              <Button
                variant="outline"
                size="icon"
                className="h-5 w-5"
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
              >
                <ChevronRight className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* Action Buttons — ตาม AS/400 Function Keys */}
        <div className="flex items-center gap-2 px-3 py-2">
          {/* เพิ่ม F1 */}
          <Button
            id="ssm111-add-btn"
            size="sm"
            className="h-7 text-[11px]"
            onClick={() => { setEditTarget(null); setDialogOpen(true) }}
          >
            <Plus className="h-3 w-3 mr-1" />เพิ่ม (F1)
          </Button>

          {/* แก้ไข F5 */}
          <Button
            id="ssm111-edit-btn"
            variant="outline"
            size="sm"
            className="h-7 text-[11px]"
            onClick={() => { if (selected) { setEditTarget(selected); setDialogOpen(true) } }}
            disabled={!selected}
          >
            <Pencil className="h-3 w-3 mr-1" />แก้ไข (F5)
          </Button>

          {/* F8 ลบ */}
          <Button
            id="ssm111-delete-btn"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            onClick={handleDelete}
            disabled={!selected || deleting}
          >
            {deleting ? <RefreshCw className="h-3 w-3 animate-spin mr-1" /> : <Trash2 className="h-3 w-3 mr-1" />}
            ลบ
          </Button>

          <div className="h-4 w-px bg-border mx-0.5" />

          {/* F10 — All Document Code */}
          <Button
            id="ssm111-f10-btn"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] font-medium text-blue-600 dark:text-blue-400 border-blue-500/30 hover:bg-blue-50 dark:hover:bg-blue-950/30"
            onClick={() => setF10Open(true)}
          >
            <Layers className="h-3 w-3 mr-1" />สร้างเอกสารทั้งหมด (F10)
          </Button>

          <div className="flex-1" />

          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => router.push("/setup1")}>
            <ArrowLeft className="h-3 w-3 mr-1" />ออก (F3)
          </Button>
        </div>
      </div>

      {/* Dialog เพิ่ม/แก้ไข (F1/F5) */}
      <SSM111Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editTarget={editTarget}
        companies={companies}
        branches={branches}
        defaultCompany={companyFilter}
        defaultBranch={branchFilter}
        defaultYear={parseInt(yearFilter) || 26}
        onSuccess={async (savedKey) => {
          setDialogOpen(false)
          // รักษาระดับหน้าเดิมและไฮไลต์แถวที่เพิ่งแก้ไข (Rule 7)
          await load(savedKey)
        }}
      />

      {/* Dialog สร้างรหัสเอกสารทั้งหมด (F10) */}
      <SSM111F10Dialog
        open={f10Open}
        onOpenChange={setF10Open}
        companies={companies}
        branches={branches}
        initialCompany={companyFilter}
        initialBranch={branchFilter}
        initialYear={parseInt(yearFilter) || 26}
        onSuccess={async (target) => {
          setF10Open(false)
          setCompanyFilter(target.company)
          setBranchFilter(target.branch)
          setYearFilter(String(target.year))
          setPage(1)
          await load()
        }}
      />
    </div>
  )
}
