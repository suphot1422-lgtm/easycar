"use client"

import { useState, useEffect, useCallback, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Search, RefreshCw, ChevronLeft, ChevronRight, Plus, Pencil, Trash2, ArrowLeft, Building2, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

// ─────────────────────────────────────────────────
// Types — ตรงตาม schema AS/400 (BIKCM1 & BIKVM1)
// ─────────────────────────────────────────────────
interface CustomerRow {
  status: string          // STSCM1 (A/I)
  cust_no: string         // CNOCM1 (PK, 7 chars)
  cust_name_th: string    // TNMCM1 (50 chars)
  cust_name_en: string    // ENMCM1 (35 chars)
  addr1: string           // TA1CM1 (50 chars)
  addr2: string           // TA2CM1 (50 chars)
  region_code: string     // REGCM1 (1 char)
  area_code: string       // ARECM1 (1 char)
  sub_area_code: string   // SUBCM1 (1 char)
  amphur_code: string     // AMPCM1 (2 chars)
  cust_type: string       // CTPCM1 (2 chars)
  detail_code: string     // DTLCM1 (4 chars)
  salesman_code: string   // CPSCM1 (4 chars)
  currency: string        // CURCM1 (3 chars)
  ship_to: string         // SHPCM1 (7 chars)
  special_price: string   // SPRCM1 (1 char)
  start_date: number      // SDTCM1 (numeric YYMMDD)
}

interface VendorRow {
  status: string          // STSVM1 (A/I)
  vendor_code: string     // VNOVM1 (PK, 5 chars)
  thai_name: string       // TNMVM1 (50 chars)
  eng_name: string        // ENMVM1 (35 chars)
  addr1: string           // TA1VM1 (50 chars)
  addr2: string           // TA2VM1 (50 chars)
  addr3: string           // TA3VM1 (50 chars)
  region: string          // REGVM1 (1 char)
  area: string            // AREVM1 (1 char)
  sub_area: string        // SUBVM1 (1 char)
  amphur: string          // AMPVM1 (2 chars)
  zip_code: string        // ZIPVM1 (5 chars)
  vendor_type: string     // VTPVM1 (2 chars)
  order_type: string      // OTPVM1 (1 char)
  contact_code: string    // CPSVM1 (4 chars)
  start_date: number      // SDTVM1 (numeric YYMMDD)
}

interface ListResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 18

function formatDateAS400(val?: number) {
  if (!val || val === 0) return "—"
  const s = String(val).padStart(6, "0")
  return `${s.slice(0, 2)}/${s.slice(2, 4)}/${s.slice(4, 6)}`
}

// ─────────────────────────────────────────────────
// Customer Dialog (SSM120S — ลูกหนี้)
// ─────────────────────────────────────────────────
interface CustomerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: CustomerRow | null
  onSuccess: (savedCode: string) => void
}

