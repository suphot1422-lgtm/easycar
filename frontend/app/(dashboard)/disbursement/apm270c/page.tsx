"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, FileText, CheckCircle2,
  ChevronLeft, ChevronRight, Eye, Printer, AlertCircle, Trash2,
  Building2, RotateCcw, Ban, X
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
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

interface PaymentItem {
  payment_no: number
  payment_date: string
  payment_date_num?: number
  payment_date_formatted: string
  company_code: string
  branch_code: string
  doc_code?: string
  ref_approval_no?: string | number
  ref_voucher_no: string
  ref_invoice_no?: string
  vendor_code: string
  payee_name: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  gross_amount?: number
  wht_amount?: number
  total_amount: number
  total_tax: number
  net_amount: number
  amount?: number
  narrative?: string
  status?: string
  payment_type?: string
}

interface InvoiceLine {
  seq_no: number
  invoice_no: string
  invoice_date: string
  department: string
  invoice_amount: number
  wht_amount: number
  net_amount: number
  narrative: string
}

interface GLEntry {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  debit_credit: string
  amount: number
  narrative: string
}

interface ApprovedVoucherOption {
  voucher_no: number
  voucher_date: string
  vendor_code: string
  payee_name: string
  bank_code: string
  bank_name: string
  approved_amount: number
  wht_amount: number
  net_amount: number
  narrative: string
}

function getPaymentRowKey(p: PaymentItem): string {
  return `${p.company_code || "99"}-${p.branch_code || "00"}-${p.payment_no}`
}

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

