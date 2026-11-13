"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Plus,
  Banknote,
  ChevronLeft,
  ChevronRight,
  Eye,
  Printer,
  AlertCircle,
  CheckCircle2,
  Trash2,
  ArrowLeft,
  Check,
  RotateCcw,
  FileText,
  Layers,
  CreditCard,
  X,
  DollarSign,
  Download,
  Calendar,
  User,
  Building2,
  Landmark,
  CheckSquare,
  Edit,
  Save
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import { cn, formatCurrency, formatDocNo, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const PAGE_SIZE = 10

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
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

// ── Types ─────────────────────────────────────────────────────────────
interface CashPaymentItem {
  company_code: string
  branch_code?: string
  payment_no: number
  payment_date: string
  payment_date_formatted: string
  status: string
  department: string
  vendor_code: string
  payee_name: string
  doc_ref?: string
  clean_payee_name?: string
  ref_invoice_no?: string
  bank_code: string
  cheque_no?: string
  total_amount: number
  total_tax: number
  net_amount: number
  amount: number
  narrative?: string
}

interface InvoiceSubfileRow {
  selected: boolean
  branch_code: string
  dept_code: string
  fiscal_year: number
  invoice_no: string
  po_no?: number | string
  tax_date?: string
  currency?: string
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
  wht_model: string
  wht_amount: number
  net_amount: number
}

interface GLEntry {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  dept_code?: string
  debit_credit: string
  amount: number
  debit?: number
  credit?: number
  cheque_no?: string
  status?: string
  narrative: string
}

export default function APM210CPage() {
  const router = useRouter()

  // ── Mode: "list" vs "form" (APM260 Gold Standard) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formTab, setFormTab] = useState<"invoices" | "gl">("invoices")
  const [isEditMode, setIsEditMode] = useState<boolean>(false)

  // ── List View Filters ──
  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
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
  const [vendorFilter, setVendorFilter] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ── List View States ──
  const [payments, setPayments] = useState<CashPaymentItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalSumAmount, setTotalSumAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [focusedPaymentNo, setFocusedPaymentNo] = useState<number | null>(null)

  // ── Master Lookups ──
  const [lookups, setLookups] = useState<{
    departments: LookupItem[]
    banks: LookupItem[]
    vendors: (LookupItem & {
      tax_id?: string
      address1?: string
      address2?: string
      income_type?: string
      wht_rate?: number
    })[]
    accounts: LookupItem[]
    wht_types: Array<{ code: string; name: string; rate: number }>
  }>({
    departments: [],
    banks: [],
    vendors: [],
    accounts: [],
    wht_types: [],
  })

  // ── F4 Lookup Modals state ──
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<string>("")
  const [targetGlIndex, setTargetGlIndex] = useState<number | null>(null)

  // ── Form State (APM210 Cash Payment Entry) ──
  const [formHeader, setFormHeader] = useState({
    company_code: "99",
    branch_code: "00",
    dept_code: "11",
    payment_no: 0,
    payment_date: getTodayAS400Date(),
    due_date: getTodayAS400Date(),
    payee_code: "",
    payee_name: "",
    tax_id: "",
    address1: "",
    address2: "",
    withholding_tax_flag: "N" as "Y" | "N",
    tax_model: "1",
    payin_type: "1", // 1 = Cash (เงินสดในมือ) - Fixed per AS/400 APM210
    bank_code: "000", // 000 = Cash on Hand - Fixed per AS/400 APM210
    bank_name: "เงินสดในมือ (Cash on Hand)",
    narrative: "จัดทำใบจ่ายเงินสดอ้างถึงใบกำกับภาษี/ใบเสร็จ",
  })

  const [subfileInvoices, setSubfileInvoices] = useState<InvoiceSubfileRow[]>([])
  const [loadingSubfile, setLoadingSubfile] = useState(false)
  const [glLines, setGlLines] = useState<GLEntry[]>([])
  const [saving, setSaving] = useState(false)

  // ── Print Voucher Dialog ──
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // ── Cancel Modal State ──
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [paymentToCancel, setPaymentToCancel] = useState<CashPaymentItem | null>(null)
  const [cancelling, setCancelling] = useState(false)

  // ── Fetch Master Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/lookups`)
      if (res.ok) {
        const d = await res.json()
        setLookups({
          departments: (d.departments || []).map((dp: any) => ({ code: dp.code, name: dp.name })),
          banks: (d.banks || []).map((b: any) => ({ code: b.code, name: b.name, full_label: b.full_label })),
          vendors: (d.vendors || []).map((v: any) => ({
            code: v.code,
            name: v.name,
            extra: v.tax_id ? `เลขประจำตัวผู้เสียภาษี: ${v.tax_id}` : undefined,
            tax_id: v.tax_id,
            address1: v.address1,
            address2: v.address2,
            income_type: v.income_type,
            wht_rate: v.wht_rate,
          })),
          accounts: (d.accounts || []).map((a: any) => ({ code: a.code, name: a.name, full_label: a.full_label })),
          wht_types: d.wht_types || [],
        })
      }
    } catch (e) {
      console.error("Error fetching lookups:", e)
    }
  }, [])

  // ── Fetch Cash Payments List ──
  const fetchCashPayments = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.append("page", String(page))
      params.append("page_size", String(PAGE_SIZE))
      if (companyFilter !== "ALL") params.append("company", companyFilter)
      if (branchFilter !== "ALL") params.append("branch", branchFilter)
      if (deptFilter !== "ALL") params.append("dept", deptFilter)
      if (statusFilter !== "ALL") params.append("status", statusFilter)
      if (vendorFilter.trim()) params.append("vendor", vendorFilter.trim())
      if (dateFrom.trim()) params.append("date_from", dateFrom.trim())
      if (dateTo.trim()) params.append("date_to", dateTo.trim())
      if (searchQuery.trim()) params.append("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        const items = (data.items || []).map((v: any) => {
          const parsed = parseNarrativePayee(v.payee_name || "", v.ref_invoice_no)
          return {
            ...v,
            doc_ref: parsed.docRef,
            clean_payee_name: parsed.cleanName,
          }
        })
        setPayments(items)
        setTotalCount(data.total || 0)
        setTotalSumAmount(data.total_amount_sum || 0)
        if (items.length > 0 && focusedPaymentNo === null) {
          setFocusedPaymentNo(items[0].payment_no)
        }
      }
    } catch (e) {
      console.error("Error fetching cash payments:", e)
    } finally {
      setLoading(false)
    }
  }, [page, companyFilter, branchFilter, deptFilter, statusFilter, vendorFilter, dateFrom, dateTo, searchQuery, focusedPaymentNo])

  useEffect(() => {
    fetchLookups()
  }, [fetchLookups])

  useEffect(() => {
    fetchCashPayments()
  }, [fetchCashPayments])

  const focusedPayment = useMemo(() => {
    return payments.find(p => p.payment_no === focusedPaymentNo) || payments[0] || null
  }, [payments, focusedPaymentNo])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  // ── Fetch Subfile Invoices for Vendor (AS/400 BIKYM1) ──
  const fetchSubfileInvoices = useCallback(async (vendorCodeOverride?: string) => {
    const targetVendor = (typeof vendorCodeOverride === "string" ? vendorCodeOverride : formHeader.payee_code || "").trim()
    if (!targetVendor) {
      setSubfileInvoices([])
      return
    }
    setLoadingSubfile(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vendors/${targetVendor}/pending-invoices?company=${formHeader.company_code}&branch=${formHeader.branch_code}&include_reserved=true`)
      if (res.ok) {
        const d = await res.json()
        const defCode = (d.default_income_type || "").trim()
        const defRateFromApi = Number(d.default_wht_rate || 0)
        // Withholding Tax default synced with Vendor Master (setup1/ssm120 Tab 3 / BIKVM3):
        // If income_type is set and != '99' or wht_rate > 0 => 'Y', otherwise 'N'
        const hasWht = (Boolean(defCode) && defCode !== "99") || defRateFromApi > 0
        const targetWhtFlag: "Y" | "N" = hasWht ? "Y" : "N"
        const defFound = lookups.wht_types?.find(t => t.code === defCode)
        const defName = defFound ? defFound.name : ""
        const defRate = targetWhtFlag === "Y" 
          ? (defFound && defFound.rate ? defFound.rate : defRateFromApi)
          : 0

        setFormHeader(prev => ({
          ...prev,
          payee_name: d.vendor_name || prev.payee_name,
          tax_id: d.tax_id || prev.tax_id,
          address1: d.address1 || prev.address1,
          address2: d.address2 || prev.address2,
          withholding_tax_flag: targetWhtFlag,
        }))

        const invs: InvoiceSubfileRow[] = (d.invoices || []).map((inv: any) => {
          const amt = inv.balance || inv.amount || 0
          const vat = inv.vat_flag === "Y" ? Math.round(amt * 7 / 107 * 100) / 100 : 0
          const typeCode = targetWhtFlag === "Y" ? defCode : ""
          const typeName = targetWhtFlag === "Y" ? defName : ""
          const whtRate = targetWhtFlag === "Y" ? defRate : 0
          const wht = Math.round(amt * whtRate / 100 * 100) / 100
          const net = amt - wht

          return {
            selected: false,
            branch_code: inv.branch_code || "00",
            dept_code: inv.dept_code || formHeader.dept_code || "11",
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
            vat_flag: inv.vat_flag || "Y",
            vat_rate: 7,
            vat_amount: 0,
            wht_type_code: typeCode,
            wht_type_name: typeName,
            wht_rate: whtRate,
            wht_model: "1",
            wht_amount: 0,
            net_amount: 0,
          }
        })
        setSubfileInvoices(invs)
      } else {
        setSubfileInvoices([])
      }
    } catch (e) {
      console.error("Error fetching subfile invoices:", e)
      setSubfileInvoices([])
    } finally {
      setLoadingSubfile(false)
    }
  }, [formHeader.company_code, formHeader.branch_code, formHeader.dept_code, formHeader.payee_code, lookups.wht_types])

  // ── Calculate Totals ──
  const totals = useMemo(() => {
    let gross = 0
    let discount = 0
    let prepaid = 0
    let vat = 0
    let wht = 0
    let net = 0

    for (const inv of subfileInvoices) {
      if (inv.selected && inv.amount_to_pay > 0) {
        gross += inv.amount_to_pay
        discount += inv.discount || 0
        prepaid += inv.prepaid || 0
        vat += inv.vat_amount || 0
        wht += inv.wht_amount || 0
        net += inv.net_amount || 0
      }
    }

    return {
      gross: Math.round(gross * 100) / 100,
      discount: Math.round(discount * 100) / 100,
      prepaid: Math.round(prepaid * 100) / 100,
      vat: Math.round(vat * 100) / 100,
      wht: Math.round(wht * 100) / 100,
      net: Math.round(net * 100) / 100,
    }
  }, [subfileInvoices])

  const selectedInvoicesCount = useMemo(() => {
    return subfileInvoices.filter(i => i.selected).length
  }, [subfileInvoices])

  // ── Auto-generate G/L Entries ──
  useEffect(() => {
    if (viewMode !== "form") return

    const netPay = totals.net
    if (netPay <= 0) {
      setGlLines([])
      return
    }

    const newGl: GLEntry[] = []
    let seq = 1

    // 1. Dr Expense or AP (เดบิต เจ้าหนี้การค้า หรือ ค่าใช้จ่ายทั่วไป)
    const baseAmount = totals.gross - totals.discount - totals.prepaid
    newGl.push({
      seq_no: seq++,
      prefix_code: "0000",
      account_code: formHeader.payee_code ? "2-1-01-00" : "5-3-01-00",
      account_name: formHeader.payee_code ? `เจ้าหนี้การค้า - ${formHeader.payee_name}` : "ค่าใช้จ่ายดำเนินงานทั่วไป",
      dept_code: formHeader.dept_code,
      debit_credit: "D",
      amount: baseAmount,
      debit: baseAmount,
      credit: 0,
      narrative: formHeader.narrative || `จ่ายเงินสดให้แก่ ${formHeader.payee_name}`,
    })

    // 2. Cr Withholding Tax (ถ้ามี)
    if (totals.wht > 0) {
      newGl.push({
        seq_no: seq++,
        prefix_code: "0000",
        account_code: "2-1-03-00",
        account_name: "ภาษีเงินได้หัก ณ ที่จ่ายรอนำส่ง",
        dept_code: formHeader.dept_code,
        debit_credit: "C",
        amount: totals.wht,
        debit: 0,
        credit: totals.wht,
        narrative: `หัก ณ ที่จ่าย ${formHeader.payee_name}`,
      })
    }

    // 3. Cr Cash on Hand (เครดิต เงินสดในมือ 0-1-01-00)
    newGl.push({
      seq_no: seq++,
      prefix_code: "0000",
      account_code: "0-1-01-00",
      account_name: "เงินสดในมือ (Cash on Hand)",
      dept_code: formHeader.dept_code,
      debit_credit: "C",
      amount: netPay,
      debit: 0,
      credit: netPay,
      narrative: `จ่ายเงินสดตามใบสำคัญ #${formHeader.payment_no || ""}`,
    })

    setGlLines(newGl)
  }, [totals, formHeader.payee_code, formHeader.payee_name, formHeader.dept_code, formHeader.narrative, formHeader.payment_no, viewMode])

  // ── Open Create Mode (F1) ──
  const handleOpenAdd = () => {
    setIsEditMode(false)
    setFormHeader({
      company_code: "99",
      branch_code: "00",
      dept_code: "11",
      payment_no: 0,
      payment_date: getTodayAS400Date(),
      due_date: getTodayAS400Date(),
      payee_code: "",
      payee_name: "",
      tax_id: "",
      address1: "",
      address2: "",
      withholding_tax_flag: "N",
      tax_model: "1",
      payin_type: "1",
      bank_code: "000",
      bank_name: "เงินสดในมือ (Cash on Hand)",
      narrative: "จัดทำใบจ่ายเงินสดอ้างถึงใบกำกับภาษี/ใบเสร็จ",
    })
    setSubfileInvoices([])
    setGlLines([])
    setFormTab("invoices")
    setViewMode("form")
  }

  // ── Open View/Edit Mode (F5/F6) ──
  const handleViewDetail = async (item: CashPaymentItem) => {
    setIsEditMode(true)
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${item.payment_no}`)
      if (res.ok) {
        const d = await res.json()
        const h = d.header || {}
        setFormHeader({
          company_code: h.company_code || "99",
          branch_code: h.branch_code || "00",
          dept_code: h.department || "11",
          payment_no: item.payment_no,
          payment_date: h.payment_date || item.payment_date_formatted,
          due_date: h.payment_date || item.payment_date_formatted,
          payee_code: h.vendor_code || item.vendor_code || "",
          payee_name: h.payee_name || item.payee_name || "",
          tax_id: "",
          address1: "",
          address2: "",
          withholding_tax_flag: (item.total_tax > 0) ? "Y" : "N",
          tax_model: "1",
          payin_type: "1",
          bank_code: item.bank_code || "000",
          bank_name: "เงินสดในมือ (Cash on Hand)",
          narrative: h.narrative || item.narrative || "",
        })

        if (d.invoices && d.invoices.length > 0) {
          setSubfileInvoices(d.invoices.map((inv: any) => ({
            selected: true,
            branch_code: h.branch_code || "00",
            dept_code: h.department || "11",
            fiscal_year: 26,
            invoice_no: inv.invoice_no || `REC-${item.payment_no}`,
            amount: inv.amount || item.total_amount,
            balance: inv.amount || item.total_amount,
            amount_to_pay: inv.amount || item.total_amount,
            discount: 0,
            prepaid: 0,
            vat_flag: "Y",
            vat_rate: 7,
            vat_amount: 0,
            wht_type_code: "",
            wht_type_name: "",
            wht_rate: 0,
            wht_model: "1",
            wht_amount: item.total_tax || 0,
            net_amount: inv.net_amount || item.net_amount,
          })))
        } else {
          // Direct cash expense item
          setSubfileInvoices([{
            selected: true,
            branch_code: h.branch_code || "00",
            dept_code: h.department || "11",
            fiscal_year: 26,
            invoice_no: item.ref_invoice_no || `CSH-${item.payment_no}`,
            amount: item.total_amount || item.net_amount,
            balance: item.total_amount || item.net_amount,
            amount_to_pay: item.total_amount || item.net_amount,
            discount: 0,
            prepaid: 0,
            vat_flag: "N",
            vat_rate: 0,
            vat_amount: 0,
            wht_type_code: "",
            wht_type_name: "",
            wht_rate: 0,
            wht_model: "1",
            wht_amount: item.total_tax || 0,
            net_amount: item.net_amount || item.amount,
          }])
        }

        if (d.gl_entries && d.gl_entries.length > 0) {
          setGlLines(d.gl_entries.map((g: any, idx: number) => ({
            seq_no: g.seq_no || idx + 1,
            prefix_code: g.prefix_code || "0000",
            account_code: g.account_code,
            account_name: g.account_name,
            dept_code: h.department || "11",
            debit_credit: g.debit_credit || "D",
            amount: g.amount,
            debit: g.debit_credit === "D" ? g.amount : 0,
            credit: g.debit_credit === "C" ? g.amount : 0,
            narrative: g.narrative || "",
          })))
        }

        setViewMode("form")
        setFormTab("invoices")
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  // ── Return to List (F3 / F12) ──
  const handleReturnToList = () => {
    setViewMode("list")
    fetchCashPayments()
  }

  // ── Reset Form (F5 in Form Mode) ──
  const handleF5Reset = () => {
    if (subfileInvoices.length > 0) {
      setSubfileInvoices(prev => prev.map(inv => ({
        ...inv,
        amount_to_pay: inv.balance,
        discount: 0,
        prepaid: 0,
        vat_amount: inv.vat_flag === "Y" ? Math.round(inv.balance * 7 / 107 * 100) / 100 : 0,
        wht_amount: Math.round(inv.balance * inv.wht_rate / 100 * 100) / 100,
        net_amount: inv.balance - (Math.round(inv.balance * inv.wht_rate / 100 * 100) / 100),
        selected: true
      })))
      alert(`F5: คืนค่าใบจ่ายสดสำเร็จ! รีเซ็ตยอดตัดจ่ายกลับสู่ยอดคงเหลือเดิมเรียบร้อยแล้ว`)
    } else {
      handleOpenAdd()
    }
  }

  // ── Select / Deselect All Invoices ──
  const handleSelectAllInvoices = () => {
    setSubfileInvoices(prev => prev.map(inv => ({
      ...inv,
      selected: true,
      amount_to_pay: inv.balance,
      vat_amount: inv.vat_flag === "Y" ? Math.round(inv.balance * 7 / 107 * 100) / 100 : 0,
      wht_amount: Math.round(inv.balance * inv.wht_rate / 100 * 100) / 100,
      net_amount: inv.balance - (Math.round(inv.balance * inv.wht_rate / 100 * 100) / 100),
    })))
  }

  const handleDeselectAllInvoices = () => {
    setSubfileInvoices(prev => prev.map(inv => ({
      ...inv,
      selected: false,
      amount_to_pay: 0,
      vat_amount: 0,
      wht_amount: 0,
      net_amount: 0,
    })))
  }

  // ── Toggle Single Invoice Selection ──
  const handleToggleInvoice = (index: number) => {
    setSubfileInvoices(prev => prev.map((inv, idx) => {
      if (idx !== index) return inv
      const nextSel = !inv.selected
      const amt = nextSel ? inv.balance : 0
      const vat = (nextSel && inv.vat_flag === "Y") ? Math.round(amt * 7 / 107 * 100) / 100 : 0
      const wht = nextSel ? Math.round(amt * inv.wht_rate / 100 * 100) / 100 : 0
      const net = amt - wht

      return {
        ...inv,
        selected: nextSel,
        amount_to_pay: amt,
        vat_amount: vat,
        wht_amount: wht,
        net_amount: net,
      }
    }))
  }

  // ── Update Single Invoice Amount To Pay ──
  const handleUpdateInvoiceAmount = (index: number, newAmt: number) => {
    setSubfileInvoices(prev => prev.map((inv, idx) => {
      if (idx !== index) return inv
      const amt = Math.max(0, newAmt)
      const vat = inv.vat_flag === "Y" ? Math.round(amt * 7 / 107 * 100) / 100 : 0
      const wht = Math.round(amt * inv.wht_rate / 100 * 100) / 100
      const net = amt - (inv.discount || 0) - (inv.prepaid || 0) - wht

      return {
        ...inv,
        selected: amt > 0,
        amount_to_pay: amt,
        vat_amount: vat,
        wht_amount: wht,
        net_amount: net,
      }
    }))
  }

  // ── Add Manual Direct Cash Expense Line ──
  const handleAddDirectCashExpense = () => {
    const nextSeq = subfileInvoices.length + 1
    const newRow: InvoiceSubfileRow = {
      selected: true,
      branch_code: formHeader.branch_code,
      dept_code: formHeader.dept_code,
      fiscal_year: 26,
      invoice_no: `EXP-${String(nextSeq).padStart(3, "0")}`,
      amount: 0,
      balance: 0,
      amount_to_pay: 0,
      discount: 0,
      prepaid: 0,
      vat_flag: "N",
      vat_rate: 0,
      vat_amount: 0,
      wht_type_code: "",
      wht_type_name: "",
      wht_rate: 0,
      wht_model: "1",
      wht_amount: 0,
      net_amount: 0,
    }
    setSubfileInvoices(prev => [...prev, newRow])
  }

  // ── Save / Write G/L & Voucher (F1 / Enter) ──
  const handleSavePayment = async () => {
    const selectedInvs = subfileInvoices.filter(i => i.selected && i.amount_to_pay > 0)
    if (selectedInvs.length === 0 && totals.net <= 0) {
      alert("กรุณาระบุยอดตัดจ่ายหรือเพิ่มรายการจ่ายเงินสดอย่างน้อย 1 รายการเพื่อดำเนินการต่อ")
      return
    }

    setSaving(true)
    try {
      const payload = {
        fiscal_year: 26,
        company_code: formHeader.company_code,
        branch_code: formHeader.branch_code,
        payment_no: isEditMode ? formHeader.payment_no : undefined,
        payment_date: formHeader.payment_date,
        payee_name: formHeader.payee_name || "เงินสดทั่วไป",
        department: formHeader.dept_code,
        amount: totals.gross,
        vat_amount: totals.vat,
        wht_amount: totals.wht,
        net_amount: totals.net,
        narrative: formHeader.narrative,
        gl_entries: glLines.map((g, idx) => ({
          seq_no: idx + 1,
          line_no: idx + 1,
          prefix_code: g.prefix_code || "0000",
          account_code: g.account_code,
          account_name: g.account_name,
          dept_code: formHeader.dept_code,
          debit: g.debit || (g.debit_credit === "D" ? g.amount : 0),
          credit: g.credit || (g.debit_credit === "C" ? g.amount : 0),
          amount: g.amount,
          debit_credit: g.debit_credit,
          narrative: g.narrative,
        }))
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "เกิดข้อผิดพลาดในการบันทึกใบจ่ายเงินสด")
      }

      const result = await res.json()
      const savedDocNo = result.payment_no || formHeader.payment_no

      alert(`F1: Write ลงบัญชีแยกประเภทและบันทึกใบสำคัญจ่ายเงินสดสำเร็จ!\nเลขที่ใบจ่ายสด: ${formatDocNo(savedDocNo)}\nยอดจ่ายสุทธิ: ${formatCurrency(totals.net)} บาท`)

      // Open print preview
      handleOpenPrintVoucher(savedDocNo)

      setViewMode("list")
      fetchCashPayments()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  // ── Print Voucher Preview ──
  const handleOpenPrintVoucher = (paymentNo: number | string) => {
    const p = payments.find(x => x.payment_no === Number(paymentNo)) || focusedPayment
    const docNum = paymentNo || formHeader.payment_no || (p?.payment_no ?? 0)

    const voucherData: VoucherPrintData = {
      voucher_title: "ใบสำคัญจ่ายเงินสด (Cash Payment Voucher)",
      doc_no: formatDocNo(docNum),
      doc_date: formHeader.payment_date || p?.payment_date_formatted || getTodayAS400Date(),
      payment_method: "1 — เงินสดในมือ (Cash on Hand)",
      bank_name: "เงินสดในมือ (0-1-01-00)",
      payee_code: formHeader.payee_code || p?.vendor_code || "",
      payee_name: formHeader.payee_name || p?.payee_name || "ผู้รับเงินสด",
      tax_id: formHeader.tax_id || "",
      invoices: subfileInvoices.filter(i => i.selected && i.amount_to_pay > 0).map((i, idx) => ({
        seq_no: idx + 1,
        invoice_no: i.invoice_no,
        invoice_date: i.tax_date || formHeader.payment_date,
        department: i.dept_code,
        amount: i.amount_to_pay,
        wht_amount: i.wht_amount,
        net_amount: i.net_amount,
      })),
      gl_entries: glLines.map((g, idx) => ({
        seq_no: idx + 1,
        account_code: g.account_code,
        account_name: g.account_name,
        debit_credit: g.debit_credit,
        amount: g.amount,
        narrative: g.narrative,
      })),
      total_gross: totals.gross || p?.total_amount || 0,
      total_wht: totals.wht || p?.total_tax || 0,
      net_amount: totals.net || p?.net_amount || p?.amount || 0,
      narrative: formHeader.narrative || p?.narrative || "จ่ายเงินสด",
    }
    setPrintData(voucherData)
    setPrintOpen(true)
  }

  // ── Cancel Cash Payment (F4) ──
  const handleOpenCancelModal = (p: CashPaymentItem) => {
    setPaymentToCancel(p)
    setCancelModalOpen(true)
  }

  const handleConfirmCancel = async () => {
    if (!paymentToCancel) return
    setCancelling(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${paymentToCancel.payment_no}`, {
        method: "DELETE"
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ไม่สามารถยกเลิกใบจ่ายเงินสดได้")
      }
      alert(`ยกเลิกใบจ่ายเงินสด #${formatDocNo(paymentToCancel.payment_no)} เรียบร้อยแล้ว`)
      setCancelModalOpen(false)
      setPaymentToCancel(null)
      fetchCashPayments()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setCancelling(false)
    }
  }

  // ── Export to Excel ──
  const handleExportExcel = () => {
    if (payments.length === 0) {
      alert("ไม่มีข้อมูลที่จะส่งออก Excel")
      return
    }
    exportReportToExcel({
      reportCode: "APM210C",
      reportTitle: "รายงานทะเบียนใบจ่ายเงินสด (APM210C)",
      params: {
        "บริษัท": "99 — บ.ระยองอีซูซุเซลส์ จก.",
        "สาขา": branchFilter === "ALL" ? "ทุกสาขา" : branchFilter,
        "แผนก": deptFilter === "ALL" ? "ทุกแผนก" : deptFilter,
        "สถานะ": statusFilter === "ALL" ? "ทั้งหมด" : (statusFilter === "A" ? "ปกติ" : "ยกเลิก"),
      },
      headers: [
        "ลำดับ",
        "สถานะ",
        "เลขที่ใบจ่ายสด",
        "วันที่",
        "รหัสผู้รับ",
        "ชื่อผู้รับเงิน / เจ้าหนี้",
        "ธนาคาร / เช็ค / ใบเสร็จ",
        "ยอดเงินรวม",
        "หัก ณ ที่จ่าย",
        "ยอดจ่ายสุทธิ",
        "คำอธิบาย",
      ],
      rows: payments.map((p, idx) => [
        idx + 1,
        p.status === "I" ? "ยกเลิก" : "ปกติ",
        formatDocNo(p.payment_no),
        p.payment_date_formatted || p.payment_date,
        p.vendor_code || "-",
        p.clean_payee_name || p.payee_name || "-",
        p.bank_code === "000" || !p.bank_code ? "000 (เงินสด)" : `${p.bank_code} (เช็ค: ${p.cheque_no || 0})`,
        p.total_amount || p.amount,
        p.total_tax || 0,
        p.net_amount || p.amount,
        p.narrative || "-",
      ]),
      summary: {
        "ยอดเงินจ่ายสดสุทธิรวมทั้งสิ้น": totalSumAmount,
        "จำนวนรายการทั้งหมด": totalCount,
      }
    })
  }

  // ── Open Lookup Modal (F2 / F4) ──
  const openLookup = (type: "vendor" | "bank" | "dept" | "account" | "filterVendor") => {
    setLookupTargetField(type)
    if (type === "vendor" || type === "filterVendor") {
      setLookupTitle(type === "filterVendor" ? "ค้นหารหัสผู้รับเงิน / เจ้าหนี้ (Vendor Search)" : "ค้นหารหัสผู้จำหน่าย / เจ้าหนี้ (F4 Lookups — SFLVNO)")
      setLookupItems(lookups.vendors)
    } else if (type === "bank") {
      setLookupTitle("ค้นหารหัสธนาคาร / การชำระ (F4 Lookups — SFLBNK)")
      setLookupItems(lookups.banks)
    } else if (type === "dept") {
      setLookupTitle("ค้นหารหัสแผนก (F4 Lookups — SFLDEP)")
      setLookupItems(lookups.departments)
    } else if (type === "account") {
      setLookupTitle("ค้นหารหัสผังบัญชี (F2/F4 Lookups — GSKAC1)")
      setLookupItems(lookups.accounts)
    }
    setLookupOpen(true)
  }

  const handleLookupSelect = (item: LookupItem) => {
    if (lookupTargetField === "filterVendor") {
      setVendorFilter(item.code)
      setPage(1)
    } else if (lookupTargetField === "vendor") {
      const vMatch = lookups.vendors.find(v => v.code === item.code)
      const defIncome = vMatch?.income_type || ""
      const defRate = vMatch?.wht_rate || 0
      const hasWht = (Boolean(defIncome) && defIncome !== "99") || defRate > 0

      setFormHeader(prev => ({
        ...prev,
        payee_code: item.code,
        payee_name: item.name,
        tax_id: vMatch?.tax_id || prev.tax_id,
        address1: vMatch?.address1 || prev.address1,
        address2: vMatch?.address2 || prev.address2,
        withholding_tax_flag: hasWht ? "Y" : "N",
      }))
      fetchSubfileInvoices(item.code)
    } else if (lookupTargetField === "bank") {
      setFormHeader(prev => ({
        ...prev,
        bank_code: item.code,
        bank_name: item.name,
      }))
    } else if (lookupTargetField === "dept") {
      setFormHeader(prev => ({
        ...prev,
        dept_code: item.code,
      }))
    } else if (lookupTargetField === "account" && targetGlIndex !== null) {
      setGlLines(prev => prev.map((g, idx) => {
        if (idx !== targetGlIndex) return g
        return {
          ...g,
          account_code: item.code,
          account_name: item.name,
        }
      }))
      setTargetGlIndex(null)
    }
    setLookupOpen(false)
  }

  // ── Keyboard Shortcuts (F1, F2, F3, F4, F5, F8, F12, Enter) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lookupOpen || printOpen || cancelModalOpen) return

      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenAdd()
        } else {
          handleSavePayment()
        }
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "list") {
          openLookup("filterVendor")
        } else {
          openLookup("vendor")
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          handleReturnToList()
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F4") {
        if (viewMode === "list" && focusedPayment) {
          e.preventDefault()
          handleOpenCancelModal(focusedPayment)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "form") {
          handleF5Reset()
        } else if (focusedPayment) {
          handleViewDetail(focusedPayment)
        }
      } else if (e.key === "F8") {
        if (viewMode === "list" && focusedPayment) {
          e.preventDefault()
          handleOpenPrintVoucher(focusedPayment.payment_no)
        } else if (viewMode === "form") {
          e.preventDefault()
          handleOpenPrintVoucher(formHeader.payment_no)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") {
          handleReturnToList()
        } else {
          fetchCashPayments()
        }
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        if (viewMode === "form") {
          e.preventDefault()
          handleSavePayment()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, focusedPayment, formHeader, subfileInvoices, glLines, lookupOpen, printOpen, cancelModalOpen, router, fetchCashPayments])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: รายการใบจ่ายเงินสด (List Mode matching APM260 ภาพที่ 1)
      ───────────────────────────────────────────────────────────── */}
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
                    จัดทำใบจ่ายเงินสด (APM210C — Online Process Payment Cash R.V.)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-rose-600 bg-rose-500/10 border-rose-500/30">
                    APM210
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{totalCount}</strong> รายการ · ยอดเงินจ่ายสดสุทธิรวมทั้งสิ้น <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalSumAmount)}</strong> บาท
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchCashPayments()}
              className="h-7 gap-1.5 text-xs text-slate-700 dark:text-slate-300"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
              รีเฟรช (F12)
            </Button>
          </div>

          {/* Filter Panel (shrink-0) — Balanced 2-Row Layout Matching ภาพที่ 1 */}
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

              {/* รหัสผู้รับ/เจ้าหนี้ */}
              <div className="md:col-span-4 flex items-center gap-2">
                <span className="w-24 font-medium text-muted-foreground text-right shrink-0">รหัสผู้รับ/เจ้าหนี้</span>
                <div className="relative flex-1 flex gap-1">
                  <Input
                    placeholder="รหัส เช่น 99"
                    value={vendorFilter}
                    onChange={(e) => {
                      setVendorFilter(e.target.value)
                      setPage(1)
                    }}
                    className="h-7 text-xs bg-background"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openLookup("filterVendor")}
                    className="h-7 px-2 text-xs text-blue-600 border-blue-300 hover:bg-blue-50 shrink-0 gap-1"
                  >
                    <Search className="h-3 w-3" /> F2 ค้นหา
                  </Button>
                </div>
              </div>

              {/* ค้นหา */}
              <div className="md:col-span-4 flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="ค้นหาเลขที่ใบจ่ายสด / ชื่อผู้รับเงิน / ธนาคาร / เช็ค..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPage(1)
                    }}
                    className="pl-8 h-7 text-xs bg-background"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Table Container (flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner) */}
          <div className="flex-1 min-h-0 overflow-auto border-b border-border bg-card shadow-inner">
            <Table>
              <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                <TableRow className="h-7 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-mono text-[11px] py-1 px-2">#</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">สถานะ</TableHead>
                  <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่ใบจ่ายสด</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">รหัสผู้รับ</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                  <TableHead className="w-32 font-semibold text-[11px] font-mono">ธนาคาร / เช็ค / ใบเสร็จ</TableHead>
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
                        <span>กำลังโหลดข้อมูลใบจ่ายเงินสด...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : payments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบจ่ายเงินสดตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  payments.map((p, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isFocused = focusedPaymentNo === p.payment_no
                    const isCancelled = p.status === "I"
                    const gross = p.total_amount || p.amount || 0
                    const tax = p.total_tax || 0
                    const net = p.net_amount || p.amount || 0

                    return (
                      <TableRow
                        key={p.payment_no}
                        onClick={() => setFocusedPaymentNo(p.payment_no)}
                        onDoubleClick={() => handleViewDetail(p)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isFocused
                            ? "bg-amber-500/10 hover:bg-amber-500/15 font-medium border-l-4 border-l-rose-600"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isFocused && "bg-muted/15"
                        )}
                        title="ดับเบิลคลิกเพื่อแก้ไข/ดูรายละเอียดเอกสาร (F5)"
                      >
                        {/* 1. Seq with Arrow indicator */}
                        <TableCell className="text-center font-mono text-muted-foreground text-[10px] py-1 px-2">
                          {isFocused ? (
                            <span className="text-rose-600 font-bold">►</span>
                          ) : (
                            globalIdx + 1
                          )}
                        </TableCell>

                        {/* 2. Status in Col 2 per Rule 39 */}
                        <TableCell className="text-center py-1">
                          {isCancelled ? (
                            <Badge className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[10px]">
                              ยกเลิก
                            </Badge>
                          ) : (
                            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[10px]">
                              ปกติ
                            </Badge>
                          )}
                        </TableCell>

                        {/* 3. Document No (formatDocNo 6 digits blue bold) */}
                        <TableCell className="text-center font-mono font-bold text-blue-600 dark:text-blue-400 py-1">
                          {formatDocNo(p.payment_no)}
                        </TableCell>

                        {/* 4. Date */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {p.payment_date_formatted || p.payment_date}
                        </TableCell>

                        {/* 5. Vendor Code */}
                        <TableCell className="text-center font-mono text-foreground py-1">
                          {p.vendor_code || "-"}
                        </TableCell>

                        {/* 6. Payee Name */}
                        <TableCell className="font-semibold text-foreground py-1">
                          <div className="truncate max-w-[240px]">
                            {p.clean_payee_name || p.payee_name}
                          </div>
                          {p.doc_ref && (
                            <div className="text-[10px] text-blue-600 font-mono">
                              {p.doc_ref}
                            </div>
                          )}
                        </TableCell>

                        {/* 7. Bank / Ref */}
                        <TableCell className="font-mono text-muted-foreground py-1 text-[11px]">
                          {p.bank_code === "000" || !p.bank_code ? "000 (เงินสด)" : `${p.bank_code} (เช็ค: ${p.cheque_no || 0})`}
                        </TableCell>

                        {/* 8. Total Amount */}
                        <TableCell className="text-right font-mono text-foreground py-1">
                          {formatCurrency(gross)}
                        </TableCell>

                        {/* 9. WHT */}
                        <TableCell className="text-right font-mono font-semibold text-rose-600 dark:text-rose-400 py-1">
                          {tax > 0 ? formatCurrency(tax) : "0.00"}
                        </TableCell>

                        {/* 10. Net Amount */}
                        <TableCell className="text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 py-1">
                          {formatCurrency(net)}
                        </TableCell>

                        {/* 11. Actions */}
                        <TableCell className="text-center py-1">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrintVoucher(p.payment_no)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-indigo-600"
                              title="พิมพ์ใบสำคัญจ่ายสด (F8)"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleViewDetail(p)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-rose-600"
                              title="แก้ไข/ดูรายละเอียด (F5)"
                            >
                              <Edit className="h-3.5 w-3.5" />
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

          {/* Footer — Pinned Action Bar & Pagination Matching APM260 ภาพที่ 1 */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{totalCount.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                  {totalSumAmount > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดเงินจ่ายสดสุทธิรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumAmount)}</strong> บาท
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

            {/* Function Keys Row (Matching ภาพที่ 1) */}
            <div className="flex items-center justify-between gap-2 px-3 py-2 overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  size="sm"
                  onClick={handleOpenAdd}
                  className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> จัดทำใบจ่ายเงินสดใหม่ (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleViewDetail(focusedPayment)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Edit className="mr-1 h-3 w-3 text-slate-600" /> แก้ไข/ดูรายละเอียด (F5)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleOpenPrintVoucher(focusedPayment.payment_no)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-indigo-600" /> พิมพ์เอกสาร (F8)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment || focusedPayment.status === "I"}
                  onClick={() => focusedPayment && handleOpenCancelModal(focusedPayment)}
                  className="h-7 text-[11px] px-2.5 text-rose-600 hover:text-rose-700 border-rose-200 hover:bg-rose-50 shrink-0"
                >
                  <Trash2 className="mr-1 h-3 w-3" /> ยกเลิกเอกสาร (F4)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Download className="mr-1 h-3 w-3 text-emerald-600" /> ส่งออก Excel (.csv)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchCashPayments()}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <RefreshCw className="mr-1 h-3 w-3" /> รีเฟรช (F12)
                </Button>
                <span className="text-[11px] text-muted-foreground ml-1">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/disbursement")}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: ฟอร์มจัดทำ/แก้ไขใบจ่ายเงินสด (Form Mode matching APM260 ภาพที่ 2)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          
          {/* Form Header Action Bar (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-7 px-2.5 text-xs text-slate-700 dark:text-slate-300 gap-1.5 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับหน้ารายการ (F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  จัดทำใบจ่ายเงินสดอ้างถึงใบกำกับภาษี/ใบเสร็จ (Online Process Payment Cash R.V.)
                </h2>
                <Badge variant="outline" className="text-[10px] font-mono text-rose-600 bg-rose-500/10 border-rose-500/30">
                  APM210
                </Badge>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              CARD 1: ข้อมูลหัวเอกสารใบจ่ายสด (Top Form Card Matching ภาพที่ 2)
          ───────────────────────────────────────────────────────────── */}
          <div className="p-3 shrink-0">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 shadow-xs space-y-2.5">
              
              {/* Row 1: รหัสบริษัท, รหัสสาขา, เลขที่ใบอนุมัติ, วันที่ใบอนุมัติ */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                {/* บริษัท */}
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    รหัสบริษัท (Company)
                  </label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                {/* สาขา */}
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    รหัสสาขา <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formHeader.branch_code}
                    onChange={(e) => setFormHeader(p => ({ ...p, branch_code: e.target.value }))}
                    className="w-full h-7 bg-background border border-border rounded px-2 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <option value="00">00 — สำนักงานใหญ่</option>
                    <option value="01">01 — สาขา 1</option>
                    <option value="02">02 — สาขา 2</option>
                  </select>
                </div>

                {/* เลขที่ใบจ่ายสด */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      เลขที่ใบอนุมัติ / ใบจ่ายสด
                    </label>
                    <span className="text-[10px] text-blue-600 font-mono">
                      (ระบบรันอัตโนมัติ)
                    </span>
                  </div>
                  <Input
                    value={isEditMode ? formatDocNo(formHeader.payment_no) : "(ระบบรันอัตโนมัติ)"}
                    disabled
                    className={cn(
                      "h-7 text-xs font-mono font-bold",
                      isEditMode
                        ? "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        : "text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/20 border-blue-200"
                    )}
                  />
                </div>

                {/* วันที่ใบอนุมัติ */}
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    วันที่ใบอนุมัติ (DD/MM/YY)
                  </label>
                  <AS400DatePicker
                    value={formHeader.payment_date}
                    onChange={(v) => setFormHeader(p => ({ ...p, payment_date: v, due_date: v }))}
                  />
                </div>
              </div>

              {/* Row 2: ผู้จำหน่าย/เจ้าหนี้, วันครบกำหนดชำระ, คำอธิบายการลงบัญชี */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                {/* ผู้จำหน่าย / เจ้าหนี้ */}
                <div className="md:col-span-5">
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      ผู้จำหน่าย / เจ้าหนี้ <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => openLookup("vendor")}
                      className="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5"
                    >
                      <Search className="w-2.5 h-2.5" /> ค้นหาผู้ขาย (F2)
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <Input
                      value={formHeader.payee_code}
                      onChange={(e) => {
                        const v = e.target.value
                        setFormHeader(p => ({ ...p, payee_code: v }))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          if (formHeader.payee_code.trim()) {
                            fetchSubfileInvoices(formHeader.payee_code.trim())
                          }
                        }
                      }}
                      onBlur={() => {
                        if (formHeader.payee_code.trim()) {
                          fetchSubfileInvoices(formHeader.payee_code.trim())
                        }
                      }}
                      className="w-24 h-7 text-xs font-mono font-bold"
                    />
                    <Input
                      value={formHeader.payee_name}
                      onChange={(e) => setFormHeader(p => ({ ...p, payee_name: e.target.value }))}
                      placeholder="ชื่อผู้จำหน่าย / ผู้รับเงินสด"
                      className="flex-1 h-7 text-xs font-semibold text-slate-800 dark:text-slate-200"
                    />
                  </div>
                </div>

                {/* วันครบกำหนดชำระ */}
                <div className="md:col-span-3">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    วันครบกำหนดชำระ / วันที่ใบเสร็จ
                  </label>
                  <AS400DatePicker
                    value={formHeader.due_date}
                    onChange={(v) => setFormHeader(p => ({ ...p, due_date: v }))}
                  />
                </div>

                {/* คำอธิบายการลงบัญชี (G/L Narrative) */}
                <div className="md:col-span-4">
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      คำอธิบายการลงบัญชี (G/L Narrative)
                    </label>
                    <span className="text-[10px] text-slate-400 truncate">
                      (ถ้าเป็นช่องว่าง จะดึงใบอนุมัติจ่ายมาแสดงแทน)
                    </span>
                  </div>
                  <Input
                    value={formHeader.narrative}
                    onChange={(e) => setFormHeader(p => ({ ...p, narrative: e.target.value }))}
                    placeholder="จัดทำใบจ่ายเงินสดอ้างถึงใบกำกับภาษี/ใบเสร็จ"
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              {/* Row 3: ภาษีหัก ณ ที่จ่าย, ประเภทการจ่าย (Fix 1 - เงินสด), ธนาคารตัดจ่าย (Fix 000 - เงินสดในมือ) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                {/* ภาษีหัก ณ ที่จ่าย (ซิงค์ default จาก ตั้งเจ้าหนี้ ssm120) */}
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ภาษีหัก ณ ที่จ่าย (Withholding Tax)
                  </label>
                  <select
                    value={formHeader.withholding_tax_flag}
                    onChange={(e) => {
                      const newFlag = e.target.value as "Y" | "N"
                      setFormHeader(p => ({ ...p, withholding_tax_flag: newFlag }))
                      if (newFlag === "N") {
                        setSubfileInvoices(prev => prev.map(inv => ({
                          ...inv,
                          wht_type_code: "",
                          wht_type_name: "",
                          wht_rate: 0,
                          wht_amount: 0,
                          net_amount: inv.amount_to_pay - (inv.discount || 0) - (inv.prepaid || 0),
                        })))
                      } else {
                        const def = lookups.wht_types?.[0]
                        if (def) {
                          setSubfileInvoices(prev => prev.map(inv => {
                            if (inv.wht_rate > 0) return inv
                            const rate = def.rate || 0
                            const wht = Math.round(inv.amount_to_pay * rate / 100 * 100) / 100
                            return {
                              ...inv,
                              wht_type_code: def.code,
                              wht_type_name: def.name,
                              wht_rate: rate,
                              wht_amount: wht,
                              net_amount: inv.amount_to_pay - (inv.discount || 0) - (inv.prepaid || 0) - wht,
                            }
                          }))
                        }
                      }
                    }}
                    className="w-full h-7 bg-background border border-border rounded px-2 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    <option value="N">N — ไม่หักภาษี ณ ที่จ่าย</option>
                    <option value="Y">Y — หักภาษี ณ ที่จ่าย</option>
                  </select>
                </div>

                {/* ประเภทการจ่าย (Fix: 1 - เงินสดในมือ (Cash) เสมอตาม AS/400 APM210) */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      ประเภทการจ่าย (Payin Type)
                    </label>
                    <span className="text-[10px] text-red-600 dark:text-red-400 font-medium">Fix เงินสด</span>
                  </div>
                  <select
                    disabled
                    value="1"
                    className="w-full h-7 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-xs font-bold text-red-700 dark:text-red-400 cursor-not-allowed select-none [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  >
                    <option value="1">1 — เงินสดในมือ (Cash)</option>
                  </select>
                </div>

                {/* ธนาคารตัดจ่าย (Fix: 000 - เงินสดในมือ (Cash on Hand) เสมอตาม AS/400 APM210) */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      ธนาคารตัดจ่าย <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] text-red-600 dark:text-red-400 font-medium">Fix 000</span>
                  </div>
                  <select
                    disabled
                    value="000"
                    className="w-full h-7 bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-xs font-bold text-red-700 dark:text-red-400 cursor-not-allowed select-none [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  >
                    <option value="000">000 — เงินสดในมือ (Cash on Hand)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 2: แท็บข้อมูลรายการ (แท็บ 1: รายการใบกำกับภาษี / แท็บ 2: ลงบัญชี GL)
              (Matching ภาพที่ 2 เป๊ะ)
          ───────────────────────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 px-3 pb-2 pt-0 flex flex-col">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
              
              {/* Tab Navigation Header & Action Bar (shrink-0) */}
              <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 px-3 pt-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFormTab("invoices")}
                    className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "invoices"
                        ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <FileText className="w-4 h-4 text-blue-600" />
                    <span>รายการใบกำกับภาษี / ใบเสร็จ</span>
                    <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-bold">
                      {selectedInvoicesCount}/{subfileInvoices.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormTab("gl")}
                    className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "gl"
                        ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-indigo-600" />
                    <span>การลงบัญชีแยกประเภท (G/L)</span>
                    {glLines.length > 0 && (
                      <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 font-mono font-bold">
                        {glLines.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Right Tab Controls: เลือกทั้งหมด, ยกเลิกการเลือก, ยอดรวมตัดจ่ายสุทธิ */}
                <div className="flex items-center gap-2 pb-1">
                  {formTab === "invoices" && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleSelectAllInvoices}
                        className="h-6 text-[11px] px-2 text-slate-700 hover:bg-slate-100"
                      >
                        เลือกทั้งหมด
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleDeselectAllInvoices}
                        className="h-6 text-[11px] px-2 text-slate-700 hover:bg-slate-100"
                      >
                        ยกเลิกการเลือก
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddDirectCashExpense}
                        className="h-6 text-[11px] px-2 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                      >
                        + เพิ่มรายการจ่ายสด
                      </Button>
                    </>
                  )}
                  <Badge variant="outline" className="h-6 px-2.5 text-[11px] font-bold text-fuchsia-700 bg-fuchsia-50 border-fuchsia-200 dark:bg-fuchsia-950/40 dark:text-fuchsia-300">
                    ยอดรวมตัดจ่ายสุทธิ: {formatCurrency(totals.net)} บาท
                  </Badge>
                </div>
              </div>

              {/* Tab 1 Content: ตารางรายการใบกำกับภาษี / ใบเสร็จ */}
              {formTab === "invoices" && (
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                  <Table containerClassName="overflow-x-hidden overflow-y-visible">
                    <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                      <TableRow className="h-7 hover:bg-transparent">
                        <TableHead className="w-9 text-center font-bold text-[11px] px-1 py-1">เลือก</TableHead>
                        <TableHead className="w-11 text-center font-semibold text-[11px] px-1 py-1">แผนก</TableHead>
                        <TableHead className="w-9 text-center font-semibold text-[11px] px-1 py-1">ปี</TableHead>
                        <TableHead className="w-26 font-semibold text-[11px] px-1.5 py-1">เลขที่ใบกำกับ</TableHead>
                        <TableHead className="w-24 text-right font-semibold text-[11px] px-1.5 py-1">จำนวนเงิน</TableHead>
                        <TableHead className="w-24 text-right font-semibold text-[11px] px-1.5 py-1">ยอดหนี้คงเหลือ</TableHead>
                        <TableHead className="w-26 text-right font-semibold text-[11px] text-blue-600 px-1.5 py-1">ยอดตัดจ่าย</TableHead>
                        <TableHead className="w-16 text-right font-semibold text-[11px] px-1 py-1">ส่วนลด</TableHead>
                        <TableHead className="w-16 text-right font-semibold text-[11px] px-1 py-1">มัดจำ</TableHead>
                        <TableHead className="w-11 text-center font-semibold text-[11px] px-1 py-1">V.A.T.</TableHead>
                        <TableHead className="w-44 font-semibold text-[11px] px-1.5 py-1">ประเภทเงินได้</TableHead>
                        <TableHead className="w-9 text-center font-semibold text-[11px] px-1 py-1">(%)</TableHead>
                        <TableHead className="w-10 text-center font-semibold text-[11px] px-1 py-1">ภ.ง.ด.</TableHead>
                        <TableHead className="w-24 text-right font-semibold text-[11px] text-emerald-600 px-1.5 py-1">ยอดจ่ายสุทธิ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loadingSubfile ? (
                        <TableRow>
                          <TableCell colSpan={14} className="h-40 text-center text-xs text-muted-foreground">
                            <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-blue-600" />
                            <span>กำลังดึงรายการใบกำกับภาษีค้างจ่าย...</span>
                          </TableCell>
                        </TableRow>
                      ) : subfileInvoices.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={14} className="h-40 text-center text-xs text-muted-foreground">
                            <div className="flex flex-col items-center justify-center gap-1.5">
                              <span>ไม่พบรายการใบกำกับภาษีค้างจ่ายสำหรับผู้จำหน่ายนี้</span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddDirectCashExpense}
                                className="h-6 text-xs text-emerald-600 border-emerald-300 hover:bg-emerald-50 mt-1"
                              >
                                + คลิกเพื่อเพิ่มรายการค่าใช้จ่ายเงินสดโดยตรง
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : (
                        subfileInvoices.map((inv, idx) => {
                          return (
                            <TableRow
                              key={`${inv.invoice_no}-${idx}`}
                              className={cn(
                                "h-8 border-b border-border/40 text-xs transition-colors",
                                inv.selected ? "bg-blue-50/40 dark:bg-blue-950/20" : "hover:bg-muted/30"
                              )}
                            >
                              {/* 1. Checkbox */}
                              <TableCell className="text-center px-1 py-1">
                                <input
                                  type="checkbox"
                                  checked={inv.selected}
                                  onChange={() => handleToggleInvoice(idx)}
                                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 cursor-pointer"
                                />
                              </TableCell>

                              {/* 2. Dept */}
                              <TableCell className="text-center font-mono px-1 py-1">
                                {inv.dept_code}
                              </TableCell>

                              {/* 3. Year */}
                              <TableCell className="text-center font-mono px-1 py-1 text-muted-foreground">
                                {inv.fiscal_year}
                              </TableCell>

                              {/* 4. Invoice No */}
                              <TableCell className="font-mono font-bold text-blue-600 dark:text-blue-400 px-1.5 py-1">
                                {inv.invoice_no}
                              </TableCell>

                              {/* 5. Gross Amount */}
                              <TableCell className="text-right font-mono px-1.5 py-1">
                                {formatCurrency(inv.amount)}
                              </TableCell>

                              {/* 6. Balance */}
                              <TableCell className="text-right font-mono text-muted-foreground px-1.5 py-1">
                                {formatCurrency(inv.balance)}
                              </TableCell>

                              {/* 7. Amount to pay (editable input with AS/400 edit code) */}
                              <TableCell className="text-right px-1.5 py-1">
                                <AS400AmountInput
                                  value={inv.amount_to_pay}
                                  onChange={(amt) => handleUpdateInvoiceAmount(idx, amt)}
                                  className="h-6 w-full text-right font-mono font-bold text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900 border-blue-300 dark:border-blue-700 text-xs px-1"
                                />
                              </TableCell>

                              {/* 8. Discount */}
                              <TableCell className="text-right px-1 py-1">
                                <AS400AmountInput
                                  value={inv.discount || 0}
                                  onChange={(disc) => {
                                    setSubfileInvoices(prev => prev.map((item, i) => i === idx ? { ...item, discount: disc, net_amount: item.amount_to_pay - disc - (item.prepaid || 0) - item.wht_amount } : item))
                                  }}
                                  className="h-6 w-full text-right font-mono text-xs px-1 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                                />
                              </TableCell>

                              {/* 9. Prepaid */}
                              <TableCell className="text-right px-1 py-1">
                                <AS400AmountInput
                                  value={inv.prepaid || 0}
                                  onChange={(prep) => {
                                    setSubfileInvoices(prev => prev.map((item, i) => i === idx ? { ...item, prepaid: prep, net_amount: item.amount_to_pay - (item.discount || 0) - prep - item.wht_amount } : item))
                                  }}
                                  className="h-6 w-full text-right font-mono text-xs px-1 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                                />
                              </TableCell>

                              {/* 10. VAT Flag */}
                              <TableCell className="text-center font-mono px-1 py-1">
                                <select
                                  value={inv.vat_flag}
                                  onChange={(e) => {
                                    const vFlag = e.target.value as "Y" | "N"
                                    const vatAmt = vFlag === "Y" ? Math.round(inv.amount_to_pay * 7 / 107 * 100) / 100 : 0
                                    setSubfileInvoices(prev => prev.map((item, i) => i === idx ? { ...item, vat_flag: vFlag, vat_amount: vatAmt } : item))
                                  }}
                                  className="h-6 w-full bg-background border border-border rounded text-[11px] px-0.5 text-center font-mono"
                                >
                                  <option value="Y">Y</option>
                                  <option value="N">N</option>
                                </select>
                              </TableCell>

                              {/* 11. Income Type */}
                              <TableCell className="px-1.5 py-1">
                                <select
                                  value={inv.wht_type_code}
                                  onChange={(e) => {
                                    const c = e.target.value
                                    const found = lookups.wht_types.find(x => x.code === c)
                                    const rate = found ? found.rate : 0
                                    const wht = Math.round(inv.amount_to_pay * rate / 100 * 100) / 100
                                    setSubfileInvoices(prev => prev.map((item, i) => i === idx ? {
                                      ...item,
                                      wht_type_code: c,
                                      wht_type_name: found ? found.name : "",
                                      wht_rate: rate,
                                      wht_amount: wht,
                                      net_amount: item.amount_to_pay - (item.discount || 0) - (item.prepaid || 0) - wht
                                    } : item))
                                  }}
                                  title={inv.wht_type_name || "-- ไม่ระบุ --"}
                                  className="h-6 w-full bg-background border border-border rounded text-[11px] px-1 font-medium truncate"
                                >
                                  <option value="">-- ไม่ระบุ --</option>
                                  {lookups.wht_types.map(t => (
                                    <option key={t.code} value={t.code}>
                                      {t.code ? `${t.code} — ` : ""}{t.name} ({t.rate}%)
                                    </option>
                                  ))}
                                </select>
                              </TableCell>

                              {/* 12. Rate */}
                              <TableCell className="text-center font-mono px-1 py-1 text-muted-foreground">
                                {inv.wht_rate > 0 ? `${inv.wht_rate}%` : "-"}
                              </TableCell>

                              {/* 13. PND */}
                              <TableCell className="text-center font-mono px-1 py-1 text-muted-foreground">
                                {inv.wht_type_code ? (inv.fiscal_year >= 20 ? "53" : "3") : "-"}
                              </TableCell>

                              {/* 14. Net Amount */}
                              <TableCell className="text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 px-1.5 py-1">
                                {formatCurrency(inv.net_amount)}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Tab 2 Content: ตารางการลงบัญชีแยกประเภท (G/L) */}
              {formTab === "gl" && (
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
                  <Table containerClassName="overflow-x-hidden overflow-y-visible">
                    <TableHeader className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-b border-border">
                      <TableRow className="h-7 hover:bg-transparent">
                        <TableHead className="w-12 text-center font-semibold text-[11px]">ลำดับ</TableHead>
                        <TableHead className="w-16 text-center font-semibold text-[11px]">คำนำหน้า</TableHead>
                        <TableHead className="w-32 font-semibold text-[11px]">รหัสบัญชี (F4)</TableHead>
                        <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อบัญชี</TableHead>
                        <TableHead className="w-16 text-center font-semibold text-[11px]">แผนก</TableHead>
                        <TableHead className="w-28 text-right font-semibold text-[11px] text-blue-600">เดบิต (Debit)</TableHead>
                        <TableHead className="w-28 text-right font-semibold text-[11px] text-emerald-600">เครดิต (Credit)</TableHead>
                        <TableHead className="min-w-[220px] font-semibold text-[11px]">คำอธิบายรายการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {glLines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="h-40 text-center text-xs text-muted-foreground">
                            ยังไม่มีรายการลงบัญชี (ระบบจะสร้างรายการเดบิต/เครดิตให้อัตโนมัติเมื่อเลือกรายการใบกำกับภาษี)
                          </TableCell>
                        </TableRow>
                      ) : (
                        glLines.map((g, idx) => (
                          <TableRow key={idx} className="h-8 border-b border-border/40 text-xs">
                            <TableCell className="text-center font-mono py-1">{g.seq_no || idx + 1}</TableCell>
                            <TableCell className="text-center font-mono py-1">{g.prefix_code || "0000"}</TableCell>
                            <TableCell className="font-mono font-bold text-indigo-600 py-1">
                              <div className="flex items-center gap-1">
                                <span>{g.account_code}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    setTargetGlIndex(idx)
                                    openLookup("account")
                                  }}
                                  className="h-5 w-5 p-0 text-slate-400 hover:text-indigo-600"
                                >
                                  <Search className="h-2.5 w-2.5" />
                                </Button>
                              </div>
                            </TableCell>
                            <TableCell className="font-medium text-slate-800 dark:text-slate-200 py-1">
                              {g.account_name}
                            </TableCell>
                            <TableCell className="text-center font-mono py-1">{g.dept_code || formHeader.dept_code}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-blue-600 py-1">
                              {(g.debit || 0) > 0 ? formatCurrency(g.debit || 0) : "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-600 py-1">
                              {(g.credit || 0) > 0 ? formatCurrency(g.credit || 0) : "-"}
                            </TableCell>
                            <TableCell className="text-muted-foreground py-1 truncate max-w-[250px]">
                              {g.narrative || formHeader.narrative}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Bottom Summary Card of the Form (Matching ภาพที่ 2) */}
              <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/60 p-2.5 shrink-0 flex flex-wrap items-center justify-between gap-3 text-xs">
                {/* Thai Baht text */}
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-500">จำนวนเงินตัวอักษร:</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400">
                    ( {thaiBahtText(totals.net)} )
                  </span>
                </div>

                {/* 5 Stats boxes: ราคารวมตัดจ่าย, ส่วนลด, มัดจำ, หัก ณ ที่จ่าย, ยอดจ่ายสุทธิ */}
                <div className="flex items-center gap-4 text-xs font-mono ml-auto">
                  <div>
                    <span className="text-slate-500 block text-[10px]">ราคารวมตัดจ่าย (Cost Amount)</span>
                    <strong className="text-slate-900 dark:text-white font-bold">{formatCurrency(totals.gross)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">ส่วนลด (Discount)</span>
                    <strong className="text-slate-900 dark:text-white font-bold">{formatCurrency(totals.discount)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">มัดจำ (Prepaid)</span>
                    <strong className="text-slate-900 dark:text-white font-bold">{formatCurrency(totals.prepaid)}</strong>
                  </div>
                  <div>
                    <span className="text-rose-600 block text-[10px]">หัก ณ ที่จ่าย</span>
                    <strong className="text-rose-600 dark:text-rose-400 font-bold">{formatCurrency(totals.wht)}</strong>
                  </div>
                  <div className="pl-2 border-l border-slate-300 dark:border-slate-700">
                    <span className="text-slate-500 block text-[10px]">ยอดจ่ายสุทธิ (Net Payment)</span>
                    <span className="text-blue-700 dark:text-blue-400 font-black text-sm">
                      {formatCurrency(totals.net)} บาท
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Form Bottom Sticky Action Bar (Matching ภาพที่ 2) */}
          <div className="border-t bg-muted/10 shrink-0 px-4 py-2 flex items-center justify-between text-xs">
            <div className="flex items-center gap-4 text-slate-500 text-[11px]">
              <button
                type="button"
                onClick={handleReturnToList}
                className="hover:underline flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
              </button>
              <span>Entry User : Admin : {getTodayAS400Date()} | Edit User : - - - : -</span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleF5Reset}
                className="h-7 text-xs text-amber-700 border-amber-300 hover:bg-amber-50"
              >
                <RotateCcw className="w-3 h-3 mr-1" /> F5 คืนค่าใบจ่ายสด
              </Button>
              <Button
                size="sm"
                onClick={handleSavePayment}
                disabled={saving}
                className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium gap-1 shadow-xs"
              >
                {saving ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : (
                  <Check className="w-3 h-3" />
                )}
                ✓ F1 Write ลงบัญชี / บันทึก (Enter)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-7 text-xs"
              >
                ยกเลิก
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/disbursement")}
                className="h-7 text-xs"
              >
                <ArrowLeft className="w-3 h-3 mr-1" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          Cancel Confirmation Modal
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={cancelModalOpen} onOpenChange={setCancelModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600 text-base">
              <AlertCircle className="w-5 h-5" />
              ยืนยันการยกเลิกใบจ่ายเงินสด
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600 dark:text-slate-400 pt-2">
              คุณต้องการยกเลิกใบจ่ายเงินสดเลขที่ <strong className="text-slate-900 dark:text-white font-mono">{paymentToCancel ? formatDocNo(paymentToCancel.payment_no) : ""}</strong> ใช่หรือไม่?
              <br />
              การยกเลิกจะเปลี่ยนสถานะเอกสารเป็น <span className="text-rose-600 font-semibold">"ยกเลิก (I)"</span> และปรับปรุงรายการลงบัญชีแยกประเภทให้อัตโนมัติ
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancelModalOpen(false)}
              disabled={cancelling}
              className="text-xs"
            >
              ไม่ยกเลิก
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleConfirmCancel}
              disabled={cancelling}
              className="text-xs gap-1.5"
            >
              {cancelling && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              ยืนยันยกเลิกเอกสาร
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          Voucher Print Dialog
      ───────────────────────────────────────────────────────────── */}
      {printData && (
        <VoucherPrintDialog
          open={printOpen}
          onOpenChange={setPrintOpen}
          data={printData}
        />
      )}

      {/* ─────────────────────────────────────────────────────────────
          F2 / F4 Lookups Search Dialog
      ───────────────────────────────────────────────────────────── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        onSelect={handleLookupSelect}
      />
    </div>
  )
}
