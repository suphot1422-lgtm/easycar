"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, FileText, CheckCircle2, Clock, Building2,
  Trash2, Edit, AlertCircle, X, DollarSign, ListFilter,
  Check, ArrowUpDown, ChevronLeft, ChevronRight, Layers, FileSpreadsheet, Printer
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, as400SortCompare } from "@/lib/utils"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"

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


interface VoucherItem {
  company_code: string
  branch_code?: string
  doc_code: string
  voucher_no: number
  voucher_date: number
  voucher_date_formatted: string
  due_date?: string
  transfer_flag: string
  status: string
  payin_type: string
  dept_code: string
  payee_code: string
  payee_name: string
  doc_ref?: string
  raw_payee_name?: string
  tax_id?: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  total_amount: number
  total_tax: number
  net_amount: number
  invoice_count: number
  withholding_tax_flag?: string
  tax_model?: string
  remark?: string
}

interface InvoiceLine {
  seq_no: number
  invoice_no: string
  invoice_date?: string
  bill_no?: string
  gross_amount: number
  discount: number
  tax_rate: number
  tax_amount: number
  net_amount: number
  remark?: string
}

interface GLLine {
  line_no: number
  account_code: string
  account_name: string
  dept_code: string
  debit: number
  credit: number
  description: string
}

interface LookupData {
  banks: { code: string; name: string; full_label: string }[]
  vendors: { code: string; name: string; tax_id: string; address1: string; address2: string }[]
  departments: { code: string; name: string }[]
  payin_types: { code: string; name: string }[]
}

const PAGE_SIZE = 10

