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
  wht_rate: number
  wht_amount: number
  net_amount: number
  selected: boolean
}

interface GLLine {
  rc_no: number
  sq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  description: string
  cheque_no?: string
  debit: number
  credit: number
  status: string
  link?: string
}

interface LookupData {
  banks: { code: string; name: string; full_label: string; account_code?: string }[]
  vendors: { code: string; name: string; tax_id: string; address1: string; address2: string }[]
  departments: { code: string; name: string }[]
  payin_types: { code: string; name: string; label: string }[]
  accounts: { code: string; name: string; full_label: string }[]
}

const PAGE_SIZE = 10

export default function APM260CPage() {
  const router = useRouter()

  // ── View Modes: list | form (APM136 Pattern) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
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
  const [branchFilter, setBranchFilter] = useState<string>("ALL")
  const [vendorFilter, setVendorFilter] = useState<string>("")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [deptFilter, setDeptFilter] = useState<string>("ALL")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [page, setPage] = useState(1)

  // ── Lookups Data ──
  const [lookups, setLookups] = useState<LookupData>({
    banks: [],
    vendors: [],
    departments: [],
    payin_types: [],
    accounts: []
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
    status: "A"
  })

  // ── Quick-Entry Refer Line State (matching AS/400 Image 1 bottom input) ──
  const [quickRefer, setQuickRefer] = useState({
    branch: "00",
    dept: "01",
    tax_inv_no: "",
    amount_to_pay: 0,
    discount: 0,
    prepaid: 0,
    vat_flag: "Y" as "Y" | "N",
    type: "B",
    wht_pct: 1,
    r_bank: "SCB"
  })

  // ── Form State: Card 2 รายการใบกำกับภาษีที่จะตัดจ่าย (AS/400 SCRDA01) ──
  const [subfileInvoices, setSubfileInvoices] = useState<InvoiceSubfileRow[]>([])
  const [loadingSubfile, setLoadingSubfile] = useState(false)
  const [itemSearchText, setItemSearchText] = useState("")

  // ── GL Accounting Lines (Auto-Balanced matching SCRDA02 / SCRCT02 / SCRN05) ──
  const [glLines, setGlLines] = useState<GLLine[]>([])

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
  }, [branchFilter, vendorFilter, searchQuery, selectedVoucherNo])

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
  const fetchSubfileInvoices = useCallback(async () => {
    if (!formHeader.payee_code.trim()) {
      alert("กรุณาระบุรหัสผู้จำหน่าย / เจ้าหนี้ ก่อนดึงรายการที่จะตัด")
      return
    }
    setLoadingSubfile(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vendors/${formHeader.payee_code.trim()}/pending-invoices?company=${formHeader.company_code}&branch=${formHeader.branch_code}`)
      if (res.ok) {
        const d = await res.json()
        const invs = (d.invoices || []).map((inv: any) => {
          const amt = inv.balance || inv.amount || 0
          const vat = inv.vat_flag === "Y" ? Math.round(amt * 7 / 107 * 100) / 100 : 0
          const whtRate = formHeader.withholding_tax_flag === "Y" ? (formHeader.tax_model === "A" ? 3 : 1) : 0
          const wht = Math.round(amt * whtRate / 100 * 100) / 100
          const net = amt - wht

          // Check if matches entered invoice no
          const isMatched = formHeader.tax_inv_no.trim() && inv.invoice_no.toLowerCase().includes(formHeader.tax_inv_no.trim().toLowerCase())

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
            amount_to_pay: amt,
            discount: 0,
            vat_flag: (inv.vat_flag === "N" ? "N" : "Y") as "Y" | "N",
            vat_rate: 7.0,
            vat_amount: vat,
            wht_rate: whtRate,
            wht_amount: wht,
            net_amount: net,
            selected: Boolean(isMatched)
          }
        })
        setSubfileInvoices(invs)
        if (invs.length === 0) {
          alert(`ไม่พบรายการหนี้คงค้างสำหรับผู้ขาย ${formHeader.payee_code}`)
        }
      } else {
        alert("ไม่สามารถดึงรายการใบกำกับภาษีได้")
      }
    } catch (e) {
      console.error("Error loading pending invoices:", e)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setLoadingSubfile(false)
    }
  }, [formHeader])

  // ─── FILTERED SUBFILE INVOICES ───────────────────────────────────────
  const displayedSubfileInvoices = useMemo(() => {
    if (!itemSearchText.trim()) return subfileInvoices
    const q = itemSearchText.toLowerCase()
    return subfileInvoices.filter(i => 
      i.invoice_no.toLowerCase().includes(q) ||
      (i.po_no && String(i.po_no).includes(q)) ||
      i.tax_date.includes(q)
    )
  }, [subfileInvoices, itemSearchText])

  const selectedCount = useMemo(() => {
    return subfileInvoices.filter(i => i.selected).length
  }, [subfileInvoices])

  const toggleSelectInvoice = (invNo: string) => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.invoice_no === invNo) {
        return { ...inv, selected: !inv.selected }
      }
      return inv
    }))
  }

  const handleSelectAllSubfile = () => {
    setSubfileInvoices(prev => prev.map(inv => ({ ...inv, selected: true })))
  }

  const handleDeselectAllSubfile = () => {
    setSubfileInvoices(prev => prev.map(inv => ({ ...inv, selected: false })))
  }

  // ── Update row amounts ──
  const handleUpdateRowAmount = (invNo: string, payAmt: number, disc: number = 0, prep: number = 0) => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.invoice_no === invNo) {
        const gross = payAmt - disc - prep
        const vat = inv.vat_flag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
        const wht = Math.round(gross * inv.wht_rate / 100 * 100) / 100
        const net = gross - wht
        return {
          ...inv,
          amount_to_pay: payAmt,
          discount: disc,
          prepaid: prep,
          vat_amount: vat,
          wht_amount: wht,
          net_amount: net,
          selected: true
        }
      }
      return inv
    }))
  }

  // ─── TOTALS CALCULATION (FORM) ───────────────────────────────────────
  const totals = useMemo(() => {
    const selected = subfileInvoices.filter(i => i.selected)
    const gross = selected.reduce((sum, item) => sum + (item.amount_to_pay || 0), 0)
    const discount = selected.reduce((sum, item) => sum + (item.discount || 0), 0)
    const prepaid = selected.reduce((sum, item) => sum + (item.prepaid || 0), 0)
    const vat = selected.reduce((sum, item) => sum + (item.vat_amount || 0), 0)
    const wht = selected.reduce((sum, item) => sum + (item.wht_amount || 0), 0)
    const net = selected.reduce((sum, item) => sum + (item.net_amount || 0), 0)
    return { gross, discount, prepaid, vat, wht, net }
  }, [subfileInvoices])

  // ─── AUTO-GENERATE GL LINES (AS/400 SCRDA02 / SCRCT02 / SCRN05 matching Image 4) ──
  useEffect(() => {
    if (viewMode !== "form") return

    const totalGross = totals.gross
    const net = totals.net
    const wht = totals.wht

    if (totalGross === 0 && net === 0) {
      setGlLines([])
      return
    }

    // Default bank GL mapping: SCB -> 0-2-13-10, else 0-2-11-10
    const matchedBank = lookups.banks.find(b => b.code === formHeader.bank_code)
    const bankAccount = matchedBank?.account_code || (formHeader.bank_code === "SCB" ? "0-2-13-10" : "0-2-11-10")
    const bankDesc = matchedBank?.name ? matchedBank.name.slice(0, 15) : "C/A-ไทยพาณิชย์"

    const lines: GLLine[] = [
      {
        rc_no: 1,
        sq_no: 1,
        prefix_code: `${formHeader.branch_code}-${formHeader.dept_code || "01"}`,
        account_code: "5-3-01-00",
        account_name: "เจ้าหนี้การค้า-รถยนต์",
        description: "เจ้าหนี้การค้า",
        cheque_no: "",
        debit: totalGross || net,
        credit: 0,
        status: "",
        link: formHeader.link_code || "N"
      }
    ]

    if (wht > 0) {
      lines.push({
        rc_no: 2,
        sq_no: 2,
        prefix_code: `${formHeader.branch_code}-00`,
        account_code: "2-1-31-00",
        account_name: "ภาษีเงินได้หัก ณ ที่จ่ายรอนำส่ง",
        description: `ภาษีหัก ณ ที่จ่าย ภ.ง.ด. ${formHeader.tax_model}`,
        cheque_no: "",
        debit: 0,
        credit: wht,
        status: "",
        link: formHeader.link_code || "N"
      })
    }

    lines.push({
      rc_no: lines.length + 1,
      sq_no: lines.length + 1,
      prefix_code: `${formHeader.branch_code}-00`,
      account_code: bankAccount,
      account_name: matchedBank?.name || "C/A-ไทยพาณิชย์ 523-3-03824",
      description: bankDesc,
      cheque_no: "",
      debit: 0,
      credit: net,
      status: "A",
      link: formHeader.link_code || "N"
    })

    setGlLines(lines)
  }, [viewMode, totals, formHeader.branch_code, formHeader.dept_code, formHeader.bank_code, formHeader.bank_name, formHeader.tax_model, formHeader.link_code, lookups.banks])

  // ─── F5: คืนค่าใบอนุมัติจ่ายอ้างถึง INVOICE (AS/400 F5 CORRECT PAYMENT VOUCHER) ──
  const handleF5RevertInvoice = () => {
    if (subfileInvoices.length === 0) {
      // Re-fetch invoices from archive/ledger
      fetchSubfileInvoices()
      alert("F5: คืนค่าใบอนุมัติจ่ายอ้างถึง invoice — ทำการดึงรายการใบกำกับภาษีต้นทางกลับมาให้แก้ไขใหม่เรียบร้อยแล้ว")
      return
    }

    // Reset selected items to full original balance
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
    alert(`F5: คืนค่าใบอนุมัติจ่ายอ้างถึง invoice สำเร็จ! รีเซ็ตยอดตัดจ่ายของใบกำกับภาษี ${subfileInvoices.length} รายการกลับสู่ยอดเต็มเรียบร้อยแล้ว`)
  }

  // ─── F1: WRITE ลงบัญชีแยกประเภท & บันทึกเอกสาร (AS/400 F1 WRITE G/L) ──
  const handleF1WriteGLAndSave = async () => {
    const selectedInvoices = subfileInvoices.filter(i => i.selected)
    if (selectedInvoices.length === 0) {
      alert("กรุณาเลือกรายการใบกำกับภาษีที่จะตัดจ่ายอย่างน้อย 1 รายการ (หรือกด 'ดึงรายการที่จะตัด' แล้วติ๊กเลือก)")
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
        total_tax: totals.wht,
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
          remark: `ตัดจ่ายใบกำกับ ${inv.invoice_no}`
        })),
        gl_entries: glLines.map((g, idx) => ({
          seq_no: idx + 1,
          line_no: idx + 1,
          prefix_code: g.prefix_code,
          account_code: g.account_code,
          account_name: g.account_name,
          dept_code: formHeader.dept_code,
          debit: g.debit,
          credit: g.credit,
          amount: g.debit > 0 ? g.debit : g.credit,
          debit_credit: g.debit > 0 ? "D" : "C",
          cheque_no: g.cheque_no || "",
          status: g.status || "A",
          narrative: g.description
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
        throw new Error(errJson.detail || "เกิดข้อผิดพลาดในการบันทึกและ Write ลงบัญชี")
      }

      const result = await res.json()
      const savedDocNo = result.voucher_no || formHeader.voucher_no

      alert(`F1: Write ลงบัญชีแยกประเภทและบันทึกใบขออนุมัติการจ่ายเงินสำเร็จ!\nเลขที่ใบอนุมัติ: ${savedDocNo}\nยอดจ่ายสุทธิ: ${formatCurrency(totals.net)} บาท`)

      // Open print voucher preview immediately
      handleOpenPrintVoucher(savedDocNo)

      setViewMode("list")
      fetchVouchers()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการบันทึกข้อมูล")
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
      setGlLines(prev => {
        if (prev.length === 0) return prev
        return prev.map((g, idx) => idx === 0 ? {
          ...g,
          account_code: item.code,
          account_name: item.name,
          description: item.name
        } : g)
      })
    }
  }

  const handleVendorCodeBlur = (code: string) => {
    const clean = code.trim()
    if (!clean) return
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
      status: "A"
    })
    setSubfileInvoices([])
    setGlLines([])
    setQuickRefer({
      branch: "00",
      dept: "01",
      tax_inv_no: "",
      amount_to_pay: 0,
      discount: 0,
      prepaid: 0,
      vat_flag: "Y",
      type: "B",
      wht_pct: 1,
      r_bank: lookups.banks.length > 0 ? lookups.banks[0].code : "SCB"
    })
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
        status: h.status || "A"
      })

      // Map invoices to subfile
      setSubfileInvoices(invs.map((i: any) => ({
        branch_code: h.branch_code || "00",
        dept_code: i.department || h.dept_code || "01",
        fiscal_year: 26,
        invoice_no: i.invoice_no,
        po_no: i.po_no,
        tax_date: i.invoice_date || h.approval_date || "19/10/26",
        currency: "BHT",
        amount: i.gross_amount || i.invoice_amount || 0,
        balance: i.gross_amount || i.invoice_amount || 0,
        amount_to_pay: i.gross_amount || i.invoice_amount || 0,
        discount: i.discount || 0,
        vat_flag: "Y",
        vat_rate: i.vat_rate || 7,
        vat_amount: i.vat_amount || 0,
        wht_rate: 1,
        wht_amount: i.tax_amount || i.wht_amount || 0,
        net_amount: i.net_amount || 0,
        selected: true
      })))

      setViewMode("form")
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลเอกสาร")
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
        doc_no: `RY-${h.voucher_no}`,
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
      alert(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลสำหรับพิมพ์")
    }
  }

  // ─── CANCEL / DELETE VOUCHER ─────────────────────────────────────────
  const handleDeleteVoucher = async () => {
    if (!selectedVoucher) return
    if (!confirm(`คุณต้องการยกเลิกใบขออนุมัติการจ่ายเงินเลขที่ ${selectedVoucher.voucher_no} ใช่หรือไม่?`)) return

    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${selectedVoucher.voucher_no}`, {
        method: "DELETE"
      })
      if (!res.ok) throw new Error("ไม่สามารถยกเลิกเอกสารได้")
      alert(`ยกเลิกใบขออนุมัติการจ่ายเงินเลขที่ ${selectedVoucher.voucher_no} สำเร็จ`)
      fetchVouchers()
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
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
        v.voucher_no,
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
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, selectedVoucher, lookupOpen, printOpen, isEditMode, formHeader, fetchVouchers, router, subfileInvoices, totals])

  return (
    <div className="flex-1 flex flex-col p-4 md:p-6 space-y-4 max-w-7xl mx-auto w-full">
      {/* ─────────────────────────────────────────────────────────────────
          VIEW MODE 1: LIST VIEW (มาตรฐานตารางตาม APM150 ภาพที่ 2)
      ───────────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="space-y-4">
          {/* Top Program Header Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 rounded-lg text-rose-600 dark:text-rose-400">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                      จัดทำใบอนุมัติการจ่ายเงิน (APM260C — Issue Payment Approval Voucher)
                    </h1>
                    <Badge variant="outline" className="bg-pink-50 text-pink-700 border-pink-300 dark:bg-pink-950/40 dark:text-pink-400 font-mono text-xs">
                      APM260
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    ทั้งหมด {filteredVouchers.length} รายการ • ยอดเงินจ่ายสุทธิรวมทั้งสิ้น{" "}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                      {formatCurrency(totalSumAmount)}
                    </span>{" "}
                    บาท
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fetchVouchers()}
                  className="h-8 gap-1.5 text-xs text-slate-700 dark:text-slate-300"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
                  รีเฟรช (F12)
                </Button>
              </div>
            </div>

            {/* Balanced 2-Row Filter Bar */}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-col md:flex-row gap-3 items-center">
                <div className="relative flex-1 w-full">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      setPage(1)
                    }}
                    placeholder="ค้นหาเลขที่ใบอนุมัติ / ชื่อผู้รับเงิน / รหัส / ธนาคาร / เลขที่เช็ค..."
                    className="pl-9 h-9 text-xs bg-slate-50/50 dark:bg-slate-900"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto">
                  <span className="text-xs text-slate-500 whitespace-nowrap">ช่วงวันที่:</span>
                  <div className="w-32">
                    <AS400DatePicker
                      value={dateFrom}
                      onChange={(v) => {
                        setDateFrom(v)
                        setPage(1)
                      }}
                      placeholder="จาก วันที่"
                    />
                  </div>
                  <span className="text-xs text-slate-400">ถึง</span>
                  <div className="w-32">
                    <AS400DatePicker
                      value={dateTo}
                      onChange={(v) => {
                        setDateTo(v)
                        setPage(1)
                      }}
                      placeholder="ถึง วันที่"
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
                      className="h-8 px-2 text-xs text-slate-500 hover:text-slate-700"
                    >
                      ล้าง
                    </Button>
                  )}
                </div>
              </div>

              {/* Row 2: AS/400 Classification Dropdowns */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">สาขา:</span>
                  <select
                    value={branchFilter}
                    onChange={(e) => {
                      setBranchFilter(e.target.value)
                      setPage(1)
                    }}
                    className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium"
                  >
                    <option value="ALL">-- ทุกสาขา --</option>
                    <option value="00">00 — สำนักงานใหญ่</option>
                    <option value="01">01 — สาขา 1</option>
                    <option value="02">02 — สาขา 2</option>
                  </select>
                </div>

                {/* 2. รหัสผู้รับเงิน / เจ้าหนี้ (Vendor Filter - แทนประเภทตามคำขอผู้ใช้) */}
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">รหัสผู้รับ/เจ้าหนี้:</span>
                  <div className="flex items-center gap-1">
                    <Input
                      value={vendorFilter}
                      onChange={(e) => {
                        setVendorFilter(e.target.value)
                        setPage(1)
                      }}
                      placeholder="รหัส เช่น 99909"
                      className="h-8 w-28 text-xs font-mono font-bold bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openLookup("filterVendor")}
                      className="h-8 px-2 text-xs text-blue-600 dark:text-blue-400 gap-1 border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                      title="ค้นหารหัสผู้รับเงิน / เจ้าหนี้ (F2)"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>F2 ค้นหา</span>
                    </Button>
                    {vendorFilter && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setVendorFilter("")
                          setPage(1)
                        }}
                        className="h-8 px-1.5 text-xs text-slate-400 hover:text-rose-600"
                        title="ล้างตัวกรอง"
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                  {selectedFilterVendorName && (
                    <span className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold max-w-[180px] truncate bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900">
                      {selectedFilterVendorName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">แผนก:</span>
                  <select
                    value={deptFilter}
                    onChange={(e) => {
                      setDeptFilter(e.target.value)
                      setPage(1)
                    }}
                    className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium"
                  >
                    <option value="ALL">ทุกแผนก (ALL)</option>
                    {lookups.departments.map(d => (
                      <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">สถานะ:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value)
                      setPage(1)
                    }}
                    className="h-8 px-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium"
                  >
                    <option value="ALL">ทั้งหมด</option>
                    <option value="A">ปกติ</option>
                    <option value="I">ยกเลิก</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/80 dark:bg-slate-800/50">
                  <TableRow className="border-b border-slate-200 dark:border-slate-800">
                    <TableHead className="w-10 text-center font-bold text-slate-700 dark:text-slate-300">#</TableHead>
                    <TableHead className="w-36 font-bold text-slate-700 dark:text-slate-300">ประเภทเอกสาร</TableHead>
                    <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-300">เลขที่ใบอนุมัติ</TableHead>
                    <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-300">วันที่</TableHead>
                    <TableHead className="w-20 font-bold text-slate-700 dark:text-slate-300">รหัสผู้รับ</TableHead>
                    <TableHead className="min-w-[220px] font-bold text-slate-700 dark:text-slate-300">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                    <TableHead className="w-44 font-bold text-slate-700 dark:text-slate-300">ธนาคาร / เช็ค</TableHead>
                    <TableHead className="w-28 text-right font-bold text-slate-700 dark:text-slate-300">ยอดเงินรวม</TableHead>
                    <TableHead className="w-24 text-right font-bold text-slate-700 dark:text-slate-300">หัก ณ ที่จ่าย</TableHead>
                    <TableHead className="w-32 text-right font-bold text-slate-700 dark:text-slate-300">ยอดจ่ายสุทธิ</TableHead>
                    <TableHead className="w-20 text-center font-bold text-slate-700 dark:text-slate-300">สถานะ</TableHead>
                    <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-300">จัดการ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={12} className="h-40 text-center text-slate-500">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <RefreshCw className="w-5 h-5 animate-spin text-rose-500" />
                          <span className="text-xs">กำลังโหลดข้อมูลใบขออนุมัติการจ่ายเงิน...</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : paginatedVouchers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={12} className="h-32 text-center text-slate-500 text-xs">
                        ไม่พบข้อมูลตามเงื่อนไขที่เลือก
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedVouchers.map((v, idx) => {
                      const isSelected = selectedVoucherNo === v.voucher_no
                      const isCredit = v.doc_code === "176"
                      return (
                        <TableRow
                          key={`${v.voucher_no}-${v.doc_code}-${idx}`}
                          onClick={() => {
                            setSelectedVoucherNo(v.voucher_no)
                            setSelectedVoucher(v)
                          }}
                          onDoubleClick={() => handleOpenEditForm(v)}
                          className={cn(
                            "cursor-pointer transition-colors text-xs border-b border-slate-100 dark:border-slate-800/80 hover:bg-slate-50/80 dark:hover:bg-slate-800/50",
                            isSelected && "bg-rose-50/40 dark:bg-rose-950/20 font-medium"
                          )}
                          title="ดับเบิลคลิกเพื่อแก้ไข/ดูรายละเอียดเอกสาร"
                        >
                          <TableCell className="text-center font-mono text-slate-400">
                            {isSelected ? (
                              <span className="text-blue-600 font-bold">►</span>
                            ) : (
                              (page - 1) * PAGE_SIZE + idx + 1
                            )}
                          </TableCell>

                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[11px] font-medium border px-2 py-0.5",
                                isCredit
                                  ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300"
                                  : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300"
                              )}
                            >
                              {isCredit ? "176 — ตั้งเบิกเจ้าหนี้" : "177 — จ่ายสด"}
                            </Badge>
                          </TableCell>

                          <TableCell className="font-mono font-bold text-blue-600 hover:underline">
                            {v.voucher_no}
                          </TableCell>

                          <TableCell className="text-center font-mono text-slate-700 dark:text-slate-300">
                            {v.voucher_date_formatted || "-"}
                          </TableCell>

                          <TableCell className="font-mono text-slate-500">
                            {v.payee_code || "-"}
                          </TableCell>

                          <TableCell>
                            <div className="flex flex-col gap-0.5">
                              <span className="text-slate-800 dark:text-slate-200 font-medium line-clamp-1">
                                {v.payee_name}
                              </span>
                              {v.doc_ref && (
                                <span className="inline-block self-start font-mono text-[10px] bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 px-1.5 py-0.2 rounded">
                                  {v.doc_ref}
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-slate-600 dark:text-slate-400">
                            <div className="truncate max-w-[170px]">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {v.bank_code || "-"}
                              </span>
                              {v.cheque_no && (
                                <span className="text-[11px] text-slate-500 ml-1">
                                  (เช็ค: {v.cheque_no})
                                </span>
                              )}
                            </div>
                          </TableCell>

                          <TableCell className="text-right font-mono text-slate-700 dark:text-slate-300">
                            {formatCurrency(v.total_amount)}
                          </TableCell>

                          <TableCell className="text-right font-mono text-amber-700 dark:text-amber-400 font-semibold">
                            {formatCurrency(v.total_tax)}
                          </TableCell>

                          <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(v.net_amount)}
                          </TableCell>

                          <TableCell className="text-center">
                            {v.status === "A" ? (
                              <span className="inline-block bg-emerald-50 text-emerald-700 border border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full text-[11px]">
                                ปกติ
                              </span>
                            ) : (
                              <span className="inline-block bg-rose-50 text-rose-700 border border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full text-[11px]">
                                ยกเลิก
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleOpenPrintVoucher(v.voucher_no)
                                }}
                                className="h-7 w-7 p-0 text-slate-600 hover:text-blue-600"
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
                                className="h-7 w-7 p-0 text-slate-600 hover:text-amber-600"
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

            {/* Table Footer */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs text-slate-500 bg-slate-50/50 dark:bg-slate-900/50">
              <div>
                ทั้งหมด <span className="font-semibold text-slate-800 dark:text-slate-200">{filteredVouchers.length}</span> รายการ
                (แสดงหน้าละ {PAGE_SIZE} แถว) • ยอดเงินจ่ายสุทธิรวมทั้งสิ้น:{" "}
                <span className="font-bold font-mono text-emerald-700 dark:text-emerald-400">
                  {formatCurrency(totalSumAmount)}
                </span> บาท
              </div>

              <div className="flex items-center gap-2">
                <span className="text-slate-600">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-0.5" /> ก่อนหน้า
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                >
                  ถัดไป <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                </Button>
              </div>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="sticky bottom-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-lg flex flex-wrap justify-between items-center gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={handleOpenAddForm}
                className="h-9 px-4 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow"
              >
                <Plus className="w-4 h-4" /> จัดทำใบอนุมัติใหม่ (F1)
              </Button>
              <Button
                variant="outline"
                disabled={!selectedVoucher}
                onClick={() => selectedVoucher && handleOpenEditForm(selectedVoucher)}
                className="h-9 px-3 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <Edit className="w-3.5 h-3.5" /> แก้ไข/ดูรายละเอียด (F5)
              </Button>
              <Button
                variant="outline"
                disabled={!selectedVoucher}
                onClick={() => selectedVoucher && handleOpenPrintVoucher(selectedVoucher.voucher_no)}
                className="h-9 px-3 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร (F8)
              </Button>
              <Button
                variant="outline"
                disabled={!selectedVoucher}
                onClick={handleDeleteVoucher}
                className="h-9 px-3 text-xs gap-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> ยกเลิกเอกสาร (F4)
              </Button>
              <Button
                variant="outline"
                onClick={handleExportExcel}
                className="h-9 px-3 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" /> ส่งออก Excel (.csv)
              </Button>
              <Button
                variant="outline"
                onClick={() => fetchVouchers()}
                className="h-9 px-3 text-xs gap-1.5 text-slate-700 dark:text-slate-200"
              >
                <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช (F12)
              </Button>
            </div>

            <div>
              <Button
                variant="ghost"
                onClick={() => router.push("/disbursement")}
                className="h-9 px-4 text-xs text-slate-600 hover:text-slate-900 gap-1.5"
              >
                ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          VIEW MODE 2: FORM VIEW (ถอดแบบลูกเล่นตาม APM136 เป๊ะๆ 100%)
      ───────────────────────────────────────────────────────────────── */}
      {viewMode === "form" && (
        <div className="space-y-4">
          {/* Top Return Header (matching APM136 Header) */}
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 px-2.5 text-xs text-slate-700 dark:text-slate-300 gap-1.5 border-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับหน้ารายการ (F12)
            </Button>
            <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                จัดทำใบอนุมัติการจ่ายเงินอ้างถึงใบกำกับภาษี (Online Issue Payment Approval Voucher)
              </h2>
              <Badge variant="outline" className="text-[11px] font-mono text-rose-600 bg-rose-50 border-rose-300">
                APM260
              </Badge>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              การ์ดที่ 1: ข้อมูลหัวเอกสารใบขออนุมัติการจ่ายเงิน (AS/400 SCRN01 100%)
          ───────────────────────────────────────────────────────────── */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-rose-600" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                  1. ข้อมูลหัวเอกสารใบขออนุมัติการจ่ายเงิน (AS/400 BIKRT3 / SCRN01)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                * ระบุรหัสผู้รับเงิน / เลขที่ใบกำกับ แล้วกด &quot;ดึงรายการที่จะตัด (Enter)&quot; และคลิกเลือกรายการที่ต้องการตัดจ่าย
              </span>
            </div>

            {/* Row 1: ประเภทเอกสาร, บริษัท, สาขา, แผนก, เลขที่ใบอนุมัติ, วันที่ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. ประเภทเอกสาร */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  ประเภทเอกสาร <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formHeader.doc_code}
                  onChange={(e) => setFormHeader(p => ({ ...p, doc_code: e.target.value }))}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="176">176 — ตั้งเบิกเจ้าหนี้ (Credit)</option>
                  <option value="177">177 — ใบสำคัญจ่ายสด (Cash)</option>
                </select>
              </div>

              {/* 2. รหัสบริษัท */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสบริษัท (Company)
                </label>
                <Input
                  value="99 — บ.ระยองอีซูซุเซลส์ จก."
                  disabled
                  className="w-full h-7 px-2 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                />
              </div>

              {/* 3. รหัสสาขา */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  รหัสสาขา <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formHeader.branch_code}
                  onChange={(e) => setFormHeader(p => ({ ...p, branch_code: e.target.value }))}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขา 1</option>
                  <option value="02">02 — สาขา 2</option>
                </select>
              </div>

              {/* 4. แผนก */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  แผนก <span className="text-rose-500">*</span>
                </label>
                <select
                  value={formHeader.dept_code}
                  onChange={(e) => setFormHeader(p => ({ ...p, dept_code: e.target.value }))}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  {lookups.departments.map(d => (
                    <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                  ))}
                </select>
              </div>

              {/* 5. เลขที่ใบอนุมัติ */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                    เลขที่ใบอนุมัติ
                  </label>
                  <span className={`text-[10px] font-normal ${isEditMode ? "text-amber-600 dark:text-amber-400 font-semibold" : "text-blue-600 dark:text-blue-400"}`}>
                    {isEditMode ? "(เอกสารเดิม)" : "(ระบบรันอัตโนมัติ)"}
                  </span>
                </div>
                <Input
                  disabled
                  value={formHeader.voucher_no ? String(formHeader.voucher_no) : "(ระบบรันอัตโนมัติ)"}
                  className={`h-7 text-xs font-mono font-bold ${
                    isEditMode
                      ? "text-red-700 dark:text-red-400 bg-red-50/40 border-red-300 dark:border-red-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                      : "bg-slate-50 dark:bg-slate-800/60 text-blue-600 dark:text-blue-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  }`}
                />
              </div>

              {/* 6. วันที่ใบอนุมัติ */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  วันที่ใบอนุมัติ (DD/MM/YY)
                </label>
                <AS400DatePicker
                  value={formHeader.voucher_date}
                  onChange={(v) => setFormHeader(p => ({ ...p, voucher_date: v }))}
                  placeholder="DD/MM/YY"
                />
              </div>
            </div>

            {/* Row 2: ผู้จำหน่าย/เจ้าหนี้, เลขที่ใบส่งของ/ใบกำกับ, วันครบกำหนด, ธนาคารตัดจ่าย */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* 7. ผู้จำหน่าย / เจ้าหนี้ (ครอบคลุม 3 คอลัมน์) */}
              <div className="sm:col-span-2 md:col-span-2 lg:col-span-3">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium text-xs flex items-center gap-1.5">
                    <span>ผู้จำหน่าย / เจ้าหนี้ <span className="text-rose-500">*</span></span>
                    {formHeader.vendor_branch_name && (
                      <span className="text-[10px] text-slate-500 font-normal">
                        ({formHeader.vendor_branch_name} / {formHeader.tax_id})
                      </span>
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() => openLookup("vendor")}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 font-semibold hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <Search className="w-3 h-3" /> ค้นหาผู้ขาย (F2)
                  </button>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={formHeader.payee_code}
                    onChange={(e) => setFormHeader(p => ({ ...p, payee_code: e.target.value }))}
                    onBlur={(e) => handleVendorCodeBlur(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleVendorCodeBlur(formHeader.payee_code)
                      }
                    }}
                    maxLength={5}
                    className="w-20 h-7 font-mono text-xs font-bold bg-white dark:bg-slate-800"
                  />
                  <Input
                    disabled
                    value={formHeader.payee_name}
                    className="flex-1 h-7 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>

              {/* 8. เลขที่ใบส่งของ / ใบกำกับ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  เลขที่ใบส่งของ / ใบกำกับ
                </label>
                <Input
                  maxLength={15}
                  value={formHeader.tax_inv_no}
                  onChange={(e) => setFormHeader(p => ({ ...p, tax_inv_no: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      fetchSubfileInvoices()
                    }
                  }}
                  className="h-7 font-mono text-xs"
                />
              </div>

              {/* 9. วันครบกำหนดชำระ */}
              <div>
                <label className="block text-slate-600 dark:text-slate-400 mb-1 font-medium text-xs">
                  วันครบกำหนดชำระ
                </label>
                <AS400DatePicker
                  value={formHeader.due_date}
                  onChange={(v) => setFormHeader(p => ({ ...p, due_date: v }))}
                  placeholder="DD/MM/YY"
                />
              </div>

              {/* 10. ธนาคารตัดจ่าย */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                    ธนาคารตัดจ่าย <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => openLookup("bank")}
                    className="text-[10px] text-blue-600 hover:underline"
                  >
                    F4
                  </button>
                </div>
                <select
                  value={formHeader.bank_code}
                  onChange={(e) => {
                    const b = lookups.banks.find(x => x.code === e.target.value)
                    setFormHeader(p => ({ ...p, bank_code: e.target.value, bank_name: b?.name || e.target.value }))
                  }}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-rose-500"
                >
                  {lookups.banks.map(b => (
                    <option key={b.code} value={b.code}>{b.full_label || `${b.code} — ${b.name}`}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 3: Withholding Tax, Tax Model (Type), Payin Type, Tax Id (AS/400 Image 2 & 3) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* Withholding Tax (Y/N) */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  ภาษีหัก ณ ที่จ่าย (Withholding Tax)
                </label>
                <select
                  value={formHeader.withholding_tax_flag}
                  onChange={(e) => setFormHeader(p => ({ ...p, withholding_tax_flag: e.target.value as "Y" | "N" }))}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold"
                >
                  <option value="N">N — ไม่หักภาษี ณ ที่จ่าย</option>
                  <option value="Y">Y — มีการหักภาษี ณ ที่จ่าย</option>
                </select>
              </div>

              {/* Tax Model (Type: A-ภงด.3 B-ภงด.53 C-ภงด.1 D-ภงด.2) */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  ประเภทเงินได้ (Type ภ.ง.ด.)
                </label>
                <select
                  value={formHeader.tax_model}
                  onChange={(e) => setFormHeader(p => ({ ...p, tax_model: e.target.value as any }))}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold"
                >
                  <option value="B">B — ภ.ง.ด. 53 (นิติบุคคล)</option>
                  <option value="A">A — ภ.ง.ด. 3 (บุคคลธรรมดา)</option>
                  <option value="C">C — ภ.ง.ด. 1</option>
                  <option value="D">D — ภ.ง.ด. 2</option>
                </select>
              </div>

              {/* Payin Type (L-Local, U-Upcountry) */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  ประเภทการโอน (Payin Type)
                </label>
                <select
                  value={formHeader.payin_type}
                  onChange={(e) => setFormHeader(p => ({ ...p, payin_type: e.target.value as any }))}
                  className="w-full h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold"
                >
                  <option value="L">L — โอนในเขต (Local)</option>
                  <option value="U">U — โอนข้ามเขต (Upcountry)</option>
                </select>
              </div>

              {/* Tax Id */}
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  เลขประจำตัวผู้เสียภาษี (Tax ID)
                </label>
                <Input
                  maxLength={15}
                  value={formHeader.tax_id}
                  onChange={(e) => setFormHeader(p => ({ ...p, tax_id: e.target.value }))}
                  className="h-7 font-mono text-xs text-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            {/* Row 4: ที่อยู่ผู้รับเงิน (Address - 1, 2, 3, 4 - AS/400 Image 2 & 3) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  Address - 1
                </label>
                <Input
                  maxLength={50}
                  value={formHeader.address1}
                  onChange={(e) => setFormHeader(p => ({ ...p, address1: e.target.value }))}
                  className="h-7 text-xs"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  Address - 2
                </label>
                <Input
                  maxLength={50}
                  value={formHeader.address2}
                  onChange={(e) => setFormHeader(p => ({ ...p, address2: e.target.value }))}
                  className="h-7 text-xs"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  Address - 3
                </label>
                <Input
                  maxLength={50}
                  value={formHeader.address3}
                  onChange={(e) => setFormHeader(p => ({ ...p, address3: e.target.value }))}
                  className="h-7 text-xs"
                  placeholder="(ถ้ามี)"
                />
              </div>
              <div>
                <label className="text-slate-600 dark:text-slate-400 font-medium block mb-1 text-xs">
                  Address - 4
                </label>
                <Input
                  maxLength={50}
                  value={formHeader.address4}
                  onChange={(e) => setFormHeader(p => ({ ...p, address4: e.target.value }))}
                  className="h-7 text-xs"
                  placeholder="(ถ้ามี)"
                />
              </div>
            </div>

            {/* Row 5: G/L Narrative (AS/400 Image 3 & 5) */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-600 dark:text-slate-400 font-medium text-xs">
                  คำอธิบายการลงบัญชี (G/L Narrative)
                </label>
                <span className="text-[11px] text-slate-500">
                  ( รายละเอียด ถ้าเป็นช่องว่าง จะดึงใบอนุมัติจ่ายมาแสดงแทน )
                </span>
              </div>
              <Input
                maxLength={60}
                value={formHeader.gl_description}
                onChange={(e) => setFormHeader(p => ({ ...p, gl_description: e.target.value }))}
                className="h-7 text-xs"
              />
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              การ์ดที่ 2: รายการใบกำกับภาษีที่จะตัดจ่าย (AS/400 SCRDA01 / SCRN03 100%)
          ───────────────────────────────────────────────────────────── */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden space-y-0">
            {/* Top Toolbar with Magenta Total Payment Invoice Badge */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                  2. รายการใบกำกับภาษี / หนี้ที่จะตัดจ่าย (Items in Payment Approval — SCRDA01)
                </h3>
                <Badge variant="secondary" className="text-[11px] font-normal">
                  {subfileInvoices.length} รายการ (เลือกแล้ว {selectedCount} รายการ)
                </Badge>
              </div>

              {/* AS/400 Bright Magenta/Pink Highlight: Total Payment Invoice */}
              <div className="flex items-center gap-2 px-3 py-1 bg-fuchsia-50 dark:bg-fuchsia-950/40 border border-fuchsia-300 dark:border-fuchsia-800 rounded-md shadow-sm">
                <span className="text-xs font-semibold text-fuchsia-800 dark:text-fuchsia-300">
                  Total Payment Invoice:
                </span>
                <span className="font-mono font-bold text-sm text-fuchsia-700 dark:text-fuchsia-300">
                  {formatCurrency(totals.net || totals.gross)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={fetchSubfileInvoices}
                  disabled={loadingSubfile}
                  className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-sm"
                >
                  <Search className="w-3.5 h-3.5" /> ดึงรายการที่จะตัด (Enter)
                </Button>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-500">ค้นหา:</span>
                  <Input
                    value={itemSearchText}
                    onChange={(e) => setItemSearchText(e.target.value)}
                    className="h-7 w-28 md:w-36 text-xs font-mono"
                    placeholder="เลขที่ใบกำกับ, PO..."
                  />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectAllSubfile}
                  className="h-7 text-xs"
                >
                  เลือกทั้งหมด
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDeselectAllSubfile}
                  className="h-7 text-xs"
                >
                  ยกเลิกการเลือก
                </Button>
              </div>
            </div>

            {/* Quick-Entry Refer Line (matching AS/400 Image 1 bottom input) */}
            <div className="bg-slate-100/70 dark:bg-slate-800/50 p-2.5 border-b border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center gap-3">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <span className="text-blue-600 font-mono">Refer</span> สาขา/แผนก:
              </span>
              <div className="flex items-center gap-1">
                <Input
                  value={quickRefer.branch}
                  onChange={(e) => setQuickRefer(p => ({ ...p, branch: e.target.value }))}
                  className="w-12 h-6 text-xs font-mono text-center"
                  maxLength={2}
                />
                <span>/</span>
                <Input
                  value={quickRefer.dept}
                  onChange={(e) => setQuickRefer(p => ({ ...p, dept: e.target.value }))}
                  className="w-12 h-6 text-xs font-mono text-center"
                  maxLength={2}
                />
              </div>

              <span className="text-slate-500">เลขที่ใบกำกับ:</span>
              <Input
                value={quickRefer.tax_inv_no}
                onChange={(e) => setQuickRefer(p => ({ ...p, tax_inv_no: e.target.value }))}
                className="w-28 h-6 text-xs font-mono"
              />

              <span className="text-slate-500">ยอดตัดจ่าย:</span>
              <Input
                type="number"
                value={quickRefer.amount_to_pay || ""}
                onChange={(e) => setQuickRefer(p => ({ ...p, amount_to_pay: parseFloat(e.target.value) || 0 }))}
                onFocus={(e) => e.target.select()}
                className="w-24 h-6 text-xs font-mono text-right"
              />

              <span className="text-slate-500">ส่วนลด:</span>
              <Input
                type="number"
                value={quickRefer.discount || ""}
                onChange={(e) => setQuickRefer(p => ({ ...p, discount: parseFloat(e.target.value) || 0 }))}
                onFocus={(e) => e.target.select()}
                className="w-16 h-6 text-xs font-mono text-right"
              />

              <span className="text-slate-500">มัดจำ (Prepaid):</span>
              <Input
                type="number"
                value={quickRefer.prepaid || ""}
                onChange={(e) => setQuickRefer(p => ({ ...p, prepaid: parseFloat(e.target.value) || 0 }))}
                onFocus={(e) => e.target.select()}
                className="w-16 h-6 text-xs font-mono text-right"
              />

              <span className="text-slate-500">V.A.T. (Y/N):</span>
              <select
                value={quickRefer.vat_flag}
                onChange={(e) => setQuickRefer(p => ({ ...p, vat_flag: e.target.value as any }))}
                className="h-6 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono"
              >
                <option value="Y">Y</option>
                <option value="N">N</option>
              </select>

              <span className="text-slate-500">% WHT:</span>
              <Input
                type="number"
                value={quickRefer.wht_pct || ""}
                onChange={(e) => setQuickRefer(p => ({ ...p, wht_pct: parseFloat(e.target.value) || 0 }))}
                onFocus={(e) => e.target.select()}
                className="w-12 h-6 text-xs font-mono text-center"
              />

              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (!quickRefer.tax_inv_no.trim()) {
                    alert("กรุณาระบุเลขที่ใบกำกับภาษี")
                    return
                  }
                  // Check if exists in subfile, if not add
                  const exists = subfileInvoices.find(x => x.invoice_no === quickRefer.tax_inv_no.trim())
                  if (exists) {
                    handleUpdateRowAmount(exists.invoice_no, quickRefer.amount_to_pay || exists.balance, quickRefer.discount, quickRefer.prepaid)
                  } else {
                    const gross = quickRefer.amount_to_pay - quickRefer.discount - quickRefer.prepaid
                    const vat = quickRefer.vat_flag === "Y" ? Math.round(gross * 7 / 107 * 100) / 100 : 0
                    const wht = Math.round(gross * quickRefer.wht_pct / 100 * 100) / 100
                    const net = gross - wht
                    setSubfileInvoices(prev => [
                      ...prev,
                      {
                        branch_code: quickRefer.branch,
                        dept_code: quickRefer.dept,
                        fiscal_year: 26,
                        invoice_no: quickRefer.tax_inv_no.trim(),
                        po_no: "",
                        tax_date: formHeader.voucher_date,
                        currency: "BHT",
                        amount: quickRefer.amount_to_pay,
                        balance: quickRefer.amount_to_pay,
                        amount_to_pay: quickRefer.amount_to_pay,
                        discount: quickRefer.discount,
                        prepaid: quickRefer.prepaid,
                        vat_flag: quickRefer.vat_flag,
                        vat_rate: 7,
                        vat_amount: vat,
                        wht_rate: quickRefer.wht_pct,
                        wht_amount: wht,
                        net_amount: net,
                        selected: true
                      }
                    ])
                  }
                  setQuickRefer(p => ({ ...p, tax_inv_no: "", amount_to_pay: 0, discount: 0, prepaid: 0 }))
                }}
                className="h-6 px-2.5 text-xs bg-slate-800 text-white hover:bg-slate-900 gap-1 ml-auto"
              >
                + บันทึกลงตาราง (Enter)
              </Button>
            </div>

            {/* Subfile Table (matching AS/400 Image 1 Table) */}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-10 text-center px-1 py-1.5 text-[11px]">#</TableHead>
                    <TableHead className="w-10 text-center px-1 py-1.5 text-[11px]">S</TableHead>
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">Bn Cd</TableHead>
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">Dp Cd</TableHead>
                    <TableHead className="w-10 text-center px-1 py-1.5 text-[11px]">Yr</TableHead>
                    <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px]">No. (เลขที่ใบกำกับ)</TableHead>
                    <TableHead className="w-20 text-center px-1.5 py-1.5 text-[11px]">Order No.</TableHead>
                    <TableHead className="w-20 text-center px-1.5 py-1.5 text-[11px]">Tax Date</TableHead>
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">Cur</TableHead>
                    <TableHead className="w-10 text-center px-1 py-1.5 text-[11px]">V T</TableHead>
                    <TableHead className="w-28 text-right px-2 py-1.5 text-[11px]">ยอดหนี้คงเหลือ</TableHead>
                    <TableHead className="w-28 text-right px-2 py-1.5 text-[11px] font-bold text-blue-700">Amount To Pay</TableHead>
                    <TableHead className="w-20 text-right px-2 py-1.5 text-[11px]">ส่วนลด</TableHead>
                    <TableHead className="w-20 text-right px-2 py-1.5 text-[11px]">มัดจำ</TableHead>
                    <TableHead className="w-20 text-right px-2 py-1.5 text-[11px]">V.A.T. (7%)</TableHead>
                    <TableHead className="w-20 text-right px-2 py-1.5 text-[11px] text-amber-700">% WHT</TableHead>
                    <TableHead className="w-28 text-right px-2 py-1.5 text-[11px] font-bold text-emerald-700">ยอดจ่ายสุทธิ</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {loadingSubfile ? (
                    <TableRow>
                      <TableCell colSpan={17} className="text-center py-12 text-slate-400">
                        <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                        <span>กำลังดึงรายการใบกำกับภาษีจาก BIKYM1...</span>
                      </TableCell>
                    </TableRow>
                  ) : subfileInvoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={17} className="text-center py-12 text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                          <span className="font-medium text-slate-500">
                            ยังไม่มีรายการ — กรุณาระบุรหัสผู้รับเงิน / เลขที่ใบกำกับ แล้วกดปุ่ม &quot;ดึงรายการที่จะตัด (Enter)&quot;
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            onClick={fetchSubfileInvoices}
                            className="mt-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                          >
                            <Search className="w-3.5 h-3.5" /> ดึงรายการใบกำกับภาษีที่จะตัด
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : displayedSubfileInvoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={17} className="text-center py-10 text-slate-400">
                        ไม่พบรายการใบกำกับภาษีที่ตรงกับคำค้นหา
                      </TableCell>
                    </TableRow>
                  ) : (
                    displayedSubfileInvoices.map((inv, idx) => {
                      return (
                        <TableRow
                          key={`sfl-inv-${inv.invoice_no}-${idx}`}
                          onClick={() => toggleSelectInvoice(inv.invoice_no)}
                          className={`cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800/60 ${
                            inv.selected
                              ? "bg-blue-50/80 dark:bg-blue-950/40 border-l-4 border-l-blue-600"
                              : "hover:bg-slate-50/70"
                          }`}
                        >
                          {/* 1. ลำดับ */}
                          <TableCell className="text-center font-mono text-slate-500 py-1 px-1">
                            {idx + 1}
                          </TableCell>

                          {/* 2. S (Checkbox) */}
                          <TableCell className="text-center py-1 px-1">
                            <input
                              type="checkbox"
                              checked={inv.selected}
                              onChange={() => toggleSelectInvoice(inv.invoice_no)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                          </TableCell>

                          {/* 3. สาขา */}
                          <TableCell className="text-center font-mono py-1">
                            {inv.branch_code}
                          </TableCell>

                          {/* 4. แผนก */}
                          <TableCell className="text-center font-mono py-1">
                            {inv.dept_code}
                          </TableCell>

                          {/* 5. ปี */}
                          <TableCell className="text-center font-mono py-1">
                            {inv.fiscal_year}
                          </TableCell>

                          {/* 6. เลขที่ใบกำกับ */}
                          <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1">
                            {inv.invoice_no}
                          </TableCell>

                          {/* 7. เลขที่ PO */}
                          <TableCell className="text-center font-mono py-1 text-slate-600">
                            {inv.po_no || "-"}
                          </TableCell>

                          {/* 8. วันที่ใบกำกับ */}
                          <TableCell className="text-center font-mono py-1">
                            {inv.tax_date}
                          </TableCell>

                          {/* 9. สกุลเงิน */}
                          <TableCell className="text-center font-mono py-1">
                            {inv.currency}
                          </TableCell>

                          {/* 10. V T */}
                          <TableCell className="text-center font-mono py-1">
                            {inv.vat_flag}
                          </TableCell>

                          {/* 11. ยอดหนี้คงเหลือ */}
                          <TableCell className="text-right font-mono py-1">
                            {formatCurrency(inv.balance)}
                          </TableCell>

                          {/* 12. Amount To Pay */}
                          <TableCell className="text-right py-1 px-1" onClick={(e) => e.stopPropagation()}>
                            <Input
                              type="number"
                              value={inv.amount_to_pay || ""}
                              onChange={(e) => handleUpdateRowAmount(inv.invoice_no, parseFloat(e.target.value) || 0, inv.discount, inv.prepaid)}
                              onFocus={(e) => e.target.select()}
                              className="h-6 font-mono font-bold text-right text-xs text-blue-700 dark:text-blue-400 w-24 ml-auto"
                            />
                          </TableCell>

                          {/* 13. ส่วนลด */}
                          <TableCell className="text-right py-1 px-1" onClick={(e) => e.stopPropagation()}>
                            <Input
                              type="number"
                              value={inv.discount || ""}
                              onChange={(e) => handleUpdateRowAmount(inv.invoice_no, inv.amount_to_pay, parseFloat(e.target.value) || 0, inv.prepaid)}
                              onFocus={(e) => e.target.select()}
                              className="h-6 font-mono text-right text-xs w-16 ml-auto"
                            />
                          </TableCell>

                          {/* 14. มัดจำ */}
                          <TableCell className="text-right py-1 px-1" onClick={(e) => e.stopPropagation()}>
                            <Input
                              type="number"
                              value={inv.prepaid || ""}
                              onChange={(e) => handleUpdateRowAmount(inv.invoice_no, inv.amount_to_pay, inv.discount, parseFloat(e.target.value) || 0)}
                              onFocus={(e) => e.target.select()}
                              className="h-6 font-mono text-right text-xs w-16 ml-auto"
                            />
                          </TableCell>

                          {/* 15. ภาษี VAT */}
                          <TableCell className="text-right font-mono py-1 text-slate-600">
                            {formatCurrency(inv.vat_amount)}
                          </TableCell>

                          {/* 16. หัก ณ ที่จ่าย */}
                          <TableCell className="text-right font-mono py-1 text-amber-700 font-semibold">
                            {formatCurrency(inv.wht_amount)}
                          </TableCell>

                          {/* 17. ยอดจ่ายสุทธิ */}
                          <TableCell className="text-right font-mono font-bold py-1 text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(inv.net_amount)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Subfile Summary Bottom Panel (matching APM136 & AS/400) */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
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
                  <span className="text-[11px] text-slate-500 font-sans block">ภาษี VAT (7%)</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">
                    {formatCurrency(totals.vat)}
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

          {/* ─────────────────────────────────────────────────────────────
              การ์ดที่ 3: การลงบัญชีแยกประเภท (AS/400 SCRDA02 / SCRCT02 / SCRN05 100%)
          ───────────────────────────────────────────────────────────── */}
          <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden mb-6">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                  3. การลงบัญชีแยกประเภท (G/L Accounting Distribution — AS/400 SCRDA02 / SCRN05)
                </h3>
                <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
                  ✓ ยอดเดบิต/เครดิตสมดุล (Balanced)
                </Badge>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5 font-mono">
                  <span className="text-slate-500">Lk:</span>
                  <span className="font-bold text-blue-700">{formHeader.link_code}</span>
                  <span className="text-[11px] text-slate-400">(N, 1-ขอ, 2-ขย)</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openLookup("account")}
                    className="text-[11px] text-blue-600 hover:underline flex items-center gap-0.5"
                  >
                    <Search className="w-3 h-3" /> F2/F4 ค้นหาผังบัญชี
                  </button>
                </div>
              </div>
            </div>

            {/* GL Distribution Table matching Image 4 (20/008) */}
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                  <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700">
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">Rc No</TableHead>
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">Sq No</TableHead>
                    <TableHead className="w-20 text-center px-1.5 py-1.5 text-[11px]">Prefix Code</TableHead>
                    <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px]">Account Code</TableHead>
                    <TableHead className="min-w-[200px] text-left px-2 py-1.5 text-[11px]">Description (ชื่อบัญชี)</TableHead>
                    <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px]">Cheque No.</TableHead>
                    <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">Debit (เดบิต)</TableHead>
                    <TableHead className="w-32 text-right px-2 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">Credit (เครดิต)</TableHead>
                    <TableHead className="w-12 text-center px-1 py-1.5 text-[11px]">ST</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800">
                  {glLines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8 text-slate-400">
                        ยังไม่มีรายการลงบัญชี (จะคำนวณอัตโนมัติเมื่อเลือกใบกำกับภาษี)
                      </TableCell>
                    </TableRow>
                  ) : (
                    glLines.map((g, idx) => (
                      <TableRow key={`gl-line-${idx}`} className="divide-x divide-slate-100 dark:divide-slate-800/60 hover:bg-slate-50/70">
                        <TableCell className="text-center font-mono py-1.5 px-1">{g.rc_no}</TableCell>
                        <TableCell className="text-center font-mono py-1.5 px-1">{g.sq_no}</TableCell>
                        <TableCell className="text-center font-mono font-semibold py-1.5">{g.prefix_code}</TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400 py-1.5">{g.account_code}</TableCell>
                        <TableCell className="py-1.5 px-2 font-medium text-slate-800 dark:text-slate-200">
                          {g.description || g.account_name}
                        </TableCell>
                        <TableCell className="text-center font-mono py-1.5 text-slate-500">{g.cheque_no || "-"}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                          {g.debit > 0 ? formatCurrency(g.debit) : ""}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 py-1.5 px-2">
                          {g.credit > 0 ? formatCurrency(g.credit) : ""}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-emerald-700 py-1.5 px-1">{g.status}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* GL Distribution Summary Footer */}
            <div className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
              <span className="text-slate-500 text-[11px]">
                * ระบบผูกผังบัญชีอัตโนมัติ: เดบิตเจ้าหนี้การค้า (5-3-01-00) • เครดิตบัญชีกระแสรายวัน ({formHeader.bank_code})
              </span>
              <div className="flex items-center gap-4 font-mono font-bold text-xs">
                <span>รวมเดบิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glLines.reduce((s, g) => s + g.debit, 0))}</strong></span>
                <span>รวมเครดิต: <strong className="text-blue-700 dark:text-blue-400">{formatCurrency(glLines.reduce((s, g) => s + g.credit, 0))}</strong></span>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              Sticky Footer Bar (matching APM136 Footer Bar เป๊ะๆ)
          ───────────────────────────────────────────────────────────── */}
          <footer className="sticky bottom-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 shadow-lg flex flex-wrap items-center justify-between gap-3 text-xs">
            {/* Left: กลับหน้าเดิม & Audit Trail */}
            <div className="flex items-center gap-3 text-slate-500">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าเดิม
              </Button>
              <span className="text-slate-600 dark:text-slate-400">
                Entry User : <strong className="text-slate-800 dark:text-slate-200">Admin : 19/10/26</strong> | Edit User : - - - : -
              </span>
            </div>

            {/* Right Action Buttons with F1 Write GL & F5 Revert Invoice */}
            <div className="flex items-center gap-2">
              {/* F5 คืนค่าใบอนุมัติจ่ายอ้างถึง invoice */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleF5RevertInvoice}
                className="h-8 text-xs text-amber-700 border-amber-300 hover:bg-amber-50 gap-1.5"
                title="F5 คืนค่าใบอนุมัติจ่ายอ้างถึง invoice (AS/400 Correct Payment Voucher)"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                F5 คืนค่าใบอนุมัติจ่าย
              </Button>

              {/* F1 Write ลงบัญชี & บันทึก (Enter) */}
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={handleF1WriteGLAndSave}
                className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs gap-1.5 shadow-sm"
                title="F1 Write ลงบัญชีแยกประเภทและบันทึกใบอนุมัติจ่าย (AS/400 F1 Write GL)"
              >
                <Check className="h-3.5 w-3.5" />
                {saving ? "กำลัง Write ลงบัญชี..." : "F1 Write ลงบัญชี / บันทึก (Enter)"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs"
              >
                ยกเลิก
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => router.push("/disbursement")}
                className="h-8 text-xs text-slate-600 hover:text-slate-900"
              >
                ออก (F3)
              </Button>
            </div>
          </footer>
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
    </div>
  )
}