function CustomerDialog({ open, onOpenChange, editTarget, onSuccess }: CustomerDialogProps) {
  const isEdit = !!editTarget
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<CustomerRow>({
    status: "A", cust_no: "", cust_name_th: "", cust_name_en: "",
    addr1: "", addr2: "", region_code: "", area_code: "", sub_area_code: "",
    amphur_code: "", cust_type: "12", detail_code: "", salesman_code: "",
    currency: "THB", ship_to: "", special_price: "", start_date: 0
  })

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({ ...editTarget })
      } else {
        setForm({
          status: "A", cust_no: "", cust_name_th: "", cust_name_en: "",
          addr1: "", addr2: "", region_code: "", area_code: "", sub_area_code: "",
          amphur_code: "", cust_type: "12", detail_code: "", salesman_code: "",
          currency: "THB", ship_to: "", special_price: "", start_date: 0
        })
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.cust_no?.trim()) return setError("กรุณาระบุรหัสลูกหนี้")
    if (!form.cust_name_th?.trim()) return setError("กรุณาระบุชื่อลูกหนี้ภาษาไทย")

    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm120/customers/${encodeURIComponent(form.cust_no.trim())}`
        : `${API}/api/v1/ssm120/customers`
      const resp = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      })
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}))
        throw new Error(d.detail || `Error ${resp.status}`)
      }
      onSuccess(form.cust_no.trim())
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
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            {isEdit ? "แก้ไขข้อมูลลูกหนี้ (SSM120 — SCRN02)" : "เพิ่มลูกหนี้ใหม่ (SSM120 — SCRN02)"}
          </DialogTitle>
          <p className="text-[10px] text-muted-foreground">
            ตาราง AS/400 iszdta.BIKCM1 (Maintain Customer Name & A/R Information)
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">รหัสลูกหนี้</label>
              <Input
                value={form.cust_no}
                onChange={e => setForm(f => ({ ...f, cust_no: e.target.value.trim() }))}
                disabled={isEdit}
                maxLength={7}
                autoFocus={!isEdit}
                className={cn(
                  "font-mono h-8 text-sm",
                  isEdit && "disabled:opacity-100 disabled:bg-muted/40 disabled:text-red-700 dark:disabled:text-red-400 disabled:font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-[11px] font-semibold">ชื่อลูกค้าภาษาไทย</label>
              <Input
                value={form.cust_name_th}
                onChange={e => setForm(f => ({ ...f, cust_name_th: e.target.value }))}
                maxLength={50}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">สถานะ</label>
              <div className="flex items-center gap-1 h-8">
                {(["A", "I"] as const).map(s => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setForm(f => ({ ...f, status: s }))}
                    className={cn("flex-1 h-7 rounded border text-[10px] font-bold transition-colors",
                      form.status === s
                        ? s === "A" ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-400"
                                    : "bg-rose-500/15 border-rose-500/50 text-rose-700 dark:text-rose-400"
                        : "bg-muted text-muted-foreground border-border hover:bg-accent"
                    )}
                  >
                    {s === "A" ? "Active" : "Inactive"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">ชื่อลูกค้าภาษาอังกฤษ</label>
              <Input
                value={form.cust_name_en}
                onChange={e => setForm(f => ({ ...f, cust_name_en: e.target.value }))}
                maxLength={35}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">ประเภทลูกค้า</label>
                <Input
                  value={form.cust_type}
                  onChange={e => setForm(f => ({ ...f, cust_type: e.target.value.slice(0, 2) }))}
                  maxLength={2}
                  className="h-8 text-xs font-mono text-center"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">พนักงานขาย</label>
                <Input
                  value={form.salesman_code}
                  onChange={e => setForm(f => ({ ...f, salesman_code: e.target.value.slice(0, 4) }))}
                  maxLength={4}
                  className="h-8 text-xs font-mono text-center"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold">ที่อยู่บรรทัดที่ 1</label>
            <Input
              value={form.addr1}
              onChange={e => setForm(f => ({ ...f, addr1: e.target.value }))}
              maxLength={50}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold">ที่อยู่บรรทัดที่ 2</label>
            <Input
              value={form.addr2}
              onChange={e => setForm(f => ({ ...f, addr2: e.target.value }))}
              maxLength={50}
              className="h-8 text-xs"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">อำเภอ/จังหวัด</label>
              <Input
                value={form.amphur_code}
                onChange={e => setForm(f => ({ ...f, amphur_code: e.target.value.slice(0, 2) }))}
                maxLength={2}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">สกุลเงิน</label>
              <Input
                value={form.currency}
                onChange={e => setForm(f => ({ ...f, currency: e.target.value.slice(0, 3) }))}
                maxLength={3}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">Ship To Customer</label>
              <Input
                value={form.ship_to}
                onChange={e => setForm(f => ({ ...f, ship_to: e.target.value.slice(0, 7) }))}
                maxLength={7}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">วันที่เริ่มต้น (YYMMDD)</label>
              <Input
                type="number"
                value={form.start_date}
                onChange={e => setForm(f => ({ ...f, start_date: parseInt(e.target.value) || 0 }))}
                onFocus={e => e.target.select()}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
              ยกเลิก (F12)
            </Button>
            <Button type="submit" size="sm" className="h-7 text-xs" disabled={saving}>
              {saving && <RefreshCw className="h-3 w-3 animate-spin mr-1" />}
              บันทึก
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// Vendor Dialog (SSM140S — เจ้าหนี้)
// ─────────────────────────────────────────────────
interface VendorDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: VendorRow | null
  onSuccess: (savedCode: string) => void
}

function VendorDialog({ open, onOpenChange, editTarget, onSuccess }: VendorDialogProps) {
  const isEdit = !!editTarget
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<VendorRow>({
    status: "A", vendor_code: "", thai_name: "", eng_name: "",
    addr1: "", addr2: "", addr3: "", region: "", area: "", sub_area: "",
    amphur: "00", zip_code: "", vendor_type: "01", order_type: "P",
    contact_code: "", start_date: 0
  })

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({ ...editTarget })
      } else {
        setForm({
          status: "A", vendor_code: "", thai_name: "", eng_name: "",
          addr1: "", addr2: "", addr3: "", region: "", area: "", sub_area: "",
          amphur: "00", zip_code: "", vendor_type: "01", order_type: "P",
          contact_code: "", start_date: 0
        })
      }
    }
  }, [open, editTarget])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vendor_code?.trim()) return setError("กรุณาระบุรหัสเจ้าหนี้")
    if (!form.thai_name?.trim()) return setError("กรุณาระบุชื่อเจ้าหนี้ภาษาไทย")

    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm120/vendors/${encodeURIComponent(form.vendor_code.trim())}`
        : `${API}/api/v1/ssm120/vendors`
      const resp = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      })
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}))
        throw new Error(d.detail || `Error ${resp.status}`)
      }
      onSuccess(form.vendor_code.trim())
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
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            {isEdit ? "แก้ไขข้อมูลเจ้าหนี้ (SSM140 — SCRN02)" : "เพิ่มเจ้าหนี้ใหม่ (SSM140 — SCRN02)"}
          </DialogTitle>
          <p className="text-[10px] text-muted-foreground">
            ตาราง AS/400 iszdta.BIKVM1 (Maintain Vendor Name & A/P Information)
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">รหัสเจ้าหนี้</label>
              <Input
                value={form.vendor_code}
                onChange={e => setForm(f => ({ ...f, vendor_code: e.target.value.trim() }))}
                disabled={isEdit}
                maxLength={5}
                autoFocus={!isEdit}
                className={cn(
                  "font-mono h-8 text-sm",
                  isEdit && "disabled:opacity-100 disabled:bg-muted/40 disabled:text-red-700 dark:disabled:text-red-400 disabled:font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-[11px] font-semibold">ชื่อเจ้าหนี้ภาษาไทย</label>
              <Input
                value={form.thai_name}
                onChange={e => setForm(f => ({ ...f, thai_name: e.target.value }))}
                maxLength={50}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">สถานะ</label>
              <div className="flex items-center gap-1 h-8">
                {(["A", "I"] as const).map(s => (
                  <button
                    type="button"
                    key={s}
                    onClick={() => setForm(f => ({ ...f, status: s }))}
                    className={cn("flex-1 h-7 rounded border text-[10px] font-bold transition-colors",
                      form.status === s
                        ? s === "A" ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-400"
                                    : "bg-rose-500/15 border-rose-500/50 text-rose-700 dark:text-rose-400"
                        : "bg-muted text-muted-foreground border-border hover:bg-accent"
                    )}
                  >
                    {s === "A" ? "Active" : "Inactive"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">ชื่อเจ้าหนี้ภาษาอังกฤษ</label>
              <Input
                value={form.eng_name}
                onChange={e => setForm(f => ({ ...f, eng_name: e.target.value }))}
                maxLength={35}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">ประเภทผู้จำหน่าย</label>
                <Input
                  value={form.vendor_type}
                  onChange={e => setForm(f => ({ ...f, vendor_type: e.target.value.slice(0, 2) }))}
                  maxLength={2}
                  className="h-8 text-xs font-mono text-center"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold">Order Type</label>
                <Input
                  value={form.order_type}
                  onChange={e => setForm(f => ({ ...f, order_type: e.target.value.slice(0, 1).toUpperCase() }))}
                  maxLength={1}
                  className="h-8 text-xs font-mono text-center"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold">ที่อยู่บรรทัดที่ 1</label>
            <Input
              value={form.addr1}
              onChange={e => setForm(f => ({ ...f, addr1: e.target.value }))}
              maxLength={50}
              className="h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold">ที่อยู่บรรทัดที่ 2</label>
            <Input
              value={form.addr2}
              onChange={e => setForm(f => ({ ...f, addr2: e.target.value }))}
              maxLength={50}
              className="h-8 text-xs"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">อำเภอ/จังหวัด</label>
              <Input
                value={form.amphur}
                onChange={e => setForm(f => ({ ...f, amphur: e.target.value.slice(0, 2) }))}
                maxLength={2}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">รหัสไปรษณีย์</label>
              <Input
                value={form.zip_code}
                onChange={e => setForm(f => ({ ...f, zip_code: e.target.value.slice(0, 5) }))}
                maxLength={5}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">ผู้ติดต่อ</label>
              <Input
                value={form.contact_code}
                onChange={e => setForm(f => ({ ...f, contact_code: e.target.value.slice(0, 4) }))}
                maxLength={4}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold">วันที่เริ่มต้น (YYMMDD)</label>
              <Input
                type="number"
                value={form.start_date}
                onChange={e => setForm(f => ({ ...f, start_date: parseInt(e.target.value) || 0 }))}
                onFocus={e => e.target.select()}
                className="h-8 text-xs font-mono text-center"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => onOpenChange(false)} disabled={saving}>
              ยกเลิก (F12)
            </Button>
            <Button type="submit" size="sm" className="h-7 text-xs" disabled={saving}>
              {saving && <RefreshCw className="h-3 w-3 animate-spin mr-1" />}
              บันทึก
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// SSM120 Main Component with Tabs
// ─────────────────────────────────────────────────
function SSM120Content() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const tabParam = searchParams.get("tab")
  const [tab, setTab] = useState<"customer" | "vendor">(tabParam === "vendor" ? "vendor" : "customer")

  const [customerItems, setCustomerItems] = useState<CustomerRow[]>([])
  const [customerTotal, setCustomerTotal] = useState(0)
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null)

  const [vendorItems, setVendorItems] = useState<VendorRow[]>([])
  const [vendorTotal, setVendorTotal] = useState(0)
  const [selectedVendor, setSelectedVendor] = useState<VendorRow | null>(null)

  const [page, setPage] = useState(1)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [loading, setLoading] = useState(true)

  const [custDialogOpen, setCustDialogOpen] = useState(false)
  const [custEditTarget, setCustEditTarget] = useState<CustomerRow | null>(null)

  const [vendDialogOpen, setVendDialogOpen] = useState(false)
  const [vendEditTarget, setVendEditTarget] = useState<VendorRow | null>(null)

  const [deleting, setDeleting] = useState(false)

  // Sync tab with URL
  useEffect(() => {
    if (tabParam === "vendor" && tab !== "vendor") {
      setTab("vendor")
      setPage(1)
      setSearch("")
    } else if (tabParam === "customer" && tab !== "customer") {
      setTab("customer")
      setPage(1)
      setSearch("")
    }
  }, [tabParam])

  const switchTab = (newTab: "customer" | "vendor") => {
    setTab(newTab)
    setPage(1)
    setSearch("")
    setStatusFilter("")
    router.replace(`/setup1/ssm120?tab=${newTab}`)
  }

  // Load Data
  const loadData = useCallback(async (targetCode?: string) => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(PAGE_SIZE)
      })
      if (search.trim()) params.set("search", search.trim())
      if (statusFilter) params.set("status", statusFilter)

      if (tab === "customer") {
        const resp = await fetch(`${API}/api/v1/ssm120/customers?${params}`)
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
        const data: ListResponse<CustomerRow> = await resp.json()
        setCustomerItems(data.items)
        setCustomerTotal(data.total)
        setSelectedCustomer(prev => {
          const codeToFind = targetCode || prev?.cust_no
          if (!codeToFind) return null
          return data.items.find(c => c.cust_no === codeToFind) || null
        })
      } else {
        const resp = await fetch(`${API}/api/v1/ssm120/vendors?${params}`)
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
        const data: ListResponse<VendorRow> = await resp.json()
        setVendorItems(data.items)
        setVendorTotal(data.total)
        setSelectedVendor(prev => {
          const codeToFind = targetCode || prev?.vendor_code
          if (!codeToFind) return null
          return data.items.find(v => v.vendor_code === codeToFind) || null
        })
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [tab, page, search, statusFilter])

  // Reset page to 1 ONLY on search or filter change (Rule 7)
  useEffect(() => {
    setPage(1)
  }, [search, statusFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Keyboard Shortcuts (F1, F3, F5, F12)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (tab === "customer") {
          setCustEditTarget(null)
          setCustDialogOpen(true)
        } else {
          setVendEditTarget(null)
          setVendDialogOpen(true)
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/setup1")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (tab === "customer" && selectedCustomer) {
          setCustEditTarget(selectedCustomer)
          setCustDialogOpen(true)
        } else if (tab === "vendor" && selectedVendor) {
          setVendEditTarget(selectedVendor)
          setVendDialogOpen(true)
        } else {
          loadData()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        setCustDialogOpen(false)
        setVendDialogOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [tab, selectedCustomer, selectedVendor, router, loadData])

  const handleDelete = async () => {
    if (tab === "customer") {
      if (!selectedCustomer) return
      if (!confirm(`ยืนยันการลบลูกหนี้รหัส "${selectedCustomer.cust_no}" — ${selectedCustomer.cust_name_th}?`)) return
      setDeleting(true)
      try {
        await fetch(`${API}/api/v1/ssm120/customers/${encodeURIComponent(selectedCustomer.cust_no)}`, { method: "DELETE" })
        setSelectedCustomer(null)
        if (page > 1 && customerItems.length === 1) {
          setPage(p => p - 1)
        } else {
          await loadData()
        }
      } catch (e: any) {
        alert(e.message)
      } finally {
        setDeleting(false)
      }
    } else {
      if (!selectedVendor) return
      if (!confirm(`ยืนยันการลบเจ้าหนี้รหัส "${selectedVendor.vendor_code}" — ${selectedVendor.thai_name}?`)) return
      setDeleting(true)
      try {
        await fetch(`${API}/api/v1/ssm120/vendors/${encodeURIComponent(selectedVendor.vendor_code)}`, { method: "DELETE" })
        setSelectedVendor(null)
        if (page > 1 && vendorItems.length === 1) {
          setPage(p => p - 1)
        } else {
          await loadData()
        }
      } catch (e: any) {
        alert(e.message)
      } finally {
        setDeleting(false)
      }
    }
  }

  const total = tab === "customer" ? customerTotal : vendorTotal
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const itemsCount = tab === "customer" ? customerItems.length : vendorItems.length

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">

      {/* Header — Screen-fit Compact (shrink-0) */}
      <div className="border-b bg-card px-4 py-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Program Code & Title (Dynamic according to Tab) */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-foreground tracking-wide font-mono">
              {tab === "customer" ? "SSM120" : "SSM140"}
            </span>
            <div className="h-4 w-px bg-border" />
            <div>
              <span className="text-xs font-semibold text-foreground">
                {tab === "customer"
                  ? "กำหนดรหัสและชื่อของลูกหนี้"
                  : "กำหนดรหัสและชื่อของเจ้าหนี้"}
              </span>
              <span className="text-[10px] text-muted-foreground hidden sm:inline ml-2">
                {tab === "customer"
                  ? "(Maintain Customer Name & A/R Info)"
                  : "(Maintain Vendor Name & A/P Info)"}
              </span>
            </div>
          </div>

          {/* Tab Selector Buttons */}
          <div className="flex items-center border rounded-md overflow-hidden bg-muted/30 p-0.5 text-xs">
            <button
              onClick={() => switchTab("customer")}
              className={cn(
                "px-3 py-1 rounded-sm font-semibold transition-all flex items-center gap-1.5",
                tab === "customer"
                  ? "bg-background text-primary shadow-sm font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Users className="h-3.5 w-3.5" />
              ลูกหนี้ (SSM120)
              <Badge variant={tab === "customer" ? "outline" : "secondary"} className="text-[9px] px-1 py-0 h-4">
                {customerTotal.toLocaleString()}
              </Badge>
            </button>

            <button
              onClick={() => switchTab("vendor")}
              className={cn(
                "px-3 py-1 rounded-sm font-semibold transition-all flex items-center gap-1.5",
                tab === "vendor"
                  ? "bg-background text-primary shadow-sm font-bold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Building2 className="h-3.5 w-3.5" />
              เจ้าหนี้ (SSM140)
              <Badge variant={tab === "vendor" ? "outline" : "secondary"} className="text-[9px] px-1 py-0 h-4">
                {vendorTotal.toLocaleString()}
              </Badge>
            </button>
          </div>

          {/* Search Box & Controls */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={tab === "customer" ? "ค้นหารหัส, ชื่อลูกหนี้..." : "ค้นหารหัส, ชื่อเจ้าหนี้..."}
                className="pl-8 h-7 text-xs w-48"
              />
            </div>

            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => loadData()}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </div>
        </div>
      </div>

      {/* Metrics Banner */}
      <div className="px-4 py-1 bg-muted/20 border-b flex items-center justify-between text-xs shrink-0">
        <span className="text-[11px] text-muted-foreground font-mono">
          ตาราง AS/400: {tab === "customer" ? "iszdta.BIKCM1 (Customer Master)" : "iszdta.BIKVM1 (Vendor Master)"}
        </span>
        <span className="text-[11px] text-muted-foreground">
          จำนวนข้อมูลทั้งหมด: <b className="text-foreground">{total.toLocaleString()}</b> รายการ
        </span>
      </div>

      {/* Subfile Table — Full Width Screen-Fit */}
      <div className="flex-1 min-h-0 overflow-auto">
        <Table className="min-w-full">
          <TableHeader className="sticky top-0 bg-muted/90 backdrop-blur-sm z-10 border-b">
            {tab === "customer" ? (
              <TableRow className="border-b hover:bg-transparent">
                <TableHead className="w-6 px-1 text-[10px] text-center"></TableHead>
                <TableHead className="w-20 font-semibold text-[11px]">รหัสลูกหนี้</TableHead>
                <TableHead className="w-16 text-center font-semibold text-[11px]">สถานะ</TableHead>
                <TableHead className="font-semibold text-[11px]">ชื่อลูกค้าภาษาไทย</TableHead>
                <TableHead className="font-semibold text-[11px]">ชื่อลูกค้าภาษาอังกฤษ</TableHead>
                <TableHead className="w-16 text-center font-semibold text-[11px]">ประเภท</TableHead>
                <TableHead className="font-semibold text-[11px]">ที่อยู่ (Address)</TableHead>
                <TableHead className="w-20 text-center font-semibold text-[11px]">อำเภอ</TableHead>
                <TableHead className="w-20 text-center font-semibold text-[11px]">พนักงานขาย</TableHead>
                <TableHead className="w-24 text-center font-semibold text-[11px]">วันเริ่มต้น</TableHead>
              </TableRow>
            ) : (
              <TableRow className="border-b hover:bg-transparent">
                <TableHead className="w-6 px-1 text-[10px] text-center"></TableHead>
                <TableHead className="w-20 font-semibold text-[11px]">รหัสเจ้าหนี้</TableHead>
                <TableHead className="w-16 text-center font-semibold text-[11px]">สถานะ</TableHead>
                <TableHead className="font-semibold text-[11px]">ชื่อเจ้าหนี้ภาษาไทย</TableHead>
                <TableHead className="font-semibold text-[11px]">ชื่อเจ้าหนี้ภาษาอังกฤษ</TableHead>
                <TableHead className="w-16 text-center font-semibold text-[11px]">ประเภท</TableHead>
                <TableHead className="font-semibold text-[11px]">ที่อยู่ (Address)</TableHead>
                <TableHead className="w-16 text-center font-semibold text-[11px]">อำเภอ</TableHead>
                <TableHead className="w-20 text-center font-semibold text-[11px]">ไปรษณีย์</TableHead>
                <TableHead className="w-24 text-center font-semibold text-[11px]">วันเริ่มต้น</TableHead>
              </TableRow>
            )}
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={10} className="h-40 text-center">
                  <div className="flex items-center justify-center gap-2 text-muted-foreground">
                    <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                    <span className="text-xs">กำลังโหลดข้อมูล...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : itemsCount === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-40 text-center text-xs text-muted-foreground">
                  ไม่พบข้อมูล{search ? ` "${search}"` : ""}
                </TableCell>
              </TableRow>
            ) : tab === "customer" ? (
              customerItems.map(c => {
                const isSelected = selectedCustomer?.cust_no === c.cust_no
                return (
                  <TableRow
                    key={c.cust_no}
                    onClick={() => setSelectedCustomer(c)}
                    onDoubleClick={() => {
                      setSelectedCustomer(c)
                      setCustEditTarget(c)
                      setCustDialogOpen(true)
                    }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-xs",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40",
                      c.status !== "A" && !isSelected && "opacity-60"
                    )}
                  >
                    <TableCell className="text-center text-[11px] py-1 px-1 font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    <TableCell className={cn("font-mono font-bold text-xs py-1.5", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {c.cust_no}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Badge
                        variant={c.status === "A" ? (isSelected ? "outline" : "active") : "inactive"}
                        className={cn("text-[9px] px-1 py-0 h-4", isSelected ? "border-primary-foreground/40 text-primary-foreground" : "")}
                      >
                        {c.status === "A" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-1.5 font-medium">{c.cust_name_th}</TableCell>
                    <TableCell className="py-1.5 font-mono text-[11px] opacity-90">{c.cust_name_en || "—"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{c.cust_type || "—"}</TableCell>
                    <TableCell className="py-1.5 truncate max-w-xs">{c.addr1} {c.addr2}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{c.amphur_code || "—"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{c.salesman_code || "—"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{formatDateAS400(c.start_date)}</TableCell>
                  </TableRow>
                )
              })
            ) : (
              vendorItems.map(v => {
                const isSelected = selectedVendor?.vendor_code === v.vendor_code
                return (
                  <TableRow
                    key={v.vendor_code}
                    onClick={() => setSelectedVendor(v)}
                    onDoubleClick={() => {
                      setSelectedVendor(v)
                      setVendEditTarget(v)
                      setVendDialogOpen(true)
                    }}
                    className={cn(
                      "cursor-pointer transition-colors border-b text-xs",
                      isSelected
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "hover:bg-muted/40",
                      v.status !== "A" && !isSelected && "opacity-60"
                    )}
                  >
                    <TableCell className="text-center text-[11px] py-1 px-1 font-mono text-muted-foreground">
                      {isSelected ? "▶" : ""}
                    </TableCell>
                    <TableCell className={cn("font-mono font-bold text-xs py-1.5", isSelected ? "text-primary-foreground" : "text-primary")}>
                      {v.vendor_code}
                    </TableCell>
                    <TableCell className="text-center py-1">
                      <Badge
                        variant={v.status === "A" ? (isSelected ? "outline" : "active") : "inactive"}
                        className={cn("text-[9px] px-1 py-0 h-4", isSelected ? "border-primary-foreground/40 text-primary-foreground" : "")}
                      >
                        {v.status === "A" ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-1.5 font-medium">{v.thai_name}</TableCell>
                    <TableCell className="py-1.5 font-mono text-[11px] opacity-90">{v.eng_name || "—"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{v.vendor_type || "—"}</TableCell>
                    <TableCell className="py-1.5 truncate max-w-xs">{v.addr1} {v.addr2}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{v.amphur || "—"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{v.zip_code || "—"}</TableCell>
                    <TableCell className="text-center font-mono text-[11px] py-1">{formatDateAS400(v.start_date)}</TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer — Pinned Action Bar & Pagination (Rule 7) */}
      <div className="border-t bg-muted/5 shrink-0">
        {/* Pagination Bar */}
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/40">
          <span className="text-[10px] text-muted-foreground">
            แสดง {itemsCount} จาก {total.toLocaleString()} รายการ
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

        {/* Action Buttons */}
        <div className="flex items-center gap-2 px-3 py-2">
          <Button
            size="sm"
            className="h-7 text-[11px]"
            onClick={() => {
              if (tab === "customer") {
                setCustEditTarget(null)
                setCustDialogOpen(true)
              } else {
                setVendEditTarget(null)
                setVendDialogOpen(true)
              }
            }}
          >
            <Plus className="h-3 w-3 mr-1" />
            เพิ่ม (F1)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px]"
            disabled={tab === "customer" ? !selectedCustomer : !selectedVendor}
            onClick={() => {
              if (tab === "customer" && selectedCustomer) {
                setCustEditTarget(selectedCustomer)
                setCustDialogOpen(true)
              } else if (tab === "vendor" && selectedVendor) {
                setVendEditTarget(selectedVendor)
                setVendDialogOpen(true)
              }
            }}
          >
            <Pencil className="h-3 w-3 mr-1" />
            แก้ไข (F5)
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-[11px] text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
            disabled={(tab === "customer" ? !selectedCustomer : !selectedVendor) || deleting}
            onClick={handleDelete}
          >
            {deleting ? <RefreshCw className="h-3 w-3 animate-spin mr-1" /> : <Trash2 className="h-3 w-3 mr-1" />}
            ลบ
          </Button>

          <div className="flex-1" />

          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => router.push("/setup1")}
          >
            <ArrowLeft className="h-3 w-3 mr-1" />
            ออก (F3)
          </Button>
        </div>
      </div>

      {/* Customer Dialog */}
      <CustomerDialog
        open={custDialogOpen}
        onOpenChange={setCustDialogOpen}
        editTarget={custEditTarget}
        onSuccess={async (code) => {
          setCustDialogOpen(false)
          // รักษาระดับหน้าเดิมและแถวเดิม (Rule 7)
          await loadData(code)
        }}
      />

      {/* Vendor Dialog */}
      <VendorDialog
        open={vendDialogOpen}
        onOpenChange={setVendDialogOpen}
        editTarget={vendEditTarget}
        onSuccess={async (code) => {
          setVendDialogOpen(false)
          // รักษาระดับหน้าเดิมและแถวเดิม (Rule 7)
          await loadData(code)
        }}
      />
    </div>
  )
}

export default function SSM120Page() {
  return (
    <Suspense fallback={
      <div className="flex h-full items-center justify-center">
        <RefreshCw className="h-5 w-5 animate-spin text-primary" />
      </div>
    }>
      <SSM120Content />
    </Suspense>
  )
}