export default function APM270CPage() {
  const router = useRouter()

  const [payments, setPayments] = useState<PaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState<"all" | "A" | "I">("all")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [page, setPage] = useState(1)
  const [focusedKey, setFocusedKey] = useState<string | null>(null)

  // Lookups data
  const [banks, setBanks] = useState<LookupItem[]>([])
  const [vendors, setVendors] = useState<LookupItem[]>([])
  const [departments, setDepartments] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])
  const [approvedVouchers, setApprovedVouchers] = useState<ApprovedVoucherOption[]>([])

  // F4 Lookup Modals state
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<string>("")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // Detail Modal
  const [selectedPayment, setSelectedPayment] = useState<PaymentItem | null>(null)
  const [paymentDetail, setPaymentDetail] = useState<{
    header: any
    invoices: InvoiceLine[]
    gl_entries: GLEntry[]
  } | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  // Print Dialog
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // Entry Modal (Step Wizard SCRN01 -> SCRN02 -> SCRN03 -> SCRN04)
  const [entryModalOpen, setEntryModalOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState<number>(1)
  const [saving, setSaving] = useState(false)

  // Form State
  const [formData, setFormData] = useState({
    voucher_no: "" as string, // Referenced approval voucher
    payment_no: 0,
    payment_date: "29/09/26",
    vendor_code: "",
    payee_name: "",
    payment_type: "3", // 1=Cash, 2=Draft, 3=Cheque, 4=Other
    bank_code: "SSR",
    cheque_no: "",
    cheque_date: "29/09/26",
    amount: 0,
    wht_amount: 0,
    net_amount: 0,
    narrative: "",
  })
  const [formInvoices, setFormInvoices] = useState<InvoiceLine[]>([])
  const [formGLEntries, setFormGLEntries] = useState<GLEntry[]>([])

  // ── Fetch Master Data & Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/lookups`)
      if (res.ok) {
        const d = await res.json()
        setBanks((d.banks || []).map((b: any) => ({ code: b.code, name: b.name })))
        setVendors((d.vendors || []).map((v: any) => ({ code: v.code, name: v.name, extra: v.address1 })))
        setDepartments((d.departments || []).map((dp: any) => ({ code: dp.code, name: dp.name })))
        setAccounts((d.accounts || []).map((a: any) => ({ code: a.code, name: a.name })))
      }
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchApprovedVouchers = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/approved-vouchers`)
      if (res.ok) {
        const d = await res.json()
        setApprovedVouchers(d.items || [])
      }
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments?page=1&page_size=1000`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบจ่ายเงินได้")
      const data = await res.json()
      setPayments(data.items || [])
      if (data.banks && data.banks.length > 0) {
        setBanks(data.banks.map((b: any) => ({ code: b.code, name: b.name })))
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPayments()
    fetchLookups()
    fetchApprovedVouchers()
  }, [fetchPayments, fetchLookups, fetchApprovedVouchers])



  // ── Open Create Mode ──
  const handleOpenCreate = () => {
    setCurrentStep(1)
    setFormData({
      voucher_no: "",
      payment_no: 0,
      payment_date: "29/09/26",
      vendor_code: "",
      payee_name: "",
      payment_type: "3",
      bank_code: "SSR",
      cheque_no: "",
      cheque_date: "29/09/26",
      amount: 0,
      wht_amount: 0,
      net_amount: 0,
      narrative: "",
    })
    setFormInvoices([])
    setFormGLEntries([
      {
        seq_no: 1,
        prefix_code: "0000",
        account_code: "2-1-01-00",
        account_name: "เจ้าหนี้การค้า",
        debit_credit: "D",
        amount: 0,
        narrative: "จ่ายชำระเจ้าหนี้",
      },
      {
        seq_no: 2,
        prefix_code: "0000",
        account_code: "1-1-02-10",
        account_name: "เงินฝากธนาคาร",
        debit_credit: "C",
        amount: 0,
        narrative: "จ่ายโดยเช็ค",
      },
    ])
    setEntryModalOpen(true)
  }

  // ── Auto-fill when selecting an Approved Voucher ──
  const handleSelectApprovedVoucher = async (vNoStr: string) => {
    const vNo = parseInt(vNoStr)
    setFormData((prev) => ({ ...prev, voucher_no: vNoStr }))
    if (!vNo) return

    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}`)
      if (res.ok) {
        const d = await res.json()
        const h = d.header || {}
        const invs = d.invoices || []
        const gls = d.gl_entries || []

        setFormData((prev) => ({
          ...prev,
          vendor_code: h.vendor_code || "",
          payee_name: h.payee_name || h.vendor_name || "",
          bank_code: h.bank_code || prev.bank_code,
          amount: h.approved_amount || 0,
          wht_amount: h.wht_amount || 0,
          net_amount: h.net_amount || (h.approved_amount - h.wht_amount),
          narrative: h.narrative || `จ่ายตามใบขออนุมัติเลขที่ ${vNo}`,
        }))

        if (invs.length > 0) {
          setFormInvoices(
            invs.map((i: any, idx: number) => ({
              seq_no: idx + 1,
              invoice_no: i.invoice_no,
              invoice_date: i.invoice_date,
              department: i.department || "00",
              invoice_amount: i.invoice_amount,
              wht_amount: i.wht_amount,
              net_amount: i.net_amount,
              narrative: i.narrative || "",
            }))
          )
        }

        if (gls.length > 0) {
          setFormGLEntries(
            gls.map((g: any, idx: number) => ({
              seq_no: idx + 1,
              prefix_code: g.prefix_code || "0000",
              account_code: g.account_code || "",
              account_name: g.account_name || "",
              debit_credit: g.debit_credit || "D",
              amount: g.amount || 0,
              narrative: g.narrative || "",
            }))
          )
        } else {
          const tot = h.approved_amount || 0
          const net = h.net_amount || tot
          const wht = h.wht_amount || 0
          const defGls: GLEntry[] = [
            {
              seq_no: 1,
              prefix_code: "0000",
              account_code: "2-1-01-00",
              account_name: `เจ้าหนี้การค้า - ${h.payee_name || h.vendor_code}`,
              debit_credit: "D",
              amount: tot,
              narrative: `จ่ายชำระตามใบอนุมัติ ${vNo}`,
            },
            {
              seq_no: 2,
              prefix_code: "0000",
              account_code: "1-1-02-10",
              account_name: "เงินฝากกระแสรายวัน/ออมทรัพย์",
              debit_credit: "C",
              amount: net,
              narrative: `จ่ายชำระเงินตามใบอนุมัติ ${vNo}`,
            },
          ]
          if (wht > 0) {
            defGls.push({
              seq_no: 3,
              prefix_code: "0000",
              account_code: "2-1-04-00",
              account_name: "ภาษีเงินได้หัก ณ ที่จ่ายค้างจ่าย",
              debit_credit: "C",
              amount: wht,
              narrative: "ภาษีหัก ณ ที่จ่าย",
            })
          }
          setFormGLEntries(defGls)
        }
      }
    } catch (e) {
      console.error(e)
    }
  }

  // ── Open F4 Prompt Search Dialog ──
  const openLookup = (type: "bank" | "vendor" | "account", glIndex: number | null = null) => {
    setTargetGLIndex(glIndex)
    if (type === "bank") {
      setLookupTitle("ค้นหารหัสธนาคาร (F4 Lookups - SFLBNK)")
      setLookupItems(banks)
      setLookupTargetField("bank")
    } else if (type === "vendor") {
      setLookupTitle("ค้นหารหัสเจ้าหนี้ / ผู้จำหน่าย (F4 Lookups - SFLVNO)")
      setLookupItems(vendors)
      setLookupTargetField("vendor")
    } else if (type === "account") {
      setLookupTitle("ค้นหาผังบัญชีแยกประเภท (F4 Lookups - SFLACC)")
      setLookupItems(accounts)
      setLookupTargetField("account")
    }
    setLookupOpen(true)
  }

  const handleSelectLookup = (item: LookupItem) => {
    if (lookupTargetField === "bank") {
      setFormData((prev) => ({ ...prev, bank_code: item.code }))
    } else if (lookupTargetField === "vendor") {
      setFormData((prev) => ({
        ...prev,
        vendor_code: item.code,
        payee_name: item.name,
      }))
    } else if (lookupTargetField === "account" && targetGLIndex !== null) {
      setFormGLEntries((prev) => {
        const next = [...prev]
        if (next[targetGLIndex]) {
          next[targetGLIndex].account_code = item.code
          next[targetGLIndex].account_name = item.name
        }
        return next
      })
    }
  }

  // ── View Payment Voucher Detail with Composite Key ──
  const handleViewDetail = async (item: PaymentItem) => {
    setSelectedPayment(item)
    try {
      const params = new URLSearchParams({
        doc_code: item.doc_code || "171",
        branch_code: item.branch_code || "00",
        company_code: item.company_code || "99"
      })
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments/${item.payment_no}?${params.toString()}`)
      if (res.ok) {
        const d = await res.json()
        setPaymentDetail(d)
        setDetailModalOpen(true)
      } else {
        alert("ไม่พบรายละเอียดใบสำคัญจ่าย")
      }
    } catch (e) {
      alert("เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    }
  }

  // ── Cancel Payment Voucher (with Composite Key) ──
  const handleCancelPayment = async (item?: PaymentItem) => {
    const target = item || selectedPayment
    if (!target) return
    if (!confirm(`คุณต้องการยกเลิกใบจ่ายเงินเลขที่ ${target.payment_no} ใช่หรือไม่?`)) return

    try {
      const params = new URLSearchParams({
        doc_code: target.doc_code || "171",
        branch_code: target.branch_code || "00",
        company_code: target.company_code || "99"
      })
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments/${target.payment_no}?${params.toString()}`, {
        method: "DELETE"
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.detail || "ยกเลิกใบจ่ายเงินไม่สำเร็จ")
      }
      alert(`ยกเลิกใบจ่ายเงินเลขที่ ${target.payment_no} เรียบร้อยแล้ว`)
      setDetailModalOpen(false)
      fetchPayments()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการยกเลิกใบจ่ายเงิน")
    }
  }

  // ── Print Payment Voucher Handler ──
  const handlePrintPayment = async (item: PaymentItem) => {
    try {
      const params = new URLSearchParams({
        doc_code: item.doc_code || "171",
        branch_code: item.branch_code || "00",
        company_code: item.company_code || "99"
      })
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments/${item.payment_no}?${params.toString()}`)
      if (res.ok) {
        const d = await res.json()
        handleOpenPrint(d.header, d.invoices || [], d.gl_entries || [])
      } else {
        alert("ไม่สามารถโหลดข้อมูลสำหรับพิมพ์ได้")
      }
    } catch (e) {
      alert("เกิดข้อผิดพลาดในการโหลดข้อมูลสำหรับพิมพ์")
    }
  }

  // ── Open Print Dialog ──
  const handleOpenPrint = (header: any, invoices: InvoiceLine[], gl_entries: GLEntry[]) => {
    const net = header.net_amount || header.amount || header.total_amount || 0
    const printObj: VoucherPrintData = {
      voucher_title: "ใบสำคัญจ่ายเงิน (Payment Voucher)",
      doc_no: header.payment_no || header.doc_no,
      doc_date: header.payment_date || header.payment_date_formatted || "29/09/26",
      ref_doc_no: header.ref_approval_no
        ? `ใบอนุมัติ #${header.ref_approval_no}`
        : header.ref_voucher_no || header.ref_invoice_no || "-",
      payment_method:
        header.payment_type === "1"
          ? "เงินสด (Cash)"
          : header.payment_type === "2"
          ? "ดราฟต์ (Draft)"
          : "เช็คธนาคาร (Cheque)",
      bank_name: header.bank_name || header.bank_code,
      cheque_no: header.cheque_no,
      cheque_date: header.cheque_date,
      payee_code: header.vendor_code,
      payee_name: header.payee_name || header.vendor_name || "",
      invoices: invoices.map((i) => ({
        seq_no: i.seq_no,
        invoice_no: i.invoice_no,
        invoice_date: i.invoice_date,
        department: i.department,
        amount: i.invoice_amount || (i as any).amount || 0,
        wht_amount: i.wht_amount || 0,
        net_amount: i.net_amount || (i as any).amount || 0,
        narrative: i.narrative,
      })),
      gl_entries: gl_entries.map((g) => ({
        seq_no: g.seq_no,
        account_code: g.account_code,
        account_name: g.account_name,
        debit_credit: g.debit_credit,
        amount: g.amount,
        narrative: g.narrative,
      })),
      total_gross: header.gross_amount || header.total_amount || header.amount || net,
      total_wht: header.wht_amount || 0,
      net_amount: net,
      narrative: header.narrative,
    }
    setPrintData(printObj)
    setPrintOpen(true)
  }

  // ── Save Payment Voucher (POST) ──
  const handleSavePayment = async () => {
    const totDr = formGLEntries
      .filter((g) => g.debit_credit === "D")
      .reduce((s, g) => s + (g.amount || 0), 0)
    const totCr = formGLEntries
      .filter((g) => g.debit_credit === "C")
      .reduce((s, g) => s + (g.amount || 0), 0)

    if (Math.abs(totDr - totCr) > 0.01) {
      alert(`การลงบัญชี GL ไม่สมดุล! ยอดเดบิต (${formatCurrency(totDr)}) ไม่เท่ากับ ยอดเครดิต (${formatCurrency(totCr)})`)
      return
    }

    try {
      setSaving(true)
      const payload = {
        fiscal_year: 26,
        company_code: "99",
        branch_code: "00",
        voucher_no: formData.voucher_no ? parseInt(formData.voucher_no) : null,
        payment_date: formData.payment_date,
        vendor_code: formData.vendor_code,
        payee_name: formData.payee_name,
        payment_type: formData.payment_type,
        bank_code: formData.bank_code,
        cheque_no: formData.cheque_no,
        cheque_date: formData.cheque_date,
        payment_amount: formData.amount,
        wht_amount: formData.wht_amount,
        net_amount: formData.net_amount || (formData.amount - formData.wht_amount),
        narrative: formData.narrative,
        invoices: formInvoices,
        gl_entries: formGLEntries,
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "เกิดข้อผิดพลาดในการบันทึก")

      alert(data.message || "บันทึกใบจ่ายเงินเรียบร้อยแล้ว")
      setEntryModalOpen(false)
      fetchPayments()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Filtered Payments ──
  const filteredPayments = useMemo(() => {
    let result = [...payments]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (p) =>
          p.payment_no.toString().includes(q) ||
          p.ref_approval_no?.toString().includes(q) ||
          p.ref_voucher_no?.toString().includes(q) ||
          p.ref_invoice_no?.toLowerCase().includes(q) ||
          p.payee_name?.toLowerCase().includes(q) ||
          p.vendor_code?.toLowerCase().includes(q) ||
          p.cheque_no?.toLowerCase().includes(q) ||
          p.bank_name?.toLowerCase().includes(q) ||
          p.narrative?.toLowerCase().includes(q)
      )
    }
    if (bankFilter !== "ALL") {
      result = result.filter(p => (p.bank_code || "").trim() === bankFilter)
    }
    if (statusFilter !== "all") {
      result = result.filter(p => (p.status || "A") === statusFilter)
    }
    if (dateFrom.trim()) {
      const fromVal = toDateComparable(dateFrom)
      if (fromVal > 0) {
        result = result.filter(p => toDateComparable(p.payment_date || p.payment_date_formatted || "") >= fromVal)
      }
    }
    if (dateTo.trim()) {
      const toVal = toDateComparable(dateTo)
      if (toVal > 0) {
        result = result.filter(p => toDateComparable(p.payment_date || p.payment_date_formatted || "") <= toVal)
      }
    }
    return result.sort((a, b) => as400SortCompare(String(b.payment_no), String(a.payment_no)))
  }, [payments, searchQuery, bankFilter, statusFilter, dateFrom, dateTo])

  // ── Pagination & Auto-select first row (Rule 21 Subfile Traversal) ──
  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE))
  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPayments.slice(start, start + PAGE_SIZE)
  }, [filteredPayments, page])

  useEffect(() => {
    if (paginatedPayments.length > 0) {
      const firstKey = getPaymentRowKey(paginatedPayments[0])
      if (focusedKey === null || !paginatedPayments.some(p => getPaymentRowKey(p) === focusedKey)) {
        setFocusedKey(firstKey)
      }
    } else {
      setFocusedKey(null)
    }
  }, [paginatedPayments, focusedKey])

  const focusedPayment = useMemo(
    () => paginatedPayments.find(p => getPaymentRowKey(p) === focusedKey) || null,
    [paginatedPayments, focusedKey]
  )

  // ── Keyboard Shortcuts & Subfile Navigation (Rule 21 & 22) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        if (entryModalOpen) {
          setEntryModalOpen(false)
        } else if (detailModalOpen) {
          setDetailModalOpen(false)
        } else {
          router.push("/disbursement")
        }
        return
      }

      if (entryModalOpen || detailModalOpen || lookupOpen || printOpen) {
        return
      }

      if (e.key === "F12") {
        e.preventDefault()
        fetchPayments()
      } else if (e.key === "F1") {
        e.preventDefault()
        handleOpenCreate()
      } else if (e.key === "F6") {
        e.preventDefault()
        if (focusedPayment) {
          handleViewDetail(focusedPayment)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (focusedPayment) {
          handlePrintPayment(focusedPayment)
        }
      } else if (e.key === "ArrowDown") {
        if (paginatedPayments.length > 0) {
          e.preventDefault()
          const idx = paginatedPayments.findIndex(p => getPaymentRowKey(p) === focusedKey)
          const nextIdx = idx < paginatedPayments.length - 1 ? idx + 1 : 0
          setFocusedKey(getPaymentRowKey(paginatedPayments[nextIdx]))
        }
      } else if (e.key === "ArrowUp") {
        if (paginatedPayments.length > 0) {
          e.preventDefault()
          const idx = paginatedPayments.findIndex(p => getPaymentRowKey(p) === focusedKey)
          const prevIdx = idx > 0 ? idx - 1 : paginatedPayments.length - 1
          setFocusedKey(getPaymentRowKey(paginatedPayments[prevIdx]))
        }
      } else if (e.key === "Enter") {
        const target = e.target as HTMLElement
        const isInputField = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT"
        if (!isInputField && focusedPayment) {
          e.preventDefault()
          handleViewDetail(focusedPayment)
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    router,
    fetchPayments,
    entryModalOpen,
    detailModalOpen,
    lookupOpen,
    printOpen,
    focusedKey,
    paginatedPayments,
    focusedPayment,
  ])

  // ── Summary Stats ──
  const stats = useMemo(() => {
    const totalCount = payments.length
    const activeCount = payments.filter(p => (p.status || "A") === "A").length
    const cancelledCount = payments.filter(p => p.status === "I").length
    const totalNet = payments.reduce((sum, p) => sum + Number(p.net_amount || p.total_amount || p.amount || 0), 0)
    return {
      totalCount,
      activeCount,
      cancelledCount,
      totalNet
    }
  }, [payments])

  const clearAllFilters = () => {
    setSearchQuery("")
    setBankFilter("ALL")
    setStatusFilter("all")
    setDateFrom("")
    setDateTo("")
    setPage(1)
  }

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    bankFilter !== "ALL" ||
    statusFilter !== "all" ||
    dateFrom.trim() ||
    dateTo.trim()
  )


  // Calculation for Dr/Cr balance in Modal Step 3
  const totalDr = useMemo(
    () =>
      formGLEntries
        .filter((g) => g.debit_credit === "D")
        .reduce((sum, g) => sum + (Number(g.amount) || 0), 0),
    [formGLEntries]
  )
  const totalCr = useMemo(
    () =>
      formGLEntries
        .filter((g) => g.debit_credit === "C")
        .reduce((sum, g) => sum + (Number(g.amount) || 0), 0),
    [formGLEntries]
  )
  const isGLBalanced = Math.abs(totalDr - totalCr) < 0.01

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-slate-950 font-sans pb-20">
      <div className="flex-1 p-4 max-w-[1600px] w-full mx-auto space-y-3 flex flex-col">
      {/* ── Top Header Bar (Rule 10 & 20: 2-Row Balanced Header & Filter Bar) ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg shadow-sm px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 px-2 py-0.5 rounded text-xs">
              APM270C
            </span>
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
              จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ (Payment Voucher Process)
            </h1>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <Building2 className="h-3.5 w-3.5 text-slate-500" />
            <span>บริษัท <strong>99</strong></span>
            <span className="text-slate-400">|</span>
            <span>สาขา <strong>00</strong></span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleOpenCreate}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs h-8 px-3 flex items-center gap-1.5 shadow"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>จัดทำใบจ่ายเงิน (F1)</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchPayments}
            disabled={loading}
            className="h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            <span>รีเฟรช (F12)</span>
          </Button>
        </div>
      </div>

      {/* ── Filter & Search Toolbar (SCRN00 Parameters & Rule 20) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-800 p-3 shadow-sm flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[320px]">
          {/* Search Input */}
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              placeholder="ค้นหาเลขที่ใบจ่าย, เลขที่อนุมัติ, รหัสเจ้าหนี้, ผู้รับเงิน, เช็ค..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-8 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 focus-visible:ring-indigo-500"
            />
          </div>

          {/* Bank Dropdown */}
          <div className="w-40">
            <select
              value={bankFilter}
              onChange={(e) => {
                setBankFilter(e.target.value)
                setPage(1)
              }}
              className="w-full h-8 px-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="ALL">ทุกธนาคาร/บัญชี</option>
              {banks.map((b) => (
                <option key={b.code} value={b.code}>
                  {b.code} - {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Date Range with AS400DatePicker */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            <span>วันที่:</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateFrom}
                onChange={(v) => {
                  setDateFrom(v)
                  setPage(1)
                }}
                className="h-8 text-xs"
              />
            </div>
            <span>-</span>
            <div className="w-28">
              <AS400DatePicker
                value={dateTo}
                onChange={(v) => {
                  setDateTo(v)
                  setPage(1)
                }}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {/* Status Segmented Tabs */}
          <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all")
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 rounded font-medium transition-colors",
                statusFilter === "all"
                  ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ทั้งหมด ({stats.totalCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("A")
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 rounded font-medium transition-colors",
                statusFilter === "A"
                  ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ปกติ ({stats.activeCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setStatusFilter("I")
                setPage(1)
              }}
              className={cn(
                "px-2.5 py-1 rounded font-medium transition-colors",
                statusFilter === "I"
                  ? "bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900"
              )}
            >
              ยกเลิก ({stats.cancelledCount})
            </button>
          </div>

          {/* Clear Filter Button if active */}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearAllFilters}
              className="h-8 px-2 text-xs text-slate-500 hover:text-red-600 gap-1"
            >
              <RotateCcw className="h-3 w-3" />
              <span>ล้างตัวกรอง</span>
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div>
            พบ <strong className="text-indigo-600 dark:text-indigo-400 font-bold">{filteredPayments.length}</strong> รายการ
          </div>
        </div>
      </div>

      {/* ── Payments Master Table Card (Rule 12, 21, 22: Subfile Traversal & Viewport Bounded) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[280px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          <Table className="text-xs w-full border-collapse">
            <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 shadow-sm text-xs">
              <TableRow>
                <TableHead className="w-14 text-center font-bold text-slate-700 dark:text-slate-300">
                  สถานะ
                </TableHead>
                <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-300">
                  เลขที่ใบจ่าย
                </TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-300">
                  วันที่
                </TableHead>
                <TableHead className="w-28 font-bold text-slate-700 dark:text-slate-300">
                  อ้างอิงใบอนุมัติ
                </TableHead>
                <TableHead className="w-24 font-bold text-slate-700 dark:text-slate-300">
                  รหัสเจ้าหนี้
                </TableHead>
                <TableHead className="font-bold text-slate-700 dark:text-slate-300">
                  ชื่อผู้รับเงิน / บริษัท
                </TableHead>
                <TableHead className="w-32 font-bold text-slate-700 dark:text-slate-300">
                  ธนาคาร / เช็ค
                </TableHead>
                <TableHead className="w-32 text-right font-bold text-slate-700 dark:text-slate-300">
                  จำนวนเงินสุทธิ
                </TableHead>
                <TableHead className="w-24 text-center font-bold text-slate-700 dark:text-slate-300">
                  จัดการ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-indigo-500" />
                    <span>กำลังโหลดข้อมูลใบจ่ายเงิน...</span>
                  </TableCell>
                </TableRow>
              ) : paginatedPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12 text-slate-400">
                    ไม่พบรายการใบจ่ายเงินในระบบ
                  </TableCell>
                </TableRow>
              ) : (
                paginatedPayments.map((p) => {
                  const rowKey = getPaymentRowKey(p)
                  const isSelected = rowKey === focusedKey
                  return (
                    <TableRow
                      key={rowKey}
                      onClick={() => setFocusedKey(rowKey)}
                      onDoubleClick={() => handleViewDetail(p)}
                      className={cn(
                        "cursor-pointer transition-colors text-xs select-none",
                        isSelected
                          ? "bg-indigo-100/70 dark:bg-indigo-950/60 ring-1 ring-inset ring-indigo-500/30 font-medium"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      )}
                    >
                      <TableCell className="text-center">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] px-1.5 py-0 h-4 font-normal",
                            p.status === "I"
                              ? "bg-red-50 text-red-600 border-red-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          )}
                        >
                          {p.status === "I" ? "ยกเลิก" : "ปกติ"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {p.payment_no}
                      </TableCell>
                      <TableCell className="text-center text-slate-600 dark:text-slate-300">
                        {p.payment_date || p.payment_date_formatted}
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">
                        {p.ref_approval_no ? (
                          <div>
                            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded text-[11px] border border-indigo-200 dark:border-indigo-800">
                              #{p.ref_approval_no}
                            </span>
                            {p.ref_invoice_no && p.ref_invoice_no !== String(p.ref_approval_no) && (
                              <div className="text-[10px] text-slate-500 truncate max-w-[130px] mt-0.5" title={p.ref_invoice_no}>
                                {p.ref_invoice_no}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-mono text-xs">{p.ref_invoice_no || "-"}</span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {p.vendor_code}
                      </TableCell>
                      <TableCell className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-xs">
                        {p.payee_name}
                      </TableCell>
                      <TableCell className="text-slate-600 whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-slate-200">{p.bank_name || p.bank_code || "-"}</div>
                        {p.cheque_no && (
                          <div className="font-mono text-[10px] text-slate-500">
                            ช.{p.cheque_no}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        <div>{formatCurrency(p.net_amount || p.amount || p.total_amount)}</div>
                        {p.wht_amount && p.wht_amount > 0 ? (
                          <div className="text-[10px] font-normal text-amber-600 dark:text-amber-400">
                            (หัก {formatCurrency(p.wht_amount)})
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleViewDetail(p)}
                            className="h-7 w-7 p-0 text-slate-600 hover:text-indigo-600"
                            title="ดูรายละเอียด (Enter / F6)"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handlePrintPayment(p)}
                            className="h-7 w-7 p-0 text-slate-600 hover:text-indigo-600"
                            title="พิมพ์ใบสำคัญ (F8)"
                          >
                            <Printer className="h-3.5 w-3.5" />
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

        {/* ── Pagination Controls inside Card (Rule 7) ── */}
        <div className="p-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 mt-auto z-10">
          <div>
            แสดง {paginatedPayments.length > 0 ? (page - 1) * PAGE_SIZE + 1 : 0} ถึง{" "}
            {Math.min(page * PAGE_SIZE, filteredPayments.length)} จากทั้งหมด{" "}
            {filteredPayments.length.toLocaleString()} รายการ (หน้าละ {PAGE_SIZE} แถว)
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 px-2 text-xs"
            >
              <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ก่อนหน้า
            </Button>
            <span className="px-2 font-medium text-slate-700 dark:text-slate-300">
              หน้า {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 px-2 text-xs"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </div>
    </div>

    {/* Fixed Bottom Footer Bar (Rule 10 & 21: Pinned Footer with F-Keys and Exit F3 at extreme right) */}
    <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
        <span>
          แสดง <strong>{paginatedPayments.length}</strong> จาก <strong>{filteredPayments.length}</strong> รายการ
        </span>
        <span className="text-slate-300 dark:text-slate-700">|</span>
        <span>
          ยอดจ่ายสุทธิรวม:{" "}
          <strong className="text-indigo-600 dark:text-indigo-400 font-mono font-bold">
            {formatCurrency(stats.totalNet)}
          </strong>{" "}
          บาท
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={handleOpenCreate}
          className="h-8 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs gap-1.5 shadow-sm"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>จัดทำใบจ่ายเงิน (F1)</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!focusedPayment}
          onClick={() => focusedPayment && handleViewDetail(focusedPayment)}
          className="h-8 text-xs gap-1 text-slate-700 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>ดูรายละเอียด (F6)</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!focusedPayment}
          onClick={() => focusedPayment && handlePrintPayment(focusedPayment)}
          className="h-8 text-xs gap-1 text-slate-700 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>พิมพ์ใบสำคัญ (F8)</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={fetchPayments}
          disabled={loading}
          className="h-8 text-xs gap-1 text-slate-600 border-slate-300 dark:border-slate-700"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          <span>รีเฟรช (F12)</span>
        </Button>
      </div>

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => router.push("/disbursement")}
          className="h-8 text-xs font-semibold text-red-600 dark:text-red-400 border-red-300 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/50"
        >
          ออก (F3)
        </Button>
      </div>
    </footer>

      {/* ── 4-STEP WIZARD MODAL FOR PAYMENT ENTRY (SCRN01 - SCRN04) ── */}
      <Dialog open={entryModalOpen} onOpenChange={setEntryModalOpen}>
        <DialogContent showClose={false} className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          {/* Header */}
          <DialogHeader className="px-6 py-3.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold text-slate-800 dark:text-slate-100">
                  จัดทำใบจ่ายเงิน (Payment Voucher Entry)
                </DialogTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  ขั้นตอนที่ {currentStep} จาก 4:{" "}
                  {currentStep === 1 && "หัวเอกสารและข้อมูลการจ่ายเงิน (SCRN01)"}
                  {currentStep === 2 && "รายการใบแจ้งหนี้ / ใบกำกับภาษี (SCRN02 / SFL)"}
                  {currentStep === 3 && "การลงบัญชีแยกประเภท GL (SCRN03)"}
                  {currentStep === 4 && "สรุปยอดและยืนยันการจ่ายเงิน (SCRN04)"}
                </p>
              </div>
              {/* Step indicator badges */}
              <div className="flex items-center gap-1.5">
                {[
                  { step: 1, title: "ขั้นตอนที่ 1: หัวเอกสารและข้อมูลการจ่ายเงิน (SCRN01)" },
                  { step: 2, title: "ขั้นตอนที่ 2: รายการใบแจ้งหนี้ / ใบกำกับภาษี (SCRN02)" },
                  { step: 3, title: "ขั้นตอนที่ 3: การลงบัญชีแยกประเภท GL (SCRN03)" },
                  { step: 4, title: "ขั้นตอนที่ 4: สรุปยอดและยืนยันการจ่ายเงิน (SCRN04)" },
                ].map(({ step, title }) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setCurrentStep(step)}
                    title={title}
                    className={cn(
                      "w-7 h-7 rounded-full text-xs font-bold transition-all flex items-center justify-center cursor-pointer hover:scale-105",
                      currentStep === step
                        ? "bg-indigo-600 text-white shadow-md ring-2 ring-indigo-300 dark:ring-indigo-700"
                        : currentStep > step
                        ? "bg-emerald-100 text-emerald-800 border border-emerald-300 hover:bg-emerald-200"
                        : "bg-slate-200 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300"
                    )}
                  >
                    {step}
                  </button>
                ))}
              </div>
            </div>
          </DialogHeader>

          {/* Modal Body / Steps */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {/* ── STEP 1: SCRN01 Header ── */}
            {currentStep === 1 && (
              <div className="space-y-4">
                {/* Quick Pull from Approved Voucher */}
                <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/30 rounded-lg border border-indigo-200 dark:border-indigo-800">
                  <label className="block text-xs font-bold text-indigo-900 dark:text-indigo-300 mb-1.5">
                    เลือกใบขออนุมัติการจ่ายเงินที่พร้อมจ่าย (Auto-fill from APM260):
                  </label>
                  <select
                    value={formData.voucher_no}
                    onChange={(e) => handleSelectApprovedVoucher(e.target.value)}
                    className="w-full h-8 text-xs bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded px-2 text-slate-800 dark:text-slate-200"
                  >
                    <option value="">-- ไม่ระบุ (สร้างใบจ่ายเงินโดยตรง) --</option>
                    {approvedVouchers.map((v) => (
                      <option key={v.voucher_no} value={v.voucher_no}>
                        ใบอนุมัติ #{v.voucher_no} • {v.payee_name} • ยอด {formatCurrency(v.net_amount)} บาท • {v.voucher_date}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      เลขที่ใบจ่ายเงิน
                    </label>
                    <Input
                      disabled
                      value={formData.payment_no ? formData.payment_no : "สร้างอัตโนมัติ (Auto)"}
                      className="h-8 text-xs bg-slate-100 dark:bg-slate-800 font-mono text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      วันที่จ่ายเงิน (DD/MM/YY)
                    </label>
                    <AS400DatePicker
                      value={formData.payment_date}
                      onChange={(val) => setFormData((prev) => ({ ...prev, payment_date: val }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ประเภทการจ่าย (Payment Type)
                    </label>
                    <select
                      value={formData.payment_type}
                      onChange={(e) => setFormData((prev) => ({ ...prev, payment_type: e.target.value }))}
                      className="w-full h-8 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded px-2"
                    >
                      <option value="1">1 — เงินสด (Cash)</option>
                      <option value="2">2 — ดราฟต์ (Draft)</option>
                      <option value="3">3 — เช็คธนาคาร (Cheque)</option>
                      <option value="4">4 — อื่นๆ / โอนเงิน (Other)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      รหัสเจ้าหนี้ / ผู้รับเงิน
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={formData.vendor_code}
                        onChange={(e) => setFormData((prev) => ({ ...prev, vendor_code: e.target.value }))}
                        maxLength={10}
                        className="h-8 text-xs font-mono uppercase"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => openLookup("vendor")}
                        className="h-8 px-2 text-xs"
                        title="ค้นหาเจ้าหนี้ (F4)"
                      >
                        F4
                      </Button>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ชื่อผู้รับเงิน / บริษัท
                    </label>
                    <Input
                      value={formData.payee_name}
                      onChange={(e) => setFormData((prev) => ({ ...prev, payee_name: e.target.value }))}
                      className="h-8 text-xs font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      รหัสธนาคาร
                    </label>
                    <div className="flex gap-1.5">
                      <Input
                        value={formData.bank_code}
                        onChange={(e) => setFormData((prev) => ({ ...prev, bank_code: e.target.value }))}
                        maxLength={5}
                        className="h-8 text-xs font-mono uppercase"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        type="button"
                        onClick={() => openLookup("bank")}
                        className="h-8 px-2 text-xs"
                        title="ค้นหาธนาคาร (F4)"
                      >
                        F4
                      </Button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      เลขที่เช็ค (Cheque No)
                    </label>
                    <Input
                      value={formData.cheque_no}
                      onChange={(e) => setFormData((prev) => ({ ...prev, cheque_no: e.target.value }))}
                      maxLength={15}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      วันที่ในเช็ค (DD/MM/YY)
                    </label>
                    <AS400DatePicker
                      value={formData.cheque_date}
                      onChange={(val) => setFormData((prev) => ({ ...prev, cheque_date: val }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ยอดเงินก่อนหักภาษี
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.amount}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const amt = parseFloat(e.target.value) || 0
                        setFormData((prev) => ({
                          ...prev,
                          amount: amt,
                          net_amount: amt - prev.wht_amount,
                        }))
                      }}
                      className="h-8 text-xs text-right font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ภาษีหัก ณ ที่จ่าย
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.wht_amount}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const wht = parseFloat(e.target.value) || 0
                        setFormData((prev) => ({
                          ...prev,
                          wht_amount: wht,
                          net_amount: prev.amount - wht,
                        }))
                      }}
                      className="h-8 text-xs text-right font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                      ยอดเงินจ่ายสุทธิ
                    </label>
                    <Input
                      disabled
                      value={formatCurrency(formData.net_amount || (formData.amount - formData.wht_amount))}
                      className="h-8 text-xs text-right font-mono font-bold text-indigo-700 bg-indigo-50 dark:bg-indigo-950 dark:text-indigo-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    คำอธิบายรายการ (Narrative / GL Description)
                  </label>
                  <Input
                    value={formData.narrative}
                    onChange={(e) => setFormData((prev) => ({ ...prev, narrative: e.target.value }))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            {/* ── STEP 2: SCRN02 Subfile Invoices ── */}
            {currentStep === 2 && (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    รายการใบแจ้งหนี้ / ใบกำกับภาษีที่จ่ายชำระ ({formInvoices.length} รายการ)
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setFormInvoices((prev) => [
                        ...prev,
                        {
                          seq_no: prev.length + 1,
                          invoice_no: `INV-${prev.length + 1}`,
                          invoice_date: formData.payment_date,
                          department: "00",
                          invoice_amount: 0,
                          wht_amount: 0,
                          net_amount: 0,
                          narrative: "",
                        },
                      ])
                    }
                    className="h-7 text-xs"
                  >
                    <Plus className="h-3 w-3 mr-1" /> เพิ่มรายการ
                  </Button>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
                      <TableRow>
                        <TableHead className="w-12 text-center">ลำดับ</TableHead>
                        <TableHead className="w-36">เลขที่ใบแจ้งหนี้</TableHead>
                        <TableHead className="w-28 text-center">วันที่</TableHead>
                        <TableHead className="w-20 text-center">แผนก</TableHead>
                        <TableHead className="w-32 text-right">จำนวนเงิน</TableHead>
                        <TableHead className="w-24 text-right">หักภาษี</TableHead>
                        <TableHead className="w-12 text-center">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formInvoices.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-8 text-slate-400">
                            ไม่มีรายการใบแจ้งหนี้ (ชำระตามยอดรวมหัวเอกสาร)
                          </TableCell>
                        </TableRow>
                      ) : (
                        formInvoices.map((inv, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                            <TableCell>
                              <Input
                                value={inv.invoice_no}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormInvoices((prev) => {
                                    const next = [...prev]
                                    next[idx].invoice_no = val
                                    return next
                                  })
                                }}
                                className="h-7 text-xs font-mono"
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <Input
                                value={inv.invoice_date}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormInvoices((prev) => {
                                    const next = [...prev]
                                    next[idx].invoice_date = val
                                    return next
                                  })
                                }}
                                className="h-7 text-xs text-center font-mono"
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <Input
                                value={inv.department}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormInvoices((prev) => {
                                    const next = [...prev]
                                    next[idx].department = val
                                    return next
                                  })
                                }}
                                className="h-7 text-xs text-center font-mono"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                step="0.01"
                                value={inv.invoice_amount}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0
                                  setFormInvoices((prev) => {
                                    const next = [...prev]
                                    next[idx].invoice_amount = val
                                    next[idx].net_amount = val - next[idx].wht_amount
                                    return next
                                  })
                                }}
                                className="h-7 text-xs text-right font-mono"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                step="0.01"
                                value={inv.wht_amount}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0
                                  setFormInvoices((prev) => {
                                    const next = [...prev]
                                    next[idx].wht_amount = val
                                    next[idx].net_amount = next[idx].invoice_amount - val
                                    return next
                                  })
                                }}
                                className="h-7 text-xs text-right font-mono"
                              />
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  setFormInvoices((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            {/* ── STEP 3: SCRN03 GL Accounting Distribution ── */}
            {currentStep === 3 && (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      การบันทึกบัญชีแยกประเภท GL (General Ledger Distribution)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      ต้องมียอดรวมเดบิตเท่ากับยอดรวมเครดิต (Debit = Credit)
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() =>
                      setFormGLEntries((prev) => [
                        ...prev,
                        {
                          seq_no: prev.length + 1,
                          prefix_code: "0000",
                          account_code: "5-3-01-00",
                          account_name: "ค่าใช้จ่าย",
                          debit_credit: "D",
                          amount: 0,
                          narrative: formData.narrative,
                        },
                      ])
                    }
                    className="h-7 text-xs"
                  >
                    <Plus className="h-3 w-3 mr-1" /> เพิ่มแถว GL
                  </Button>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 dark:bg-slate-800 text-xs">
                      <TableRow>
                        <TableHead className="w-10 text-center">#</TableHead>
                        <TableHead className="w-16">Prefix</TableHead>
                        <TableHead className="w-32">รหัสบัญชี</TableHead>
                        <TableHead>ชื่อบัญชี</TableHead>
                        <TableHead className="w-16 text-center">Dr/Cr</TableHead>
                        <TableHead className="w-32 text-right">จำนวนเงิน</TableHead>
                        <TableHead className="w-10 text-center">ลบ</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {formGLEntries.map((gl, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="text-center font-mono text-slate-400">{idx + 1}</TableCell>
                          <TableCell>
                            <Input
                              value={gl.prefix_code}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].prefix_code = val
                                  return next
                                })
                              }}
                              maxLength={4}
                              className="h-7 text-xs font-mono"
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Input
                                value={gl.account_code}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormGLEntries((prev) => {
                                    const next = [...prev]
                                    next[idx].account_code = val
                                    return next
                                  })
                                }}
                                className="h-7 text-xs font-mono font-bold"
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                type="button"
                                onClick={() => openLookup("account", idx)}
                                className="h-7 px-1 text-[10px]"
                                title="ค้นหาผังบัญชี (F4)"
                              >
                                F4
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Input
                              value={gl.account_name}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].account_name = val
                                  return next
                                })
                              }}
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <select
                              value={gl.debit_credit}
                              onChange={(e) => {
                                const val = e.target.value
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].debit_credit = val
                                  return next
                                })
                              }}
                              className={cn(
                                "h-7 text-xs font-bold rounded px-1 border",
                                gl.debit_credit === "D"
                                  ? "bg-blue-50 text-blue-700 border-blue-300"
                                  : "bg-amber-50 text-amber-700 border-amber-300"
                              )}
                            >
                              <option value="D">Dr</option>
                              <option value="C">Cr</option>
                            </select>
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              step="0.01"
                              value={gl.amount}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0
                                setFormGLEntries((prev) => {
                                  const next = [...prev]
                                  next[idx].amount = val
                                  return next
                                })
                              }}
                              className="h-7 text-xs text-right font-mono font-bold"
                            />
                          </TableCell>
                          <TableCell className="text-center">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                setFormGLEntries((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Dr / Cr Balance Card */}
                <div
                  className={cn(
                    "p-3 rounded-lg border flex items-center justify-between text-xs",
                    isGLBalanced
                      ? "bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200"
                      : "bg-red-50 text-red-900 border-red-300 dark:bg-red-950/40 dark:text-red-200"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {isGLBalanced ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-red-600" />
                    )}
                    <span className="font-bold">
                      {isGLBalanced
                        ? "ผลรวมเดบิตและเครดิตสมดุลเรียบร้อย (Dr = Cr)"
                        : `เดบิตและเครดิตไม่สมดุล! (ต่างกัน ${formatCurrency(Math.abs(totalDr - totalCr))} บาท)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-6 font-mono text-xs">
                    <div>
                      <span>รวมเดบิต (Dr): </span>
                      <strong className="text-sm">{formatCurrency(totalDr)}</strong>
                    </div>
                    <div>
                      <span>รวมเครดิต (Cr): </span>
                      <strong className="text-sm">{formatCurrency(totalCr)}</strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 4: SCRN04 Summary & Confirmation ── */}
            {currentStep === 4 && (
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
                  <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 border-b pb-2">
                    สรุปการจัดทำใบสำคัญจ่ายเงิน (Payment Summary)
                  </h3>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">ผู้รับเงิน / เจ้าหนี้: </span>
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formData.payee_name} ({formData.vendor_code})
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่จ่ายเงิน: </span>
                      <strong>{formData.payment_date}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">อ้างอิงใบขออนุมัติ: </span>
                      <strong className="font-mono">{formData.voucher_no || "ไม่ระบุ"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">วิธีการชำระ: </span>
                      <strong>
                        {formData.payment_type === "1"
                          ? "เงินสด"
                          : formData.payment_type === "2"
                          ? "ดราฟต์"
                          : `เช็คธนาคาร (${formData.bank_code} • เลขที่ ${formData.cheque_no || "-"})`}
                      </strong>
                    </div>
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                    <div>
                      <span className="text-xs text-slate-500">จำนวนเงินตัวอักษร:</span>
                      <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                        ( {thaiBahtText(formData.net_amount || (formData.amount - formData.wht_amount))} )
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-500">ยอดเงินสุทธิ:</span>
                      <div className="font-mono font-bold text-lg text-indigo-600 dark:text-indigo-400">
                        {formatCurrency(formData.net_amount || (formData.amount - formData.wht_amount))} บาท
                      </div>
                    </div>
                  </div>
                </div>

                {!isGLBalanced && (
                  <div className="p-3 bg-red-100 text-red-800 rounded border border-red-300 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="h-4 w-4" />
                    <span>คำเตือน: ยอดเดบิตและเครดิตยังไม่สมดุล กรุณากลับไปแก้ไขในขั้นตอนที่ 3 ก่อนกดยืนยัน</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modal Footer Bar */}
          <DialogFooter className="px-6 py-3 bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center sm:justify-between">
            <div>
              {currentStep > 1 && (
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={() => setCurrentStep((s) => s - 1)}
                  className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-300"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ย้อนกลับ
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-300"
              >
                ยกเลิก (Esc)
              </Button>

              {currentStep < 4 ? (
                <Button
                  size="sm"
                  type="button"
                  onClick={() => setCurrentStep((s) => s + 1)}
                  className="h-8 text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-medium"
                >
                  ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  type="button"
                  disabled={saving || !isGLBalanced}
                  onClick={handleSavePayment}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow"
                >
                  {saving ? "กำลังบันทึก..." : "ยืนยันและบันทึกใบจ่ายเงิน (F9)"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DETAIL MODAL (VIEW & PRINT EXISTING PAYMENT) ── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent showClose={false} className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <span>รายละเอียดใบสำคัญจ่ายเงินเลขที่</span>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {paymentDetail?.header?.payment_no}
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-xs px-2 py-0.5 font-normal ml-2",
                    paymentDetail?.header?.status === "I"
                      ? "bg-red-50 text-red-600 border-red-200"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200"
                  )}
                >
                  {paymentDetail?.header?.status === "I" ? "ยกเลิกแล้ว" : "ปกติ"}
                </Badge>
              </DialogTitle>
              <Button
                size="sm"
                onClick={() => {
                  if (paymentDetail) {
                    handleOpenPrint(
                      paymentDetail.header,
                      paymentDetail.invoices || [],
                      paymentDetail.gl_entries || []
                    )
                  }
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs h-7 px-3 flex items-center gap-1.5 shadow"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>พิมพ์เอกสารใบสำคัญ (F8)</span>
              </Button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
            {paymentDetail && (
              <>
                <div className="grid grid-cols-2 gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded border border-slate-200 dark:border-slate-700">
                  <div>
                    <span className="text-slate-500">ผู้รับเงิน / เจ้าหนี้: </span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {paymentDetail.header.payee_name} ({paymentDetail.header.vendor_code})
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่จ่ายเงิน: </span>
                    <strong className="font-mono">{paymentDetail.header.payment_date}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">อ้างอิงใบขออนุมัติ: </span>
                    <strong className="font-mono text-indigo-700 dark:text-indigo-400">
                      {paymentDetail.header.ref_approval_no
                        ? `#${paymentDetail.header.ref_approval_no}`
                        : (paymentDetail.header.ref_voucher_no || "-")}
                    </strong>
                    {paymentDetail.header.ref_invoice_no && paymentDetail.header.ref_invoice_no !== String(paymentDetail.header.ref_approval_no) && (
                      <span className="text-[11px] text-slate-500 ml-1.5 font-normal">
                        ({paymentDetail.header.ref_invoice_no})
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-500">ธนาคาร / เช็ค: </span>
                    <strong>
                      {paymentDetail.header.bank_name || paymentDetail.header.bank_code}
                      {paymentDetail.header.cheque_no ? ` • เช็คเลขที่ ${paymentDetail.header.cheque_no}` : ""}
                    </strong>
                  </div>
                  {paymentDetail.header.narrative && (
                    <div className="col-span-2">
                      <span className="text-slate-500">หมายเหตุ: </span>
                      <strong className="text-slate-800 dark:text-slate-200">{paymentDetail.header.narrative}</strong>
                    </div>
                  )}
                  <div className="col-span-2 pt-2 border-t flex flex-wrap justify-between items-center text-xs gap-2">
                    <div className="flex items-center gap-4 text-slate-600 dark:text-slate-300">
                      <span>ยอดก่อนภาษี: <strong className="font-mono font-bold text-slate-800 dark:text-slate-100">{formatCurrency(paymentDetail.header.gross_amount || paymentDetail.header.total_amount || paymentDetail.header.amount)}</strong> บาท</span>
                      {paymentDetail.header.wht_amount && paymentDetail.header.wht_amount > 0 ? (
                        <span>หัก ณ ที่จ่าย: <strong className="font-mono font-bold text-amber-600 dark:text-amber-400">{formatCurrency(paymentDetail.header.wht_amount)}</strong> บาท</span>
                      ) : null}
                    </div>
                    <div>
                      <span className="text-slate-500 mr-1.5">ยอดเงินสุทธิ: </span>
                      <strong className="font-mono font-bold text-indigo-600 dark:text-indigo-400 text-base">
                        {formatCurrency(paymentDetail.header.net_amount || paymentDetail.header.amount)} บาท
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Invoices Table if present */}
                {paymentDetail.invoices && paymentDetail.invoices.length > 0 && (
                  <div>
                    <h4 className="font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-indigo-500" />
                      <span>รายการใบแจ้งหนี้ / ใบกำกับภาษี (Invoices):</span>
                    </h4>
                    <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-100 dark:bg-slate-800 font-bold">
                          <tr>
                            <th className="p-1.5 text-center w-10">ลำดับ</th>
                            <th className="p-1.5 text-left">เลขที่ใบแจ้งหนี้</th>
                            <th className="p-1.5 text-center w-24">วันที่</th>
                            <th className="p-1.5 text-center w-16">แผนก</th>
                            <th className="p-1.5 text-right w-24">ยอดเงิน</th>
                            <th className="p-1.5 text-right w-20">หัก ณ ที่จ่าย</th>
                            <th className="p-1.5 text-right w-24">ยอดสุทธิ</th>
                            <th className="p-1.5 text-left">คำอธิบาย</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paymentDetail.invoices.map((inv, idx) => (
                            <tr key={idx} className="border-b border-slate-100 dark:border-slate-800">
                              <td className="p-1.5 text-center font-mono text-slate-500">{inv.seq_no || idx + 1}</td>
                              <td className="p-1.5 font-mono font-medium text-slate-800 dark:text-slate-200">{inv.invoice_no}</td>
                              <td className="p-1.5 text-center font-mono text-slate-600">{inv.invoice_date}</td>
                              <td className="p-1.5 text-center font-mono">{inv.department}</td>
                              <td className="p-1.5 text-right font-mono">{formatCurrency(inv.invoice_amount)}</td>
                              <td className="p-1.5 text-right font-mono text-amber-600">{formatCurrency(inv.wht_amount)}</td>
                              <td className="p-1.5 text-right font-mono font-bold text-indigo-600">{formatCurrency(inv.net_amount)}</td>
                              <td className="p-1.5 text-slate-500 truncate max-w-[150px]">{inv.narrative || "-"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* GL Entries */}
                <div>
                  <h4 className="font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-indigo-500" />
                    <span>การบันทึกบัญชี GL:</span>
                  </h4>
                  <div className="border border-slate-200 dark:border-slate-800 rounded overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-800 font-bold">
                        <tr>
                          <th className="p-1.5 text-left">รหัสบัญชี</th>
                          <th className="p-1.5 text-left">ชื่อบัญชี</th>
                          <th className="p-1.5 text-right w-28">เดบิต (Dr)</th>
                          <th className="p-1.5 text-right w-28">เครดิต (Cr)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentDetail.gl_entries.map((gl, i) => (
                          <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="p-1.5 font-mono font-bold text-slate-800 dark:text-slate-200">{gl.account_code}</td>
                            <td className="p-1.5">{gl.account_name}</td>
                            <td className="p-1.5 text-right font-mono font-medium">
                              {gl.debit_credit === "D" ? formatCurrency(gl.amount) : ""}
                            </td>
                            <td className="p-1.5 text-right font-mono font-medium">
                              {gl.debit_credit === "C" ? formatCurrency(gl.amount) : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 dark:bg-slate-800 font-mono font-bold border-t">
                        <tr>
                          <td colSpan={2} className="p-1.5 text-right">รวมยอดทั้งสิ้น:</td>
                          <td className="p-1.5 text-right text-indigo-600">
                            {formatCurrency(paymentDetail.gl_entries.filter(g => g.debit_credit === "D").reduce((s, g) => s + Number(g.amount || 0), 0))}
                          </td>
                          <td className="p-1.5 text-right text-indigo-600">
                            {formatCurrency(paymentDetail.gl_entries.filter(g => g.debit_credit === "C").reduce((s, g) => s + Number(g.amount || 0), 0))}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="px-6 py-2.5 bg-slate-100 dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between sm:justify-between">
            <div>
              {paymentDetail?.header?.status !== "I" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleCancelPayment(paymentDetail?.header)}
                  className="h-8 text-xs text-red-600 border-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 gap-1.5"
                >
                  <Ban className="h-3.5 w-3.5" />
                  <span>ยกเลิกใบจ่ายเงินนี้</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDetailModalOpen(false)}
                className="h-8 text-xs bg-white dark:bg-slate-900 border-slate-300"
              >
                ปิด (Esc)
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── F4 LOOKUP DIALOG ── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        onSelect={handleSelectLookup}
      />

      {/* ── VOUCHER PRINT DIALOG ── */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
