"use client"

import { useState, useEffect, useCallback, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { Search, RefreshCw, ChevronLeft, ChevronRight, Users, Building2, MapPin, Phone, Plus, Pencil, Trash2, ShieldAlert, Info, Tag, CreditCard } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

// ─────────────────────────────────────────────────
// Types — ตรงตาม schema BIKVM1 / BIKCMX ของ AS/400
// ─────────────────────────────────────────────────
interface VendorRow {
  status: string          // STSVM1 (A/I)
  vendor_code: string     // VNOVM1 (PK)
  thai_name: string       // TNMVM1
  eng_name: string        // ENMVM1
  addr1: string           // TA1VM1
  addr2: string           // TA2VM1
  addr3: string           // TA3VM1
  zip_code: string        // ZIPVM1
  vendor_type: string     // VTPVM1
  contact_code: string    // CPSVM1
  order_type: string      // OTPVM1
  region: string          // REGVM1
  area: string            // AREVM1
  sub_area: string        // SUBVM1
  amphur: string          // AMPVM1
  start_date: number      // SDTVM1 (YYMMDD)
  tax_id: string          // TAXVM3
  tax_type: string        // TTXVM3 (1=ภ.ง.ด.3, 2=ภ.ง.ด.53)
  type_income: string     // TPIVM3
  type_income2: string    // TP1VM3
  pct_tax: number         // VPCVM3
  bank_code: string       // BNKVM3
  bank_acc_no: string     // BNOVM3
  beneficiary_chg: string // BNFVM3 (Y/N)
}

interface CustomerRow {
  status: string          // STSCMX (A/I)
  cust_no: string         // CNOCMX (PK)
  company: string         // default "99"
  branch_code: string     // BRNCMX (default "00000")
  cust_name_th: string    // TNMCMX
  addr1_th_line1: string  // TA1CMX
  addr1_th_line2: string  // TA2CMX
  cust_type: string       // CUSCMX
  salesman_code: string   // PSCCMX
  tax_id: string          // TAXCMX
  tel_no1: string         // TELCMX
}

interface ListResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const PAGE_SIZE = 12

const PT_CODES = [
  { code: "01", name: "ค่าจ้าง (Wage)" },
  { code: "02", name: "ค่าบริการ (Service)" },
  { code: "03", name: "ค่าเช่า (Rental)" },
  { code: "04", name: "ค่าโฆษณา (Advertising)" },
  { code: "05", name: "ค่าเบี้ยประกัน (Insurance)" },
  { code: "06", name: "ค่านายหน้า (Commission)" },
  { code: "07", name: "ค่าขนส่ง (Transportation)" },
  { code: "08", name: "ค่าธรรมเนียม (Fee)" },
  { code: "09", name: "ค่าดอกเบี้ย (Interest)" },
  { code: "10", name: "ค่าการแสดง (Music)" },
  { code: "11", name: "ค่าลิขสิทธิ์ (Copyright)" },
  { code: "12", name: "ค่าวิชาชีพอิสระ" },
  { code: "13", name: "ส่วนงานราชการ" },
  { code: "14", name: "ค่าของรางวัล-ชิงโชค" },
  { code: "15", name: "ค่าส่งเสริมการขาย" },
  { code: "16", name: "มูลนิธิและสมาคม" },
  { code: "17", name: "เงินปันผล" },
  { code: "18", name: "ค่าจ้างขนส่ง" },
  { code: "99", name: "ไม่มีหัก ณ.ที่จ่าย" }
]

const EMPTY_VENDOR: VendorRow = {
  status: "A",
  vendor_code: "",
  thai_name: "",
  eng_name: "",
  addr1: "",
  addr2: "",
  addr3: "",
  zip_code: "",
  vendor_type: "",
  contact_code: "",
  order_type: "P",
  region: "1",
  area: "",
  sub_area: "",
  amphur: "",
  start_date: 0,
  tax_id: "",
  tax_type: "",
  type_income: "",
  type_income2: "",
  pct_tax: 0.0,
  bank_code: "",
  bank_acc_no: "",
  beneficiary_chg: "N"
}

const EMPTY_CUSTOMER: CustomerRow = {
  status: "A",
  cust_no: "",
  company: "99",
  branch_code: "00000",
  cust_name_th: "",
  addr1_th_line1: "",
  addr1_th_line2: "",
  cust_type: "",
  salesman_code: "",
  tax_id: "",
  tel_no1: ""
}

// ─────────────────────────────────────────────────
// Vendor Detail Card
// ─────────────────────────────────────────────────
function VendorDetail({ v }: { v: VendorRow }) {
  const getPtName = (c: string) => PT_CODES.find(pt => pt.code === c)?.name || c

  return (
    <div className="p-4 space-y-4 text-xs bg-white border rounded-lg shadow-sm">
      <div className="flex items-start justify-between border-b pb-2">
        <div>
          <p className="font-mono font-bold text-base text-primary">{v.vendor_code}</p>
          <p className="font-semibold text-foreground mt-0.5">{v.thai_name || "—"}</p>
          {v.eng_name && <p className="text-muted-foreground font-mono">{v.eng_name}</p>}
        </div>
        <Badge variant={v.status === "A" ? "active" : "inactive"} className="mt-1">
          {v.status === "A" ? "Active" : "Inactive"}
        </Badge>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-[10px] text-muted-foreground font-semibold uppercase flex items-center gap-1">
            <MapPin className="h-3 w-3" /> ที่อยู่เจ้าหนี้ (Address)
          </p>
          <div className="mt-1 text-slate-800 space-y-0.5">
            <p>{v.addr1 || "—"}</p>
            {v.addr2 && <p>{v.addr2}</p>}
            {v.addr3 && <p>{v.addr3}</p>}
            {v.zip_code && <p className="text-muted-foreground">รหัสไปรษณีย์: {v.zip_code}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t pt-2 text-[11px]">
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">Vendor Type</p>
            <p className="font-mono font-bold">{v.vendor_type || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">Contact Code</p>
            <p className="font-mono font-bold">{v.contact_code || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">Order Type</p>
            <p className="font-mono font-bold">
              {v.order_type === "P" ? "Phone" : v.order_type === "T" ? "Telex" : v.order_type === "S" ? "Sales" : v.order_type === "L" ? "Letter" : v.order_type || "—"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">Amphur Code</p>
            <p className="font-mono">{v.amphur || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">Region Code</p>
            <p className="font-mono">
              {v.region === "1" ? "กรุงเทพฯ" : v.region === "2" ? "ต่างจังหวัด" : v.region === "3" ? "ต่างประเทศ" : v.region || "—"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">Start Date</p>
            <p className="font-mono">{v.start_date > 0 ? String(v.start_date) : "—"}</p>
          </div>
        </div>

        <div className="border-t pt-2 space-y-1.5">
          <p className="text-[10px] text-muted-foreground font-semibold uppercase flex items-center gap-1">
            <CreditCard className="h-3 w-3" /> ข้อมูลทางภาษี & ธนาคาร
          </p>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="col-span-2">
              <p className="text-muted-foreground text-[9px] uppercase">เลขประจำตัวผู้เสียภาษี (Tax ID)</p>
              <p className="font-mono font-bold">{v.tax_id || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-[9px] uppercase">ประเภทภาษี (Tax Type)</p>
              <p className="font-semibold">{v.tax_type === "1" ? "ภ.ง.ด.3" : v.tax_type === "2" ? "ภ.ง.ด.53" : "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-[9px] uppercase">อัตราภาษี (WHT %)</p>
              <p className="font-mono">{v.pct_tax > 0 ? `${v.pct_tax}%` : "0%"}</p>
            </div>
            <div className="col-span-2">
              <p className="text-muted-foreground text-[9px] uppercase">ประเภทเงินได้หลัก (Income 1)</p>
              <p className="truncate font-semibold">{v.type_income ? `${v.type_income} - ${getPtName(v.type_income)}` : "—"}</p>
            </div>
            {v.type_income2 && (
              <div className="col-span-2">
                <p className="text-muted-foreground text-[9px] uppercase">ประเภทเงินได้รอง (Income 2)</p>
                <p className="truncate font-semibold">{v.type_income2} - {getPtName(v.type_income2)}</p>
              </div>
            )}
            <div>
              <p className="text-muted-foreground text-[9px] uppercase">ธนาคาร (Bank Code)</p>
              <p className="font-mono font-bold">{v.bank_code || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-[9px] uppercase">เลขที่บัญชี (Bank Acc)</p>
              <p className="font-mono font-bold">{v.bank_acc_no || "—"}</p>
            </div>
            <div className="col-span-2">
              <p className="text-muted-foreground text-[9px] uppercase">ค่าธรรมเนียมผู้รับโอน (Beneficiary Chg)</p>
              <p className="font-semibold">{v.beneficiary_chg === "Y" ? "Yes (ผู้ขายออกเอง)" : "No (ผู้โอนออกให้)"}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────
// Customer Detail Card
// ─────────────────────────────────────────────────
function CustomerDetail({ c }: { c: CustomerRow }) {
  return (
    <div className="p-4 space-y-4 text-xs bg-white border rounded-lg shadow-sm">
      <div className="flex items-start justify-between border-b pb-2">
        <div>
          <p className="font-mono font-bold text-base text-primary">{c.cust_no}</p>
          <p className="font-semibold text-foreground mt-0.5">{c.cust_name_th || "—"}</p>
        </div>
        <Badge variant={c.status === "A" ? "active" : "inactive"} className="mt-1">
          {c.status === "A" ? "Active" : "Inactive"}
        </Badge>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-[10px] text-muted-foreground font-semibold uppercase flex items-center gap-1">
            <MapPin className="h-3 w-3" /> ที่อยู่ลูกค้า (Address)
          </p>
          <div className="mt-1 text-slate-800 space-y-0.5">
            <p>{c.addr1_th_line1 || "—"}</p>
            {c.addr1_th_line2 && <p>{c.addr1_th_line2}</p>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t pt-2 text-[11px]">
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">ประเภทลูกค้า (Type)</p>
            <p className="font-mono font-bold">{c.cust_type || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">รหัสพนักงานขาย (Salesman)</p>
            <p className="font-mono font-bold">{c.salesman_code || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">สาขา (Branch Code)</p>
            <p className="font-mono font-bold">{c.branch_code || "00000"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">เบอร์โทรศัพท์ (Tel)</p>
            <p className="font-mono font-bold flex items-center gap-1">
              <Phone className="h-2.5 w-2.5" /> {c.tel_no1 || "—"}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">เลขผู้เสียภาษี (Tax ID)</p>
            <p className="font-mono font-bold text-foreground text-xs">{c.tax_id || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[9px] uppercase font-semibold">บริษัท (Company)</p>
            <p className="font-mono">{c.company || "99"}</p>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────
// Main SSM120 Page
// ─────────────────────────────────────────────────
type Tab = "vendor" | "customer"

export default function SSM120Page() {
  return (
    <Suspense fallback={<div className="p-4 text-xs text-muted-foreground">กำลังโหลด...</div>}>
      <SSM120PageContent />
    </Suspense>
  )
}

function SSM120PageContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get("tab")

  const [tab, setTab] = useState<Tab>("vendor")

  useEffect(() => {
    if (tabParam === "customer" || tabParam === "vendor") {
      setTab(tabParam)
    }
  }, [tabParam])

  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)

  // Vendor state
  const [vendors, setVendors] = useState<VendorRow[]>([])
  const [vendorTotal, setVendorTotal] = useState(0)
  const [selectedVendor, setSelectedVendor] = useState<VendorRow | null>(null)

  // Customer state
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [customerTotal, setCustomerTotal] = useState(0)
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null)

  // Dialog forms
  const [vendorDialogOpen, setVendorDialogOpen] = useState(false)
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false)
  const [editTargetVendor, setEditTargetVendor] = useState<VendorRow | null>(null)
  const [editTargetCustomer, setEditTargetCustomer] = useState<CustomerRow | null>(null)
  
  // Delete Dialog
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Load Data
  const loadVendors = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      const r = await fetch(`${API}/api/v1/ssm120/vendors?${params}`)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const d: ListResponse<VendorRow> = await r.json()
      setVendors(d.items)
      setVendorTotal(d.total)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [page, search])

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) })
      if (search) params.set("search", search)
      const r = await fetch(`${API}/api/v1/ssm120/customers?${params}`)
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const d: ListResponse<CustomerRow> = await r.json()
      setCustomers(d.items)
      setCustomerTotal(d.total)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [page, search])

  const refreshData = useCallback(() => {
    if (tab === "vendor") loadVendors()
    else loadCustomers()
  }, [tab, loadVendors, loadCustomers])

  useEffect(() => {
    setPage(1)
    setSelectedVendor(null)
    setSelectedCustomer(null)
  }, [search, tab])

  useEffect(() => {
    refreshData()
  }, [tab, page, search, refreshData])

  // CRUD Actions
  const handleAdd = () => {
    if (tab === "vendor") {
      setEditTargetVendor(null)
      setVendorDialogOpen(true)
    } else {
      setEditTargetCustomer(null)
      setCustomerDialogOpen(true)
    }
  }

  const handleEdit = () => {
    if (tab === "vendor") {
      if (!selectedVendor) return
      setEditTargetVendor(selectedVendor)
      setVendorDialogOpen(true)
    } else {
      if (!selectedCustomer) return
      setEditTargetCustomer(selectedCustomer)
      setCustomerDialogOpen(true)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      let url = ""
      if (tab === "vendor" && selectedVendor) {
        url = `${API}/api/v1/ssm120/vendors/${encodeURIComponent(selectedVendor.vendor_code)}`
      } else if (tab === "customer" && selectedCustomer) {
        url = `${API}/api/v1/ssm120/customers/${encodeURIComponent(selectedCustomer.cust_no)}`
      }
      
      if (!url) return
      
      const r = await fetch(url, { method: "DELETE" })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        throw new Error(d.detail || "เกิดข้อผิดพลาดในการลบข้อมูล")
      }
      
      if (tab === "vendor") setSelectedVendor(null)
      else setSelectedCustomer(null)
      
      setDeleteOpen(false)
      refreshData()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการลบข้อมูล")
    } finally {
      setDeleting(false)
    }
  }

  // Keyboard Shortcuts (F1, F5, F12)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleAdd()
      } else if (e.key === "F5") {
        e.preventDefault()
        handleEdit()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [tab, selectedVendor, selectedCustomer])

  const total = tab === "vendor" ? vendorTotal : customerTotal
  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="flex flex-col h-full bg-slate-50 overflow-hidden p-3 gap-3">
      {/* Header Panel */}
      <div className="bg-white border rounded-lg px-4 py-2.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded font-mono">SSM120</span>
          <div className="h-4 w-px bg-slate-200" />
          <div>
            <h1 className="text-sm font-bold text-slate-800">จัดการข้อมูลลูกค้า & เจ้าหนี้</h1>
            <p className="text-[10px] text-slate-500 font-medium">ปรับปรุงรหัสและรายละเอียดลูกหนี้/เจ้าหนี้ (Vendor & Customer Master)</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              id="ssm120-search"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1) }}
              placeholder={tab === "vendor" ? "ค้นหารหัส, ชื่อ, ที่อยู่เจ้าหนี้..." : "ค้นหารหัส, ชื่อ, เลขผู้เสียภาษีลูกค้า..."}
              className="pl-8 h-8 text-xs w-60 bg-slate-50/50"
            />
          </div>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={refreshData}>
            <RefreshCw className={cn("h-3.5 w-3.5 text-slate-500", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Tabs & Buttons bar */}
      <div className="flex flex-col sm:flex-row gap-2 justify-between items-stretch sm:items-center shrink-0">
        {/* Tab selection */}
        <div className="flex border rounded-lg overflow-hidden bg-white shadow-sm self-start">
          <button
            id="ssm120-tab-vendor"
            onClick={() => setTab("vendor")}
            className={cn(
              "px-4 py-2 text-xs font-semibold flex items-center gap-2 border-r transition-all",
              tab === "vendor"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-slate-600 hover:bg-slate-50"
            )}
          >
            🏢 เจ้าหนี้ / ผู้จำหน่าย (Vendor)
            <Badge variant={tab === "vendor" ? "outline" : "secondary"} className={cn("ml-1 font-mono text-[9px] px-1.5 py-0", tab === "vendor" && "border-white text-white")}>
              {tab === "vendor" ? total.toLocaleString() : "..."}
            </Badge>
          </button>
          <button
            id="ssm120-tab-customer"
            onClick={() => setTab("customer")}
            className={cn(
              "px-4 py-2 text-xs font-semibold flex items-center gap-2 transition-all",
              tab === "customer"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-slate-600 hover:bg-slate-50"
            )}
          >
            👤 ลูกหนี้ / ลูกค้า (Customer)
            <Badge variant={tab === "customer" ? "outline" : "secondary"} className={cn("ml-1 font-mono text-[9px] px-1.5 py-0", tab === "customer" && "border-white text-white")}>
              {tab === "customer" ? total.toLocaleString() : "..."}
            </Badge>
          </button>
        </div>

        {/* Action Buttons panel */}
        <div className="flex items-center gap-1.5 bg-white border p-1 rounded-lg shadow-sm">
          <Button
            size="sm"
            onClick={handleAdd}
            className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
          >
            <Plus className="h-3 w-3 mr-1" />
            เพิ่มรายการ (F1)
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={tab === "vendor" ? !selectedVendor : !selectedCustomer}
            onClick={handleEdit}
            className="h-7 text-xs border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold"
          >
            <Pencil className="h-3 w-3 mr-1 text-slate-500" />
            แก้ไข (F5)
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={tab === "vendor" ? !selectedVendor : !selectedCustomer}
            onClick={() => setDeleteOpen(true)}
            className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 font-semibold"
          >
            <Trash2 className="h-3 w-3 mr-1 text-rose-500" />
            ลบข้อมูล
          </Button>
        </div>
      </div>

      {/* Main Split Content: List Table | Detail Panel */}
      <div className="flex-1 flex gap-3 overflow-hidden">
        {/* Left Side: Table List */}
        <div className="flex-1 flex flex-col border rounded-lg bg-white shadow-sm overflow-hidden min-w-[300px]">
          <div className="flex-1 overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-slate-50/95 backdrop-blur-sm z-10 border-b">
                {tab === "vendor" ? (
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-5 text-[10px]"></TableHead>
                    <TableHead className="w-24 font-bold text-xs">รหัสเจ้าหนี้</TableHead>
                    <TableHead className="font-bold text-xs">ชื่อภาษาไทย</TableHead>
                    <TableHead className="font-bold text-xs">ที่อยู่ (Address)</TableHead>
                    <TableHead className="w-16 text-center font-bold text-xs">ประเภท</TableHead>
                    <TableHead className="w-20 text-center font-bold text-xs">ผู้ติดต่อ</TableHead>
                    <TableHead className="w-20 text-center font-bold text-xs">สถานะ</TableHead>
                  </TableRow>
                ) : (
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-5 text-[10px]"></TableHead>
                    <TableHead className="w-24 font-bold text-xs">รหัสลูกค้า</TableHead>
                    <TableHead className="font-bold text-xs">ชื่อลูกค้าภาษาไทย</TableHead>
                    <TableHead className="font-bold text-xs">ที่อยู่ (Address)</TableHead>
                    <TableHead className="w-24 font-bold text-xs text-center">พนักงานขาย</TableHead>
                    <TableHead className="w-32 font-bold text-xs text-center">เลขผู้เสียภาษี</TableHead>
                    <TableHead className="w-20 text-center font-bold text-xs">สถานะ</TableHead>
                  </TableRow>
                )}
              </TableHeader>

              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-40 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                        <RefreshCw className="h-6 w-6 animate-spin text-primary" />
                        <span className="text-xs">กำลังเรียกค้นข้อมูลจาก AS/400 (iszdta) ...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : tab === "vendor" ? (
                  vendors.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-40 text-center text-xs text-muted-foreground font-mono">
                        -- ไม่พบข้อมูลเจ้าหนี้ในฐานข้อมูล --
                      </TableCell>
                    </TableRow>
                  ) : (
                    vendors.map((v, idx) => {
                      const isSel = selectedVendor?.vendor_code === v.vendor_code
                      return (
                        <TableRow
                          key={`${v.vendor_code}-${idx}`}
                          onClick={() => setSelectedVendor(v)}
                          className={cn(
                            "cursor-pointer transition-colors border-b text-xs",
                            isSel ? "bg-primary/10 hover:bg-primary/15 font-semibold" : "hover:bg-slate-50/55",
                            v.status !== "A" && !isSel && "opacity-50"
                          )}
                        >
                          <TableCell className="text-center py-2 px-1 text-slate-400 font-mono text-[9px]">
                            {isSel ? "▶" : ""}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-primary py-2">{v.vendor_code}</TableCell>
                          <TableCell className="py-2 truncate max-w-[220px]" title={v.thai_name}>{v.thai_name || "—"}</TableCell>
                          <TableCell className="py-2 text-muted-foreground truncate max-w-[200px]" title={v.addr1}>{v.addr1 || "—"}</TableCell>
                          <TableCell className="text-center py-2 font-mono">{v.vendor_type || "—"}</TableCell>
                          <TableCell className="text-center py-2 font-mono">{v.contact_code || "—"}</TableCell>
                          <TableCell className="text-center py-2">
                            <Badge variant={v.status === "A" ? "active" : "inactive"} className="px-1.5 py-0.5">
                              {v.status === "A" ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )
                ) : (
                  customers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-40 text-center text-xs text-muted-foreground font-mono">
                        -- ไม่พบข้อมูลลูกค้าในฐานข้อมูล --
                      </TableCell>
                    </TableRow>
                  ) : (
                    customers.map((c, idx) => {
                      const isSel = selectedCustomer?.cust_no === c.cust_no
                      return (
                        <TableRow
                          key={`${c.cust_no}-${idx}`}
                          onClick={() => setSelectedCustomer(c)}
                          className={cn(
                            "cursor-pointer transition-colors border-b text-xs",
                            isSel ? "bg-primary/10 hover:bg-primary/15 font-semibold" : "hover:bg-slate-50/55",
                            c.status !== "A" && !isSel && "opacity-50"
                          )}
                        >
                          <TableCell className="text-center py-2 px-1 text-slate-400 font-mono text-[9px]">
                            {isSel ? "▶" : ""}
                          </TableCell>
                          <TableCell className="font-mono font-bold text-primary py-2">{c.cust_no}</TableCell>
                          <TableCell className="py-2 truncate max-w-[220px]" title={c.cust_name_th}>{c.cust_name_th || "—"}</TableCell>
                          <TableCell className="py-2 text-muted-foreground truncate max-w-[200px]" title={c.addr1_th_line1}>{c.addr1_th_line1 || "—"}</TableCell>
                          <TableCell className="text-center py-2 font-mono">{c.salesman_code || "—"}</TableCell>
                          <TableCell className="text-center py-2 font-mono">{c.tax_id || "—"}</TableCell>
                          <TableCell className="text-center py-2">
                            <Badge variant={c.status === "A" ? "active" : "inactive"} className="px-1.5 py-0.5">
                              {c.status === "A" ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Footer */}
          <div className="p-3 bg-slate-50 border-t flex items-center justify-between text-xs text-slate-500 z-10 font-medium">
            <span>แสดง {tab === "vendor" ? vendors.length : customers.length} จาก {total.toLocaleString()} รายการ</span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <Button variant="outline" size="icon" className="h-6 w-6 p-0"
                  onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1 || loading}>
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Button>
                <span className="px-1.5 py-0.5 bg-white border rounded font-mono font-bold text-[10px] text-slate-700">{page} / {totalPages}</span>
                <Button variant="outline" size="icon" className="h-6 w-6 p-0"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages || loading}>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Detail card panel */}
        <div className="w-80 shrink-0 overflow-y-auto">
          {tab === "vendor" ? (
            selectedVendor
              ? <VendorDetail v={selectedVendor} />
              : (
                <div className="flex flex-col items-center justify-center h-48 border border-dashed rounded-lg bg-white/50 text-slate-400 p-6">
                  <Users className="h-8 w-8 opacity-20 mb-2" />
                  <p className="text-xs text-center font-semibold">เลือกรายการจากตาราง</p>
                  <p className="text-[10px] text-center opacity-60">เพื่อดูข้อมูลประวัติผู้ขายเจ้าหนี้</p>
                </div>
              )
          ) : (
            selectedCustomer
              ? <CustomerDetail c={selectedCustomer} />
              : (
                <div className="flex flex-col items-center justify-center h-48 border border-dashed rounded-lg bg-white/50 text-slate-400 p-6">
                  <Users className="h-8 w-8 opacity-20 mb-2" />
                  <p className="text-xs text-center font-semibold">เลือกรายการจากตาราง</p>
                  <p className="text-[10px] text-center opacity-60">เพื่อดูข้อมูลประวัติลูกหนี้ลูกค้า</p>
                </div>
              )
          )}
        </div>
      </div>

      {/* Footer information block */}
      <div className="border-t bg-slate-100/60 p-2 flex items-center justify-between text-[10px] text-slate-500 font-mono rounded shrink-0">
        <div className="flex gap-4">
          <span><b>F1</b> = เพิ่มข้อมูล</span>
          <span><b>F5</b> = แก้ไขข้อมูล</span>
          <span><b>F12</b> = ยกเลิก / ปิดฟอร์ม</span>
        </div>
        <span>AS/400 BIKVM1 & BIKCMX Blueprint</span>
      </div>

      {/* Delete Confirmation Alert Dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600 font-bold text-sm">
              <ShieldAlert className="h-5 w-5" />
              ยืนยันการลบข้อมูล
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-xs py-3">
            <p className="text-slate-600">คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลนี้ออกจากระบบ?</p>
            {tab === "vendor" && selectedVendor && (
              <div className="bg-slate-50 p-2.5 rounded border font-mono">
                <p><b>รหัสเจ้าหนี้:</b> <span className="text-rose-600">{selectedVendor.vendor_code}</span></p>
                <p><b>ชื่อเจ้าหนี้:</b> {selectedVendor.thai_name}</p>
                <p><b>Tax ID:</b> {selectedVendor.tax_id || "—"}</p>
              </div>
            )}
            {tab === "customer" && selectedCustomer && (
              <div className="bg-slate-50 p-2.5 rounded border font-mono">
                <p><b>รหัสลูกค้า:</b> <span className="text-rose-600">{selectedCustomer.cust_no}</span></p>
                <p><b>ชื่อลูกค้า:</b> {selectedCustomer.cust_name_th}</p>
                <p><b>Tax ID:</b> {selectedCustomer.tax_id || "—"}</p>
              </div>
            )}
            <p className="text-red-500 font-semibold mt-2">⚠️ คำเตือน: การกระทำนี้ไม่สามารถย้อนกลับได้ ข้อมูลใน PostgreSQL schema iszdta จะถูกลบถาวร</p>
          </div>
          <DialogFooter className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" size="sm" onClick={() => setDeleteOpen(false)}>ยกเลิก (F12)</Button>
            <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting}>
              {deleting ? "กำลังลบ..." : "ยืนยันการลบข้อมูล"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Vendor Form Dialog */}
      <VendorFormDialog
        open={vendorDialogOpen}
        onOpenChange={setVendorDialogOpen}
        editTarget={editTargetVendor}
        onSuccess={() => {
          refreshData()
          setSelectedVendor(null)
        }}
      />

      {/* Customer Form Dialog */}
      <CustomerFormDialog
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        editTarget={editTargetCustomer}
        onSuccess={() => {
          refreshData()
          setSelectedCustomer(null)
        }}
      />
    </div>
  )
}

// ─────────────────────────────────────────────────
// Vendor Form Dialog Component
// ─────────────────────────────────────────────────
interface VendorFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: VendorRow | null
  onSuccess: () => void
}

function VendorFormDialog({ open, onOpenChange, editTarget, onSuccess }: VendorFormProps) {
  const [form, setForm] = useState<VendorRow>({ ...EMPTY_VENDOR })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({ ...editTarget })
      } else {
        setForm({ ...EMPTY_VENDOR })
      }
    }
  }, [open, editTarget])

  const setStr = (field: keyof VendorRow) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(f => ({ ...f, [field]: e.target.value }))
  }

  const setNum = (field: keyof VendorRow) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(f => ({ ...f, [field]: Number(e.target.value) || 0 }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.vendor_code.trim()) return setError("กรุณาระบุรหัสเจ้าหนี้")
    if (!form.thai_name.trim()) return setError("กรุณาระบุชื่อภาษาไทย")
    
    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm120/vendors/${encodeURIComponent(form.vendor_code)}`
        : `${API}/api/v1/ssm120/vendors`
      const resp = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      })
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}))
        throw new Error(d.detail || `HTTP Error ${resp.status}`)
      }
      onSuccess()
      onOpenChange(false)
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Building2 className="h-5 w-5 text-primary" />
            {isEdit ? `แก้ไขข้อมูลเจ้าหนี้: ${form.vendor_code}` : "เพิ่มผู้จัดจำหน่าย/เจ้าหนี้ใหม่"} (SSM120 - Vendor)
          </DialogTitle>
        </DialogHeader>

        {error && (
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded text-xs border border-rose-200 font-medium">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5 text-xs">
          {/* Section 1: General Info */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <Info className="h-3.5 w-3.5" /> ข้อมูลทั่วไป (General Info)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">รหัสเจ้าหนี้ (VNOVM1) *</label>
                <Input
                  value={form.vendor_code}
                  onChange={setStr("vendor_code")}
                  disabled={isEdit}
                  required
                  maxLength={5}
                  className="h-8 font-mono uppercase"
                  placeholder="เช่น 30001"
                />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ชื่อเจ้าหนี้ (ภาษาไทย) (TNMVM1) *</label>
                <Input
                  value={form.thai_name}
                  onChange={setStr("thai_name")}
                  required
                  maxLength={50}
                  className="h-8"
                />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ชื่อเจ้าหนี้ (ภาษาอังกฤษ) (ENMVM1)</label>
                <Input
                  value={form.eng_name}
                  onChange={setStr("eng_name")}
                  maxLength={35}
                  className="h-8 font-mono"
                />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">สถานะบันทึก (Activity)</label>
                <select value={form.status} onChange={setStr("status")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                  <option value="A">Active (A)</option>
                  <option value="I">Inactive (I)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Address */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" /> ข้อมูลที่อยู่ติดต่อ (Address Details)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-3">
                <label className="block text-muted-foreground mb-1 font-medium">ที่อยู่ บรรทัด 1 (TA1VM1)</label>
                <Input value={form.addr1} onChange={setStr("addr1")} maxLength={50} className="h-8" />
              </div>
              <div className="md:col-span-3">
                <label className="block text-muted-foreground mb-1 font-medium">ที่อยู่ บรรทัด 2 (TA2VM1)</label>
                <Input value={form.addr2} onChange={setStr("addr2")} maxLength={50} className="h-8" />
              </div>
              <div className="md:col-span-3">
                <label className="block text-muted-foreground mb-1 font-medium">ที่อยู่ บรรทัด 3 (TA3VM1)</label>
                <Input value={form.addr3} onChange={setStr("addr3")} maxLength={50} className="h-8" />
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">รหัสไปรษณีย์ (ZIPVM1)</label>
                <Input value={form.zip_code} onChange={setStr("zip_code")} maxLength={5} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">อำเภอ/จังหวัด (AMPVM1)</label>
                <Input value={form.amphur} onChange={setStr("amphur")} maxLength={2} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ภูมิภาค (Region: REGVM1)</label>
                <select value={form.region} onChange={setStr("region")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                  <option value="1">1 - กรุงเทพฯ (BKK)</option>
                  <option value="2">2 - ต่างจังหวัด (Upcountry)</option>
                  <option value="3">3 - ต่างประเทศ (Overseas)</option>
                </select>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">เขตพื้นที่ขาย (Area: AREVM1)</label>
                <Input value={form.area} onChange={setStr("area")} maxLength={1} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">เขตรอง (Sub Area: SUBVM1)</label>
                <Input value={form.sub_area} onChange={setStr("sub_area")} maxLength={1} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">วันที่เริ่มติดต่อ (YYMMDD)</label>
                <Input type="number" value={form.start_date || ""} onChange={setNum("start_date")} className="h-8 font-mono" />
              </div>
            </div>
          </div>

          {/* Section 3: Vendor Classification */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <Tag className="h-3.5 w-3.5" /> การจัดกลุ่มและวิธีสั่งซื้อ (Classification)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ประเภทเจ้าหนี้ (VTPVM1)</label>
                <Input value={form.vendor_type} onChange={setStr("vendor_type")} maxLength={2} className="h-8 font-mono uppercase" placeholder="เช่น AD" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">รหัสผู้ติดต่อ (CPSVM1)</label>
                <Input value={form.contact_code} onChange={setStr("contact_code")} maxLength={4} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">รูปแบบการสั่งซื้อ (Order Type)</label>
                <select value={form.order_type} onChange={setStr("order_type")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                  <option value="P">Phone (โทรศัพท์)</option>
                  <option value="T">Telex</option>
                  <option value="S">Sales</option>
                  <option value="L">Letter (จดหมาย)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 4: Tax & Bank */}
          <div className="space-y-3">
            <h4 className="font-semibold text-primary border-b pb-1 flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5" /> ภาษีหัก ณ ที่จ่าย & ข้อมูลธนาคาร (Tax & Bank Info)
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">เลขประจำตัวผู้เสียภาษี (TAXVM3)</label>
                <Input value={form.tax_id} onChange={setStr("tax_id")} maxLength={13} className="h-8 font-mono" placeholder="13 หลัก" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ประเภทภาษี (TTXVM3)</label>
                <select value={form.tax_type} onChange={setStr("tax_type")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                  <option value="">-- ไม่ระบุ --</option>
                  <option value="1">ภ.ง.ด.3 (บุคคลธรรมดา)</option>
                  <option value="2">ภ.ง.ด.53 (นิติบุคคล)</option>
                </select>
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">อัตราภาษีหัก ณ ที่จ่าย % (VPCVM3)</label>
                <Input type="number" step="0.5" value={form.pct_tax} onChange={setNum("pct_tax")} className="h-8 font-mono" />
              </div>

              <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-muted-foreground mb-1 font-medium">ประเภทเงินได้หัก ณ ที่จ่ายหลัก (TPIVM3)</label>
                  <select value={form.type_income} onChange={setStr("type_income")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                    <option value="">-- ไม่ระบุ --</option>
                    {PT_CODES.map(pt => (
                      <option key={`pt1-${pt.code}`} value={pt.code}>{pt.code} - {pt.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1 font-medium">ประเภทเงินได้หัก ณ ที่จ่ายรอง (TP1VM3)</label>
                  <select value={form.type_income2} onChange={setStr("type_income2")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                    <option value="">-- ไม่ระบุ --</option>
                    {PT_CODES.map(pt => (
                      <option key={`pt2-${pt.code}`} value={pt.code}>{pt.code} - {pt.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-muted-foreground mb-1 font-medium">รหัสธนาคาร (BNKVM3)</label>
                <Input value={form.bank_code} onChange={setStr("bank_code")} maxLength={3} className="h-8 font-mono uppercase" placeholder="เช่น BBL" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">เลขที่บัญชีธนาคาร (BNOVM3)</label>
                <Input value={form.bank_acc_no} onChange={setStr("bank_acc_no")} maxLength={15} className="h-8 font-mono" />
              </div>
              <div>
                <label className="block text-muted-foreground mb-1 font-medium">ผู้รับภาระค่าธรรมเนียมโอน (BNFVM3)</label>
                <select value={form.beneficiary_chg} onChange={setStr("beneficiary_chg")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                  <option value="N">No (ผู้โอนออกให้)</option>
                  <option value="Y">Yes (ผู้รับออกเอง/หักปลายทาง)</option>
                </select>
              </div>
            </div>
          </div>

          <DialogFooter className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>ยกเลิก (F12)</Button>
            <Button type="submit" size="sm" className="bg-primary text-white" disabled={saving}>
              {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล (Save)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ─────────────────────────────────────────────────
// Customer Form Dialog Component
// ─────────────────────────────────────────────────
interface CustomerFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editTarget: CustomerRow | null
  onSuccess: () => void
}

function CustomerFormDialog({ open, onOpenChange, editTarget, onSuccess }: CustomerFormProps) {
  const [form, setForm] = useState<CustomerRow>({ ...EMPTY_CUSTOMER })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isEdit = !!editTarget

  useEffect(() => {
    if (open) {
      setError(null)
      if (editTarget) {
        setForm({ ...editTarget })
      } else {
        setForm({ ...EMPTY_CUSTOMER })
      }
    }
  }, [open, editTarget])

  const setStr = (field: keyof CustomerRow) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(f => ({ ...f, [field]: e.target.value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.cust_no.trim()) return setError("กรุณาระบุรหัสลูกค้า")
    if (!form.cust_name_th.trim()) return setError("กรุณาระบุชื่อภาษาไทย")
    
    setSaving(true)
    setError(null)
    try {
      const url = isEdit
        ? `${API}/api/v1/ssm120/customers/${encodeURIComponent(form.cust_no)}`
        : `${API}/api/v1/ssm120/customers`
      const resp = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      })
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}))
        throw new Error(d.detail || `HTTP Error ${resp.status}`)
      }
      onSuccess()
      onOpenChange(false)
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-6 space-y-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <Users className="h-5 w-5 text-primary" />
            {isEdit ? `แก้ไขข้อมูลลูกค้า: ${form.cust_no}` : "เพิ่มลูกค้า/ลูกหนี้ใหม่"} (SSM120 - Customer)
          </DialogTitle>
        </DialogHeader>

        {error && (
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded text-xs border border-rose-200 font-medium">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Main Form Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-muted-foreground mb-1 font-medium">รหัสลูกค้า (CNOCMX) *</label>
              <Input
                value={form.cust_no}
                onChange={setStr("cust_no")}
                disabled={isEdit}
                required
                maxLength={10}
                className="h-8 font-mono"
                placeholder="เช่น 2406010"
              />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1 font-medium">สถานะบันทึก (Activity)</label>
              <select value={form.status} onChange={setStr("status")} className="w-full h-8 px-2 rounded border border-input bg-background text-xs">
                <option value="A">Active (A)</option>
                <option value="I">Inactive (I)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-muted-foreground mb-1 font-medium">ชื่อลูกค้า (ภาษาไทย) (TNMCMX) *</label>
              <Input
                value={form.cust_name_th}
                onChange={setStr("cust_name_th")}
                required
                maxLength={100}
                className="h-8"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-muted-foreground mb-1 font-medium">ที่อยู่ลูกค้า บรรทัด 1 (TA1CMX)</label>
              <Input value={form.addr1_th_line1} onChange={setStr("addr1_th_line1")} maxLength={80} className="h-8" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-muted-foreground mb-1 font-medium">ที่อยู่ลูกค้า บรรทัด 2 (TA2CMX)</label>
              <Input value={form.addr1_th_line2} onChange={setStr("addr1_th_line2")} maxLength={80} className="h-8" />
            </div>

            <div>
              <label className="block text-muted-foreground mb-1 font-medium">เบอร์โทรศัพท์ (TELCMX)</label>
              <Input value={form.tel_no1} onChange={setStr("tel_no1")} maxLength={20} className="h-8 font-mono" />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1 font-medium">รหัสประเภทลูกค้า (CUSCMX)</label>
              <Input value={form.cust_type} onChange={setStr("cust_type")} maxLength={10} className="h-8 font-mono uppercase" />
            </div>

            <div>
              <label className="block text-muted-foreground mb-1 font-medium">รหัสพนักงานขาย (PSCCMX)</label>
              <Input value={form.salesman_code} onChange={setStr("salesman_code")} maxLength={15} className="h-8 font-mono" />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1 font-medium">เลขประจำตัวผู้เสียภาษี (TAXCMX)</label>
              <Input value={form.tax_id} onChange={setStr("tax_id")} maxLength={20} className="h-8 font-mono" />
            </div>

            <div>
              <label className="block text-muted-foreground mb-1 font-medium">รหัสสาขา (BRNCMX)</label>
              <Input value={form.branch_code} onChange={setStr("branch_code")} maxLength={5} className="h-8 font-mono" />
            </div>
            <div>
              <label className="block text-muted-foreground mb-1 font-medium">บริษัท (Company: CMPCMX)</label>
              <Input value={form.company} onChange={setStr("company")} disabled maxLength={2} className="h-8 font-mono bg-slate-50" />
            </div>
          </div>

          <DialogFooter className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>ยกเลิก (F12)</Button>
            <Button type="submit" size="sm" className="bg-primary text-white" disabled={saving}>
              {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล (Save)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
