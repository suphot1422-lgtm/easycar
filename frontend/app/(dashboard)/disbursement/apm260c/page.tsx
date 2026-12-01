"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, FileText, CheckCircle2, Clock, Building2,
  Trash2, Edit, AlertCircle, X, DollarSign, ListFilter,
  Check, ArrowUpDown, ChevronLeft, ChevronRight, Layers, FileSpreadsheet, Printer,
  ArrowLeft, ArrowRight, Calendar, User, CreditCard, Landmark, CheckSquare, Sparkles, Download,
  ShoppingCart, RotateCcw, Save
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

function toDateComparable(dmy: string): number {
  if (!dmy) return 0
  const parts = dmy.trim().split("/")
  if (parts.length === 3) {
    const dd = parts[0].padStart(2, "0")
    const mm = parts[1].padStart(2, "0")
    const yy = parts[2].length === 4 ? parts[2].slice(2) : parts[2].padStart(2, "0")
    return parseInt(`${yy}${mm}${dd}`, 10)
  }
  return 0
}

function parseNarrativePayee(payeeName: string, existingDocRef?: string): { docRef: string; cleanName: string } {
  if (existingDocRef) return { docRef: existingDocRef, cleanName: payeeName }
  if (!payeeName) return { docRef: "", cleanName: "" }
  const s = payeeName.trim()
  const match = s.match(/^([A-Za-z0-9\u0E00-\u0E7F]{3,16}\d+)\s+(.+)$/)
  if (match) {
    return { docRef: match[1], cleanName: match[2] }
  }
  const parts = s.split(/\s+/)
  if (parts.length >= 2 && /[A-Za-z0-9]/.test(parts[0]) && parts[0].length >= 3) {
    return { docRef: parts[0], cleanName: parts.slice(1).join(" ") }
  }
  return { docRef: "", cleanName: s }
}

function getTodayAS400Date(): string {
  const now = new Date()
  const d = String(now.getDate()).padStart(2, "0")
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const y = String(now.getFullYear()).slice(-2)
  return `${d}/${m}/${y}`
}

// ─── INTERFACES ────────────────────────────────────────────────────────
interface VoucherItem {
  company_code: string
  branch_code?: string
  doc_code: string
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  due_date?: string
  due_date_formatted?: string
  transfer_flag: string
  status: string
  payin_type: string
  dept_code: string
  payee_code: string
  payee_name: string
  doc_ref?: string
  clean_payee_name?: string
  raw_payee_name?: string
  tax_id?: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  cheque_date_formatted?: string
  total_amount: number
  total_tax: number
  net_amount: number
  invoice_count: number
  withholding_tax_flag?: string
  tax_model?: string
  remark?: string
}

interface InvoiceSubfileRow {
  branch_code: string
  dept_code: string
  fiscal_year: number
  invoice_no: string
  po_no?: number | string
  tax_date: string
  currency: string
  amount: number
  balance: number
  amount_to_pay: number
  discount: number
  prepaid: number
  vat_flag: "Y" | "N"
  vat_rate: number
  vat_amount: number
  wht_type_code: string
  wht_type_name: string
  wht_rate: number
  wht_amount: number
  net_amount: number
  selected: boolean
}

// ─── AS/400 ORIGINAL INVOICE SORTING (BIKYM1: IDTYM1 DESC, DNOYM1 ASC) ───
function parseAS400DateComparable(dStr?: string): number {
  if (!dStr) return 0
  const s = String(dStr).trim()
  if (s.includes("/") || s.includes("-")) {
    const parts = s.split(/[\/\-]/)
    if (parts.length === 3) {
      const d = parseInt(parts[0], 10) || 0
      const m = parseInt(parts[1], 10) || 0
      let y = parseInt(parts[2], 10) || 0
      if (y > 2500) y -= 2500
      else if (y > 2000) y -= 2000
      else if (y > 1900) y -= 1900
      return y * 10000 + m * 100 + d
    }
  }
  const n = parseInt(s, 10)
  if (!isNaN(n)) return n
  return 0
}

function sortInvoicesOriginalOrder(a: InvoiceSubfileRow, b: InvoiceSubfileRow): number {
  const dateA = parseAS400DateComparable(a.tax_date)
  const dateB = parseAS400DateComparable(b.tax_date)
  if (dateA !== dateB) {
    return dateB - dateA // วันที่ใบกำกับภาษีล่าสุดขึ้นก่อน (IDTYM1 DESC)
  }
  // เลขที่ใบกำกับภาษีเรียงจากน้อยไปมาก (DNOYM1 ASC)
  return a.invoice_no.localeCompare(b.invoice_no, undefined, { numeric: true })
}

interface GLLine {
  id?: string
  rc_no: number
  sq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  description: string
  cheque_no?: string
  debit: number
  credit: number
  debit_str?: string
  credit_str?: string
  status: string
  link?: string
}

interface LookupData {
  banks: { code: string; name: string; full_label: string; account_code?: string }[]
  vendors: { code: string; name: string; tax_id: string; address1: string; address2: string }[]
  departments: { code: string; name: string }[]
  payin_types: { code: string; name: string; label: string }[]
  accounts: { code: string; name: string; full_label: string }[]
  wht_types: { code: string; name: string; rate: number; label: string }[]
  tax_models?: { code: string; label: string; name?: string; account_code?: string }[]
}

const PAGE_SIZE = 10

const formatDocNo6 = (no: number | string | null | undefined): string => {
  if (!no || no === "0" || Number(no) <= 0) return "-"
  return String(no).trim().padStart(6, "0")
}

interface EditCodeAmountInputProps {
  value: number
  onChange: (val: number) => void
  className?: string
  disabled?: boolean
}

function EditCodeAmountInput({ value, onChange, className, disabled }: EditCodeAmountInputProps) {
  const [isFocused, setIsFocused] = useState(false)
  const [text, setText] = useState("")

  // Formatted string according to AS/400 EDTCDE (e.g. 730,000.00)
  const formattedValue = typeof value === "number" && !isNaN(value)
    ? value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "0.00"

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (disabled) return
    setIsFocused(true)
    setText(value === 0 ? "0.00" : (value ? value.toFixed(2) : "0.00"))
    e.target.select()
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return
    const raw = e.target.value
    setText(raw)
    const cleaned = raw.replace(/,/g, "")
    const num = parseFloat(cleaned)
    if (!isNaN(num)) {
      onChange(num)
    } else if (cleaned === "" || cleaned === "-") {
      onChange(0)
    }
  }

  const handleBlur = () => {
    if (disabled) return
    setIsFocused(false)
    const cleaned = text.replace(/,/g, "")
    const parsed = parseFloat(cleaned)
    const num = isNaN(parsed) ? 0 : parsed
    onChange(num)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur()
    }
  }

  return (
    <Input
      type="text"
      disabled={disabled}
      value={isFocused ? text : formattedValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={className}
    />
  )
}