export default function APM260CPage() {
  const router = useRouter()

  // ── States ──
  const [vouchers, setVouchers] = useState<VoucherItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [branchFilter, setBranchFilter] = useState<string>("ALL")
  const [docTypeFilter, setDocTypeFilter] = useState<string>("ALL")
  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [selectedVoucherNo, setSelectedVoucherNo] = useState<number | null>(null)

  // ── F4 Prompt Lookup Dialog State (Rule 14) ──
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<"vendor" | "bank" | "dept" | "account">("vendor")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // ── Pagination ──
  const [page, setPage] = useState(1)

  // ── Lookups ──
  const [lookups, setLookups] = useState<LookupData>({
    banks: [],
    vendors: [],
    departments: [],
    payin_types: []
  })

  // ── Modal State ──
  const [modalOpen, setModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<"add" | "edit" | "view">("view")
  const [activeTab, setActiveTab] = useState<"header" | "invoices" | "gl">("header")
  const [saving, setSaving] = useState(false)

  // ── Print Dialog State ──
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)

  const handleOpenPrintVoucher = async (vNo: number) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลสำหรับพิมพ์ได้")
      const d = await res.json()
      const h = d.header || {}
      const p = d.payee || {}
      const invs = d.invoices || []
      const gls = d.gl_entries || []
      const printObj: VoucherPrintData = {
        voucher_title: "ใบขออนุมัติการจ่ายเงิน (Approval Voucher)",
        doc_no: h.voucher_no,
        doc_date: h.approval_date || h.voucher_date_formatted || "29/09/26",
        due_date: h.due_date || "",
        payment_method: h.payin_type === "01" ? "จ่ายในเขต (Local)" : "จ่ายนอกเขต (Upcountry)",
        bank_name: h.bank_code,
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
        narrative: h.narrative || h.remark,
      }
      setPrintData(printObj)
      setPrintOpen(true)
    } catch (e: any) {
      alert(e.message || "เกิดข้อผิดพลาดในการโหลดข้อมูลสำหรับพิมพ์")
    }
  }

  // ── Active Form Data ──
  const [formData, setFormData] = useState({
    company_code: "99",
    branch_code: "00",
    doc_code: "176",
    voucher_no: 0,
    voucher_date_formatted: "29/09/26",
    due_date_formatted: "29/09/26",
    transfer_flag: "N",
    status: "O",
    payin_type: "01",
    dept_code: "10",
    withholding_tax_flag: "Y",
    tax_model: "B",
    payee_code: "",
    payee_name: "",
    tax_id: "",
    payee_address1: "",
    payee_address2: "",
    payee_bank_acc: "",
    bank_code: "",
    cheque_no: "",
    cheque_date_formatted: "29/09/26",
    total_amount: 0,
    total_tax: 0,
    net_amount: 0,
    remark: "",
  })

  const [invoiceLines, setInvoiceLines] = useState<InvoiceLine[]>([])
  const [glLines, setGlLines] = useState<GLLine[]>([])

  // ── Open F4 Prompt Search Dialog ──
  const openLookup = (type: "vendor" | "bank" | "dept" | "account", glIndex: number | null = null) => {
    setTargetGLIndex(glIndex)
    setLookupTargetField(type)
    if (type === "vendor") {
      setLookupTitle("ค้นหารหัสผู้จำหน่าย / เจ้าหนี้ (F4 Lookups - SFLVNO)")
      setLookupItems(lookups.vendors.map(v => ({
        code: v.code,
        name: v.name,
        extra: v.tax_id ? `เลขภาษี: ${v.tax_id}` : undefined,
        full_label: `${v.code} - ${v.name}`
      })))
    } else if (type === "bank") {
      setLookupTitle("ค้นหารหัสธนาคาร (F4 Lookups - SFLBNK)")
      setLookupItems(lookups.banks.map(b => ({
        code: b.code,
        name: b.name,
        full_label: b.full_label || `${b.code} - ${b.name}`
      })))
    } else if (type === "dept") {
      setLookupTitle("ค้นหารหัสแผนก (F4 Lookups - SFLDEP)")
      setLookupItems(lookups.departments.map(d => ({
        code: d.code,
        name: d.name,
        full_label: `${d.code} - ${d.name}`
      })))
    }
    setLookupOpen(true)
  }

  const handleSelectLookup = (item: LookupItem) => {
    if (lookupTargetField === "vendor") {
      handleSelectVendor(item.code)
    } else if (lookupTargetField === "bank") {
      setFormData(prev => ({ ...prev, bank_code: item.code }))
    } else if (lookupTargetField === "dept") {
      setFormData(prev => ({ ...prev, dept_code: item.code }))
    }
  }

  // ── New Line Entry Inputs (for Tab 2) ──
  const [newInv, setNewInv] = useState<InvoiceLine>({
    seq_no: 1,
    invoice_no: "",
    invoice_date: "29/09/26",
    bill_no: "",
    gross_amount: 0,
    discount: 0,
    tax_rate: 0,
    tax_amount: 0,
    net_amount: 0,
    remark: ""
  })

  // ── Fetch Vouchers ──
  const fetchVouchers = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers?limit=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบอนุมัติการจ่ายเงินได้")
      const data = await res.json()
      setVouchers(data.items || [])
    } catch (err: any) {
      setError(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  // ── Fetch Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/lookups`)
      if (res.ok) {
        const data = await res.json()
        setLookups({
          banks: data.banks || [],
          vendors: data.vendors || [],
          departments: data.departments || [],
          payin_types: data.payin_types || []
        })
      }
    } catch (e) {
      console.warn("Could not load lookups", e)
    }
  }, [])

  useEffect(() => {
    fetchVouchers()
    fetchLookups()
  }, [fetchVouchers, fetchLookups])

  // ── Filtered & Sorted Vouchers (EBCDIC Sorting Rule 6) ──
  const filteredVouchers = useMemo(() => {
    let result = [...vouchers]

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        v =>
          v.voucher_no.toString().includes(q) ||
          (v.payee_name && v.payee_name.toLowerCase().includes(q)) ||
          (v.payee_code && v.payee_code.toLowerCase().includes(q)) ||
          (v.doc_ref && v.doc_ref.toLowerCase().includes(q)) ||
          (v.cheque_no && v.cheque_no.toLowerCase().includes(q)) ||
          (v.bank_name && v.bank_name.toLowerCase().includes(q))
      )
    }

    if (branchFilter !== "ALL") {
      result = result.filter(v => (v.branch_code || "00") === branchFilter)
    }

    if (docTypeFilter !== "ALL") {
      result = result.filter(v => (v.doc_code || "176") === docTypeFilter)
    }

    if (statusFilter !== "ALL") {
      if (statusFilter === "SENT") {
        result = result.filter(v => v.transfer_flag === "Y")
      } else if (statusFilter === "NOT_SENT") {
        result = result.filter(v => v.transfer_flag !== "Y")
      } else {
        result = result.filter(v => v.status === statusFilter)
      }
    }

    if (dateFrom) {
      const fromVal = toDateComparable(dateFrom)
      if (fromVal > 0) {
        result = result.filter(v => toDateComparable(v.voucher_date_formatted || "") >= fromVal)
      }
    }
    if (dateTo) {
      const toVal = toDateComparable(dateTo)
      if (toVal > 0) {
        result = result.filter(v => toDateComparable(v.voucher_date_formatted || "") <= toVal)
      }
    }

    // Sort Natural EBCDIC order: Letter first, numeric natural
    return result.sort((a, b) => b.voucher_no - a.voucher_no)
  }, [vouchers, searchQuery, statusFilter, branchFilter, docTypeFilter, dateFrom, dateTo])

  // ── Pagination Calculation (Rule 7) ──
  const totalPages = Math.max(1, Math.ceil(filteredVouchers.length / PAGE_SIZE))
  const paginatedVouchers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredVouchers.slice(start, start + PAGE_SIZE)
  }, [filteredVouchers, page])

  // ── Auto-select first row on page change or initial load (AS/400 Subfile Cursor) ──
  useEffect(() => {
    if (paginatedVouchers.length > 0) {
      if (selectedVoucherNo === null || !paginatedVouchers.some(v => v.voucher_no === selectedVoucherNo)) {
        setSelectedVoucherNo(paginatedVouchers[0].voucher_no)
      }
    } else {
      setSelectedVoucherNo(null)
    }
  }, [paginatedVouchers, selectedVoucherNo])

  // ── Keyboard Shortcuts (F1, F3, F5, F8, F12, ArrowUp, ArrowDown, Enter, Esc) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (modalOpen) {
          setModalOpen(false)
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (selectedVoucherNo) {
          handleOpenDetail(selectedVoucherNo, "edit")
        } else {
          fetchVouchers()
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (selectedVoucherNo) {
          handleOpenPrintVoucher(selectedVoucherNo)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        fetchVouchers()
      } else if (e.key === "ArrowDown") {
        if (!modalOpen && paginatedVouchers.length > 0) {
          e.preventDefault()
          const currIdx = paginatedVouchers.findIndex(v => v.voucher_no === selectedVoucherNo)
          if (currIdx < paginatedVouchers.length - 1) {
            setSelectedVoucherNo(paginatedVouchers[currIdx + 1].voucher_no)
          }
        }
      } else if (e.key === "ArrowUp") {
        if (!modalOpen && paginatedVouchers.length > 0) {
          e.preventDefault()
          const currIdx = paginatedVouchers.findIndex(v => v.voucher_no === selectedVoucherNo)
          if (currIdx > 0) {
            setSelectedVoucherNo(paginatedVouchers[currIdx - 1].voucher_no)
          }
        }
      } else if (e.key === "Enter" && !modalOpen) {
        if (selectedVoucherNo) {
          e.preventDefault()
          handleOpenDetail(selectedVoucherNo, "edit")
        }
      } else if (e.key === "Escape" && modalOpen) {
        e.preventDefault()
        setModalOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [modalOpen, router, fetchVouchers, selectedVoucherNo, paginatedVouchers])

  const handleSearchChange = (val: string) => {
    setSearchQuery(val)
    setPage(1) // Rule 7: Reset to page 1 ONLY on search change
  }

  const handleFilterChange = (val: string) => {
    setStatusFilter(val)
    setPage(1) // Rule 7: Reset to page 1 ONLY on filter change
  }

  // ── Open Add Modal ──
  const handleOpenAdd = () => {
    const nextNo = vouchers.length > 0 ? Math.max(...vouchers.map(v => v.voucher_no)) + 1 : 1760001
    setFormData({
      company_code: "99",
      branch_code: "00",
      doc_code: "176",
      voucher_no: nextNo,
      voucher_date_formatted: "29/09/26",
      due_date_formatted: "29/09/26",
      transfer_flag: "N",
      status: "O",
      payin_type: lookups.payin_types[0]?.code || "01",
      dept_code: lookups.departments[0]?.code || "10",
      withholding_tax_flag: "Y",
      tax_model: "B",
      payee_code: "",
      payee_name: "",
      tax_id: "",
      payee_address1: "",
      payee_address2: "",
      payee_bank_acc: "",
      bank_code: lookups.banks[0]?.code || "",
      cheque_no: "",
      cheque_date_formatted: "29/09/26",
      total_amount: 0,
      total_tax: 0,
      net_amount: 0,
      remark: "",
    })
    setInvoiceLines([])
    setGlLines([])
    setModalMode("add")
    setActiveTab("header")
    setModalOpen(true)
  }

  // ── Open Edit / View Modal ──
  const handleOpenDetail = async (vNo: number, mode: "edit" | "view") => {
    try {
      setLoading(true)
      setSelectedVoucherNo(vNo)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}`)
      if (!res.ok) throw new Error("ไม่สามารถดึงข้อมูลรายละเอียดใบอนุมัติได้")
      const detail = await res.json()

      const h = detail.header || {}
      const p = detail.payee || {}

      setFormData({
        company_code: h.company_code || "99",
        branch_code: h.branch_code || "00",
        doc_code: h.doc_code || "176",
        voucher_no: h.voucher_no,
        voucher_date_formatted: h.voucher_date_formatted || h.approval_date || "",
        due_date_formatted: h.due_date_formatted || h.due_date || h.voucher_date_formatted || h.approval_date || "",
        transfer_flag: h.transfer_flag || "N",
        status: h.status || "O",
        payin_type: h.payin_type || "01",
        dept_code: h.dept_code || "10",
        withholding_tax_flag: h.vat_flag || "Y",
        tax_model: h.tax_model || h.wht_type || "B",
        payee_code: h.vendor_code || h.payee_code || "",
        payee_name: p.payee_name || h.payee_name || "",
        tax_id: p.tax_id || h.tax_id || "",
        payee_address1: p.address1 || p.payee_address1 || "",
        payee_address2: p.address2 || p.payee_address2 || "",
        payee_bank_acc: p.bank_acc_no || "",
        bank_code: h.bank_code || "",
        cheque_no: h.cheque_no || "",
        cheque_date_formatted: h.cheque_date_formatted || h.voucher_date_formatted || h.approval_date || "",
        total_amount: h.total_amount ?? h.approved_amount ?? 0,
        total_tax: h.total_tax ?? h.wht_amount ?? 0,
        net_amount: h.net_amount ?? 0,
        remark: h.remark || h.narrative || "",
      })

      const mappedInvoices: InvoiceLine[] = (detail.invoices || []).map((inv: any, idx: number) => ({
        seq_no: inv.seq_no || idx + 1,
        invoice_no: inv.invoice_no || "",
        invoice_date: inv.invoice_date || "",
        bill_no: inv.bill_no || "",
        gross_amount: inv.gross_amount ?? inv.invoice_amount ?? 0,
        discount: inv.discount || 0,
        tax_rate: inv.tax_rate ?? inv.vat_rate ?? 7,
        tax_amount: inv.tax_amount ?? inv.wht_amount ?? 0,
        net_amount: inv.net_amount ?? ((inv.gross_amount || inv.invoice_amount || 0) - (inv.tax_amount || inv.wht_amount || 0)),
        remark: inv.remark || inv.narrative || "",
      }))
      setInvoiceLines(mappedInvoices)

      const mappedGl: GLLine[] = (detail.gl_entries || []).map((g: any, idx: number) => ({
        line_no: g.line_no || g.seq_no || idx + 1,
        account_code: g.account_code || "",
        account_name: g.account_name || "",
        dept_code: g.dept_code || "00",
        debit: g.debit ?? ((g.debit_credit || "D").toUpperCase() === "D" ? (g.amount || 0) : 0),
        credit: g.credit ?? ((g.debit_credit || "").toUpperCase() === "C" ? (g.amount || 0) : 0),
        description: g.description || g.narrative || "",
      }))
      setGlLines(mappedGl)

      setModalMode(mode)
      setActiveTab("header")
      setModalOpen(true)
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    } finally {
      setLoading(false)
    }
  }

  // ── Select Payee from Lookups ──
  const handleSelectVendor = (vendorCode: string) => {
    const v = lookups.vendors.find(x => x.code === vendorCode)
    if (v) {
      setFormData(prev => ({
        ...prev,
        payee_code: v.code,
        payee_name: v.name,
        tax_id: v.tax_id || prev.tax_id,
        payee_address1: v.address1 || prev.payee_address1,
        payee_address2: v.address2 || prev.payee_address2,
      }))
    } else {
      setFormData(prev => ({ ...prev, payee_code: vendorCode }))
    }
  }

  // ── Calculate Invoice Line Totals ──
  const handleAddInvoiceLine = () => {
    if (!newInv.invoice_no.trim()) {
      alert("กรุณากรอกเลขที่ใบแจ้งหนี้")
      return
    }
    const lineNet = (Number(newInv.gross_amount) || 0) - (Number(newInv.discount) || 0) - (Number(newInv.tax_amount) || 0)
    const line: InvoiceLine = {
      ...newInv,
      seq_no: invoiceLines.length + 1,
      net_amount: lineNet
    }
    const updated = [...invoiceLines, line]
    setInvoiceLines(updated)

    // Recalculate Totals
    const totGross = updated.reduce((s, x) => s + Number(x.gross_amount || 0), 0)
    const totTax = updated.reduce((s, x) => s + Number(x.tax_amount || 0), 0)
    const totNet = updated.reduce((s, x) => s + Number(x.net_amount || 0), 0)

    setFormData(prev => ({
      ...prev,
      total_amount: totGross,
      total_tax: totTax,
      net_amount: totNet
    }))

    // Reset new line input
    setNewInv({
      seq_no: updated.length + 1,
      invoice_no: "",
      invoice_date: "24/09/26",
      bill_no: "",
      gross_amount: 0,
      discount: 0,
      tax_rate: 0,
      tax_amount: 0,
      net_amount: 0,
      remark: ""
    })
  }

  const handleRemoveInvoiceLine = (seq: number) => {
    const updated = invoiceLines.filter(x => x.seq_no !== seq).map((x, idx) => ({ ...x, seq_no: idx + 1 }))
    setInvoiceLines(updated)

    const totGross = updated.reduce((s, x) => s + Number(x.gross_amount || 0), 0)
    const totTax = updated.reduce((s, x) => s + Number(x.tax_amount || 0), 0)
    const totNet = updated.reduce((s, x) => s + Number(x.net_amount || 0), 0)

    setFormData(prev => ({
      ...prev,
      total_amount: totGross,
      total_tax: totTax,
      net_amount: totNet
    }))
  }

  // ── Save Voucher ──
  const handleSaveVoucher = async () => {
    try {
      if (!formData.payee_name.trim()) {
        alert("กรุณากรอกชื่อผู้รับเงิน")
        setActiveTab("header")
        return
      }

      setSaving(true)
      const payload = {
        header: {
          company_code: formData.company_code,
          branch_code: formData.branch_code,
          doc_code: formData.doc_code,
          voucher_no: formData.voucher_no,
          voucher_date_formatted: formData.voucher_date_formatted,
          approval_date: formData.voucher_date_formatted,
          due_date: formData.due_date_formatted,
          dept_code: formData.dept_code,
          payin_type: formData.payin_type,
          transfer_flag: formData.transfer_flag,
          status: formData.status,
          payee_code: formData.payee_code,
          vendor_code: formData.payee_code,
          payee_name: formData.payee_name,
          bank_code: formData.bank_code,
          cheque_no: formData.cheque_no,
          cheque_date_formatted: formData.cheque_date_formatted,
          withholding_tax_flag: formData.withholding_tax_flag,
          vat_flag: formData.withholding_tax_flag,
          tax_model: formData.tax_model,
          wht_type: formData.tax_model,
          total_amount: formData.total_amount,
          approved_amount: formData.total_amount,
          total_tax: formData.total_tax,
          wht_amount: formData.total_tax,
          net_amount: formData.net_amount,
          remark: formData.remark,
          narrative: formData.remark,
        },
        payee: {
          payee_code: formData.payee_code,
          payee_name: formData.payee_name,
          tax_id: formData.tax_id,
          address1: formData.payee_address1,
          address2: formData.payee_address2,
          bank_acc_no: formData.payee_bank_acc,
        },
        invoices: invoiceLines.map((inv, idx) => ({
          seq_no: inv.seq_no || idx + 1,
          invoice_no: inv.invoice_no,
          invoice_date: inv.invoice_date,
          department: formData.dept_code || "00",
          invoice_amount: inv.gross_amount || 0,
          gross_amount: inv.gross_amount || 0,
          wht_amount: inv.tax_amount || 0,
          tax_amount: inv.tax_amount || 0,
          vat_rate: inv.tax_rate || 7,
          tax_rate: inv.tax_rate || 7,
          vat_flag: formData.withholding_tax_flag || "Y",
          narrative: inv.remark || formData.remark || "",
          remark: inv.remark || formData.remark || "",
        })),
        gl_entries: glLines.map((g, idx) => ({
          seq_no: g.line_no || idx + 1,
          line_no: g.line_no || idx + 1,
          prefix_code: "0000",
          account_code: g.account_code,
          account_name: g.account_name,
          dept_code: g.dept_code || "00",
          debit_credit: (g.credit || 0) > 0 ? "C" : "D",
          amount: (g.debit || 0) > 0 ? g.debit : ((g.credit || 0) > 0 ? g.credit : 0),
          debit: g.debit || 0,
          credit: g.credit || 0,
          narrative: g.description || formData.remark || "",
          description: g.description || formData.remark || "",
        }))
      }

      const method = modalMode === "add" ? "POST" : "PUT"
      const url = modalMode === "add"
        ? `${API_BASE}/api/v1/disbursement/apm260c/vouchers`
        : `${API_BASE}/api/v1/disbursement/apm260c/vouchers/${formData.voucher_no}`

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.detail || "บันทึกข้อมูลไม่สำเร็จ")
      }

      await fetchVouchers()
      setModalOpen(false)
      // Rule 7: In Edit mode keep current page, In Add mode find item and navigate
      if (modalMode === "add") {
        setPage(1)
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Delete Voucher ──
  const handleDeleteVoucher = async (vNo: number) => {
    if (!confirm(`ยืนยันการลบใบอนุมัติการจ่ายเงินเลขที่ ${vNo} หรือไม่?`)) return
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}`, {
        method: "DELETE"
      })
      if (!res.ok) throw new Error("ไม่สามารถลบใบอนุมัติได้")
      await fetchVouchers()
      if (page > totalPages) setPage(Math.max(1, totalPages - 1))
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการลบ")
    }
  }

  // ── Status Stats ──
  const stats = useMemo(() => {
    const total = vouchers.length
    const sent = vouchers.filter(v => v.transfer_flag === "Y").length
    const pending = vouchers.filter(v => v.transfer_flag !== "Y").length
    const totalNet = vouchers.reduce((acc, v) => acc + Number(v.net_amount || 0), 0)
    return { total, sent, pending, totalNet }
  }, [vouchers])

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">

      {/* Section 1: Title Header Bar (Rule 10: No top-left back button) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-1.5 bg-rose-500/10 text-rose-600 rounded">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                จัดทำใบอนุมัติการจ่ายเงิน
              </h1>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">[APM260C]</span>
              <Badge variant="outline" className="text-[10px] text-slate-500 border-slate-300 font-normal ml-1">
                ดับเบิลคลิกเพื่อแก้ไข
              </Badge>
            </div>
            <p className="text-[11px] text-slate-400">
              Online Issue Payment Approval Voucher As Request
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            type="button"
            onClick={fetchVouchers}
            variant="outline"
            disabled={loading}
            className="text-xs h-8 px-3 flex items-center gap-1.5 border-slate-300"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            <span>รีเฟรช (F12)</span>
          </Button>
        </div>
      </div>

      {/* Section 2: Compact Filter Bar (AS/400 SCRN00 Parameters) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm p-3 shrink-0 space-y-2.5">
        {/* Row 1: Search & Date Range */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ค้นหา:</span>
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <Input
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="ค้นหาเลขที่ใบอนุมัติ / ชื่อผู้รับเงิน / รหัส / ธนาคาร / เลขที่เช็ค..."
                className="h-8 text-xs pl-8 bg-white dark:bg-slate-800 border-slate-300"
                maxLength={50}
              />
            </div>
          </div>

          {/* Date Range Filter (AS/400 SCRN00 Period / Date Parameter) */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ช่วงวันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={(val) => {
                  setDateFrom(val)
                  setPage(1)
                }}
              />
            </div>
            <span className="text-slate-400 text-xs">ถึง</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={(val) => {
                  setDateTo(val)
                  setPage(1)
                }}
              />
            </div>
            {(dateFrom || dateTo) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDateFrom("")
                  setDateTo("")
                  setPage(1)
                }}
                className="h-7 text-xs px-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                title="ล้างช่วงวันที่"
              >
                ล้างวันที่
              </Button>
            )}
          </div>
        </div>

        {/* Row 2: AS/400 Classification Dropdowns */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/60">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">สาขา:</span>
              <select
                value={branchFilter}
                onChange={(e) => {
                  setBranchFilter(e.target.value)
                  setPage(1)
                }}
                className="h-7 text-xs border border-slate-300 rounded px-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="ALL">-- ทุกสาขา --</option>
                <option value="00">00 - สำนักงานใหญ่</option>
                <option value="01">01 - สาขา 1</option>
                <option value="02">02 - สาขา 2</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">ประเภท:</span>
              <select
                value={docTypeFilter}
                onChange={(e) => {
                  setDocTypeFilter(e.target.value)
                  setPage(1)
                }}
                className="h-7 text-xs border border-slate-300 rounded px-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="ALL">-- ทุกประเภท (176/177) --</option>
                <option value="176">176 - ตั้งเบิกเจ้าหนี้ (Credit)</option>
                <option value="177">177 - ใบสำคัญจ่ายสด (Cash)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">สถานะส่ง สนง.ใหญ่:</span>
              <select
                value={statusFilter}
                onChange={(e) => handleFilterChange(e.target.value)}
                className="h-7 text-xs border border-slate-300 rounded px-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="ALL">-- ทั้งหมด ({vouchers.length}) --</option>
                <option value="NOT_SENT">รอส่ง สนง.ใหญ่ ({stats.pending})</option>
                <option value="SENT">ส่ง สนง.ใหญ่แล้ว ({stats.sent})</option>
              </select>
            </div>
          </div>

          {(searchQuery || branchFilter !== "ALL" || docTypeFilter !== "ALL" || statusFilter !== "ALL" || dateFrom || dateTo) && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery("")
                setBranchFilter("ALL")
                setDocTypeFilter("ALL")
                setStatusFilter("ALL")
                setDateFrom("")
                setDateTo("")
                setPage(1)
              }}
              className="h-7 text-xs px-2.5 text-slate-600 border-slate-300 hover:bg-slate-100"
            >
              ล้างตัวกรองทั้งหมด
            </Button>
          )}
        </div>
      </div>

      {/* ── Main Data Table Card (Rule 12: Viewport Bounded & Inner Scroll) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          <Table className="text-xs w-full border-collapse">
            <TableHeader className="bg-slate-50/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 shadow-sm">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">ลำดับ</TableHead>
                <TableHead className="w-28 text-xs font-semibold text-slate-600">เลขที่ใบอนุมัติ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">วันที่</TableHead>
                <TableHead className="text-xs font-semibold text-slate-600">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="w-36 text-xs font-semibold text-slate-600">ธนาคาร / เช็ค</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดเงินรวม</TableHead>
                <TableHead className="w-24 text-right text-xs font-semibold text-slate-600">หัก ณ ที่จ่าย</TableHead>
                <TableHead className="w-28 text-right text-xs font-semibold text-slate-600">ยอดจ่ายสุทธิ</TableHead>
                <TableHead className="w-24 text-center text-xs font-semibold text-slate-600">ส่ง สนง.ใหญ่</TableHead>
                <TableHead className="w-16 text-center text-xs font-semibold text-slate-600">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100">
              {loading && vouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-40 text-center text-xs text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-rose-500" />
                    กำลังโหลดข้อมูลใบอนุมัติการจ่ายเงิน...
                  </TableCell>
                </TableRow>
              ) : paginatedVouchers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="h-32 text-center text-xs text-slate-400">
                    ไม่พบรายการข้อมูลใบอนุมัติการจ่ายเงิน
                  </TableCell>
                </TableRow>
              ) : (
                paginatedVouchers.map((v, idx) => {
                  const isSent = v.transfer_flag === "Y"
                  const rowIdx = (page - 1) * PAGE_SIZE + idx + 1
                  const isSelected = selectedVoucherNo === v.voucher_no

                  return (
                    <TableRow
                      key={v.voucher_no}
                      onClick={() => setSelectedVoucherNo(v.voucher_no)}
                      onDoubleClick={() => handleOpenDetail(v.voucher_no, "edit")}
                      className={cn(
                        "hover:bg-slate-50/80 cursor-pointer transition-colors",
                        isSelected && "bg-blue-50/80 dark:bg-blue-950/40 font-medium shadow-[inset_3px_0_0_0_#2563eb]"
                      )}
                    >
                      <TableCell className="text-center font-mono text-xs text-slate-500">
                        {rowIdx}
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                        {v.voucher_no}
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs text-slate-600 dark:text-slate-300">
                        {v.voucher_date_formatted || "-"}
                      </TableCell>
                      <TableCell className="text-xs text-slate-800">
                        {(() => {
                          const { docRef, cleanName } = parseNarrativePayee(v.payee_name || "", v.doc_ref)
                          return (
                            <>
                              <div className="font-medium text-slate-800 dark:text-slate-100 truncate max-w-xs">
                                {cleanName || "-"}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {docRef && (
                                  <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-mono bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 font-semibold">
                                    {docRef}
                                  </span>
                                )}
                                {v.payee_code && (
                                  <span className="text-[10px] font-mono text-slate-400">
                                    รหัส: {v.payee_code}
                                  </span>
                                )}
                              </div>
                            </>
                          )
                        })()}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600">
                        <div className="truncate max-w-[140px]" title={v.bank_name || v.bank_code || ""}>{v.bank_name || v.bank_code || "-"}</div>
                        {v.cheque_no && (
                          <div className="text-[10px] font-mono text-slate-500">
                            เช็ค: {v.cheque_no}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                        {formatCurrency(v.total_amount)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-amber-600 dark:text-amber-400">
                        {formatCurrency(v.total_tax)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(v.net_amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        {isSent ? (
                          <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-normal">
                            ส่งแล้ว
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-normal">
                            ยังไม่ส่ง
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center py-1">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenPrintVoucher(v.voucher_no)
                            }}
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 transition-colors"
                            title="พิมพ์ใบสำคัญ (F8)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleOpenDetail(v.voucher_no, "edit")
                            }}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors"
                            title="แก้ไขใบสำคัญ (F5/Enter)"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* ── Pagination Controls inside Card (Rule 7) ── */}
        <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
          <div>
            แสดง {paginatedVouchers.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredVouchers.length)} จากทั้งหมด{" "}
            {filteredVouchers.length.toLocaleString()} รายการ (หน้าละ {PAGE_SIZE} แถว)
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" />
              ก่อนหน้า
            </Button>
            <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </div>
    </div>

    {/* Section 4: Fixed Bottom Footer Bar (SSM110 Standard & Rule 10) */}
    <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 min-w-0 mr-4">
        <span className="shrink-0">
          ยอดเงินจ่ายสุทธิรวม:{" "}
          <strong className="font-mono font-bold text-slate-900 dark:text-white text-sm">
            {formatCurrency(stats.totalNet)}
          </strong>{" "}
          บาท
        </span>
        <span className="text-slate-300 dark:text-slate-700">|</span>
        <span className="text-slate-500 dark:text-slate-400 text-[11px] font-mono hidden xl:inline truncate">
          [Enter] แก้ไข | [F1] จัดทำใหม่ | [F5] แก้ไข | [F8] พิมพ์ | [F12] รีเฟรช
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          type="button"
          size="sm"
          onClick={handleOpenAdd}
          className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>จัดทำใบอนุมัติใหม่ (F1)</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!selectedVoucherNo}
          onClick={() => selectedVoucherNo && handleOpenPrintVoucher(selectedVoucherNo)}
          className="h-8 text-xs gap-1.5 text-slate-700 dark:text-slate-200 border-slate-300"
          title="พิมพ์เอกสารใบอนุมัติ (F8)"
        >
          <Printer className="w-3.5 h-3.5 text-indigo-500" />
          <span>พิมพ์ (F8)</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!selectedVoucherNo}
          onClick={() => selectedVoucherNo && handleOpenDetail(selectedVoucherNo, "edit")}
          className="h-8 text-xs gap-1.5 text-slate-700 dark:text-slate-200 border-slate-300"
        >
          <Edit className="w-3.5 h-3.5 text-slate-500" />
          <span>แก้ไข (F5)</span>
        </Button>
      </div>

      <div className="flex-1" />

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/disbursement")}
          className="h-8 text-xs text-slate-700 dark:text-slate-300 border-slate-300 hover:bg-slate-100 font-medium"
        >
          ออก (F3)
        </Button>
      </div>
    </footer>

      {/* ── Tabbed Modal (Rule 8: Gold Standard Tabbed Modal) ── */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-white">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 bg-slate-50/80">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                  APM260C
                </span>
                <DialogTitle className="text-base font-bold text-slate-900">
                  {modalMode === "add" ? "จัดทำใบอนุมัติการจ่ายเงินใหม่" : `ใบอนุมัติการจ่ายเงินเลขที่ ${formData.voucher_no}`}
                </DialogTitle>
              </div>
              <div className="flex items-center gap-2 pr-6">
                <span className="text-xs text-slate-500">ยอดจ่ายสุทธิ:</span>
                <span className="text-base font-bold font-mono text-emerald-600">
                  {formatCurrency(formData.net_amount)} บาท
                </span>
              </div>
            </div>

            {/* ── Tabs Navigation ── */}
            <div className="flex items-center gap-2 pt-3 border-t border-slate-200/60 mt-3">
              <button
                type="button"
                onClick={() => setActiveTab("header")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5",
                  activeTab === "header"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-200/60"
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                1. ข้อมูลทั่วไปและผู้รับเงิน
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("invoices")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5",
                  activeTab === "invoices"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-200/60"
                )}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                2. รายการใบแจ้งหนี้ที่ตัดจ่าย ({invoiceLines.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("gl")}
                className={cn(
                  "px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5",
                  activeTab === "gl"
                    ? "bg-rose-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-200/60"
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                3. บัญชีแยกประเภท GL ({glLines.length})
              </button>
            </div>
          </DialogHeader>

          {/* ── Modal Content Body ── */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {/* ══ TAB 1: HEADER & PAYEE ══ */}
            {activeTab === "header" && (
              <div className="space-y-6">
                {/* Section A: เอกสารใบอนุมัติ */}
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-rose-500" />
                    ข้อมูลเอกสารใบอนุมัติจ่าย
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        เลขที่ใบอนุมัติ
                      </label>
                      <Input
                        value={formData.voucher_no}
                        disabled={modalMode !== "add"}
                        className={cn(
                          "h-8 text-xs font-mono",
                          modalMode !== "add" && "text-red-700 dark:text-red-400 font-bold [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        )}
                        maxLength={7}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        วันที่ใบอนุมัติ
                      </label>
                      <AS400DatePicker
                        value={formData.voucher_date_formatted}
                        onChange={(val) => setFormData(p => ({ ...p, voucher_date_formatted: val }))}
                        disabled={modalMode === "view"}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        วันที่ครบกำหนดจ่าย
                      </label>
                      <AS400DatePicker
                        value={formData.due_date_formatted}
                        onChange={(val) => setFormData(p => ({ ...p, due_date_formatted: val }))}
                        disabled={modalMode === "view"}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-600">
                          แผนก
                        </label>
                        {modalMode !== "view" && (
                          <button
                            type="button"
                            onClick={() => openLookup("dept")}
                            className="text-[10px] text-rose-600 hover:text-rose-700 font-medium flex items-center gap-0.5"
                          >
                            <Search className="w-2.5 h-2.5" /> F4 ค้นหา
                          </button>
                        )}
                      </div>
                      <select
                        value={formData.dept_code}
                        onChange={(e) => setFormData(p => ({ ...p, dept_code: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 bg-white"
                      >
                        {lookups.departments.map(d => (
                          <option key={d.code} value={d.code}>{d.code} - {d.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        ประเภทการจ่าย
                      </label>
                      <select
                        value={formData.payin_type}
                        onChange={(e) => setFormData(p => ({ ...p, payin_type: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 bg-white"
                      >
                        {lookups.payin_types.map(pt => (
                          <option key={pt.code} value={pt.code}>{pt.code} - {(pt as any).name || (pt as any).label || pt.code}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        ภาษีหัก ณ ที่จ่าย
                      </label>
                      <select
                        value={formData.withholding_tax_flag}
                        onChange={(e) => setFormData(p => ({ ...p, withholding_tax_flag: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 bg-white"
                      >
                        <option value="Y">Y - มีหัก ณ ที่จ่าย</option>
                        <option value="N">N - ไม่มีหัก ณ ที่จ่าย</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        แบบภาษี (ภ.ง.ด.)
                      </label>
                      <select
                        value={formData.tax_model}
                        onChange={(e) => setFormData(p => ({ ...p, tax_model: e.target.value }))}
                        disabled={modalMode === "view" || formData.withholding_tax_flag === "N"}
                        className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 bg-white disabled:bg-slate-100"
                      >
                        <option value="B">B - สฉป.53 (ภ.ง.ด.53 นิติบุคคล)</option>
                        <option value="A">A - สฉป.3 (ภ.ง.ด.3 บุคคลธรรมดา)</option>
                        <option value="C">C - สฉป.1 (ภ.ง.ด.1 เงินเดือน)</option>
                        <option value="D">D - สฉป.2 (ภ.ง.ด.2 ดอกเบี้ย)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        สาขา
                      </label>
                      <select
                        value={formData.branch_code}
                        onChange={(e) => setFormData(p => ({ ...p, branch_code: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 bg-white"
                      >
                        <option value="00">00 - สำนักงานใหญ่</option>
                        <option value="01">01 - สาขา 1</option>
                        <option value="02">02 - สาขา 2</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-600">
                          ธนาคารที่สั่งจ่าย
                        </label>
                        {modalMode !== "view" && (
                          <button
                            type="button"
                            onClick={() => openLookup("bank")}
                            className="text-[10px] text-rose-600 hover:text-rose-700 font-medium flex items-center gap-0.5"
                          >
                            <Search className="w-2.5 h-2.5" /> F4 ค้นหา
                          </button>
                        )}
                      </div>
                      <select
                        value={formData.bank_code}
                        onChange={(e) => setFormData(p => ({ ...p, bank_code: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="w-full h-8 px-2 text-xs rounded-md border border-slate-200 bg-white"
                      >
                        <option value="">-- ไม่ระบุธนาคาร --</option>
                        {lookups.banks.map(b => (
                          <option key={b.code} value={b.code}>{b.code} - {(b as any).name || (b as any).full_label || b.code}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        เลขที่เช็ค
                      </label>
                      <Input
                        value={formData.cheque_no}
                        onChange={(e) => setFormData(p => ({ ...p, cheque_no: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs font-mono"
                        maxLength={10}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        วันที่สั่งจ่ายเช็ค
                      </label>
                      <AS400DatePicker
                        value={formData.cheque_date_formatted}
                        onChange={(val) => setFormData(p => ({ ...p, cheque_date_formatted: val }))}
                        disabled={modalMode === "view"}
                      />
                    </div>
                  </div>
                </div>

                {/* Section B: ข้อมูลผู้รับเงิน */}
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="h-3.5 w-3.5 text-rose-500" />
                      ข้อมูลผู้รับเงิน (Payee Information)
                    </h3>
                    {modalMode !== "view" && (
                      <span className="text-[11px] text-slate-500">
                        กด F4 เพื่อค้นหาทะเบียนเจ้าหนี้ หรือพิมพ์รหัส
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-slate-600">
                          รหัสผู้รับเงิน / เจ้าหนี้
                        </label>
                        {modalMode !== "view" && (
                          <button
                            type="button"
                            onClick={() => openLookup("vendor")}
                            className="text-[10px] text-rose-600 hover:text-rose-700 font-medium flex items-center gap-0.5"
                          >
                            <Search className="w-2.5 h-2.5" /> F4 ค้นหา
                          </button>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <Input
                          value={formData.payee_code}
                          onChange={(e) => setFormData(p => ({ ...p, payee_code: e.target.value }))}
                          onBlur={(e) => handleSelectVendor(e.target.value)}
                          disabled={modalMode === "view"}
                          className="h-8 text-xs font-mono"
                          maxLength={7}
                        />
                        {modalMode !== "view" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            onClick={() => openLookup("vendor")}
                            className="h-8 w-8 shrink-0 text-slate-500 hover:text-rose-600 border-slate-300"
                            title="ค้นหาทะเบียนเจ้าหนี้ (F4)"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        ชื่อผู้รับเงิน <span className="text-rose-500">*</span>
                      </label>
                      <Input
                        value={formData.payee_name}
                        onChange={(e) => setFormData(p => ({ ...p, payee_name: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs"
                        maxLength={50}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        เลขประจำตัวผู้เสียภาษี
                      </label>
                      <Input
                        value={formData.tax_id}
                        onChange={(e) => setFormData(p => ({ ...p, tax_id: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs font-mono"
                        maxLength={13}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        ที่อยู่บรรทัดที่ 1
                      </label>
                      <Input
                        value={formData.payee_address1}
                        onChange={(e) => setFormData(p => ({ ...p, payee_address1: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs"
                        maxLength={50}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        ที่อยู่บรรทัดที่ 2
                      </label>
                      <Input
                        value={formData.payee_address2}
                        onChange={(e) => setFormData(p => ({ ...p, payee_address2: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs"
                        maxLength={50}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        เลขที่บัญชีธนาคารผู้รับ
                      </label>
                      <Input
                        value={formData.payee_bank_acc}
                        onChange={(e) => setFormData(p => ({ ...p, payee_bank_acc: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs font-mono"
                        maxLength={20}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-xs font-medium text-slate-600 mb-1 block">
                        หมายเหตุใบอนุมัติ
                      </label>
                      <Input
                        value={formData.remark}
                        onChange={(e) => setFormData(p => ({ ...p, remark: e.target.value }))}
                        disabled={modalMode === "view"}
                        className="h-8 text-xs"
                        maxLength={60}
                      />
                    </div>
                  </div>
                </div>

                {/* Section C: การส่งสำนักงานใหญ่ */}
                <div className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-white">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-700">ส่งสำนักงานใหญ่ (Transfer Flag):</span>
                    {formData.transfer_flag === "Y" ? (
                      <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-xs">
                        ส่งแล้ว (Y)
                      </Badge>
                    ) : (
                      <Badge className="bg-amber-50 text-amber-700 border-amber-200 text-xs">
                        ยังไม่ส่ง (N)
                      </Badge>
                    )}
                  </div>
                  {modalMode !== "view" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFormData(p => ({ ...p, transfer_flag: p.transfer_flag === "Y" ? "N" : "Y" }))}
                      className="h-7 text-xs"
                    >
                      สลับสถานะส่ง
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* ══ TAB 2: INVOICES SUBFILE ══ */}
            {activeTab === "invoices" && (
              <div className="space-y-4">
                {modalMode !== "view" && (
                  <div className="p-3 rounded-lg border border-rose-100 bg-rose-50/30 space-y-2">
                    <div className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5" />
                      เพิ่มรายการใบแจ้งหนี้ที่ตัดจ่าย
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-600 block mb-0.5">เลขที่ใบแจ้งหนี้</label>
                        <Input
                          value={newInv.invoice_no}
                          onChange={(e) => setNewInv(p => ({ ...p, invoice_no: e.target.value }))}
                          className="h-7 text-xs font-mono"
                          maxLength={15}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 block mb-0.5">วันที่ใบแจ้งหนี้</label>
                        <AS400DatePicker
                          value={newInv.invoice_date || "24/09/26"}
                          onChange={(val) => setNewInv(p => ({ ...p, invoice_date: val }))}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 block mb-0.5">เลขที่บิล</label>
                        <Input
                          value={newInv.bill_no}
                          onChange={(e) => setNewInv(p => ({ ...p, bill_no: e.target.value }))}
                          className="h-7 text-xs font-mono"
                          maxLength={15}
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 block mb-0.5">ยอดรวม (บาท)</label>
                        <Input
                          type="number"
                          value={newInv.gross_amount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0
                            setNewInv(p => ({ ...p, gross_amount: val }))
                          }}
                          onFocus={(e) => e.target.select()}
                          className="h-7 text-xs font-mono text-right"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-600 block mb-0.5">หัก ณ ที่จ่าย (บาท)</label>
                        <Input
                          type="number"
                          value={newInv.tax_amount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0
                            setNewInv(p => ({ ...p, tax_amount: val }))
                          }}
                          onFocus={(e) => e.target.select()}
                          className="h-7 text-xs font-mono text-right"
                        />
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleAddInvoiceLine}
                          className="h-7 w-full text-xs bg-rose-600 hover:bg-rose-700 text-white"
                        >
                          เพิ่มรายการ
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Invoices Table */}
                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="w-12 text-center text-xs">ลำดับ</TableHead>
                        <TableHead className="w-28 text-xs">เลขที่ใบแจ้งหนี้</TableHead>
                        <TableHead className="w-24 text-center text-xs">วันที่</TableHead>
                        <TableHead className="w-24 text-xs">เลขที่บิล</TableHead>
                        <TableHead className="w-28 text-right text-xs">ยอดรวม</TableHead>
                        <TableHead className="w-24 text-right text-xs">หัก ณ ที่จ่าย</TableHead>
                        <TableHead className="w-28 text-right text-xs">ยอดสุทธิ</TableHead>
                        {modalMode !== "view" && (
                          <TableHead className="w-12 text-center text-xs">ลบ</TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {invoiceLines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={modalMode !== "view" ? 8 : 7} className="h-24 text-center text-xs text-slate-400">
                            ยังไม่มีรายการใบแจ้งหนี้ที่ตัดจ่าย
                          </TableCell>
                        </TableRow>
                      ) : (
                        invoiceLines.map((inv) => (
                          <TableRow key={inv.seq_no} className="hover:bg-slate-50">
                            <TableCell className="text-center font-mono text-xs text-slate-500">
                              {inv.seq_no}
                            </TableCell>
                            <TableCell className="font-mono text-xs font-semibold text-slate-800">
                              {inv.invoice_no}
                            </TableCell>
                            <TableCell className="text-center font-mono text-xs text-slate-600">
                              {inv.invoice_date || "-"}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-slate-600">
                              {inv.bill_no || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-slate-700">
                              {formatCurrency(inv.gross_amount)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-amber-600">
                              {formatCurrency(inv.tax_amount)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-bold text-emerald-700">
                              {formatCurrency(inv.net_amount)}
                            </TableCell>
                            {modalMode !== "view" && (
                              <TableCell className="text-center">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-rose-500 hover:text-rose-700"
                                  onClick={() => handleRemoveInvoiceLine(inv.seq_no)}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* ══ TAB 3: GL ACCOUNTING SUBFILE ══ */}
            {activeTab === "gl" && (
              <div className="space-y-4">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between">
                  <div className="text-xs text-slate-600">
                    รายการบันทึกบัญชีแยกประเภททั่วไป (General Ledger Distribution) จาก AS/400
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono font-bold">
                    <span>เดบิต: {formatCurrency(glLines.reduce((s, g) => s + Number(g.debit || 0), 0))}</span>
                    <span>เครดิต: {formatCurrency(glLines.reduce((s, g) => s + Number(g.credit || 0), 0))}</span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead className="w-12 text-center text-xs">ลำดับ</TableHead>
                        <TableHead className="w-28 text-xs">รหัสบัญชี</TableHead>
                        <TableHead className="text-xs">ชื่อบัญชี</TableHead>
                        <TableHead className="w-16 text-center text-xs">แผนก</TableHead>
                        <TableHead className="w-28 text-right text-xs">เดบิต</TableHead>
                        <TableHead className="w-28 text-right text-xs">เครดิต</TableHead>
                        <TableHead className="text-xs">คำอธิบายรายการ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {glLines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="h-24 text-center text-xs text-slate-400">
                            ไม่มีรายการบัญชีแยกประเภทสำหรับเอกสารนี้
                          </TableCell>
                        </TableRow>
                      ) : (
                        glLines.map((g) => (
                          <TableRow key={g.line_no} className="hover:bg-slate-50">
                            <TableCell className="text-center font-mono text-xs text-slate-500">
                              {g.line_no}
                            </TableCell>
                            <TableCell className="font-mono text-xs font-semibold text-slate-800">
                              {g.account_code}
                            </TableCell>
                            <TableCell className="text-xs text-slate-700">
                              {g.account_name || "-"}
                            </TableCell>
                            <TableCell className="text-center font-mono text-xs text-slate-600">
                              {g.dept_code || "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-slate-800">
                              {g.debit > 0 ? formatCurrency(g.debit) : "-"}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs text-slate-800">
                              {g.credit > 0 ? formatCurrency(g.credit) : "-"}
                            </TableCell>
                            <TableCell className="text-xs text-slate-500 truncate max-w-xs">
                              {g.description || "-"}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </div>

          {/* ── Modal Footer ── */}
          <DialogFooter className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalOpen(false)}
                className="text-xs"
              >
                ปิดหน้าต่าง (F3 / Esc)
              </Button>
              {formData.voucher_no > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenPrintVoucher(formData.voucher_no)}
                  className="text-xs border-slate-300 gap-1.5"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>พิมพ์เอกสารใบอนุมัติ</span>
                </Button>
              )}
            </div>
            {modalMode !== "view" && (
              <Button
                type="button"
                size="sm"
                onClick={handleSaveVoucher}
                disabled={saving}
                className="text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1.5"
              >
                {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                บันทึกใบอนุมัติ (F10 / Enter)
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Voucher Print Dialog ── */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />

      {/* ── Search Lookup Dialog (Rule 14: F4 Prompt Search Dialog) ── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        onSelect={handleSelectLookup}
      />
    </div>
  )
}