export default function APM260CPage() {
  const router = useRouter()

  // ── View Modes: list | form (APM136 Pattern) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formTab, setFormTab] = useState<"invoices" | "gl">("invoices")
  const [isEditMode, setIsEditMode] = useState(false)
  const [saving, setSaving] = useState(false)

  // ── List View States ──
  const [vouchers, setVouchers] = useState<VoucherItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedVoucherNo, setSelectedVoucherNo] = useState<number | null>(null)
  const [selectedVoucher, setSelectedVoucher] = useState<VoucherItem | null>(null)

  // ── Filters (Balanced 2-Row Layout) ──
  const [searchQuery, setSearchQuery] = useState("")
  const [companyFilter, setCompanyFilter] = useState<string>("99")
  const [branchFilter, setBranchFilter] = useState<string>("ALL")
  const [vendorFilter, setVendorFilter] = useState<string>("")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [deptFilter, setDeptFilter] = useState<string>("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => {
    const today = new Date()
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `01/${m}/${y}`
  })
  const [dateTo, setDateTo] = useState<string>(() => {
    const today = new Date()
    const d = String(today.getDate()).padStart(2, "0")
    const m = String(today.getMonth() + 1).padStart(2, "0")
    const y = String(today.getFullYear()).slice(-2)
    return `${d}/${m}/${y}`
  })
  const [page, setPage] = useState(1)

  // ── Lookups Data ──
  const [lookups, setLookups] = useState<LookupData>({
    banks: [],
    vendors: [],
    departments: [],
    payin_types: [],
    accounts: [],
    wht_types: [],
    tax_models: []
  })

  // ── F4 Prompt Lookup Dialog State ──
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<"vendor" | "bank" | "dept" | "account" | "filterVendor">("vendor")

  // ── Print Dialog State ──
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)

  // ── Form State: Card 1 ข้อมูลหัวเอกสาร (SCRN01 matching AS/400 SCRN01 100%) ──
  const [formHeader, setFormHeader] = useState({
    doc_code: "176", // 176 = ตั้งเบิกเจ้าหนี้ (Credit), 177 = จ่ายสด (Cash)
    company_code: "99",
    branch_code: "00",
    dept_code: "01",
    voucher_no: 0,
    voucher_date: getTodayAS400Date(),
    payee_code: "",
    payee_name: "",
    vendor_branch_name: "",
    tax_inv_no: "",
    due_date: "",
    bank_code: "SCB",
    bank_name: "",
    withholding_tax_flag: "N" as "Y" | "N",
    tax_model: "B" as "A" | "B" | "C" | "D",
    payin_type: "L" as "L" | "U",
    tax_id: "",
    address1: "",
    address2: "",
    address3: "",
    address4: "",
    gl_description: "จัดทำใบอนุมัติการจ่ายเงินอ้างถึงใบกำกับภาษี",
    link_code: "N",
    status: "A",
    transfer_status: "N"
  })

  const isCancelledDoc = isEditMode && (formHeader.status === "I" || formHeader.status === "C")
  const isTransferredLocked = isEditMode && formHeader.transfer_status === "Y"
  const isReadOnlyDoc = isCancelledDoc || isTransferredLocked

  // ── Inline Soft-Red Alert Banner & Input Highlight States (No Browser alert/confirm) ──
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [cancelTargetVoucherNo, setCancelTargetVoucherNo] = useState<number | null>(null)



  // ── Form State: Card 2 รายการใบกำกับภาษีที่จะตัดจ่าย (AS/400 SCRDA01) ──
  const [subfileInvoices, setSubfileInvoices] = useState<InvoiceSubfileRow[]>([])
  const [loadingSubfile, setLoadingSubfile] = useState(false)

  // ── Available Pending Invoices Pool & Dialog (โหมดแก้ไข: คืนค่าเมื่อลบ & เพิ่มใหม่) ──
  const [availablePendingInvoices, setAvailablePendingInvoices] = useState<InvoiceSubfileRow[]>([])
  const [addInvoiceDialogOpen, setAddInvoiceDialogOpen] = useState(false)
  const [dialogSelectedInvNos, setDialogSelectedInvNos] = useState<Set<string>>(new Set())
  const [dialogSearchText, setDialogSearchText] = useState("")

  // ── GL Accounting Lines (Auto-Balanced matching SCRDA02 / SCRCT02 / SCRN05) ──
  const [glLines, setGlLines] = useState<GLLine[]>([])
  const [isGlCustomized, setIsGlCustomized] = useState(false)
  const [targetGlLineId, setTargetGlLineId] = useState<string | null>(null)
  const [glSearchText, setGlSearchText] = useState("")

  // ─── LOAD INITIAL DATA ──────────────────────────────────────────────
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/lookups`)
      if (res.ok) {
        const data = await res.json()
        setLookups({
          banks: data.banks || [],
          vendors: data.vendors || [],
          departments: data.departments || [],
          payin_types: data.payin_types || [],
          accounts: data.accounts || [],
          wht_types: data.wht_types || [],
          tax_models: data.tax_models || [],
        })
      }
    } catch (e) {
      console.error("Error fetching lookups:", e)
    }
  }, [])

  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      params.append("page", "1")
      params.append("page_size", "200")
      if (companyFilter !== "ALL") params.append("company", companyFilter)
      if (branchFilter !== "ALL") params.append("branch", branchFilter)
      if (vendorFilter.trim()) params.append("vendor", vendorFilter.trim())
      if (searchQuery.trim()) params.append("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบขออนุมัติการจ่ายเงินได้")
      const data = await res.json()
      const items = (data.items || []).map((v: any) => {
        const parsed = parseNarrativePayee(v.payee_name || "", v.doc_ref)
        return {
          ...v,
          doc_ref: parsed.docRef,
          clean_payee_name: parsed.cleanName,
        }
      })
      setVouchers(items)
      if (items.length > 0 && selectedVoucherNo === null) {
        setSelectedVoucherNo(items[0].voucher_no)
        setSelectedVoucher(items[0])
      }
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [companyFilter, branchFilter, vendorFilter, searchQuery, selectedVoucherNo])

  const selectedFilterVendorName = useMemo(() => {
    if (!vendorFilter.trim()) return ""
    const v = lookups.vendors.find(x => x.code.toLowerCase() === vendorFilter.trim().toLowerCase())
    return v ? v.name : ""
  }, [vendorFilter, lookups.vendors])

  useEffect(() => {
    fetchLookups()
    fetchVouchers()
  }, [fetchLookups, fetchVouchers])

  // ─── FETCH SUBFILE INVOICES (ดึงรายการที่จะตัด Enter) ────────────────
  const fetchSubfileInvoices = useCallback(async (vendorCodeOverride?: string) => {
    const targetVendor = (typeof vendorCodeOverride === "string" ? vendorCodeOverride : formHeader.payee_code || "").trim()
    if (!targetVendor) {
      setSubfileInvoices([])
      return
    }
    setLoadingSubfile(true)
    try {
      const excludeParam = isEditMode && formHeader.voucher_no > 0 ? `&exclude_voucher_no=${formHeader.voucher_no}` : ""
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vendors/${targetVendor}/pending-invoices?company=${formHeader.company_code}&branch=${formHeader.branch_code}${excludeParam}`)
      if (res.ok) {
        const d = await res.json()
        const defCode = (d.default_income_type || "").trim()
        const hasWht = Boolean(defCode)
        const targetWhtFlag: "Y" | "N" = hasWht ? "Y" : "N"
        const defFound = lookups.wht_types?.find(t => t.code === defCode)
        const defName = defFound ? defFound.name : ""
        const defRate = targetWhtFlag === "Y" && defFound ? (defFound.rate || 0) : (targetWhtFlag === "Y" ? (d.default_wht_rate || 0) : 0)

        setFormHeader(prev => ({
          ...prev,
          payee_name: d.vendor_name || prev.payee_name,
          tax_id: d.tax_id || prev.tax_id,
          address1: d.address1 || prev.address1,
          address2: d.address2 || prev.address2,
          bank_code: d.bank_code || prev.bank_code,
          withholding_tax_flag: targetWhtFlag,
        }))

        const invs = (d.invoices || []).map((inv: any) => {
          const amt = inv.balance || inv.amount || 0
          const typeCode = defCode
          const typeName = defName
          const whtRate = defRate

          return {
            branch_code: inv.branch_code || "00",
            dept_code: inv.dept_code || formHeader.dept_code || "01",
            fiscal_year: inv.fiscal_year || 26,
            invoice_no: inv.invoice_no,
            po_no: inv.po_no,
            tax_date: inv.tax_date,
            currency: inv.currency || "BHT",
            amount: inv.amount,
            balance: amt,
            amount_to_pay: 0,
            discount: 0,
            prepaid: 0,
            vat_flag: (inv.vat_flag === "N" ? "N" : "Y") as "Y" | "N",
            vat_rate: 7.0,
            vat_amount: 0,
            wht_type_code: typeCode,
            wht_type_name: typeName,
            wht_rate: whtRate,
            wht_amount: 0,
            net_amount: 0,
            selected: false
          }
        })
        setSubfileInvoices(invs.sort(sortInvoicesOriginalOrder))
      } else {
        console.error("Failed to load pending invoices")
      }
    } catch (e) {
      console.error("Error loading pending invoices:", e)
    } finally {
      setLoadingSubfile(false)
    }
  }, [formHeader.company_code, formHeader.branch_code, formHeader.dept_code, formHeader.payee_code, formHeader.withholding_tax_flag, formHeader.tax_model, lookups.wht_types])

  // ── Auto-load pending invoices when vendor is selected or changed ──
  useEffect(() => {
    if (viewMode === "form" && !isEditMode && formHeader.payee_code.trim()) {
      fetchSubfileInvoices(formHeader.payee_code)
    } else if (viewMode === "form" && !isEditMode && !formHeader.payee_code.trim()) {
      setSubfileInvoices([])
    }
  }, [formHeader.payee_code, formHeader.branch_code, viewMode, isEditMode, fetchSubfileInvoices])

  // ── คำนวณฐานภาษีและ ภ.ง.ด. ตามสูตร AS/400 APM260 (ถอด VAT ออกก่อนเมื่อ vat_flag = 'Y') ──
  const calcWhtBase = (gross: number, vatFlag?: string, vatRate: number = 7): number => {
    if (gross <= 0) return 0
    if (vatFlag === "N") return Math.round(gross * 100) / 100
    const divisor = 1 + (vatRate > 0 ? vatRate : 7) / 100
    return Math.round((gross / divisor) * 100) / 100
  }

  const calcWhtAmount = (gross: number, whtRate: number, vatFlag?: string, vatRate: number = 7): number => {
    if (gross <= 0 || whtRate <= 0) return 0
    const base = calcWhtBase(gross, vatFlag, vatRate)
    return Math.round((base * whtRate / 100) * 100) / 100
  }

  // ── Toggle Single Invoice Selection (เลือก S) ──
  const toggleSelectInvoice = (invNo: string) => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.invoice_no === invNo) {
        const nextSelected = !inv.selected
        const nextPayAmt = nextSelected
          ? (inv.amount_to_pay > 0 ? inv.amount_to_pay : inv.balance)
          : 0
        const gross = nextPayAmt - (inv.discount || 0) - (inv.prepaid || 0)
        const vat = inv.vat_flag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
        const isWht = formHeader.withholding_tax_flag === "Y"
        const rate = isWht && inv.wht_type_code && inv.wht_type_code !== "99" ? (inv.wht_rate || 0) : 0
        const wht = isWht && inv.wht_type_code && inv.wht_type_code !== "99"
          ? calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
          : 0
        const net = gross - wht
        return {
          ...inv,
          selected: nextSelected,
          amount_to_pay: nextPayAmt,
          vat_amount: vat,
          wht_amount: wht,
          net_amount: net
        }
      }
      return inv
    }))
  }

  // ── Select All Invoices ──
  const handleSelectAllInvoices = () => {
    setSubfileInvoices(prev => prev.map(inv => {
      const nextPayAmt = inv.amount_to_pay > 0 ? inv.amount_to_pay : inv.balance
      const gross = nextPayAmt - (inv.discount || 0) - (inv.prepaid || 0)
      const vat = inv.vat_flag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
      const isWht = formHeader.withholding_tax_flag === "Y"
      const rate = isWht && inv.wht_type_code && inv.wht_type_code !== "99" ? (inv.wht_rate || 0) : 0
      const wht = isWht && inv.wht_type_code && inv.wht_type_code !== "99"
        ? calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
        : 0
      const net = gross - wht
      return {
        ...inv,
        selected: true,
        amount_to_pay: nextPayAmt,
        vat_amount: vat,
        wht_amount: wht,
        net_amount: net
      }
    }))
  }

  // ── Deselect All Invoices ──
  const handleDeselectAllInvoices = () => {
    setSubfileInvoices(prev => prev.map(inv => ({
      ...inv,
      selected: false,
      amount_to_pay: 0,
      vat_amount: 0,
      wht_amount: 0,
      net_amount: 0
    })))
  }

  // ── Change Withholding Tax Flag (Y/N) ──
  const handleWithholdingTaxFlagChange = (flag: "Y" | "N") => {
    setFormHeader(p => ({ ...p, withholding_tax_flag: flag }))
    setSubfileInvoices(prev => prev.map(inv => {
      const gross = (inv.amount_to_pay || 0) - (inv.discount || 0) - (inv.prepaid || 0)
      const isWht = flag === "Y"
      let rate = 0
      let wht = 0
      if (isWht && inv.wht_type_code && inv.wht_type_code !== "99") {
        const found = lookups.wht_types?.find(t => t.code === inv.wht_type_code)
        rate = found ? found.rate : (inv.wht_rate || 0)
        wht = calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
      }
      const net = gross - wht
      return {
        ...inv,
        wht_rate: rate,
        wht_amount: wht,
        net_amount: net
      }
    }))
  }

  // ── Change Tax Model (A/B/C/D) ──
  const handleTaxModelChange = (model: "A" | "B" | "C" | "D") => {
    setFormHeader(p => ({ ...p, tax_model: model }))
    if (formHeader.withholding_tax_flag === "Y") {
      setSubfileInvoices(prev => prev.map(inv => {
        const gross = (inv.amount_to_pay || 0) - (inv.discount || 0) - (inv.prepaid || 0)
        const found = lookups.wht_types?.find(t => t.code === inv.wht_type_code)
        const rate = inv.wht_type_code && inv.wht_type_code !== "99"
          ? (found ? found.rate : (model === "A" ? 3.0 : 5.0))
          : 0
        const wht = inv.wht_type_code && inv.wht_type_code !== "99"
          ? calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
          : 0
        const net = gross - wht
        return {
          ...inv,
          wht_rate: rate,
          wht_amount: wht,
          net_amount: net
        }
      }))
    }
  }

  // ── Update row WHT Type (02 ค่าบริการ, 01 ค่าจ้าง, etc. - AS/400 SCRN03 Image 4) ──
  const handleUpdateRowWhtType = (invNo: string, typeCode: string) => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.invoice_no === invNo) {
        const found = lookups.wht_types?.find(t => t.code === typeCode)
        const typeName = found ? found.name : ""
        const rate = (!typeCode || typeCode === "99") ? 0 : (found ? found.rate : 0)
        const gross = inv.amount_to_pay - (inv.discount || 0) - (inv.prepaid || 0)
        const isWht = formHeader.withholding_tax_flag === "Y"
        const wht = isWht && typeCode && typeCode !== "99"
          ? calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
          : 0
        const net = gross - wht
        return {
          ...inv,
          wht_type_code: typeCode,
          wht_type_name: typeName,
          wht_rate: rate,
          wht_amount: wht,
          net_amount: net
        }
      }
      return inv
    }))
  }

  // ── Update row amounts ──
  const handleUpdateRowAmount = (invNo: string, payAmt: number, disc: number = 0, prep: number = 0) => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.invoice_no === invNo) {
        const gross = payAmt - disc - prep
        const vat = inv.vat_flag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
        const rate = (!inv.wht_type_code || inv.wht_type_code === "99") ? 0 : (inv.wht_rate || 0)
        const wht = formHeader.withholding_tax_flag === "Y" && inv.wht_type_code && inv.wht_type_code !== "99"
          ? calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
          : 0
        const net = gross - wht
        return {
          ...inv,
          amount_to_pay: payAmt,
          discount: disc,
          prepaid: prep,
          vat_amount: vat,
          wht_amount: wht,
          net_amount: net,
          selected: payAmt > 0
        }
      }
      return inv
    }))
  }

  // ── Update row VAT (Y/N) ──
  const handleUpdateRowVat = (invNo: string, vatFlag: "Y" | "N") => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.invoice_no === invNo) {
        const gross = inv.amount_to_pay - inv.discount - inv.prepaid
        const vat = vatFlag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
        const isWht = formHeader.withholding_tax_flag === "Y"
        const rate = (!inv.wht_type_code || inv.wht_type_code === "99") ? 0 : (inv.wht_rate || 0)
        const wht = isWht && inv.wht_type_code && inv.wht_type_code !== "99"
          ? calcWhtAmount(gross, rate, vatFlag, inv.vat_rate)
          : 0
        const net = gross - wht
        return {
          ...inv,
          vat_flag: vatFlag,
          vat_amount: vat,
          wht_amount: wht,
          net_amount: net
        }
      }
      return inv
    }))
  }

  // ── Handle Delete Invoice Row in Edit Mode (ลบออกจากตารางทันทีและคืนค่าไปที่ปุ่ม "+ เพิ่มใหม่" โดยไม่มีหน้าต่างคำเตือนบล็อก) ──
  const handleDeleteInvoiceRow = (invNo: string) => {
    if (isReadOnlyDoc) return
    setFormError(null)
    setErrorField(null)
    const targetInv = subfileInvoices.find(i => i.invoice_no === invNo)
    if (targetInv) {
      // 1. นำออกจากรายการที่จะตัดจ่ายในตารางทันที
      setSubfileInvoices(prev => prev.filter(i => i.invoice_no !== invNo))
      // 2. คืนค่ากลับไปที่ pool โดยจัดเรียงตามลำดับเดิม (เพื่อให้กดปุ่ม "+ เพิ่มใหม่" เรียกกลับมาตามลำดับเดิมได้ทันที)
      setAvailablePendingInvoices(prev => {
        const filtered = prev.filter(p => p.invoice_no !== invNo)
        const updated = [
          ...filtered,
          {
            ...targetInv,
            selected: false,
            amount_to_pay: 0,
            vat_amount: 0,
            wht_amount: 0,
            net_amount: 0
          }
        ]
        return updated.sort(sortInvoicesOriginalOrder)
      })
    }
  }

  // ── Filtered Available Invoices for Add Dialog (ไม่รวมรายการที่อยู่ในตารางแล้ว และเรียงตามลำดับ AS/400 เดิมเสมอ) ──
  const filteredAvailableInvoices = useMemo(() => {
    const currentInvNos = new Set(subfileInvoices.map(s => s.invoice_no))
    const eligible = availablePendingInvoices.filter(a => !currentInvNos.has(a.invoice_no))
    const sorted = [...eligible].sort(sortInvoicesOriginalOrder)
    if (!dialogSearchText.trim()) return sorted
    const q = dialogSearchText.trim().toLowerCase()
    return sorted.filter(inv =>
      inv.invoice_no.toLowerCase().includes(q) ||
      inv.dept_code.toLowerCase().includes(q) ||
      (inv.tax_date || "").includes(q)
    )
  }, [availablePendingInvoices, subfileInvoices, dialogSearchText])

  const handleOpenAddInvoicesDialog = async () => {
    setDialogSelectedInvNos(new Set())
    setDialogSearchText("")

    // หาก pool ยังว่าง ให้ลองดึง pending invoices ล่าสุดจาก API
    const vendorCode = formHeader.payee_code.trim()
    if (vendorCode && availablePendingInvoices.length === 0) {
      try {
        const excludeParam = isEditMode && formHeader.voucher_no > 0 ? `&exclude_voucher_no=${formHeader.voucher_no}` : ""
        const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vendors/${vendorCode}/pending-invoices?company=${formHeader.company_code}&branch=${formHeader.branch_code}${excludeParam}`)
        if (res.ok) {
          const data = await res.json()
          if (data && data.invoices) {
            const currentInvNos = new Set(subfileInvoices.map(s => s.invoice_no))
            const unlinked = (data.invoices || []).filter((i: any) => !currentInvNos.has(i.invoice_no))
            const mapped = unlinked.map((i: any) => ({
              branch_code: i.branch_code || "00",
              dept_code: i.dept_code || formHeader.dept_code || "01",
              fiscal_year: i.fiscal_year || 26,
              invoice_no: i.invoice_no,
              po_no: i.po_no,
              tax_date: i.tax_date || formHeader.voucher_date || getTodayAS400Date(),
              currency: i.currency || "BHT",
              amount: i.amount || 0,
              balance: i.balance || i.amount || 0,
              amount_to_pay: 0,
              discount: 0,
              prepaid: 0,
              vat_flag: (i.vat_flag === "N" ? "N" : "Y") as "Y" | "N",
              vat_rate: 7,
              vat_amount: 0,
              wht_type_code: "",
              wht_type_name: "",
              wht_rate: 0,
              wht_amount: 0,
              net_amount: 0,
              selected: false
            }))
            setAvailablePendingInvoices(mapped.sort(sortInvoicesOriginalOrder))
          }
        }
      } catch (err) {
        console.error("Error refreshing pending invoices for add dialog:", err)
      }
    }
    setAddInvoiceDialogOpen(true)
  }

  const handleToggleDialogInv = (invNo: string) => {
    setDialogSelectedInvNos(prev => {
      const next = new Set(prev)
      if (next.has(invNo)) {
        next.delete(invNo)
      } else {
        next.add(invNo)
      }
      return next
    })
  }

  const handleSelectAllDialogInvs = (list: InvoiceSubfileRow[]) => {
    setDialogSelectedInvNos(new Set(list.map(e => e.invoice_no)))
  }

  const handleDeselectAllDialogInvs = () => {
    setDialogSelectedInvNos(new Set())
  }

  const handleConfirmAddInvoices = () => {
    if (dialogSelectedInvNos.size === 0) {
      return
    }
    setFormError(null)
    setErrorField(null)

    const newlyAdded: InvoiceSubfileRow[] = []
    availablePendingInvoices.forEach(inv => {
      if (dialogSelectedInvNos.has(inv.invoice_no)) {
        const amt = inv.balance || inv.amount || 0
        const isWht = formHeader.withholding_tax_flag === "Y"
        const typeCode = inv.wht_type_code || (isWht ? "02" : "")
        const found = lookups.wht_types?.find(t => t.code === typeCode)
        const typeName = found ? found.name : inv.wht_type_name
        const rate = isWht ? (found ? found.rate : (inv.wht_rate || 3)) : 0
        const gross = amt - (inv.discount || 0) - (inv.prepaid || 0)
        const vat = inv.vat_flag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
        const wht = isWht && typeCode && typeCode !== "99"
          ? calcWhtAmount(gross, rate, inv.vat_flag, inv.vat_rate)
          : 0
        const net = gross - wht

        newlyAdded.push({
          ...inv,
          selected: true,
          amount_to_pay: amt,
          vat_amount: vat,
          wht_type_code: typeCode,
          wht_type_name: typeName,
          wht_rate: rate,
          wht_amount: wht,
          net_amount: net
        })
      }
    })

    // เพิ่มเข้าไปในรายการ subfileInvoices และจัดเรียงตามลำดับเดิม (ไม่ใช่ไปต่อท้ายสุด)
    setSubfileInvoices(prev => {
      const combined = [...prev, ...newlyAdded]
      return combined.sort(sortInvoicesOriginalOrder)
    })
    setAvailablePendingInvoices(prev => prev.filter(p => !dialogSelectedInvNos.has(p.invoice_no)))
    setAddInvoiceDialogOpen(false)
  }

  // ─── TOTALS CALCULATION (FORM) ───────────────────────────────────────
  const totals = useMemo(() => {
    const selected = subfileInvoices.filter(i => i.selected)
    const gross = selected.reduce((sum, item) => sum + (item.amount_to_pay || 0), 0)
    const discount = selected.reduce((sum, item) => sum + (item.discount || 0), 0)
    const prepaid = selected.reduce((sum, item) => sum + (item.prepaid || 0), 0)
    const vat = selected.reduce((sum, item) => sum + (item.vat_amount || 0), 0)
    const wht = formHeader.withholding_tax_flag === "Y"
      ? selected.reduce((sum, item) => sum + (item.wht_amount || 0), 0)
      : 0
    const net = gross - discount - prepaid - wht
    return { gross, discount, prepaid, vat, wht, net }
  }, [subfileInvoices, formHeader.withholding_tax_flag])

  // ─── AUTO-GENERATE & SYNC GL LINES (AS/400 SCRDA02 / SCRCT02 / SCRN05 matching Image 4) ──
  useEffect(() => {
    if (viewMode !== "form" || isReadOnlyDoc) return

    const totalGross = totals.gross
    const net = totals.net
    const wht = totals.wht

    if (totalGross === 0 && net === 0) {
      if (!isGlCustomized) {
        setGlLines([])
      }
      return
    }

    // ดึงรหัสบัญชี WHT ตามตาราง BIKCDE (CIDCDE='AV', CNOCDE=A/B/C/D) ของ AS/400 APM260 (L3815-3825)
    const defaultWhtAccMap: Record<string, { code: string; name: string }> = {
      A: { code: "5-8-02-00", name: "ภาษีหัก ณ.ที่จ่าย (ภงด.3)" },
      B: { code: "5-8-03-00", name: "ภาษีหัก ณ.ที่จ่าย (ภงด.53)" },
      C: { code: "5-8-01-00", name: "ภาษีหัก ณ ที่จ่าย (ภงด.1)" },
      D: { code: "5-8-04-00", name: "ภาษีหัก ณ ที่จ่าย (ภงด.2)" },
    }
    const mdl = formHeader.tax_model || "B"
    const matchedTaxModel = lookups.tax_models?.find(t => t.code === mdl)
    const whtAccountCode = matchedTaxModel?.account_code || defaultWhtAccMap[mdl]?.code || "5-8-03-00"
    const whtAccountName = matchedTaxModel?.name || defaultWhtAccMap[mdl]?.name || "ภาษีหัก ณ.ที่จ่าย (ภงด.53)"

    const matchedBank = lookups.banks.find(b => b.code === formHeader.bank_code)
    const bankAccount = matchedBank?.account_code || (formHeader.bank_code === "SCB" ? "0-2-13-10" : "0-2-50-00")
    const bankName = matchedBank?.name || formHeader.bank_name || "C/A-ไทยพาณิชย์"
    const bankDesc = bankName.slice(0, 15)

    const WHT_ACC_SET = new Set(["5-8-01-00", "5-8-02-00", "5-8-03-00", "5-8-04-00", "2-1-31-00"])
    const isWhtLine = (g: GLLine) =>
      WHT_ACC_SET.has((g.account_code || "").trim()) || Boolean(g.description && g.description.includes("ภาษีหัก"))

    setGlLines(prev => {
      // หากยังไม่มีรายการบัญชี ให้สร้างรายการมาตรฐานเริ่มต้น
      if (prev.length === 0) {
        const lines: GLLine[] = [
          {
            id: `gl-auto-1-${Date.now()}`,
            rc_no: 1,
            sq_no: 1,
            prefix_code: `${formHeader.branch_code}-${formHeader.dept_code || "01"}`,
            account_code: "5-3-01-00",
            account_name: "เจ้าหนี้การค้า-รถยนต์",
            description: "เจ้าหนี้การค้า",
            cheque_no: "",
            debit: totalGross || net,
            credit: 0,
            status: "A",
            link: formHeader.link_code || "N"
          }
        ]

        if (wht > 0) {
          lines.push({
            id: `gl-auto-2-${Date.now()}`,
            rc_no: 2,
            sq_no: 2,
            prefix_code: `${formHeader.branch_code}-00`,
            account_code: whtAccountCode,
            account_name: whtAccountName,
            description: whtAccountName,
            cheque_no: "",
            debit: 0,
            credit: wht,
            status: "A",
            link: formHeader.link_code || "N"
          })
        }

        lines.push({
          id: `gl-auto-${lines.length + 1}-${Date.now()}`,
          rc_no: lines.length + 1,
          sq_no: lines.length + 1,
          prefix_code: `${formHeader.branch_code}-00`,
          account_code: bankAccount,
          account_name: bankName,
          description: bankDesc,
          cheque_no: "",
          debit: 0,
          credit: net,
          status: "A",
          link: formHeader.link_code || "N"
        })

        return lines
      }

      // หากมีรายการบัญชีอยู่แล้ว (โหลดจาก DB หรือสร้างไว้):
      // ซิงค์ยอดเดบิต เจ้าหนี้การค้า, เครดิต ภาษีหัก ณ ที่จ่าย (ตามประเภท ภ.ง.ด. AV), และเครดิต ธนาคาร (ตามธนาคาร BK) เสมอ
      const hasWhtLine = prev.some(isWhtLine)

      // หาตำแหน่งบรรทัดเดบิตหลัก (เจ้าหนี้การค้า) และเครดิตหลัก (ธนาคาร)
      const firstDebitIdx = prev.findIndex(g => g.debit > 0 || (g.credit === 0 && (g.account_code.startsWith("5-") || g.account_code.startsWith("2-1-01"))))
      const firstBankCreditIdx = prev.findIndex(g => g.credit > 0 && !isWhtLine(g))

      let updated = prev.map((g, idx) => {
        // บรรทัดเดบิตเจ้าหนี้การค้า
        if (idx === firstDebitIdx) {
          return {
            ...g,
            debit: totalGross || net,
            debit_str: undefined
          }
        }
        // บรรทัดภาษีหัก ณ ที่จ่าย (ซิงค์รหัสบัญชีตาม ประเภท ภ.ง.ด. A/B/C/D ใน BIKCDE AV)
        if (isWhtLine(g)) {
          return {
            ...g,
            ...(isGlCustomized ? {} : {
              account_code: whtAccountCode,
              account_name: whtAccountName,
              description: whtAccountName,
            }),
            credit: wht,
            credit_str: undefined
          }
        }
        // บรรทัดเครดิตธนาคาร (ซิงค์รหัสบัญชีและชื่อบัญชีตาม ธนาคาร * ที่เลือกใน BIKCDE BK)
        if (idx === firstBankCreditIdx) {
          return {
            ...g,
            ...(isGlCustomized ? {} : {
              account_code: bankAccount,
              account_name: bankName,
              description: bankDesc,
            }),
            credit: net,
            credit_str: undefined
          }
        }
        return g
      })

      // หากมีภาษีหัก ณ ที่จ่าย แต่ยังไม่มีบรรทัด WHT ให้แทรกเข้ามาก่อนบรรทัดธนาคาร
      if (wht > 0 && !hasWhtLine) {
        const whtLine: GLLine = {
          id: `gl-auto-wht-${Date.now()}`,
          rc_no: updated.length + 1,
          sq_no: updated.length + 1,
          prefix_code: `${formHeader.branch_code}-00`,
          account_code: whtAccountCode,
          account_name: whtAccountName,
          description: whtAccountName,
          cheque_no: "",
          debit: 0,
          credit: wht,
          status: "A",
          link: formHeader.link_code || "N"
        }
        if (updated.length >= 2) {
          updated.splice(updated.length - 1, 0, whtLine)
        } else {
          updated.push(whtLine)
        }
        updated = updated.map((g, idx) => ({ ...g, rc_no: idx + 1, sq_no: idx + 1 }))
      } else if (wht === 0 && hasWhtLine && !isGlCustomized) {
        // ลบบรรทัด WHT ออกหากยอด WHT เป็น 0 และไม่ได้แก้ไขเอง
        updated = updated.filter(g => !isWhtLine(g))
        updated = updated.map((g, idx) => ({ ...g, rc_no: idx + 1, sq_no: idx + 1 }))
      }

      return updated
    })
  }, [viewMode, isReadOnlyDoc, totals.gross, totals.net, totals.wht, formHeader.branch_code, formHeader.dept_code, formHeader.bank_code, formHeader.bank_name, formHeader.tax_model, formHeader.link_code, lookups.banks, lookups.tax_models, isGlCustomized])

  // ─── GL BALANCES & EDIT HELPERS ─────────────────────────────────────
  const glTotals = useMemo(() => {
    const debit = glLines.reduce((s, g) => s + (Number(g.debit) || 0), 0)
    const credit = glLines.reduce((s, g) => s + (Number(g.credit) || 0), 0)
    const diff = Math.round(Math.abs(debit - credit) * 100) / 100
    const isBalanced = diff === 0
    return { debit, credit, diff, isBalanced }
  }, [glLines])

  const displayedGlLines = useMemo(() => {
    if (!glSearchText.trim()) return glLines
    const q = glSearchText.trim().toLowerCase().replace(/-/g, "")
    return glLines.filter(g => {
      const cleanAcc = (g.account_code || "").replace(/-/g, "").toLowerCase()
      const name = (g.account_name || "").toLowerCase()
      const desc = (g.description || "").toLowerCase()
      const prefix = (g.prefix_code || "").toLowerCase()
      const chq = (g.cheque_no || "").toLowerCase()
      return cleanAcc.includes(q) || name.includes(q) || desc.includes(q) || prefix.includes(q) || chq.includes(q)
    })
  }, [glLines, glSearchText])

  const handleAddGlLine = (accountCode = "", accountName = "", description = "") => {
    setIsGlCustomized(true)
    const newId = `gl-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`
    const newLine: GLLine = {
      id: newId,
      rc_no: glLines.length + 1,
      sq_no: glLines.length + 1,
      prefix_code: `${formHeader.branch_code}-${formHeader.dept_code || "00"}`,
      account_code: accountCode,
      account_name: accountName,
      description: description || accountName,
      cheque_no: "",
      debit: 0,
      credit: 0,
      status: "A",
      link: formHeader.link_code || "N"
    }
    setGlLines(prev => [...prev, newLine])
  }

  const handleDeleteGlLine = (lineId: string) => {
    setIsGlCustomized(true)
    setGlLines(prev => {
      const filtered = prev.filter(g => g.id !== lineId)
      return filtered.map((g, idx) => ({
        ...g,
        rc_no: idx + 1,
        sq_no: idx + 1,
      }))
    })
  }

  const handleUpdateGlField = (lineId: string, field: keyof GLLine, value: any) => {
    setIsGlCustomized(true)
    setGlLines(prev => prev.map(g => {
      if (g.id === lineId) {
        return { ...g, [field]: value }
      }
      return g
    }))
  }

  const handleAccountCodeBlur = (lineId: string, inputCode: string) => {
    const clean = inputCode.trim()
    if (!clean) return
    const cleanQ = clean.replace(/-/g, "").toLowerCase()
    const matched = lookups.accounts.find(a =>
      a.code.toLowerCase() === clean.toLowerCase() ||
      a.code.replace(/-/g, "").toLowerCase() === cleanQ
    )
    if (matched) {
      setIsGlCustomized(true)
      setGlLines(prev => prev.map(g => {
        if (g.id === lineId) {
          return {
            ...g,
            account_code: matched.code,
            account_name: matched.name,
            description: g.description ? g.description : matched.name
          }
        }
        return g
      }))
    }
  }

  const openAccountLookupForLine = (lineId?: string) => {
    setTargetGlLineId(lineId || null)
    openLookup("account")
  }

  const handleResetAutoGL = () => {
    setIsGlCustomized(false)
    setGlLines([])
  }

  // ─── F5: คืนค่าใบอนุมัติจ่ายอ้างถึง INVOICE (AS/400 F5 CORRECT PAYMENT VOUCHER) ──
  const handleF5RevertInvoice = () => {
    setFormError(null)
    setErrorField(null)
    if (subfileInvoices.length === 0) {
      fetchSubfileInvoices()
      return
    }

    // Reset selected items to full original balance
    const isWht = formHeader.withholding_tax_flag === "Y"
    setSubfileInvoices(prev => prev.map(inv => {
      const rate = isWht && inv.wht_type_code && inv.wht_type_code !== "99" ? (inv.wht_rate || 0) : 0
      const wht = rate > 0 ? calcWhtAmount(inv.balance, rate, inv.vat_flag, inv.vat_rate) : 0
      return {
        ...inv,
        amount_to_pay: inv.balance,
        discount: 0,
        prepaid: 0,
        vat_amount: inv.vat_flag === "Y" ? Math.round(inv.balance * 7 / 107 * 100) / 100 : 0,
        wht_amount: wht,
        net_amount: inv.balance - wht,
        selected: true
      }
    }))
  }

  // ─── F1: WRITE ลงบัญชีแยกประเภท & บันทึกเอกสาร (AS/400 F1 WRITE G/L) ──
  const handleF1WriteGLAndSave = async () => {
    if (isReadOnlyDoc) return
    setFormError(null)
    setErrorField(null)

    if (!formHeader.payee_code.trim()) {
      setFormError("กรุณาระบุรหัสผู้จำหน่าย / เจ้าหนี้")
      setErrorField("payee_code")
      return
    }

    const selectedInvoices = subfileInvoices.filter(i => i.selected && (i.amount_to_pay || 0) > 0)
    if (selectedInvoices.length === 0) {
      setFormError(
        isEditMode
          ? "กรุณาเลือกรายการใบกำกับภาษีที่จะตัดจ่ายอย่างน้อย 1 รายการ (สามารถกดปุ่ม '+ เพิ่มใหม่' เพื่อเลือกรายการใบกำกับภาษี หรือกด 'ขอยกเลิก (F21)' หากต้องการยกเลิกเอกสารนี้)"
          : "กรุณาระบุยอดตัดจ่ายของใบกำกับภาษีอย่างน้อย 1 รายการเพื่อดำเนินการต่อ"
      )
      setErrorField("invoices")
      return
    }

    setSaving(true)
    try {
      // Prepare payload
      const payload = {
        voucher_no: isEditMode ? formHeader.voucher_no : undefined,
        doc_code: formHeader.doc_code,
        branch_code: formHeader.branch_code,
        company_code: formHeader.company_code,
        voucher_date: formHeader.voucher_date,
        approval_date: formHeader.voucher_date,
        due_date: formHeader.due_date,
        vendor_code: formHeader.payee_code,
        payee_name: formHeader.payee_name,
        tax_id: formHeader.tax_id,
        payee_address1: formHeader.address1,
        payee_address2: formHeader.address2,
        payin_type: formHeader.payin_type,
        bank_code: formHeader.bank_code,
        dept_code: formHeader.dept_code,
        withholding_tax_flag: formHeader.withholding_tax_flag,
        tax_model: formHeader.tax_model,
        cheque_no: "",
        cheque_date: formHeader.voucher_date,
        narrative: formHeader.gl_description,
        total_amount: totals.gross,
        approved_amount: totals.gross,
        total_tax: totals.wht,
        wht_amount: totals.wht,
        net_amount: totals.net,
        invoices: selectedInvoices.map((inv, idx) => ({
          seq_no: idx + 1,
          invoice_no: inv.invoice_no,
          invoice_date: inv.tax_date || formHeader.voucher_date,
          department: inv.dept_code || formHeader.dept_code,
          gross_amount: inv.amount_to_pay,
          discount: inv.discount || 0,
          prepaid: inv.prepaid || 0,
          tax_rate: inv.vat_rate || 7,
          tax_amount: inv.wht_amount || 0,
          net_amount: inv.net_amount,
          wht_type_code: inv.wht_type_code || "",
          wht_type_name: inv.wht_type_name || "",
          remark: `ตัดจ่ายใบกำกับ ${inv.invoice_no}`
        })),
        gl_entries: glLines.map((g, idx) => ({
          seq_no: idx + 1,
          line_no: idx + 1,
          prefix_code: g.prefix_code,
          account_code: g.account_code,
          account_name: g.account_name || g.description,
          dept_code: formHeader.dept_code,
          debit: g.debit,
          credit: g.credit,
          amount: g.debit > 0 ? g.debit : g.credit,
          debit_credit: g.debit > 0 ? "D" : "C",
          cheque_no: g.cheque_no || "",
          status: g.status || "A",
          narrative: g.description || g.account_name
        }))
      }

      let res: Response
      if (isEditMode) {
        res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${formHeader.voucher_no}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
      } else {
        res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        })
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        const msg = errJson.detail || errJson.message || "เกิดข้อผิดพลาดในการบันทึกและ Write ลงบัญชี"
        throw new Error(msg)
      }

      const result = await res.json()
      const savedDocNo = result.voucher_no || formHeader.voucher_no

      // Open print voucher preview immediately
      handleOpenPrintVoucher(savedDocNo)

      setViewMode("list")
      fetchVouchers()
    } catch (e: any) {
      setFormError(e.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  // ─── SEARCH LOOKUPS HANDLER (F4) ─────────────────────────────────────
  const openLookup = (type: "vendor" | "bank" | "dept" | "account" | "filterVendor") => {
    setLookupTargetField(type)
    if (type === "vendor" || type === "filterVendor") {
      setLookupTitle(type === "filterVendor" ? "ค้นหารหัสผู้รับเงิน / เจ้าหนี้ (Vendor Search)" : "ค้นหารหัสผู้จำหน่าย / เจ้าหนี้ (F4 Lookups — SFLVNO)")
      setLookupItems(lookups.vendors.map(v => ({
        code: v.code,
        name: v.name,
        extra: v.tax_id ? `เลขประจำตัวผู้เสียภาษี: ${v.tax_id}` : undefined,
      })))
    } else if (type === "bank") {
      setLookupTitle("ค้นหารหัสธนาคาร (F4 Lookups — SFLBNK)")
      setLookupItems(lookups.banks.map(b => ({
        code: b.code,
        name: b.name,
        full_label: b.full_label,
      })))
    } else if (type === "dept") {
      setLookupTitle("ค้นหารหัสแผนก (F4 Lookups — SFLDEP)")
      setLookupItems(lookups.departments.map(d => ({
        code: d.code,
        name: d.name,
      })))
    } else if (type === "account") {
      setLookupTitle("ค้นหารหัสผังบัญชี (F2/F4 Lookups — GSKAC1)")
      setLookupItems(lookups.accounts.map(a => ({
        code: a.code,
        name: a.name,
        full_label: a.full_label,
      })))
    }
    setLookupOpen(true)
  }

  const handleLookupSelect = (item: LookupItem) => {
    if (lookupTargetField === "filterVendor") {
      setVendorFilter(item.code)
      setPage(1)
    } else if (lookupTargetField === "vendor") {
      const v = lookups.vendors.find(x => x.code === item.code)
      setFormHeader(prev => ({
        ...prev,
        payee_code: item.code,
        payee_name: item.name,
        tax_id: v?.tax_id || prev.tax_id,
        address1: v?.address1 || "",
        address2: v?.address2 || "",
      }))
      fetchSubfileInvoices(item.code)
    } else if (lookupTargetField === "bank") {
      const b = lookups.banks.find(x => x.code === item.code)
      setFormHeader(prev => ({
        ...prev,
        bank_code: item.code,
        bank_name: b?.name || item.name
      }))
    } else if (lookupTargetField === "dept") {
      setFormHeader(prev => ({
        ...prev,
        dept_code: item.code
      }))
    } else if (lookupTargetField === "account") {
      setIsGlCustomized(true)
      if (targetGlLineId) {
        setGlLines(prev => prev.map(g => g.id === targetGlLineId ? {
          ...g,
          account_code: item.code,
          account_name: item.name,
          description: g.description && g.description !== g.account_name ? g.description : item.name
        } : g))
      } else {
        handleAddGlLine(item.code, item.name, item.name)
      }
      setTargetGlLineId(null)
    }
  }

  const handleVendorCodeBlur = (code: string) => {
    const clean = code.trim()
    if (!clean) {
      setSubfileInvoices([])
      return
    }
    const v = lookups.vendors.find(x => x.code.toLowerCase() === clean.toLowerCase())
    if (v) {
      setFormHeader(prev => ({
        ...prev,
        payee_code: v.code,
        payee_name: v.name,
        tax_id: v.tax_id || prev.tax_id,
        address1: v.address1 || "",
        address2: v.address2 || "",
      }))
      fetchSubfileInvoices(v.code)
    } else {
      fetchSubfileInvoices(clean)
    }
  }

  // ─── OPEN ADD / EDIT FORM ────────────────────────────────────────────
  const handleOpenAddForm = () => {
    setIsEditMode(false)
    setFormHeader({
      doc_code: "176",
      company_code: "99",
      branch_code: "00",
      dept_code: "01",
      voucher_no: 0,
      voucher_date: getTodayAS400Date(),
      payee_code: "",
      payee_name: "",
      vendor_branch_name: "",
      tax_inv_no: "",
      due_date: "",
      bank_code: lookups.banks.length > 0 ? lookups.banks[0].code : "SCB",
      bank_name: lookups.banks.length > 0 ? lookups.banks[0].name : "",
      withholding_tax_flag: "N",
      tax_model: "B",
      payin_type: "L",
      tax_id: "",
      address1: "",
      address2: "",
      address3: "",
      address4: "",
      gl_description: "จัดทำใบอนุมัติการจ่ายเงินอ้างถึงใบกำกับภาษี",
      link_code: "N",
      status: "A",
      transfer_status: "N"
    })
    setSubfileInvoices([])
    setAvailablePendingInvoices([])
    setGlLines([])
    setIsGlCustomized(false)
    setGlSearchText("")
    setFormError(null)
    setErrorField(null)
    setViewMode("form")
  }

  const handleOpenEditForm = async (vItem: VoucherItem) => {
    setIsEditMode(true)
    setSelectedVoucherNo(vItem.voucher_no)
    setSelectedVoucher(vItem)

    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vItem.voucher_no}?doc_code=${vItem.doc_code}&branch_code=${vItem.branch_code || "00"}&company_code=${vItem.company_code}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายละเอียดเอกสารได้")
      const d = await res.json()
      const h = d.header || {}
      const p = d.payee || {}
      const invs = d.invoices || []
      const gls = d.gl_entries || []

      setFormHeader({
        company_code: h.company_code || "99",
        branch_code: h.branch_code || "00",
        doc_code: h.doc_code || "176",
        voucher_no: h.voucher_no,
        voucher_date: h.approval_date || h.voucher_date_formatted || "16/10/26",
        due_date: h.due_date || h.due_date_formatted || "05/01/26",
        payee_code: h.vendor_code || h.payee_code || "",
        payee_name: p.payee_name || h.payee_name || "",
        vendor_branch_name: "สำนักงานใหญ่",
        tax_inv_no: invs.length > 0 ? invs[0].invoice_no : "",
        bank_code: h.bank_code || "SCB",
        bank_name: h.bank_name || h.bank_code || "",
        dept_code: h.dept_code || "01",
        withholding_tax_flag: (h.vat_flag === "Y" ? "Y" : "N"),
        tax_model: (h.wht_type || "B") as any,
        payin_type: (h.payin_type || "L") as any,
        tax_id: p.tax_id || h.tax_id || "",
        address1: p.payee_address1 || "",
        address2: p.payee_address2 || "",
        address3: "",
        address4: "",
        gl_description: h.narrative || h.remark || "",
        link_code: "N",
        status: h.status || "A",
        transfer_status: h.transfer_status || (vItem as any).transfer_status || "N"
      })

      // Map invoices to subfile
      const mappedInvs = invs.map((i: any) => {
        const payAmt = i.amount_to_pay ?? i.gross_amount ?? i.invoice_amount ?? 0
        const invAmt = i.invoice_amount ?? payAmt
        const balAmt = i.balance_amount ?? invAmt
        const whtAmt = i.tax_amount || i.wht_amount || 0
        let whtCode = i.wht_type_code || ""
        let whtRate = i.wht_rate || 0
        let whtName = i.wht_type_name || ""

        if (!whtCode && whtAmt > 0) {
          const whtBase = calcWhtBase(payAmt, i.vat_flag === "N" ? "N" : "Y", i.vat_rate || 7)
          const calcRate = whtBase > 0 ? Math.round(whtAmt / whtBase * 100) : 0
          whtRate = calcRate
          const matched = lookups.wht_types?.find(t => t.rate === calcRate)
          if (matched) {
            whtCode = matched.code
            whtName = matched.name
          }
        }
        if (whtCode && !whtName) {
          const matched = lookups.wht_types?.find(t => t.code === whtCode)
          if (matched) {
            whtName = matched.name
            if (!whtRate) whtRate = matched.rate
          }
        }

        return {
          branch_code: h.branch_code || "00",
          dept_code: i.department || h.dept_code || "01",
          fiscal_year: 26,
          invoice_no: i.invoice_no,
          po_no: i.po_no,
          tax_date: i.invoice_date || h.approval_date || "19/10/26",
          currency: "BHT",
          amount: invAmt,
          balance: balAmt,
          amount_to_pay: payAmt,
          discount: i.discount || 0,
          prepaid: i.prepaid || 0,
          vat_flag: (i.vat_flag === "N" ? "N" : "Y") as "Y" | "N",
          vat_rate: i.vat_rate || 7,
          vat_amount: i.vat_amount || 0,
          wht_type_code: whtCode,
          wht_type_name: whtName,
          wht_rate: whtRate,
          wht_amount: whtAmt,
          net_amount: i.net_amount || (payAmt - whtAmt),
          selected: true
        }
      })
      setSubfileInvoices(mappedInvs.sort(sortInvoicesOriginalOrder))

      // โหลดรายการใบกำกับภาษีค้างจ่ายอื่นๆ ของเจ้าหนี้รายนี้เข้ามาใน pool เพื่อพร้อมสำหรับการกด "+ เพิ่มใหม่"
      const vendorCode = h.vendor_code || h.payee_code || ""
      if (vendorCode) {
        const vNo = h.voucher_no || selectedVoucherNo
        const excludeParam = vNo ? `&exclude_voucher_no=${vNo}` : ""
        fetch(`${API_BASE}/api/v1/disbursement/apm260c/vendors/${vendorCode}/pending-invoices?company=${h.company_code || "99"}&branch=${h.branch_code || "00"}${excludeParam}`)
          .then(r => r.ok ? r.json() : null)
          .then(data => {
            if (data && data.invoices) {
              const currentInvNos = new Set(invs.map((i: any) => i.invoice_no))
              const unlinked = (data.invoices || []).filter((i: any) => !currentInvNos.has(i.invoice_no))
              const mappedPending = unlinked.map((i: any) => ({
                branch_code: i.branch_code || "00",
                dept_code: i.dept_code || h.dept_code || "01",
                fiscal_year: i.fiscal_year || 26,
                invoice_no: i.invoice_no,
                po_no: i.po_no,
                tax_date: i.tax_date || h.approval_date || getTodayAS400Date(),
                currency: i.currency || "BHT",
                amount: i.amount || 0,
                balance: i.balance || i.amount || 0,
                amount_to_pay: 0,
                discount: 0,
                prepaid: 0,
                vat_flag: (i.vat_flag === "N" ? "N" : "Y") as "Y" | "N",
                vat_rate: 7,
                vat_amount: 0,
                wht_type_code: "",
                wht_type_name: "",
                wht_rate: 0,
                wht_amount: 0,
                net_amount: 0,
                selected: false
              }))
              setAvailablePendingInvoices(mappedPending.sort(sortInvoicesOriginalOrder))
            } else {
              setAvailablePendingInvoices([])
            }
          })
          .catch(() => setAvailablePendingInvoices([]))
      } else {
        setAvailablePendingInvoices([])
      }

      // Map GL lines if available
      if (gls && gls.length > 0) {
        setGlLines(gls.map((g: any, idx: number) => ({
          id: `gl-edit-${idx}-${Date.now()}`,
          rc_no: g.seq_no || idx + 1,
          sq_no: g.line_no || idx + 1,
          prefix_code: g.prefix_code || `${h.branch_code || "00"}-00`,
          account_code: g.account_code || "",
          account_name: g.account_name || "",
          description: g.narrative || g.account_name || "",
          cheque_no: g.cheque_no || "",
          debit: Number(g.debit) || (g.debit_credit === "D" ? Number(g.amount) : 0),
          credit: Number(g.credit) || (g.debit_credit === "C" ? Number(g.amount) : 0),
          status: g.status || "A",
          link: g.link || h.link_code || "N"
        })))
      }
      setIsGlCustomized(false)
      setGlSearchText("")
      setFormError(null)
      setErrorField(null)

      setViewMode("form")
    } catch (e: any) {
      setError(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลเอกสาร")
    }
  }

  // ─── PRINT VOUCHER HANDLER (F8) ──────────────────────────────────────
  const handleOpenPrintVoucher = async (vNo: number) => {
    try {
      const v = vouchers.find(x => x.voucher_no === vNo) || selectedVoucher
      const docCode = v?.doc_code || "176"
      const brn = v?.branch_code || "00"
      const cmp = v?.company_code || "99"

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}?doc_code=${docCode}&branch_code=${brn}&company_code=${cmp}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลสำหรับพิมพ์ได้")
      const d = await res.json()
      const h = d.header || {}
      const p = d.payee || {}
      const invs = d.invoices || []
      const gls = d.gl_entries || []

      const printObj: VoucherPrintData = {
        voucher_title: "ใบขออนุมัติการจ่ายเงิน (Approved Payment Voucher)",
        doc_no: `RY-${formatDocNo6(h.voucher_no)}`,
        doc_date: h.approval_date || h.voucher_date_formatted || "19/10/26",
        due_date: h.due_date || h.due_date_formatted || "30/10/26",
        payment_method: h.payin_type === "U" ? "โอนเงินข้ามเขต (Upcountry)" : "โอนเงินในเขต (Local)",
        bank_name: h.bank_name || h.bank_code,
        cheque_no: h.cheque_no,
        cheque_date: h.cheque_date_formatted,
        payee_code: h.vendor_code || h.payee_code,
        payee_name: p.payee_name || h.payee_name || "",
        tax_id: p.tax_id || h.tax_id || "",
        invoices: invs.map((i: any) => ({
          seq_no: i.seq_no,
          invoice_no: i.invoice_no,
          invoice_date: i.invoice_date,
          department: i.department,
          amount: i.gross_amount || i.invoice_amount || 0,
          wht_amount: i.tax_amount || i.wht_amount || 0,
          net_amount: i.net_amount || 0,
          narrative: i.remark || i.narrative,
        })),
        gl_entries: gls.map((g: any) => ({
          seq_no: g.line_no || g.seq_no,
          account_code: g.account_code,
          account_name: g.account_name,
          debit_credit: g.debit_credit || (g.debit > 0 ? "D" : "C"),
          amount: g.amount || (g.debit > 0 ? g.debit : g.credit),
          narrative: g.narrative || g.description,
        })),
        total_gross: h.approved_amount || h.total_amount || 0,
        total_wht: h.wht_amount || h.total_tax || 0,
        net_amount: h.net_amount || (h.approved_amount - h.wht_amount) || 0,
        narrative: h.narrative || h.remark || "",
      }
      setPrintData(printObj)
      setPrintOpen(true)
    } catch (e: any) {
      if (viewMode === "form") {
        setFormError(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลสำหรับพิมพ์")
      } else {
        setError(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลสำหรับพิมพ์")
      }
    }
  }

  // ─── CANCEL / DELETE VOUCHER ─────────────────────────────────────────
  const handleDeleteVoucher = async () => {
    if (!selectedVoucher) return
    if (selectedVoucher.status === "I" || selectedVoucher.status === "C") {
      setError(`ใบขออนุมัติการจ่ายเงินเลขที่ ${formatDocNo6(selectedVoucher.voucher_no)} ถูกยกเลิกไปแล้ว`)
      return
    }
    setCancelTargetVoucherNo(selectedVoucher.voucher_no)
    setCancelConfirmOpen(true)
  }

  const handleCancelFromForm = async (skipConfirm: boolean = false) => {
    if (!isEditMode || !formHeader.voucher_no || isReadOnlyDoc) return
    if (!skipConfirm) {
      setCancelTargetVoucherNo(formHeader.voucher_no)
      setCancelConfirmOpen(true)
      return
    }
    await executeCancelVoucher(formHeader.voucher_no)
  }

  const executeCancelVoucher = async (targetNo: number) => {
    setCancelConfirmOpen(false)
    setSaving(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${targetNo}`, {
        method: "DELETE"
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || errJson.message || "ไม่สามารถยกเลิกเอกสารได้")
      }
      if (viewMode === "form") {
        setSubfileInvoices(prev => prev.map(inv => ({
          ...inv,
          selected: true,
          amount_to_pay: inv.amount_to_pay > 0 ? inv.amount_to_pay : (inv.balance || inv.amount)
        })))
        setGlLines(prev => prev.map(g => ({ ...g, status: "I" })))
        setFormHeader(prev => ({ ...prev, status: "I" }))
        setViewMode("list")
      }
      fetchVouchers()
    } catch (e: any) {
      if (viewMode === "form") {
        setFormError(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
      } else {
        setError(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
      }
    } finally {
      setSaving(false)
    }
  }

  // ─── EXPORT TO EXCEL ─────────────────────────────────────────────────
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APM260C",
      reportTitle: "รายงานใบขออนุมัติการจ่ายเงิน (Issue Payment Approval Voucher)",
      params: {
        "สาขา": branchFilter === "ALL" ? "ทุกสาขา" : branchFilter,
        "ผู้รับเงิน/เจ้าหนี้": vendorFilter ? `${vendorFilter} ${selectedFilterVendorName}` : "ทั้งหมด",
        "ช่วงวันที่": dateFrom || dateTo ? `${dateFrom} ถึง ${dateTo}` : "ทั้งหมด",
      },
      headers: [
        "เลขที่ใบอนุมัติ", "วันที่", "รหัสผู้รับเงิน", "ชื่อผู้รับเงิน", "เลขที่อ้างอิง", 
        "ธนาคาร", "เลขที่เช็ค", "ยอดรวม", "หัก ณ ที่จ่าย", "ยอดจ่ายสุทธิ", "สถานะ"
      ],
      rows: filteredVouchers.map(v => [
        formatDocNo6(v.voucher_no),
        v.voucher_date_formatted,
        v.payee_code,
        v.payee_name,
        v.doc_ref || "-",
        v.bank_code,
        v.cheque_no || "-",
        v.total_amount,
        v.total_tax,
        v.net_amount,
        v.status === "A" ? "ปกติ" : "ยกเลิก"
      ]),
      summary: {
        "ยอดเงินจ่ายสุทธิรวมทั้งสิ้น": totalSumAmount
      }
    })
  }

  // ─── FILTERED & PAGINATED LIST ───────────────────────────────────────
  const filteredVouchers = useMemo(() => {
    return vouchers.filter((v) => {
      if (vendorFilter.trim()) {
        const vf = vendorFilter.trim().toLowerCase()
        const matchCode = (v.payee_code || "").toLowerCase().includes(vf)
        const matchName = (v.clean_payee_name || v.payee_name || "").toLowerCase().includes(vf)
        if (!matchCode && !matchName) return false
      }
      if (dateFrom) {
        const dFrom = toDateComparable(dateFrom)
        const vDate = toDateComparable(v.voucher_date_formatted)
        if (vDate < dFrom) return false
      }
      if (dateTo) {
        const dTo = toDateComparable(dateTo)
        const vDate = toDateComparable(v.voucher_date_formatted)
        if (vDate > dTo) return false
      }
      if (statusFilter !== "ALL") {
        if (statusFilter === "A" && v.status !== "A") return false
        if (statusFilter === "I" && v.status === "A") return false
      }
      if (deptFilter !== "ALL" && v.dept_code !== deptFilter) return false
      return true
    })
  }, [vouchers, vendorFilter, dateFrom, dateTo, statusFilter, deptFilter])

  const totalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE))
  const paginatedVouchers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredVouchers.slice(start, start + PAGE_SIZE)
  }, [filteredVouchers, page])

  const totalSumAmount = useMemo(() => {
    return filteredVouchers.reduce((acc, cur) => acc + (cur.net_amount || cur.total_amount || 0), 0)
  }, [filteredVouchers])

  // ─── KEYBOARD SHORTCUTS (AS/400 STANDARD) ───────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lookupOpen || printOpen) return

      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenAddForm()
        } else if (viewMode === "form") {
          handleF1WriteGLAndSave()
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "form") {
          openLookup("vendor")
        } else if (viewMode === "list") {
          openLookup("filterVendor")
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F4") {
        if (viewMode === "list" && selectedVoucher) {
          e.preventDefault()
          handleDeleteVoucher()
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list" && selectedVoucher) {
          handleOpenEditForm(selectedVoucher)
        } else if (viewMode === "form") {
          handleF5RevertInvoice()
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "list" && selectedVoucher) {
          handleOpenPrintVoucher(selectedVoucher.voucher_no)
        } else if (viewMode === "form" && isEditMode && formHeader.voucher_no > 0) {
          handleOpenPrintVoucher(formHeader.voucher_no)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") {
          setViewMode("list")
        } else {
          fetchVouchers()
        }
      } else if (e.key === "F21") {
        e.preventDefault()
        if (viewMode === "form" && isEditMode && !isReadOnlyDoc) {
          handleCancelFromForm()
        } else if (viewMode === "list" && selectedVoucher) {
          handleDeleteVoucher()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedVoucher, lookupOpen, printOpen, isEditMode, formHeader, fetchVouchers, router, subfileInvoices, totals])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs">
      {/* ─────────────────────────────────────────────────────────────────
          VIEW MODE 1: LIST VIEW (มาตรฐานความสูงเต็มจอ & Pinned Footer ตาม APM110 ภาพที่ 3)
      ───────────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Title / Breadcrumb (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-rose-600/10 text-rose-600 rounded">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    จัดทำใบอนุมัติการจ่ายเงิน (APM260C — Issue Payment Approval Voucher)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM260
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{filteredVouchers.length}</strong> รายการ · ยอดเงินจ่ายสุทธิรวมทั้งสิ้น <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalSumAmount)}</strong> บาท
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchVouchers()}
              className="h-7 gap-1.5 text-xs text-slate-700 dark:text-slate-300"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              รีเฟรช (F12)
            </Button>
          </div>

          {/* Filter Panel (shrink-0) — Balanced 2-Row Layout */}
          <div className="bg-card border-b border-border p-2.5 text-xs shrink-0">
            {/* Row 1: บริษัท, สาขา, แผนก, สถานะ */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 mb-2">
              {/* บริษัท */}
              <div className="flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">บริษัท</span>
                <select
                  value={companyFilter}
                  onChange={(e) => {
                    setCompanyFilter(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                </select>
              </div>

              {/* สาขา */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สาขา</span>
                <select
                  value={branchFilter}
                  onChange={(e) => {
                    setBranchFilter(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">-- ทุกสาขา --</option>
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                </select>
              </div>

              {/* แผนก */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">แผนก</span>
                <select
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  {lookups.departments.map(d => (
                    <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                  ))}
                </select>
              </div>

              {/* สถานะ */}
              <div className="flex items-center gap-2">
                <span className="w-14 font-medium text-muted-foreground text-right shrink-0">สถานะ</span>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    setPage(1)
                  }}
                  className="flex-1 bg-background border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
            </div>

            {/* Row 2: ช่วงวันที่, รหัสผู้รับ/เจ้าหนี้, ค้นหา */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border">
              {/* ช่วงวันที่ */}
              <div className="md:col-span-4 flex items-center gap-2">
                <span className="w-16 font-medium text-muted-foreground text-right shrink-0">ช่วงวันที่</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={dateFrom}
                    onChange={(v) => {
                      setDateFrom(v)
                      setPage(1)
                    }}
                    placeholder="จาก วันที่"
                    className="w-full text-xs"
                  />
                </div>
                <span className="text-muted-foreground shrink-0">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={dateTo}
                    onChange={(v) => {
                      setDateTo(v)
                      setPage(1)
                    }}
                    placeholder="ถึง วันที่"
                    className="w-full text-xs"
                  />
                </div>
                {(dateFrom || dateTo) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDateFrom("")
                      setDateTo("")
                      setPage(1)
                    }}
                    className="h-7 px-1.5 text-xs text-slate-500 hover:text-slate-700"
                  >
                    ล้าง
                  </Button>
                )}
              </div>

              {/* รหัสผู้รับ / เจ้าหนี้ */}
              <div className="md:col-span-4 flex items-center gap-1.5">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">รหัสผู้รับ/เจ้าหนี้</span>
                <div className="flex items-center gap-1 flex-1">
                  <Input
                    value={vendorFilter}
                    onChange={(e) => {
                      setVendorFilter(e.target.value)
                      setPage(1)
                    }}
                    placeholder="รหัส เช่น 99909"
                    className="h-7 w-24 text-xs font-mono font-bold bg-background border-border"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openLookup("filterVendor")}
                    className="h-7 px-2 text-xs text-blue-600 dark:text-blue-400 gap-1 border-border hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer shrink-0"
                    title="ค้นหารหัสผู้รับเงิน / เจ้าหนี้ (F2)"
                  >
                    <Search className="w-3 h-3" />
                    <span>F2 ค้นหา</span>
                  </Button>
                  {selectedFilterVendorName && (
                    <span className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold truncate bg-blue-50 dark:bg-blue-950/50 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-900 max-w-[140px]">
                      {selectedFilterVendorName}
                    </span>
                  )}
                  {vendorFilter && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setVendorFilter("")
                        setPage(1)
                      }}
                      className="h-7 px-1 text-xs text-slate-400 hover:text-rose-600"
                      title="ล้างตัวกรอง"
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              </div>

              {/* ค้นหาทั่วไป */}
              <div className="md:col-span-4 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPage(1)
                    }}
                    placeholder="ค้นหาเลขที่ใบอนุมัติ / ชื่อผู้รับเงิน / ธนาคาร / เช็ค..."
                    className="pl-8 text-xs bg-background border-border h-7"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Main Table (flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner) */}
          <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่ใบอนุมัติ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">รหัสผู้รับ</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                  <TableHead className="w-40 font-semibold text-[11px]">ธนาคาร / เช็ค</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-[11px] font-mono">ยอดเงินรวม</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-[11px] font-mono">หัก ณ ที่จ่าย</TableHead>
                  <TableHead className="w-28 text-right font-semibold text-[11px] font-mono">ยอดจ่ายสุทธิ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-rose-600" />
                        <span>กำลังโหลดข้อมูลใบขออนุมัติการจ่ายเงิน...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedVouchers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบขออนุมัติการจ่ายเงินตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedVouchers.map((v, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isSelected = selectedVoucherNo === v.voucher_no
                    return (
                      <TableRow
                        key={`${v.voucher_no}-${v.doc_code}-${idx}`}
                        onClick={() => {
                          setSelectedVoucherNo(v.voucher_no)
                          setSelectedVoucher(v)
                        }}
                        onDoubleClick={() => handleOpenEditForm(v)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isSelected
                            ? "bg-rose-500/10 hover:bg-rose-500/15 font-medium"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isSelected && "bg-muted/15"
                        )}
                        title="ดับเบิลคลิกเพื่อแก้ไข/ดูรายละเอียดเอกสาร (F5)"
                      >
                        <TableCell className="font-mono text-center text-muted-foreground text-[10px] py-1 px-2">
                          {isSelected ? (
                            <span className="text-blue-600 font-bold">►</span>
                          ) : (
                            globalIdx + 1
                          )}
                        </TableCell>

                        <TableCell className="text-center py-1">
                          {v.status !== "A" ? (
                            <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-100 font-medium">
                              ยกเลิก
                            </Badge>
                          ) : (v as any).transfer_status === "Y" ? (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-700 border-blue-300 font-medium">
                              ตัดจ่ายแล้ว
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-center font-mono font-bold text-blue-600 hover:underline py-1">
                          {formatDocNo6(v.voucher_no)}
                        </TableCell>

                        <TableCell className="text-center font-mono py-1">
                          {v.voucher_date_formatted || "-"}
                        </TableCell>

                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {v.payee_code || "-"}
                        </TableCell>

                        <TableCell className="py-1">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-foreground font-medium line-clamp-1">
                              {v.payee_name}
                            </span>
                            {v.doc_ref && (
                              <span className="inline-block self-start font-mono text-[10px] bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 px-1.5 py-0.2 rounded">
                                {v.doc_ref}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-muted-foreground py-1">
                          <div className="truncate max-w-[170px]">
                            <span className="font-medium text-foreground">
                              {v.bank_code || "-"}
                            </span>
                            {v.cheque_no && (
                              <span className="text-[11px] text-muted-foreground ml-1">
                                (เช็ค: {v.cheque_no})
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-right font-mono font-medium text-foreground py-1">
                          {formatCurrency(v.total_amount)}
                        </TableCell>

                        <TableCell className="text-right font-mono text-amber-700 dark:text-amber-400 font-semibold py-1">
                          {formatCurrency(v.total_tax)}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 py-1">
                          {formatCurrency(v.net_amount)}
                        </TableCell>

                        <TableCell className="text-center py-1">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrintVoucher(v.voucher_no)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-blue-600"
                              title="พิมพ์ใบสำคัญ (F8)"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenEditForm(v)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-amber-600"
                              title="แก้ไขเอกสาร (F5)"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Footer — Pinned Action Bar & Pagination (shrink-0) Matching APM110 Gold Standard */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredVouchers.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                  {totalSumAmount > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดเงินจ่ายสุทธิรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumAmount)}</strong> บาท
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-muted-foreground font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className="h-6 w-6 p-0"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Function Keys Row */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenAddForm}
                  className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> จัดทำใบอนุมัติใหม่ (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedVoucher}
                  onClick={() => selectedVoucher && handleOpenEditForm(selectedVoucher)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Edit className="mr-1 h-3 w-3 text-blue-600" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedVoucher}
                  onClick={() => selectedVoucher && handleOpenPrintVoucher(selectedVoucher.voucher_no)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-slate-600" /> พิมพ์เอกสาร (F8)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedVoucher}
                  onClick={handleDeleteVoucher}
                  className="h-7 text-[11px] px-2.5 shrink-0 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="mr-1 h-3 w-3" /> ยกเลิกเอกสาร (F4)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Download className="mr-1 h-3 w-3 text-slate-600" /> ส่งออก Excel (.csv)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchVouchers()}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <RefreshCw className={cn("mr-1 h-3 w-3", loading && "animate-spin")} /> รีเฟรช (F12)
                </Button>

                <span className="text-[11px] text-muted-foreground ml-2 hidden lg:inline shrink-0">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
                </span>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
                onClick={() => router.push("/disbursement")}
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          VIEW MODE 2: FORM VIEW (มาตรฐานความสูงเต็มจอ & Pinned Footer ตาม APM110 ภาพที่ 3)
      ───────────────────────────────────────────────────────────────── */}
      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Form Header / Breadcrumbs (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0 gap-2 flex-wrap">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 px-2.5 text-xs text-slate-700 dark:text-slate-300 gap-1.5 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {isEditMode
                    ? (isReadOnlyDoc
                        ? `ดูรายละเอียดใบอนุมัติการจ่ายเงิน #${formatDocNo6(formHeader.voucher_no)}`
                        : `แก้ไขข้อมูลใบอนุมัติการจ่ายเงิน #${formatDocNo6(formHeader.voucher_no)}`)
                    : "จัดทำใบอนุมัติการจ่ายเงินอ้างถึงใบกำกับภาษี (Online Issue Payment Approval Voucher)"}
                </h2>
                <Badge variant="outline" className="text-[10px] font-mono text-rose-600 bg-rose-50 border-rose-300">
                  APM260
                </Badge>
                {isEditMode && (
                  isCancelledDoc ? (
                    <span className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                      ยกเลิก
                    </span>
                  ) : isTransferredLocked ? (
                    <span className="bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                      ตัดจ่ายแล้ว (ดูรายละเอียดอย่างเดียว)
                    </span>
                  ) : (
                    <span className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                      ปกติ
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Right Top Actions (Print F8 & Cancel F21 matching APM130) */}
            <div className="flex items-center gap-2">
              {isEditMode && formHeader.voucher_no > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintVoucher(formHeader.voucher_no)}
                  className="h-7 px-2.5 text-xs text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร
                </Button>
              )}
              {isEditMode && !isReadOnlyDoc && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => handleCancelFromForm()}
                  className="h-7 px-2.5 text-xs text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1.5 font-semibold"
                >
                  <X className="w-3.5 h-3.5" /> ขอยกเลิก (F21)
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 px-2.5 text-xs text-slate-700 dark:text-slate-300 border-slate-300"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              การ์ดที่ 1: ข้อมูลหัวเอกสารใบขออนุมัติการจ่ายเงิน (AS/400 SCRN01 - Fix ด้านบน ไม่เลื่อนตามภาพที่ 2)
          ───────────────────────────────────────────────────────────── */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 shadow-xs space-y-1.5 text-xs">
              {/* Row 1: บริษัท | สาขา | เลขที่ใบอนุมัติ | วันที่ใบอนุมัติ */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-4 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className="flex-1 min-w-0 h-7 px-2 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    สาขา <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={isReadOnlyDoc}
                    value={formHeader.branch_code}
                    onChange={(e) => setFormHeader(p => ({ ...p, branch_code: e.target.value }))}
                    className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500 ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <option value="00">00 — สำนักงานใหญ่</option>
                    <option value="01">01 — สาขา 1</option>
                    <option value="02">02 — สาขา 2</option>
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่</label>
                  <Input
                    disabled
                    value={isEditMode && formHeader.voucher_no ? formatDocNo6(formHeader.voucher_no) : "(อัตโนมัติ)"}
                    className={`h-7 flex-1 min-w-0 text-xs font-mono font-bold ${
                      isEditMode
                        ? "text-red-700 dark:text-red-400 bg-red-50/40 border-red-300 dark:border-red-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        : "bg-slate-50 dark:bg-slate-800/60 text-blue-600 dark:text-blue-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    }`}
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่ใบอนุมัติ</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      disabled={isReadOnlyDoc}
                      value={formHeader.voucher_date}
                      onChange={(v) => setFormHeader(p => ({ ...p, voucher_date: v }))}
                      placeholder="DD/MM/YY"
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: ผู้จำหน่าย/เจ้าหนี้ | ครบกำหนด | คำอธิบายการลงบัญชี */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className="md:col-span-5 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ผู้จำหน่าย <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    disabled={isReadOnlyDoc}
                    value={formHeader.payee_code}
                    onChange={(e) => {
                      setFormHeader(p => ({ ...p, payee_code: e.target.value }))
                      if (errorField === "payee_code") {
                        setErrorField(null)
                        setFormError(null)
                      }
                    }}
                    onBlur={(e) => handleVendorCodeBlur(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleVendorCodeBlur(formHeader.payee_code)
                      }
                    }}
                    maxLength={5}
                    className={`w-16 shrink-0 h-7 px-1.5 font-mono text-xs font-bold bg-white dark:bg-slate-800 ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" : ""
                    } ${
                      errorField === "payee_code"
                        ? "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                        : ""
                    }`}
                  />
                  <Input
                    disabled
                    value={formHeader.payee_name}
                    className={`flex-1 min-w-0 h-7 bg-slate-50 dark:bg-slate-800 text-xs font-medium [&:disabled]:[-webkit-text-fill-color:currentColor] ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold" : "text-slate-900 dark:text-slate-100"
                    }`}
                  />
                  {!isReadOnlyDoc && (
                    <button
                      type="button"
                      onClick={() => openLookup("vendor")}
                      className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      <Search className="w-3 h-3" />
                      <span>ค้นหา</span>
                    </button>
                  )}
                </div>

                <div className="md:col-span-2 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ครบกำหนด</label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      disabled={isReadOnlyDoc}
                      value={formHeader.due_date}
                      onChange={(v) => setFormHeader(p => ({ ...p, due_date: v }))}
                      placeholder="DD/MM/YY"
                    />
                  </div>
                </div>

                <div className="md:col-span-5 flex items-center gap-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คำอธิบายบัญชี</label>
                  <Input
                    disabled={isReadOnlyDoc}
                    maxLength={60}
                    value={formHeader.gl_description}
                    onChange={(e) => setFormHeader(p => ({ ...p, gl_description: e.target.value }))}
                    className={`h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-800 ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : ""
                    }`}
                  />
                </div>
              </div>

              {/* Row 3: หัก ณ ที่จ่าย | ประเภท ภ.ง.ด. | ประเภทโอน | ธนาคารตัดจ่าย */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-1.5 items-center">
                <div className={formHeader.withholding_tax_flag === "Y" ? "md:col-span-3 flex items-center gap-1.5" : "md:col-span-4 flex items-center gap-1.5"}>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หัก ณ ที่จ่าย</label>
                  <select
                    disabled={isReadOnlyDoc}
                    value={formHeader.withholding_tax_flag}
                    onChange={(e) => handleWithholdingTaxFlagChange(e.target.value as "Y" | "N")}
                    className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500 ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <option value="N">N — ไม่หักภาษี ณ ที่จ่าย</option>
                    <option value="Y">Y — มีการหักภาษี ณ ที่จ่าย</option>
                  </select>
                </div>

                {formHeader.withholding_tax_flag === "Y" && (
                  <div className="md:col-span-3 flex items-center gap-1.5">
                    <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภท ภ.ง.ด.</label>
                    <select
                      disabled={isReadOnlyDoc}
                      value={formHeader.tax_model}
                      onChange={(e) => handleTaxModelChange(e.target.value as any)}
                      className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500 ${
                        isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <option value="B">B — ภ.ง.ด. 53 (นิติบุคคล)</option>
                      <option value="A">A — ภ.ง.ด. 3 (บุคคลธรรมดา)</option>
                      <option value="C">C — ภ.ง.ด. 1</option>
                      <option value="D">D — ภ.ง.ด. 2</option>
                    </select>
                  </div>
                )}

                <div className={formHeader.withholding_tax_flag === "Y" ? "md:col-span-3 flex items-center gap-1.5" : "md:col-span-4 flex items-center gap-1.5"}>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ประเภทโอน</label>
                  <select
                    disabled={isReadOnlyDoc}
                    value={formHeader.payin_type}
                    onChange={(e) => setFormHeader(p => ({ ...p, payin_type: e.target.value as any }))}
                    className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500 ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <option value="L">L — โอนในเขต</option>
                    <option value="U">U — โอนข้ามเขต</option>
                  </select>
                </div>

                <div className={formHeader.withholding_tax_flag === "Y" ? "md:col-span-3 flex items-center gap-1.5" : "md:col-span-4 flex items-center gap-1.5"}>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ธนาคาร <span className="text-rose-500">*</span>
                  </label>
                  <select
                    disabled={isReadOnlyDoc}
                    value={formHeader.bank_code}
                    onChange={(e) => {
                      const b = lookups.banks.find(x => x.code === e.target.value)
                      setFormHeader(p => ({ ...p, bank_code: e.target.value, bank_name: b?.name || e.target.value }))
                    }}
                    className={`flex-1 min-w-0 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500 ${
                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {lookups.banks.map(b => (
                      <option key={b.code} value={b.code}>{b.full_label || `${b.code} — ${b.name}`}</option>
                    ))}
                  </select>
                  {!isReadOnlyDoc && (
                    <button
                      type="button"
                      onClick={() => openLookup("bank")}
                      className="h-7 px-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0"
                    >
                      ค้นหา
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Soft-Red Alert Banner (Global Standard — No Browser alert/confirm) */}
              {formError && (
                <div className="mt-1.5 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 2: แท็บข้อมูลรายการ (แท็บ 1: ใบกำกับภาษีตัดจ่าย / แท็บ 2: ลงบัญชีแยกประเภท G/L)
              (ส่วนตารางแบบ Flex-1 มี Scrollbar เฉพาะส่วนตารางตามภาพที่ 3-4)
          ───────────────────────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 px-3 sm:px-4 pb-2 pt-1 flex flex-col">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
              {/* Tab Navigation Header (shrink-0) */}
              <div className="shrink-0 flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 px-4 pt-1.5 gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFormTab("invoices")}
                    className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "invoices"
                        ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <ShoppingCart className="w-4 h-4" />
                    <span>รายการใบกำกับภาษี</span>
                    {subfileInvoices.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-semibold">
                        {subfileInvoices.filter(i => i.selected).length}/{subfileInvoices.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormTab("gl")}
                    className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "gl"
                        ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>การลงบัญชีแยกประเภท (G/L)</span>
                    {glLines.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-mono font-semibold">
                        {glLines.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Subfile Toolbar & Quick totals badge on Tab bar */}
                <div className="flex items-center gap-2 pb-1.5">
                  {formTab === "invoices" && !isReadOnlyDoc && (
                    <div className="flex items-center gap-1.5 mr-2">
                      {isEditMode && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleOpenAddInvoicesDialog}
                          className="h-6 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1 shadow-xs"
                          title="เพิ่มรายการใบกำกับภาษีใหม่ / เรียกคืนรายการที่ลบ"
                        >
                          <Plus className="w-3.5 h-3.5" /> เพิ่มใหม่
                        </Button>
                      )}
                      {subfileInvoices.length > 0 && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleSelectAllInvoices}
                            className="h-6 text-[11px] px-2 bg-white dark:bg-slate-800"
                          >
                            เลือกทั้งหมด
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleDeselectAllInvoices}
                            className="h-6 text-[11px] px-2 bg-white dark:bg-slate-800"
                          >
                            ยกเลิกการเลือก
                          </Button>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2 px-3 py-1 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-200 dark:border-fuchsia-800 rounded-md">
                    <span className="text-[11px] font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                      ยอดรวมตัดจ่ายสุทธิ:
                    </span>
                    <span className="font-mono font-bold text-xs text-fuchsia-700 dark:text-fuchsia-300">
                      {formatCurrency(totals.net || totals.gross)} บาท
                    </span>
                  </div>
                </div>
              </div>

              {/* TAB 1: รายการใบกำกับภาษีที่จะตัดจ่าย (มี Scrollbar เฉพาะส่วนตารางตามภาพที่ 3) */}
              {formTab === "invoices" && (
                <div className="flex-1 min-h-0 flex flex-col">
                  {/* Subfile Table Container - flex-1 min-h-0 overflow-x-hidden overflow-y-auto */}
                  <div className="flex-1 min-h-0 overflow-x-hidden overflow-y-auto bg-card shadow-inner">
                    <Table containerClassName="overflow-x-hidden overflow-y-visible">
                      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800">
                          <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">เลือก</TableHead>
                          <TableHead className="w-10 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 whitespace-nowrap">แผนก</TableHead>
                          <TableHead className="w-8 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ปี</TableHead>
                          <TableHead className="w-24 text-center px-1 py-1.5 text-[11px] font-bold text-blue-800 dark:text-blue-300 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">เลขที่ใบกำกับ</TableHead>
                          <TableHead className="w-20 text-right px-1.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 whitespace-nowrap">จำนวนเงิน</TableHead>
                          <TableHead className="w-20 text-right px-1.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ยอดหนี้คงเหลือ</TableHead>
                          <TableHead className="w-24 text-right px-1.5 py-1.5 text-[11px] font-bold text-blue-700 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ยอดตัดจ่าย</TableHead>
                          <TableHead className="w-16 text-right px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ส่วนลด</TableHead>
                          <TableHead className="w-16 text-right px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 whitespace-nowrap">มัดจำ</TableHead>
                          <TableHead className="w-10 text-center px-1 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">V.A.T.</TableHead>
                          <TableHead className="w-28 text-center px-1 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ประเภทเงินได้</TableHead>
                          <TableHead className="w-10 text-right px-1 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">(%)</TableHead>
                          <TableHead className="w-16 text-right px-1.5 py-1.5 text-[11px] text-amber-700 font-semibold bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ภ.ง.ด.</TableHead>
                          <TableHead className="w-22 text-right px-1.5 py-1.5 text-[11px] font-bold text-emerald-700 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ยอดจ่ายสุทธิ</TableHead>
                          {isEditMode && !isReadOnlyDoc && (
                            <TableHead className="w-8 text-center px-0.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 whitespace-nowrap">ลบ</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {loadingSubfile ? (
                          <TableRow>
                            <TableCell colSpan={isEditMode && !isReadOnlyDoc ? 15 : 14} className="text-center py-12 text-slate-400">
                              <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                              <span>กำลังดึงรายการใบกำกับภาษี...</span>
                            </TableCell>
                          </TableRow>
                        ) : subfileInvoices.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={isEditMode && !isReadOnlyDoc ? 15 : 14} className="text-center py-12 text-slate-400">
                              <div className="flex flex-col items-center justify-center gap-2">
                                <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                                <span className="font-medium text-slate-500">
                                   {formHeader.payee_code.trim()
                                    ? `ไม่พบรายการหนี้คงค้างสำหรับผู้จำหน่าย ${formHeader.payee_code} (${formHeader.payee_name || ""})`
                                    : "ยังไม่มีรายการ — กรุณาเลือกผู้จำหน่าย / เจ้าหนี้ เพื่อโหลดรายการใบกำกับภาษี"}
                                </span>
                                {formHeader.payee_code.trim() && !isReadOnlyDoc && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => fetchSubfileInvoices(formHeader.payee_code)}
                                    className="mt-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" /> รีเฟรชรายการ
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : (
                          subfileInvoices.map((inv, idx) => {
                            const isSelected = inv.selected
                            return (
                              <TableRow
                                key={`sfl-inv-${inv.invoice_no}-${idx}`}
                                className={`transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                                  isSelected
                                    ? "bg-blue-50/60 dark:bg-blue-950/30"
                                    : "hover:bg-slate-50/70 opacity-60"
                                }`}
                              >
                                {/* 1. เลือก (S) */}
                                <TableCell className="text-center py-1 px-0.5">
                                  <input
                                    type="checkbox"
                                    disabled={isReadOnlyDoc}
                                    checked={inv.selected}
                                    onChange={() => !isReadOnlyDoc && toggleSelectInvoice(inv.invoice_no)}
                                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle disabled:opacity-60 disabled:cursor-not-allowed"
                                  />
                                </TableCell>

                                {/* 3. แผนก */}
                                <TableCell className="text-center font-mono py-1 px-1">
                                  {inv.dept_code}
                                </TableCell>

                                {/* 4. ปี */}
                                <TableCell className="text-center font-mono py-1 px-1">
                                  {inv.fiscal_year}
                                </TableCell>

                                {/* 5. เลขที่ใบกำกับ */}
                                <TableCell className={`text-center font-mono font-bold py-1 px-1 ${isCancelledDoc ? "text-red-700 dark:text-red-400" : "text-blue-700 dark:text-blue-400"}`}>
                                  {inv.invoice_no}
                                </TableCell>

                                {/* 6. จำนวนเงิน (Amount Bht) */}
                                <TableCell className="text-right font-mono py-1 px-1.5 text-slate-700 dark:text-slate-300">
                                  {formatCurrency(inv.amount || inv.balance)}
                                </TableCell>

                                {/* 7. ยอดหนี้คงเหลือ (Balance Bht) */}
                                <TableCell className="text-right font-mono py-1 px-1.5 text-slate-700 dark:text-slate-300">
                                  {formatCurrency(inv.balance)}
                                </TableCell>

                                {/* 8. ยอดตัดจ่าย (Amount To Pay with AS/400 Edit Code) */}
                                <TableCell className="text-right py-1 px-1">
                                  <EditCodeAmountInput
                                    disabled={isReadOnlyDoc}
                                    value={inv.amount_to_pay}
                                    onChange={(val) => handleUpdateRowAmount(inv.invoice_no, val, inv.discount, inv.prepaid)}
                                    className={`h-6 font-mono font-bold text-right text-xs w-full ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-blue-700 dark:text-blue-400"
                                    }`}
                                  />
                                </TableCell>

                                {/* 9. ส่วนลด (with Edit Code) */}
                                <TableCell className="text-right py-1 px-1">
                                  <EditCodeAmountInput
                                    disabled={isReadOnlyDoc}
                                    value={inv.discount || 0}
                                    onChange={(val) => handleUpdateRowAmount(inv.invoice_no, inv.amount_to_pay, val, inv.prepaid)}
                                    className={`h-6 font-mono text-right text-xs w-full ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : ""
                                    }`}
                                  />
                                </TableCell>

                                {/* 10. มัดจำ (with Edit Code) */}
                                <TableCell className="text-right py-1 px-1">
                                  <EditCodeAmountInput
                                    disabled={isReadOnlyDoc}
                                    value={inv.prepaid || 0}
                                    onChange={(val) => handleUpdateRowAmount(inv.invoice_no, inv.amount_to_pay, inv.discount, val)}
                                    className={`h-6 font-mono text-right text-xs w-full ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : ""
                                    }`}
                                  />
                                </TableCell>

                                {/* 11. V.A.T. (Y/N) - Output Only ตาม AS/400 (DSPATR PR) */}
                                <TableCell className="text-center font-mono font-bold text-xs py-1 px-1 text-slate-700 dark:text-slate-300">
                                  {inv.vat_flag || "Y"}
                                </TableCell>

                                {/* 12. ประเภทเงินได้ (Type ภ.ง.ด.) - ช่องว่างเมื่อเลือก N */}
                                <TableCell className="text-center py-1 px-1">
                                  {formHeader.withholding_tax_flag === "Y" ? (
                                    <select
                                      disabled={isReadOnlyDoc}
                                      value={inv.wht_type_code || ""}
                                      onChange={(e) => handleUpdateRowWhtType(inv.invoice_no, e.target.value)}
                                      className={`h-6 w-full text-left font-sans text-[11px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer focus:ring-1 focus:ring-blue-500 px-1 truncate ${
                                        isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-blue-700 dark:text-blue-300"
                                      }`}
                                      title={inv.wht_type_name || "— เลือกประเภทเงินได้ —"}
                                    >
                                      <option value="">— เลือกประเภทเงินได้ —</option>
                                      {(lookups.wht_types && lookups.wht_types.length > 0
                                        ? lookups.wht_types
                                        : [
                                            { code: "01", name: "ค่าจ้าง", rate: 3, label: "01 — ค่าจ้าง (3%)" },
                                            { code: "02", name: "ค่าบริการ", rate: 5, label: "02 — ค่าบริการ (5%)" },
                                            { code: "03", name: "ค่าเช่า", rate: 5, label: "03 — ค่าเช่า (5%)" },
                                            { code: "04", name: "ค่าโฆษณา", rate: 2, label: "04 — ค่าโฆษณา (2%)" },
                                            { code: "05", name: "ค่าเบี้ยประกัน", rate: 1, label: "05 — ค่าเบี้ยประกัน (1%)" },
                                            { code: "06", name: "ค่านายหน้า", rate: 5, label: "06 — ค่านายหน้า (5%)" },
                                            { code: "07", name: "ค่าขนส่ง", rate: 1, label: "07 — ค่าขนส่ง (1%)" },
                                            { code: "08", name: "ค่าธรรมเนียม", rate: 3, label: "08 — ค่าธรรมเนียม (3%)" },
                                            { code: "99", name: "ไม่มีหัก ณ.ที่จ่าย", rate: 0, label: "99 — ไม่มีหัก ณ.ที่จ่าย" }
                                          ]
                                      ).map(t => (
                                        <option key={t.code} value={t.code} className="font-sans text-xs">
                                          {("label" in t && t.label) ? t.label : `${t.code} — ${t.name}${t.rate ? ` (${t.rate}%)` : ""}`}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    ""
                                  )}
                                </TableCell>

                                {/* 14. หัก ณ ที่จ่าย (%) - ช่องว่างเมื่อเลือก N หรือไม่ได้เลือกประเภทเงินได้ */}
                                <TableCell className="text-right font-mono py-1 px-1 text-slate-700 dark:text-slate-300">
                                  {formHeader.withholding_tax_flag === "Y" && ((inv.wht_rate || 0) > 0 || (inv.wht_amount || 0) > 0)
                                    ? (inv.wht_rate || (() => {
                                        const base = calcWhtBase(inv.amount_to_pay || inv.balance, inv.vat_flag, inv.vat_rate)
                                        return inv.wht_amount && base > 0 ? Math.round(inv.wht_amount / base * 100) : 0
                                      })()).toFixed(2)
                                    : ""}
                                </TableCell>

                                {/* 15. ภาษีหัก ณ ที่จ่าย - ช่องว่างเมื่อเลือก N หรือไม่ได้เลือกประเภทเงินได้ */}
                                <TableCell className="text-right font-mono py-1 px-1.5 text-amber-700 font-semibold">
                                  {formHeader.withholding_tax_flag === "Y" && (inv.wht_amount || 0) > 0 ? formatCurrency(inv.wht_amount) : ""}
                                </TableCell>

                                {/* 16. ยอดจ่ายสุทธิ */}
                                <TableCell className="text-right font-mono font-bold py-1 px-1.5 text-emerald-700 dark:text-emerald-400">
                                  {formatCurrency(inv.net_amount)}
                                </TableCell>

                                {/* 17. ลบ (มีเฉพาะตอนแก้ไขและยังไม่ยกเลิก) */}
                                {isEditMode && !isReadOnlyDoc && (
                                  <TableCell className="text-center py-1 px-0.5">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleDeleteInvoiceRow(inv.invoice_no)}
                                      className="h-5 w-5 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 mx-auto flex items-center justify-center font-bold text-xs"
                                      title="ลบรายการนี้ (สามารถกดปุ่มเพิ่มใหม่ด้านบนเพื่อเรียกคืนได้)"
                                    >
                                      ✕
                                    </Button>
                                  </TableCell>
                                )}
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Subfile Summary Bottom Panel (shrink-0) */}
                  <div className="shrink-0 p-2.5 sm:px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
                    {/* Thai Baht Text */}
                    <div className="text-xs">
                      <span className="text-slate-500 font-medium">จำนวนเงินตัวอักษร: </span>
                      <span className="font-bold text-blue-700 dark:text-blue-400 ml-1">
                        ( {thaiBahtText(totals.net)} )
                      </span>
                    </div>

                    {/* Amounts Grid */}
                    <div className="flex flex-wrap items-center gap-4 text-right text-xs font-mono">
                      <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
                        <span className="text-[11px] text-slate-500 font-sans block">ราคารวมตัดจ่าย (Cost Amount)</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {formatCurrency(totals.gross)}
                        </span>
                      </div>
                      <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
                        <span className="text-[11px] text-slate-500 font-sans block">ส่วนลด (Discount)</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {formatCurrency(totals.discount)}
                        </span>
                      </div>
                      <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
                        <span className="text-[11px] text-slate-500 font-sans block">มัดจำ (Prepaid)</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {formatCurrency(totals.prepaid)}
                        </span>
                      </div>
                      <div className="border-r border-slate-200 dark:border-slate-700 pr-3">
                        <span className="text-[11px] text-slate-500 font-sans block">หัก ณ ที่จ่าย</span>
                        <span className="font-bold text-amber-700 dark:text-amber-400">
                          {formatCurrency(totals.wht)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 font-sans block">ยอดจ่ายสุทธิ (Net Payment)</span>
                        <span className="font-bold text-base text-blue-700 dark:text-blue-400">
                          {formatCurrency(totals.net)} บาท
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: การลงบัญชีแยกประเภท (G/L) (มี Scrollbar เฉพาะส่วนตารางตามภาพที่ 4) */}
              {formTab === "gl" && (
                <div className="flex-1 min-h-0 flex flex-col">
                  {/* GL Subheader / Toolbar (shrink-0) */}
                  <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {glTotals.isBalanced ? (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 text-[11px] font-medium">
                          ✓ ยอดเดบิต/เครดิตสมดุล (Balanced)
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 text-[11px] font-medium animate-pulse">
                          ⚠ ยอดเดบิต/เครดิตไม่สมดุล (ผลต่าง: {formatCurrency(glTotals.diff)} บาท)
                        </Badge>
                      )}
                      <div className="flex items-center gap-1.5 font-mono text-xs ml-2">
                        <span className="text-slate-500">Lk:</span>
                        <span className="font-bold text-blue-700 dark:text-blue-400">{formHeader.link_code}</span>
                        <span className="text-[11px] text-slate-400">(N, 1-ขอ, 2-ขย)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {/* Search Input */}
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600 dark:text-slate-400 text-xs">ค้นหา:</span>
                        <Input
                          value={glSearchText}
                          onChange={(e) => setGlSearchText(e.target.value)}
                          placeholder="รหัส/ชื่อบัญชี..."
                          className="h-7 text-xs w-44 bg-white dark:bg-slate-900 border-slate-300"
                        />
                      </div>

                      {/* เพิ่มรายการบัญชี (F2/F4 ค้นหาผังบัญชีเพื่อเพิ่มรายการ) */}
                      {!isReadOnlyDoc && (
                        <Button
                          size="sm"
                          type="button"
                          onClick={() => openAccountLookupForLine()}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium shadow-xs cursor-pointer"
                          title="ค้นหาผังบัญชีเพื่อเพิ่มรายการบัญชีใหม่ (F2/F4 Lookups)"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>เพิ่มรายการบัญชี</span>
                        </Button>
                      )}

                      {/* Reset to Auto GL if customized */}
                      {isGlCustomized && !isReadOnlyDoc && (
                        <Button
                          size="sm"
                          type="button"
                          variant="ghost"
                          onClick={handleResetAutoGL}
                          className="text-xs h-7 px-2 text-slate-600 hover:bg-slate-100 flex items-center gap-1"
                          title="คืนค่าผังบัญชีอัตโนมัติตามยอดใบกำกับภาษี"
                        >
                          <RotateCcw className="w-3 h-3 text-slate-500" />
                          <span>คืนค่าผังอัตโนมัติ</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* GL Distribution Table Container - flex-1 min-h-0 overflow-auto */}
                  <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800">
                          <TableHead className="w-10 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">#</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">รหัสสาขา/แผนก</TableHead>
                          <TableHead className="w-36 text-center px-1.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">รหัสบัญชี</TableHead>
                          <TableHead className="min-w-[200px] text-left px-2 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">ชื่อบัญชี / คำอธิบาย</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">เลขที่เช็ค</TableHead>
                          <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800">เดบิต (บาท)</TableHead>
                          <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800">เครดิต (บาท)</TableHead>
                          <TableHead className="w-24 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">สถานะ</TableHead>
                          {!isReadOnlyDoc && (
                            <TableHead className="w-10 text-center px-0.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">ลบ</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                        {displayedGlLines.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={isReadOnlyDoc ? 8 : 9} className="text-center py-8 text-slate-400">
                              <div className="flex flex-col items-center justify-center gap-2">
                                <span>{glLines.length === 0 ? "ยังไม่มีรายการลงบัญชี" : "ไม่พบรายการตามคำค้นหา"}</span>
                                {!isReadOnlyDoc && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => openAccountLookupForLine()}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 cursor-pointer"
                                  >
                                    + เพิ่มรายการบัญชี
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        ) : (
                          displayedGlLines.map((g, idx) => {
                            const lineKey = g.id || `gl-line-${idx}`
                            return (
                              <TableRow key={lineKey} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                                {/* 1. # Index */}
                                <TableCell className="text-center font-mono py-1 px-1 text-slate-500 text-[11px]">
                                  {idx + 1}
                                </TableCell>

                                {/* 2. รหัสสาขา/แผนก (Prefix Code) */}
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    disabled={isReadOnlyDoc}
                                    value={g.prefix_code || ""}
                                    maxLength={5}
                                    onChange={(e) => handleUpdateGlField(g.id!, "prefix_code", e.target.value)}
                                    className={`h-7 text-xs font-mono font-semibold text-center px-1 w-full bg-white dark:bg-slate-800 ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : ""
                                    }`}
                                  />
                                </TableCell>

                                {/* 3. รหัสบัญชี (Account Code with F2/F4 Button) */}
                                <TableCell className="text-center px-1 py-1">
                                  <div className="relative flex items-center">
                                    <Input
                                      disabled={isReadOnlyDoc}
                                      value={g.account_code || ""}
                                      maxLength={12}
                                      onChange={(e) => handleUpdateGlField(g.id!, "account_code", e.target.value)}
                                      onBlur={(e) => handleAccountCodeBlur(g.id!, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                          e.currentTarget.blur()
                                        } else if (e.key === "F2" || e.key === "F4") {
                                          e.preventDefault()
                                          openAccountLookupForLine(g.id!)
                                        }
                                      }}
                                      className={`h-7 text-xs font-mono font-bold text-center pr-7 w-full bg-white dark:bg-slate-800 ${
                                        isCancelledDoc ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-blue-700 dark:text-blue-400"
                                      }`}
                                    />
                                    {!isReadOnlyDoc && (
                                      <button
                                        type="button"
                                        onClick={() => openAccountLookupForLine(g.id!)}
                                        className="absolute right-1 text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer"
                                        title="F2/F4 ค้นหารหัสผังบัญชี"
                                      >
                                        <Search className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </TableCell>

                                {/* 4. ชื่อบัญชี / คำอธิบาย */}
                                <TableCell className="py-1 px-1.5 font-medium">
                                  <Input
                                    disabled={isReadOnlyDoc}
                                    value={g.description || g.account_name || ""}
                                    maxLength={40}
                                    onChange={(e) => handleUpdateGlField(g.id!, "description", e.target.value)}
                                    className={`h-7 text-xs px-2 w-full bg-white dark:bg-slate-800 ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-900 dark:text-slate-100"
                                    }`}
                                  />
                                </TableCell>

                                {/* 5. เลขที่เช็ค */}
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    disabled={isReadOnlyDoc}
                                    value={g.cheque_no || ""}
                                    maxLength={10}
                                    onChange={(e) => handleUpdateGlField(g.id!, "cheque_no", e.target.value)}
                                    className={`h-7 text-xs font-mono text-center px-1 w-full bg-white dark:bg-slate-800 ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]" : ""
                                    }`}
                                  />
                                </TableCell>

                                {/* 6. เดบิต (บาท) */}
                                <TableCell className="text-right px-1 py-1">
                                  <Input
                                    type="text"
                                    disabled={isReadOnlyDoc}
                                    value={g.debit_str !== undefined ? g.debit_str : (g.debit > 0 ? formatCurrency(g.debit) : "")}
                                    onChange={(e) => {
                                      const raw = e.target.value
                                      const cleaned = raw.replace(/,/g, "")
                                      const num = parseFloat(cleaned) || 0
                                      handleUpdateGlField(g.id!, "debit", num)
                                      handleUpdateGlField(g.id!, "debit_str", raw)
                                    }}
                                    onFocus={(e) => {
                                      e.target.select()
                                      if (g.debit_str === undefined) {
                                        handleUpdateGlField(g.id!, "debit_str", g.debit > 0 ? g.debit.toFixed(2) : "")
                                      }
                                    }}
                                    onBlur={() => {
                                      handleUpdateGlField(g.id!, "debit_str", undefined)
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") e.currentTarget.blur()
                                    }}
                                    className={`h-7 text-xs text-right font-mono font-bold px-2 w-full bg-white dark:bg-slate-800 ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-900 dark:text-slate-100"
                                    }`}
                                  />
                                </TableCell>

                                {/* 7. เครดิต (บาท) */}
                                <TableCell className="text-right px-1 py-1">
                                  <Input
                                    type="text"
                                    disabled={isReadOnlyDoc}
                                    value={g.credit_str !== undefined ? g.credit_str : (g.credit > 0 ? formatCurrency(g.credit) : "")}
                                    onChange={(e) => {
                                      const raw = e.target.value
                                      const cleaned = raw.replace(/,/g, "")
                                      const num = parseFloat(cleaned) || 0
                                      handleUpdateGlField(g.id!, "credit", num)
                                      handleUpdateGlField(g.id!, "credit_str", raw)
                                    }}
                                    onFocus={(e) => {
                                      e.target.select()
                                      if (g.credit_str === undefined) {
                                        handleUpdateGlField(g.id!, "credit_str", g.credit > 0 ? g.credit.toFixed(2) : "")
                                      }
                                    }}
                                    onBlur={() => {
                                      handleUpdateGlField(g.id!, "credit_str", undefined)
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") e.currentTarget.blur()
                                    }}
                                    className={`h-7 text-xs text-right font-mono font-bold px-2 w-full bg-white dark:bg-slate-800 ${
                                      isCancelledDoc ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-900 dark:text-slate-100"
                                    }`}
                                  />
                                </TableCell>

                                {/* 8. สถานะ (ปกติ / ยกเลิก) */}
                                <TableCell className="text-center px-1 py-1">
                                  <select
                                    disabled={isReadOnlyDoc}
                                    value={isCancelledDoc ? "I" : (g.status || "A")}
                                    onChange={(e) => handleUpdateGlField(g.id!, "status", e.target.value)}
                                    className={cn(
                                      "h-7 text-xs font-semibold rounded border px-1.5 py-0 w-full focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer transition-colors",
                                      isCancelledDoc || g.status === "I" || g.status === "C"
                                        ? "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800"
                                        : "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800"
                                    )}
                                  >
                                    <option value="A" className="text-emerald-700 bg-white dark:bg-slate-900 font-medium">ปกติ</option>
                                    <option value="I" className="text-rose-700 bg-white dark:bg-slate-900 font-medium">ยกเลิก</option>
                                  </select>
                                </TableCell>

                                {/* 9. ลบ */}
                                {!isReadOnlyDoc && (
                                  <TableCell className="text-center px-0.5 py-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleDeleteGlLine(g.id!)}
                                      className="h-6 w-6 p-0 mx-auto text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                                      title="ลบรายการ"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </Button>
                                  </TableCell>
                                )}
                              </TableRow>
                            )
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>

                  {/* GL Distribution Summary Footer (shrink-0) */}
                  <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
                    <span className="text-slate-500 text-[11px]">
                      * ระบบผูกผังบัญชีอัตโนมัติ: เดบิตเจ้าหนี้การค้า (5-3-01-00) • เครดิตบัญชีกระแสรายวัน ({formHeader.bank_code})
                    </span>
                    <div className="flex items-center gap-4 font-mono font-bold text-xs">
                      <span>รวมเดบิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glTotals.debit)}</strong></span>
                      <span>รวมเครดิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glTotals.credit)}</strong></span>
                      {!glTotals.isBalanced && (
                        <span className="text-rose-600 dark:text-rose-400">ผลต่าง: {formatCurrency(glTotals.diff)}</span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer — Pinned Action Bar (shrink-0 border-t bg-muted/5 px-4 py-2 flex items-center justify-between shadow-xs) */}
          <div className="border-t bg-muted/5 shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Left: กลับหน้าเดิม & Audit Trail */}
            <div className="flex items-center gap-3 text-slate-500">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 text-xs gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
              </Button>
              <span className="text-slate-600 dark:text-slate-400 font-mono text-[11px] hidden sm:inline">
                ผู้บันทึก : Admin : {formHeader.voucher_date || getTodayAS400Date()} | สถานะ :{" "}
                <strong className={
                  isCancelledDoc
                    ? "text-rose-600 dark:text-rose-400"
                    : isTransferredLocked
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-emerald-600 dark:text-emerald-400"
                }>
                  {isCancelledDoc ? "ยกเลิก" : isTransferredLocked ? "ตัดจ่ายแล้ว (อ่านอย่างเดียว)" : "ปกติ"}
                </strong>
              </span>
            </div>

            {/* Right Action Buttons with Print F8, Cancel F21, F1 Write GL & F5 Revert Invoice */}
            <div className="flex items-center gap-2">
              {/* พิมพ์เอกสาร (F8) ในโหมดแก้ไข */}
              {isEditMode && formHeader.voucher_no > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintVoucher(formHeader.voucher_no)}
                  className="h-7 text-xs text-blue-700 border-blue-200 hover:bg-blue-50 gap-1.5"
                  title="พิมพ์ใบขออนุมัติการจ่ายเงิน (F8)"
                >
                  <Printer className="w-3.5 h-3.5 text-blue-600" />
                  พิมพ์เอกสาร
                </Button>
              )}

              {/* ขอยกเลิก (F21) ในโหมดแก้ไขที่ยังไม่ยกเลิก */}
              {isEditMode && !isReadOnlyDoc && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => handleCancelFromForm()}
                  className="h-7 text-xs text-rose-700 border-rose-200 hover:bg-rose-50 gap-1.5 font-semibold"
                  title="ยกเลิกใบขออนุมัติการจ่ายเงินและคืนยอดหนี้คงเหลือ (F21)"
                >
                  <X className="w-3.5 h-3.5 text-rose-600" />
                  ขอยกเลิก (F21)
                </Button>
              )}

              {/* F5 คืนค่าใบอนุมัติจ่ายอ้างถึง invoice (เฉพาะฝั่งใบกำกับภาษีและยังไม่ยกเลิก) */}
              {formTab === "invoices" && !isReadOnlyDoc && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleF5RevertInvoice}
                  className="h-7 text-xs text-amber-700 border-amber-300 hover:bg-amber-50 gap-1.5"
                  title="F5 คืนค่าใบอนุมัติจ่ายอ้างถึง invoice (AS/400 Correct Payment Voucher)"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                  F5 คืนค่าใบอนุมัติจ่าย
                </Button>
              )}

              {/* F1 Write ลงบัญชี & บันทึก (Enter) - ซ่อนเมื่อเอกสารสถานะยกเลิก */}
              {!isReadOnlyDoc && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={handleF1WriteGLAndSave}
                    className="h-7 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs gap-1.5 shadow-xs"
                    title="F1 Write ลงบัญชีแยกประเภทและบันทึกใบอนุมัติจ่าย (AS/400 F1 Write GL)"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {saving ? "กำลัง Write ลงบัญชี..." : "F1 Write ลงบัญชี / บันทึก (Enter)"}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setViewMode("list")}
                    className="h-7 text-xs"
                  >
                    ยกเลิก
                  </Button>
                </>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-7 text-xs text-slate-700 dark:text-slate-200 border-slate-300 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 font-medium"
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          MODALS & DIALOGS
      ───────────────────────────────────────────────────────────────── */}
      {/* Voucher Print Dialog (APR260PT Layout) */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />

      {/* F4 Prompt Lookup Dialog */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        onSelect={handleLookupSelect}
      />

      {/* Dialog เลือกใบกำกับภาษีเพื่อเพิ่มในใบอนุมัติจ่าย (โหมดแก้ไข) */}
      <Dialog open={addInvoiceDialogOpen} onOpenChange={setAddInvoiceDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Plus className="w-5 h-5 text-emerald-600" />
              เลือกรายการใบกำกับภาษีเพื่อเพิ่มในใบอนุมัติจ่าย
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              รายการใบกำกับภาษีที่ยังไม่ได้จ่ายของผู้จำหน่าย <span className="font-bold text-slate-700 dark:text-slate-200">{formHeader.payee_code}</span> ({formHeader.payee_name})
            </DialogDescription>
          </DialogHeader>

          {/* Search & Actions bar */}
          <div className="px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="ค้นหาเลขที่ใบกำกับภาษี หรือ แผนก..."
                value={dialogSearchText}
                onChange={(e) => setDialogSearchText(e.target.value)}
                className="pl-8 h-8 text-xs bg-slate-50 dark:bg-slate-800/50"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectAllDialogInvs(filteredAvailableInvoices)}
                className="h-7 text-xs"
              >
                เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDeselectAllDialogInvs}
                className="h-7 text-xs"
              >
                ยกเลิกการเลือก
              </Button>
            </div>
          </div>

          {/* Table Container */}
          <div className="flex-1 overflow-auto p-4 min-h-[250px] max-h-[420px]">
            {filteredAvailableInvoices.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <ShoppingCart className="w-8 h-8 mb-2 text-slate-300 dark:text-slate-600" />
                <span className="text-sm font-medium">ไม่พบรายการใบกำกับภาษีที่สามารถเพิ่มได้</span>
                <span className="text-xs text-slate-400 mt-0.5">รายการทั้งหมดอาจถูกเลือกอยู่ในใบอนุมัตินี้แล้ว หรือไม่มีหนี้คงค้างเพิ่มเติม</span>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <TableHead className="w-12 text-center py-1.5">เลือก</TableHead>
                    <TableHead className="w-16 text-center py-1.5">แผนก</TableHead>
                    <TableHead className="w-12 text-center py-1.5">ปี</TableHead>
                    <TableHead className="w-32 text-center py-1.5">เลขที่ใบกำกับ</TableHead>
                    <TableHead className="w-28 text-right py-1.5">จำนวนเงิน</TableHead>
                    <TableHead className="w-28 text-right py-1.5 text-blue-700 font-bold">ยอดหนี้คงเหลือ</TableHead>
                    <TableHead className="w-16 text-center py-1.5">V.A.T.</TableHead>
                    <TableHead className="w-24 text-center py-1.5">วันที่</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAvailableInvoices.map((inv) => {
                    const isChecked = dialogSelectedInvNos.has(inv.invoice_no)
                    return (
                      <TableRow
                        key={`dlg-inv-${inv.invoice_no}`}
                        onClick={() => handleToggleDialogInv(inv.invoice_no)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? "bg-emerald-50/70 dark:bg-emerald-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <TableCell className="text-center py-1.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleDialogInv(inv.invoice_no)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono py-1.5">{inv.dept_code}</TableCell>
                        <TableCell className="text-center font-mono py-1.5">{inv.fiscal_year}</TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{inv.invoice_no}</TableCell>
                        <TableCell className="text-right font-mono py-1.5">{formatCurrency(inv.amount)}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{formatCurrency(inv.balance)}</TableCell>
                        <TableCell className="text-center font-mono font-semibold py-1.5">{inv.vat_flag}</TableCell>
                        <TableCell className="text-center font-mono text-slate-500 py-1.5">{inv.tax_date}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              เลือกแล้ว <span className="font-bold text-emerald-600 dark:text-emerald-400">{dialogSelectedInvNos.size}</span> รายการ
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddInvoiceDialogOpen(false)}
                className="h-8 text-xs"
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={dialogSelectedInvNos.size === 0}
                onClick={handleConfirmAddInvoices}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มเข้ารายการ ({dialogSelectedInvNos.size})
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog ยืนยันการยกเลิกใบขออนุมัติการจ่ายเงิน (F4 / F21 — แทน Browser confirm) */}
      <Dialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              ยืนยันการยกเลิกใบขออนุมัติการจ่ายเงิน
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 pt-1">
              คุณต้องการยกเลิกใบขออนุมัติการจ่ายเงินเลขที่{" "}
              <span className="font-mono font-bold text-rose-600">{formatDocNo6(cancelTargetVoucherNo)}</span>{" "}
              และคืนยอดหนี้คงเหลือกลับเข้าระบบใช่หรือไม่?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCancelConfirmOpen(false)}
              className="h-7 text-xs"
            >
              ไม่ใช่ (กลับไปหน้าเดิม)
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => cancelTargetVoucherNo && executeCancelVoucher(cancelTargetVoucherNo)}
              className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              {saving ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
