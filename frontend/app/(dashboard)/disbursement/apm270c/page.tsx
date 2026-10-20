"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search,
  RefreshCw,
  Plus,
  FileText,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Printer,
  AlertCircle,
  Trash2,
  Building2,
  RotateCcw,
  Ban,
  X,
  ArrowLeft,
  Check,
  CreditCard,
  Building,
  HelpCircle,
  ExternalLink,
  DollarSign,
  Layers,
  ShoppingCart
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

// ── Types ─────────────────────────────────────────────────────────────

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
  vendor_name: string
  payee_name: string
  tax_id?: string
  address1?: string
  address2?: string
  cash_receipt_no?: string
  payin_type?: string
  bank_code: string
  bank_name: string
  cheque_no?: string
  cheque_date?: string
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
  dept_code: string
  fiscal_year: number
  reserved_no: number
  reserved_date: string
  invoice_no: string
  invoice_date: string
  invoice_amount: number
  balance_amount: number
  wht_amount: number
}

interface GLEntry {
  seq_no: number
  prefix_code: string
  account_code: string
  account_name: string
  cheque_no?: string
  debit_credit: string // "D" or "C"
  amount: number
  narrative: string
}

interface ApprovedVoucherOption {
  voucher_no: number
  voucher_date: string
  due_date?: string
  vendor_code: string
  payee_name: string
  tax_id?: string
  address1?: string
  address2?: string
  bank_code: string
  bank_name: string
  payin_type?: string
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

  // ── Mode: "list" (ภาพที่ 1) vs "form" (ภาพที่ 2-5 แบบ APM136 / APM260) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formTab, setFormTab] = useState<"invoices" | "gl">("invoices")
  const [isEditMode, setIsEditMode] = useState<boolean>(false)

  // ── List View States ──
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
  const [banks, setBanks] = useState<LookupItem[]>([
    { code: "SCB", name: "CU-ไทยพาณิชย์ 523-3-03824-6" },
    { code: "CSR", name: "CU-ไทยพาณิชย์ 523-3-03824-6" },
    { code: "CBR", name: "CU-กรุงเทพ 227-3-05411-5" },
    { code: "CBL", name: "CU-กรุงเทพ 129-3-15406-6" },
    { code: "CNR", name: "CU-ธนชาติ 631-300-0795" },
    { code: "CRD", name: "CU-ยูโอบี ป้ายแดง 01156-9" },
    { code: "CAR", name: "CU-ธกส. 013-5-00238-6" }
  ])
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

  // Print Dialog
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // ── Form State (APM270 SCRN01, SCRN03, SCRN05) ──
  const [formCompany, setFormCompany] = useState<string>("99")
  const [formBranch, setFormBranch] = useState<string>("00")
  const [formPaymentNo, setFormPaymentNo] = useState<number>(0)
  const [formPaymentDate, setFormPaymentDate] = useState<string>(getTodayAS400Date())
  const [formCashReceiptNo, setFormCashReceiptNo] = useState<string>("")
  const [formRefApprovalNo, setFormRefApprovalNo] = useState<string>("")
  const [formVendorCode, setFormVendorCode] = useState<string>("")
  const [formVendorName, setFormVendorName] = useState<string>("")
  const [formTaxId, setFormTaxId] = useState<string>("")
  const [formAddress1, setFormAddress1] = useState<string>("")
  const [formAddress2, setFormAddress2] = useState<string>("")
  const [formPaymentType, setFormPaymentType] = useState<string>("3") // 1-Cash, 2-Draft, 3-Cheque, 4-Other
  const [formPayinType, setFormPayinType] = useState<string>("L") // L-Local, U-Upcountry
  const [formBankCode, setFormBankCode] = useState<string>("SCB")
  const [formBankName, setFormBankName] = useState<string>("CU-ไทยพาณิชย์ 523-3-03824-6")
  const [formChequeNo, setFormChequeNo] = useState<string>("")
  const [formChequeDate, setFormChequeDate] = useState<string>(getTodayAS400Date())
  const [formPaymentAmount, setFormPaymentAmount] = useState<number>(0)
  const [formNarrative, setFormNarrative] = useState<string>("")
  const [formStatus, setFormStatus] = useState<string>("A")

  // Subfile lines (Card 2 / SCRN03)
  const [subfileInvoices, setSubfileInvoices] = useState<InvoiceLine[]>([])

  // GL distribution lines (Card 3 / SCRN05)
  const [glLines, setGlLines] = useState<GLEntry[]>([])

  const [submitting, setSubmitting] = useState<boolean>(false)

  // ── Fetch Payments List ──
  const fetchPayments = useCallback(async () => {
    setLoading(true)
    try {
      const qParams = new URLSearchParams()
      qParams.append("page", "1")
      qParams.append("page_size", "200")
      if (bankFilter !== "ALL") qParams.append("bank", bankFilter)
      if (statusFilter !== "all") qParams.append("status", statusFilter)
      if (dateFrom) qParams.append("date_from", dateFrom)
      if (dateTo) qParams.append("date_to", dateTo)
      if (searchQuery.trim()) qParams.append("search", searchQuery.trim())

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments?${qParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const items = json.items || []
        setPayments(items)
      } else {
        console.error("Failed to fetch payments:", res.statusText)
      }
    } catch (err) {
      console.error("Error fetching payments:", err)
    } finally {
      setLoading(false)
    }
  }, [bankFilter, statusFilter, dateFrom, dateTo, searchQuery])

  // ── Fetch Next Voucher No ──
  const fetchNextVoucherNo = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/next-voucher-no?company=${formCompany}&branch=${formBranch}`)
      if (res.ok) {
        const json = await res.json()
        if (json.success && json.next_voucher_no) {
          setFormPaymentNo(json.next_voucher_no)
        }
      }
    } catch (err) {
      console.error("Error fetching next voucher no:", err)
    }
  }, [formCompany, formBranch])

  // ── Fetch Lookups (Banks, Accounts, Approved Vouchers) ──
  const fetchLookups = useCallback(async () => {
    try {
      // Approved vouchers list for lookup
      const resAppr = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/approved-vouchers?page_size=100`)
      if (resAppr.ok) {
        const jsonAppr = await resAppr.json()
        setApprovedVouchers(jsonAppr.items || [])
      }

      // Banks from BIKCDE
      const resBanks = await fetch(`${API_BASE}/api/v1/disbursement/lookups/banks`)
      if (resBanks.ok) {
        const json = await resBanks.json()
        if (Array.isArray(json) && json.length > 0) {
          setBanks(json.map((b: any) => ({ code: b.code, name: b.name || b.code })))
        }
      }

      // Accounts
      const resAcc = await fetch(`${API_BASE}/api/v1/disbursement/lookups/accounts`)
      if (resAcc.ok) {
        const json = await resAcc.json()
        if (Array.isArray(json) && json.length > 0) {
          setAccounts(json.map((a: any) => ({ code: a.code, name: a.name || a.code })))
        }
      }
    } catch (err) {
      console.error("Error fetching lookups:", err)
    }
  }, [])

  useEffect(() => {
    fetchPayments()
    fetchLookups()
  }, [fetchPayments, fetchLookups])

  // ── Auto-regenerate GL distribution when Bank, Payment Amount, or Cheque No changes ──
  const updateAutoGL = useCallback((amount: number, bank: string, cheque: string, payee: string) => {
    const bankItem = banks.find(b => b.code === bank)
    const bankDesc = bankItem ? bankItem.name : "C/A-ไทยพาณิชย์"
    const creditAcc = bank === "CBR" || bank === "CBL" ? "0-2-11-10" : "0-2-13-10"

    setGlLines([
      {
        seq_no: 1,
        prefix_code: "00-01",
        account_code: "5-3-01-00",
        account_name: "เจ้าหนี้การค้า",
        cheque_no: cheque || "",
        debit_credit: "D",
        amount: amount,
        narrative: `จ่ายชำระ ${payee || "เจ้าหนี้"}`
      },
      {
        seq_no: 2,
        prefix_code: "00-00",
        account_code: creditAcc,
        account_name: bankDesc,
        cheque_no: cheque || "",
        debit_credit: "C",
        amount: amount,
        narrative: `จ่ายชำระ ${payee || "เจ้าหนี้"}`
      }
    ])
  }, [banks])

  // ── Load Approved Voucher Detail and Auto-fill ──
  const handleSelectApprovedVoucher = useCallback(async (vNo: number | string) => {
    if (!vNo) return
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/approved-vouchers/${vNo}/detail`)
      if (res.ok) {
        const data = await res.json()
        setFormRefApprovalNo(String(data.voucher_no))
        setFormVendorCode(data.vendor_code || "")
        setFormVendorName(data.payee_name || "")
        setFormTaxId(data.tax_id || "")
        setFormAddress1(data.address1 || "")
        setFormAddress2(data.address2 || "")
        if (data.bank_code) setFormBankCode(data.bank_code)
        if (data.bank_name) setFormBankName(data.bank_name)
        if (data.payin_type) setFormPayinType(data.payin_type)
        const amt = data.approved_amount || 0
        setFormPaymentAmount(amt)
        if (data.narrative) setFormNarrative(data.narrative)

        if (Array.isArray(data.invoices) && data.invoices.length > 0) {
          setSubfileInvoices(data.invoices)
        } else {
          setSubfileInvoices([
            {
              seq_no: 1,
              dept_code: "01",
              fiscal_year: 26,
              reserved_no: Number(vNo),
              reserved_date: data.voucher_date || getTodayAS400Date(),
              invoice_no: `INV-${vNo}`,
              invoice_date: data.voucher_date || getTodayAS400Date(),
              invoice_amount: amt,
              balance_amount: amt,
              wht_amount: 0.0
            }
          ])
        }

        // Auto GL
        updateAutoGL(amt, data.bank_code || formBankCode, formChequeNo, data.payee_name)
      } else {
        alert(`ไม่พบข้อมูลใบอนุมัติการจ่ายเงินเลขที่ ${vNo}`)
      }
    } catch (err) {
      console.error("Error loading approved voucher:", err)
      alert("เกิดข้อผิดพลาดในการดึงข้อมูลใบอนุมัติการจ่ายเงิน")
    }
  }, [formBankCode, formChequeNo, updateAutoGL])

  // ── Open Create Mode ──
  const handleOpenCreate = () => {
    setIsEditMode(false)
    fetchNextVoucherNo()
    setFormPaymentDate(getTodayAS400Date())
    setFormCashReceiptNo("")
    setFormRefApprovalNo("")
    setFormVendorCode("")
    setFormVendorName("")
    setFormTaxId("")
    setFormAddress1("")
    setFormAddress2("")
    setFormPaymentType("3")
    setFormPayinType("L")
    setFormBankCode(banks.length > 0 ? banks[0].code : "SCB")
    setFormBankName(banks.length > 0 ? banks[0].name : "")
    setFormChequeNo("")
    setFormChequeDate(getTodayAS400Date())
    setFormPaymentAmount(0)
    setFormNarrative("")
    setFormStatus("A")
    setSubfileInvoices([])
    setGlLines([])
    setFormTab("invoices")
    setViewMode("form")
  }

  // ── Open Detail / View Mode ──
  const handleOpenDetail = async (p: PaymentItem) => {
    setIsEditMode(true)
    setFocusedKey(getPaymentRowKey(p))
    setFormCompany(p.company_code || "99")
    setFormBranch(p.branch_code || "00")
    setFormPaymentNo(p.payment_no)
    setFormPaymentDate(p.payment_date_formatted || p.payment_date || getTodayAS400Date())
    setFormCashReceiptNo(p.cash_receipt_no || "")
    setFormRefApprovalNo(p.ref_approval_no ? String(p.ref_approval_no) : "")
    setFormVendorCode(p.vendor_code || "")
    setFormVendorName(p.vendor_name || p.payee_name || "")
    setFormTaxId(p.tax_id || "")
    setFormAddress1(p.address1 || "")
    setFormAddress2(p.address2 || "")
    setFormPaymentType(p.payment_type || "3")
    setFormPayinType(p.payin_type || "L")
    setFormBankCode(p.bank_code || "SCB")
    setFormBankName(p.bank_name || "CU-ไทยพาณิชย์ 523-3-03824-6")
    setFormChequeNo(p.cheque_no || "")
    setFormChequeDate(p.payment_date_formatted || getTodayAS400Date())
    setFormPaymentAmount(p.net_amount || p.amount || 0)
    setFormNarrative(p.narrative || "")
    setFormStatus(p.status || "A")

    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments/${p.payment_no}?branch_code=${p.branch_code}&company_code=${p.company_code}`)
      if (res.ok) {
        const json = await res.json()
        if (json.invoices && json.invoices.length > 0) {
          setSubfileInvoices(json.invoices.map((inv: any, idx: number) => ({
            seq_no: inv.seq_no || idx + 1,
            dept_code: inv.department || inv.dept_code || "01",
            fiscal_year: 26,
            reserved_no: inv.reserved_no || p.ref_approval_no || p.payment_no,
            reserved_date: inv.invoice_date || p.payment_date,
            invoice_no: inv.invoice_no || `INV-${p.payment_no}`,
            invoice_date: inv.invoice_date || p.payment_date,
            invoice_amount: inv.invoice_amount || inv.amount || p.net_amount,
            balance_amount: inv.balance_amount || inv.amount || p.net_amount,
            wht_amount: inv.wht_amount || 0
          })))
        } else {
          setSubfileInvoices([
            {
              seq_no: 1,
              dept_code: "01",
              fiscal_year: 26,
              reserved_no: Number(p.ref_approval_no) || p.payment_no,
              reserved_date: p.payment_date,
              invoice_no: p.ref_invoice_no || `INV-${p.payment_no}`,
              invoice_date: p.payment_date,
              invoice_amount: p.net_amount || p.amount || 0,
              balance_amount: p.net_amount || p.amount || 0,
              wht_amount: p.wht_amount || 0
            }
          ])
        }

        if (json.gl_entries && json.gl_entries.length > 0) {
          setGlLines(json.gl_entries)
        } else {
          updateAutoGL(p.net_amount || p.amount || 0, p.bank_code, p.cheque_no || "", p.payee_name)
        }
      }
    } catch (err) {
      console.error("Error fetching payment detail:", err)
      updateAutoGL(p.net_amount || p.amount || 0, p.bank_code, p.cheque_no || "", p.payee_name)
    }

    setFormTab("invoices")
    setViewMode("form")
  }

  // ── Return to List Mode ──
  const handleReturnToList = () => {
    setViewMode("list")
    fetchPayments()
  }

  // ── F5 Restore / Reset Form Action (Rule 4 user instruction) ──
  const handleF5Reset = () => {
    if (confirm("ต้องการคืนค่าเริ่มต้นของแบบฟอร์มใบจ่ายเงินใช่หรือไม่? (F5 คืนค่า)")) {
      handleOpenCreate()
    }
  }

  // ── F1 Write ลงบัญชี / Save Payment (Enter) ──
  const handleSavePayment = async () => {
    if (!formPaymentNo) {
      alert("กรุณาระบุเลขที่ใบสำคัญจ่าย")
      return
    }
    if (!formVendorCode.trim()) {
      alert("กรุณาระบุรหัสเจ้าหนี้ / ผู้รับเงิน")
      return
    }
    if (formPaymentAmount <= 0) {
      alert("ยอดเงินจ่ายต้องมากกว่า 0.00 บาท")
      return
    }

    // Check GL balance
    const totalDebit = glLines.filter(g => g.debit_credit === "D").reduce((s, g) => s + g.amount, 0)
    const totalCredit = glLines.filter(g => g.debit_credit === "C").reduce((s, g) => s + g.amount, 0)
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      alert(`การลงบัญชี GL ไม่สมดุล!\nเดบิต: ${formatCurrency(totalDebit)}\nเครดิต: ${formatCurrency(totalCredit)}\nผลต่าง: ${formatCurrency(Math.abs(totalDebit - totalCredit))}`)
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        payment_no: formPaymentNo,
        payment_date: formPaymentDate,
        ref_approval_no: formRefApprovalNo || undefined,
        cash_receipt_no: formCashReceiptNo || "",
        payin_type: formPayinType,
        payment_type: formPaymentType,
        bank_code: formBankCode,
        cheque_no: formChequeNo || undefined,
        cheque_date: formChequeDate || undefined,
        vendor_code: formVendorCode,
        payee_name: formVendorName,
        payment_amount: formPaymentAmount,
        net_amount: formPaymentAmount,
        narrative: formNarrative || `จ่ายชำระ ${formVendorName}`,
        invoices: subfileInvoices.map((inv, idx) => ({
          seq_no: idx + 1,
          dept_code: inv.dept_code,
          fiscal_year: inv.fiscal_year,
          reserved_no: inv.reserved_no,
          reserved_date: inv.reserved_date,
          invoice_no: inv.invoice_no,
          invoice_date: inv.invoice_date,
          invoice_amount: inv.invoice_amount,
          balance_amount: inv.balance_amount,
          wht_amount: inv.wht_amount
        })),
        gl_entries: glLines.map((g, idx) => ({
          seq_no: idx + 1,
          prefix_code: g.prefix_code,
          account_code: g.account_code,
          account_name: g.account_name,
          cheque_no: g.cheque_no || formChequeNo,
          debit_credit: g.debit_credit,
          amount: g.amount,
          narrative: g.narrative || formNarrative
        }))
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        const json = await res.json()
        alert(`บันทึกใบจ่ายเงินเลขที่ ${formPaymentNo} และ Write ลงบัญชี GL เรียบร้อยแล้ว`)
        
        // Prepare print preview
        handleOpenPrintPreview({
          payment_no: formPaymentNo,
          payment_date: formPaymentDate,
          payment_date_formatted: formPaymentDate,
          company_code: formCompany,
          branch_code: formBranch,
          ref_approval_no: formRefApprovalNo,
          ref_voucher_no: formRefApprovalNo,
          vendor_code: formVendorCode,
          vendor_name: formVendorName,
          payee_name: formVendorName,
          tax_id: formTaxId,
          address1: formAddress1,
          address2: formAddress2,
          bank_code: formBankCode,
          bank_name: formBankName,
          cheque_no: formChequeNo,
          cheque_date: formChequeDate,
          payment_type: formPaymentType,
          total_amount: formPaymentAmount,
          total_tax: 0,
          net_amount: formPaymentAmount,
          narrative: formNarrative
        })

        handleReturnToList()
      } else {
        const errJson = await res.json()
        alert(`เกิดข้อผิดพลาด: ${errJson.detail || "ไม่สามารถบันทึกได้"}`)
      }
    } catch (err) {
      console.error("Error saving payment:", err)
      alert("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Open Print Preview Dialog (APR270PT) ──
  const handleOpenPrintPreview = (p: PaymentItem) => {
    const voucherPrintData: VoucherPrintData = {
      voucher_title: "ใบสำคัญจ่ายเงิน (Payment Voucher - APR270)",
      doc_no: `RY-${p.payment_no}`,
      doc_date: p.payment_date_formatted || p.payment_date,
      ref_doc_no: p.ref_approval_no ? String(p.ref_approval_no) : undefined,
      payment_method: p.payment_type === "1" ? "เงินสด" : p.payment_type === "2" ? "ดร๊าฟ" : p.payment_type === "3" ? "เช็ค" : "อื่นๆ",
      bank_name: p.bank_name || p.bank_code,
      cheque_no: p.cheque_no || undefined,
      cheque_date: p.cheque_date || undefined,
      payee_code: p.vendor_code,
      payee_name: p.payee_name || p.vendor_name,
      tax_id: p.tax_id || undefined,
      payee_address: [p.address1, p.address2].filter(Boolean).join(" ") || undefined,
      invoices: subfileInvoices.map((inv, idx) => ({
        seq_no: idx + 1,
        invoice_no: inv.invoice_no || `INV-${inv.reserved_no}`,
        invoice_date: inv.invoice_date,
        department: inv.dept_code || "01",
        amount: inv.invoice_amount,
        wht_amount: inv.wht_amount || 0,
        net_amount: inv.balance_amount,
        narrative: `ใบอนุมัติ #${inv.reserved_no}`
      })),
      gl_entries: glLines.map((g, idx) => ({
        seq_no: idx + 1,
        account_code: g.account_code,
        account_name: g.account_name,
        debit_credit: g.debit_credit,
        amount: g.amount,
        narrative: g.narrative
      })),
      total_gross: p.gross_amount || p.net_amount || p.amount || 0,
      total_wht: p.wht_amount || 0,
      net_amount: p.net_amount || p.amount || 0,
      narrative: p.narrative || `จ่ายชำระ ${p.payee_name || p.vendor_name}`
    }
    setPrintData(voucherPrintData)
    setPrintOpen(true)
  }

  // ── Keyboard Shortcuts ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenCreate()
        } else {
          handleSavePayment()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          handleReturnToList()
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "form") {
          handleF5Reset()
        } else {
          fetchPayments()
        }
      } else if (e.key === "F8") {
        if (viewMode === "form") {
          e.preventDefault()
          handleOpenPrintPreview({
            payment_no: formPaymentNo,
            payment_date: formPaymentDate,
            payment_date_formatted: formPaymentDate,
            company_code: formCompany,
            branch_code: formBranch,
            ref_approval_no: formRefApprovalNo,
            ref_voucher_no: formRefApprovalNo,
            vendor_code: formVendorCode,
            vendor_name: formVendorName,
            payee_name: formVendorName,
            tax_id: formTaxId,
            address1: formAddress1,
            address2: formAddress2,
            bank_code: formBankCode,
            bank_name: formBankName,
            cheque_no: formChequeNo,
            cheque_date: formChequeDate,
            payment_type: formPaymentType,
            total_amount: formPaymentAmount,
            total_tax: 0,
            net_amount: formPaymentAmount,
            narrative: formNarrative
          })
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") {
          handleReturnToList()
        } else {
          fetchPayments()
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
  }, [viewMode, formPaymentNo, formPaymentDate, formPaymentAmount, glLines, subfileInvoices, router, fetchPayments])

  // ── Filtered & Paginated List ──
  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false
      if (bankFilter !== "ALL" && p.bank_code !== bankFilter) return false
      if (dateFrom && toDateComparable(p.payment_date_formatted) < toDateComparable(dateFrom)) return false
      if (dateTo && toDateComparable(p.payment_date_formatted) > toDateComparable(dateTo)) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const match =
          String(p.payment_no).includes(q) ||
          String(p.ref_approval_no || "").includes(q) ||
          (p.vendor_code || "").toLowerCase().includes(q) ||
          (p.payee_name || "").toLowerCase().includes(q) ||
          (p.bank_name || "").toLowerCase().includes(q) ||
          (p.cheque_no || "").toLowerCase().includes(q) ||
          (p.ref_invoice_no || "").toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [payments, statusFilter, bankFilter, dateFrom, dateTo, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE))
  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPayments.slice(start, start + PAGE_SIZE)
  }, [filteredPayments, page])

  const totalSumNet = useMemo(() => {
    return payments.reduce((sum, p) => sum + (p.net_amount || p.amount || 0), 0)
  }, [payments])

  const focusedPayment = useMemo(() => {
    return payments.find(p => getPaymentRowKey(p) === focusedKey) || paginatedPayments[0] || null
  }, [payments, focusedKey, paginatedPayments])

  const glDebitTotal = useMemo(() => {
    return glLines.filter(g => g.debit_credit === "D").reduce((s, g) => s + g.amount, 0)
  }, [glLines])

  const glCreditTotal = useMemo(() => {
    return glLines.filter(g => g.debit_credit === "C").reduce((s, g) => s + g.amount, 0)
  }, [glLines])

  const isGLBalanced = useMemo(() => {
    return Math.abs(glDebitTotal - glCreditTotal) < 0.01
  }, [glDebitTotal, glCreditTotal])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: รายการใบสำคัญจ่าย (List Mode matching APM260 / APM110)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Header Action Bar (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ (Payment Voucher Process)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-blue-600 bg-blue-500/10 border-blue-500/30">
                    APM270C
                  </Badge>
                  <Badge variant="secondary" className="text-[11px] font-normal text-slate-600 bg-slate-100 dark:bg-slate-800">
                    บริษัท 99 | สาขา 00
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{filteredPayments.length}</strong> รายการ · ยอดจ่ายสุทธิรวม <strong className="font-mono text-blue-600 dark:text-blue-400">{formatCurrency(totalSumNet)}</strong> บาท
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchPayments}
              disabled={loading}
              className="h-7 text-xs gap-1.5"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              รีเฟรช (F12)
            </Button>
          </div>

          {/* Balanced Filter Bar (shrink-0) */}
          <div className="bg-card border-b border-border p-3 shrink-0">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่ใบจ่าย, เลขที่อนุมัติ, รหัสเจ้าหนี้, ผู้รับ..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  className="pl-8 h-7 text-xs bg-background border-border"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">ธนาคาร:</span>
                <select
                  value={bankFilter}
                  onChange={(e) => {
                    setBankFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs border border-border rounded-md bg-background px-2 text-foreground"
                >
                  <option value="ALL">ทุกธนาคาร / บัญชี</option>
                  {banks.map(b => (
                    <option key={b.code} value={b.code}>{b.code} - {b.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">วันที่:</span>
                <div className="w-28">
                  <AS400DatePicker value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1); }} placeholder="จาก" />
                </div>
                <span className="text-muted-foreground">-</span>
                <div className="w-28">
                  <AS400DatePicker value={dateTo} onChange={(v) => { setDateTo(v); setPage(1); }} placeholder="ถึง" />
                </div>
              </div>

              <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-md border border-border/50">
                <button
                  type="button"
                  onClick={() => { setStatusFilter("all"); setPage(1); }}
                  className={cn(
                    "px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors",
                    statusFilter === "all" ? "bg-background text-blue-600 dark:text-blue-400 shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  ทั้งหมด ({payments.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setStatusFilter("A"); setPage(1); }}
                  className={cn(
                    "px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors",
                    statusFilter === "A" ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  ปกติ ({payments.filter(p => p.status !== "I").length})
                </button>
                <button
                  type="button"
                  onClick={() => { setStatusFilter("I"); setPage(1); }}
                  className={cn(
                    "px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors",
                    statusFilter === "I" ? "bg-background text-rose-600 dark:text-rose-400 shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  ยกเลิก ({payments.filter(p => p.status === "I").length})
                </button>
              </div>

              <div className="text-muted-foreground font-mono text-[11px] ml-auto">
                พบ {filteredPayments.length} รายการ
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
                  <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่ใบจ่าย</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่</TableHead>
                  <TableHead className="w-32 text-center font-semibold text-[11px] font-mono">อ้างอิงใบอนุมัติ</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">รหัสเจ้าหนี้</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อผู้รับเงิน / บริษัท</TableHead>
                  <TableHead className="w-44 font-semibold text-[11px]">ธนาคาร / เช็ค</TableHead>
                  <TableHead className="w-32 text-right font-semibold text-[11px] font-mono">จำนวนเงินสุทธิ</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
                        <span>กำลังโหลดข้อมูลใบจ่ายเงิน...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบสำคัญจ่ายตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedPayments.map((p, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isFocused = focusedKey === getPaymentRowKey(p)
                    const isCancelled = p.status === "I"
                    const rowNet = p.net_amount || p.amount || 0

                    return (
                      <TableRow
                        key={getPaymentRowKey(p)}
                        onClick={() => setFocusedKey(getPaymentRowKey(p))}
                        onDoubleClick={() => handleOpenDetail(p)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isFocused
                            ? "bg-blue-500/10 hover:bg-blue-500/15 font-medium border-l-4 border-l-blue-600"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isFocused && "bg-muted/15"
                        )}
                        title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F6)"
                      >
                        {/* 1. Seq */}
                        <TableCell className="text-center font-mono text-muted-foreground text-[10px] py-1 px-2">
                          {isFocused ? (
                            <span className="text-blue-600 font-bold">►</span>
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

                        {/* 3. Payment No */}
                        <TableCell className="text-center font-mono font-bold text-blue-600 dark:text-blue-400 py-1">
                          {p.payment_no}
                        </TableCell>

                        {/* 4. Date */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {p.payment_date_formatted || p.payment_date}
                        </TableCell>

                        {/* 5. Ref Approval No */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {p.ref_approval_no || p.ref_invoice_no || "-"}
                        </TableCell>

                        {/* 6. Vendor Code */}
                        <TableCell className="text-center font-mono font-medium text-foreground py-1">
                          {p.vendor_code}
                        </TableCell>

                        {/* 7. Vendor Name */}
                        <TableCell className="font-medium text-foreground py-1 truncate max-w-[220px]">
                          {p.payee_name || p.vendor_name}
                        </TableCell>

                        {/* 8. Bank / Cheque */}
                        <TableCell className="py-1 text-muted-foreground">
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{p.bank_name || p.bank_code || "-"}</span>
                            {p.cheque_no && (
                              <span className="font-mono text-[10px] text-muted-foreground">เช็ค: {p.cheque_no}</span>
                            )}
                          </div>
                        </TableCell>

                        {/* 9. Net Amount */}
                        <TableCell className="text-right font-mono font-bold text-foreground py-1">
                          {formatCurrency(rowNet)}
                        </TableCell>

                        {/* 10. Actions */}
                        <TableCell className="text-center py-1">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetail(p)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-blue-600"
                              title="ดูรายละเอียด (F6)"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrintPreview(p)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-indigo-600"
                              title="พิมพ์ใบสำคัญจ่าย (F8)"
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

          {/* Footer — Pinned Action Bar & Pagination (shrink-0) Matching APM260 / APM110 Gold Standard */}
          <div className="border-t bg-muted/5 shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredPayments.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                  {totalSumNet > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดจ่ายสุทธิรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumNet)}</strong> บาท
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
                  onClick={handleOpenCreate}
                  className="h-7 text-[11px] px-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> จัดทำใบจ่ายเงิน (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleOpenDetail(focusedPayment)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Eye className="mr-1 h-3 w-3 text-blue-600" /> ดูรายละเอียด (F6)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleOpenPrintPreview(focusedPayment)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-slate-600" /> พิมพ์ใบสำคัญ (F8)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchPayments}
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

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: หน้าบันทึกใบจ่ายเงินอ้างอิงใบอนุมัติ (Form Mode matching APM260 / APM136)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Top Form Header / Breadcrumbs (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-7 px-2.5 text-xs text-slate-700 dark:text-slate-300 gap-1.5 border-slate-300"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับหน้ารายการ (F3 / F12)
              </Button>
              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {isEditMode ? `ดู/แก้ไขใบสำคัญจ่ายเลขที่ #${formPaymentNo}` : "จัดทำใบจ่ายเงินอ้างอิงใบอนุมัติ (Online Process Payment Reserved Pay By Vendor)"}
                </h2>
                <Badge variant="outline" className="text-[10px] font-mono text-blue-600 bg-blue-500/10 border-blue-500/30">
                  APM270C
                </Badge>
                {isEditMode ? (
                  <Badge variant="outline" className="text-[10px] font-semibold text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400">
                    โหมดดูเอกสารเดิม #{formPaymentNo}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400">
                    โหมดสร้างใบจ่ายเงินใหม่
                  </Badge>
                )}
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleF5Reset}
              className="h-7 text-xs gap-1 text-slate-600 hover:text-blue-600 border-slate-300"
              title="ล้างค่าและคืนค่าเริ่มต้น"
            >
              <RotateCcw className="h-3 w-3" />
              F5 คืนค่าใบจ่ายเงิน
            </Button>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              CARD 1: ข้อมูลหัวเอกสารใบจ่ายเงิน (SCRN01 - Fix ด้านบน ไม่เลื่อน)
          ───────────────────────────────────────────────────────────── */}
          <div className="px-3 sm:px-4 pt-3 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 sm:p-3.5 shadow-xs space-y-2.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  <span>1. ข้อมูลหัวเอกสารและรายละเอียดการจ่ายเงิน (SCRN01 - BIKRT1)</span>
                </div>
                <span className="text-slate-500 font-normal text-[11px]">
                  * ระบุเลขที่ใบอนุมัติจ่าย (F4 ค้นหา) ข้อมูลเจ้าหนี้ ยอดเงิน บัญชีธนาคาร และเช็คจะถูกดึงมาให้อัตโนมัติ
                </span>
              </div>

              {/* Row 1: บริษัท, สาขา, เลขที่ใบจ่ายเงิน, วันที่ทำใบจ่าย */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    บริษัท (Company)
                  </label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    สาขา (Branch)
                  </label>
                  <Input
                    value="00 — สำนักงานใหญ่"
                    disabled
                    className="h-7 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    เลขที่ใบจ่ายเงิน (Payment Voucher No.)
                  </label>
                  <Input
                    value={formPaymentNo}
                    onChange={(e) => setFormPaymentNo(Number(e.target.value) || 0)}
                    disabled={isEditMode}
                    className={cn(
                      "h-7 text-xs font-mono font-bold",
                      isEditMode
                        ? "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        : "text-blue-700 dark:text-blue-300"
                    )}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    วันที่ทำใบจ่าย (Payment Date)
                  </label>
                  <AS400DatePicker
                    value={formPaymentDate}
                    onChange={setFormPaymentDate}
                  />
                </div>
              </div>

              {/* Row 2: Approved Voucher Reference Lookup */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-blue-50/50 dark:bg-blue-950/20 p-2 rounded-lg border border-blue-200 dark:border-blue-900/50">
                <div className="md:col-span-2">
                  <label className="text-[11px] font-bold text-blue-900 dark:text-blue-300 mb-1 flex items-center justify-between">
                    <span>อ้างอิงใบอนุมัติจ่าย (Refer Reserved No. - APM260)</span>
                    <span className="text-[10px] text-blue-600 font-normal">กด F4 หรือคลิกไอคอนค้นหา</span>
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      value={formRefApprovalNo}
                      onChange={(e) => setFormRefApprovalNo(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault()
                          handleSelectApprovedVoucher(formRefApprovalNo)
                        } else if (e.key === "F4") {
                          e.preventDefault()
                          setLookupItems(approvedVouchers.map(v => ({
                            code: String(v.voucher_no),
                            name: `${v.payee_name} | ยอด ${formatCurrency(v.approved_amount)} บาท | วันที่ ${v.voucher_date}`
                          })))
                          setLookupTitle("ค้นหาใบอนุมัติการจ่ายเงิน (Approved Vouchers - APM260)")
                          setLookupTargetField("ref_approval_no")
                          setLookupOpen(true)
                        }
                      }}
                      placeholder="พิมพ์เลขที่อนุมัติแล้วกด Enter หรือกด F4"
                      className="h-7 text-xs font-mono font-bold text-blue-900 dark:text-blue-100 bg-white dark:bg-slate-900"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLookupItems(approvedVouchers.map(v => ({
                          code: String(v.voucher_no),
                          name: `${v.payee_name} | ยอด ${formatCurrency(v.approved_amount)} บาท | วันที่ ${v.voucher_date}`
                        })))
                        setLookupTitle("ค้นหาใบอนุมัติการจ่ายเงิน (Approved Vouchers - APM260)")
                        setLookupTargetField("ref_approval_no")
                        setLookupOpen(true)
                      }}
                      className="h-7 px-2.5 text-xs text-blue-700 border-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900 shrink-0 gap-1"
                    >
                      <Search className="h-3.5 w-3.5" />
                      F4 ค้นหา
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      onClick={() => handleSelectApprovedVoucher(formRefApprovalNo)}
                      className="h-7 px-3 text-xs bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                    >
                      ดึงข้อมูล
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mb-1 flex items-center justify-between">
                    <span>เลขที่ใบเสร็จรับเงิน (Cash Recpt No.)</span>
                    <span className="text-[10px] text-cyan-600 font-semibold">* AS/400</span>
                  </label>
                  <Input
                    value={formCashReceiptNo}
                    onChange={(e) => setFormCashReceiptNo(e.target.value)}
                    className="h-7 text-xs font-mono border-cyan-400 focus:border-cyan-600 bg-white dark:bg-slate-900"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ประเภท Pay-in (Payin Type)
                  </label>
                  <select
                    value={formPayinType}
                    onChange={(e) => setFormPayinType(e.target.value)}
                    className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-1"
                  >
                    <option value="L">L — ในเขต (Local)</option>
                    <option value="U">U — ข้ามเขต (Upcountry)</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Vendor & Payee Info */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    รหัสเจ้าหนี้ (Pay To Vendor No.)
                  </label>
                  <div className="flex gap-1">
                    <Input
                      value={formVendorCode}
                      onChange={(e) => setFormVendorCode(e.target.value)}
                      className="h-7 text-xs font-mono font-bold"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLookupItems(vendors.length > 0 ? vendors : [
                          { code: "30001", name: "ตรีเพชรอีซูซุเซลส์ บจก." },
                          { code: "74194", name: "พัฒน์ยศ อินเตอร์เทรด บจก." },
                          { code: "74284", name: "สหชัย คาร์แคร์ บจก." },
                          { code: "40003", name: "วิริยะประกันภัย บมจ." },
                          { code: "71097", name: "บริษัท แอดวานซ์ไวร์เลส เน็ทเวอร์ค จำกัด" }
                        ])
                        setLookupTitle("ค้นหารหัสเจ้าหนี้ / ผู้รับเงิน (Vendor)")
                        setLookupTargetField("vendor_code")
                        setLookupOpen(true)
                      }}
                      className="h-7 px-2 text-xs"
                    >
                      <Search className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ชื่อผู้จำหน่าย / ผู้รับเงิน (Pay To)
                  </label>
                  <Input
                    value={formVendorName}
                    onChange={(e) => setFormVendorName(e.target.value)}
                    className="h-7 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    เลขประจำตัวผู้เสียภาษี (Tax ID)
                  </label>
                  <Input
                    value={formTaxId}
                    onChange={(e) => setFormTaxId(e.target.value)}
                    className="h-7 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 4: Address Lines */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ที่อยู่ผู้รับเงิน บรรทัด 1 (Address Line 1)
                  </label>
                  <Input
                    value={formAddress1}
                    onChange={(e) => setFormAddress1(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ที่อยู่ผู้รับเงิน บรรทัด 2 (Address Line 2)
                  </label>
                  <Input
                    value={formAddress2}
                    onChange={(e) => setFormAddress2(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              {/* Row 5: Payment Method, Bank, Cheque Info, Amount */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ประเภทการจ่าย (Payment Type)
                  </label>
                  <select
                    value={formPaymentType}
                    onChange={(e) => setFormPaymentType(e.target.value)}
                    className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-1 font-medium"
                  >
                    <option value="1">1 — เงินสด (Cash)</option>
                    <option value="2">2 — ดร๊าฟ (Draft)</option>
                    <option value="3">3 — เช็ค (Cheque)</option>
                    <option value="4">4 — อื่นๆ (Other)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    รหัสธนาคาร (Bank Code)
                  </label>
                  <select
                    value={formBankCode}
                    onChange={(e) => {
                      const nextBank = e.target.value
                      setFormBankCode(nextBank)
                      const bk = banks.find(b => b.code === nextBank)
                      if (bk) setFormBankName(bk.name)
                      updateAutoGL(formPaymentAmount, nextBank, formChequeNo, formVendorName)
                    }}
                    className="h-7 w-full text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 py-1 font-medium"
                  >
                    {banks.map(b => (
                      <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    เลขที่เช็ค (Cheque No.)
                  </label>
                  <Input
                    value={formChequeNo}
                    onChange={(e) => {
                      const nextChq = e.target.value
                      setFormChequeNo(nextChq)
                      setGlLines(prev => prev.map(g => ({ ...g, cheque_no: nextChq })))
                    }}
                    className="h-7 text-xs font-mono font-bold text-slate-800 dark:text-slate-200"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    วันที่เช็ค (Cheque Date)
                  </label>
                  <AS400DatePicker
                    value={formChequeDate}
                    onChange={setFormChequeDate}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 block">
                    ยอดเงินจ่ายสุทธิ (Payment Amount)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formPaymentAmount}
                    onChange={(e) => {
                      const amt = parseFloat(e.target.value) || 0
                      setFormPaymentAmount(amt)
                      updateAutoGL(amt, formBankCode, formChequeNo, formVendorName)
                    }}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono font-black text-right pr-2 text-red-700 dark:text-red-400 bg-red-50/30 border-red-200"
                  />
                </div>
              </div>

              {/* Row 6: Narrative */}
              <div>
                <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                  คำอธิบายรายการ (G/L Narrative)
                </label>
                <Input
                  value={formNarrative}
                  onChange={(e) => setFormNarrative(e.target.value)}
                  placeholder="( รายละเอียด ถ้าเป็นช่องว่าง จะดึงใบอนุมัติจ่ายมาแสดงแทน )"
                  className="h-7 text-xs"
                />
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 2: แท็บข้อมูลรายการ (แท็บ 1: ใบอนุมัติจ่าย & ใบกำกับภาษี / แท็บ 2: ลงบัญชี GL)
              (มี Scrollbar เฉพาะส่วนตาราง Flex-1 ตามมาตรฐาน APM260 ภาพที่ 3-4)
          ───────────────────────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 px-3 sm:px-4 pb-2 pt-1 flex flex-col">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
              {/* Tab Navigation Header (shrink-0) */}
              <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 px-4 pt-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFormTab("invoices")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "invoices"
                        ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>2. รายการใบอนุมัติจ่ายและใบกำกับภาษี (SCRDA01 / SCRN03)</span>
                    {subfileInvoices.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-semibold">
                        {subfileInvoices.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormTab("gl")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "gl"
                        ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>3. การลงบัญชีแยกประเภททั่วไป (G/L - SCRDA02 / SCRN05)</span>
                    {glLines.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-mono font-semibold">
                        {glLines.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Right Tab Bar Info & Actions */}
                <div className="flex items-center gap-3 pb-1.5">
                  {formTab === "invoices" ? (
                    <div className="flex items-center gap-4 text-xs font-mono">
                      <span className="text-slate-600 dark:text-slate-400">
                        Refer Reserved No: <strong className="text-blue-600 dark:text-blue-400">[26] [{formRefApprovalNo || "-"}]</strong>
                      </span>
                      <div className="flex items-center gap-2 px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-md">
                        <span className="text-[11px] font-semibold text-blue-800 dark:text-blue-300">
                          Total Payment Invoice:
                        </span>
                        <span className="font-mono font-bold text-xs text-blue-700 dark:text-blue-300">
                          {formatCurrency(formPaymentAmount)} บาท
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      {isGLBalanced ? (
                        <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500 text-[11px] gap-1 py-0.5">
                          <CheckCircle2 className="h-3 w-3" />
                          เดบิต = เครดิต ({formatCurrency(glDebitTotal)} บาท)
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500 text-[11px] gap-1 py-0.5">
                          <AlertCircle className="h-3 w-3" />
                          ไม่สมดุล! ผลต่าง: {formatCurrency(Math.abs(glDebitTotal - glCreditTotal))} บาท
                        </Badge>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setGlLines(prev => [
                            ...prev,
                            {
                              seq_no: prev.length + 1,
                              prefix_code: "00-00",
                              account_code: "",
                              account_name: "",
                              cheque_no: formChequeNo,
                              debit_credit: "D",
                              amount: 0.0,
                              narrative: formNarrative || `จ่ายชำระ ${formVendorName}`
                            }
                          ])
                        }}
                        className="h-6 text-[11px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 gap-1"
                      >
                        <Plus className="h-3 w-3" /> เพิ่มบรรทัด GL
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* TAB 1: Subfile Invoices Table */}
              {formTab === "invoices" && (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[11px] font-mono border-b border-slate-200 dark:border-slate-700">
                        <TableRow>
                          <TableHead className="w-10 text-center">#</TableHead>
                          <TableHead className="w-16 text-center">แผนก (Dp)</TableHead>
                          <TableHead className="w-14 text-center">ปี (Yr)</TableHead>
                          <TableHead className="w-28 text-center font-bold">เลขที่อนุมัติ</TableHead>
                          <TableHead className="w-24 text-center">วันที่อนุมัติ</TableHead>
                          <TableHead className="w-36 font-bold">เลขที่ใบกำกับภาษี</TableHead>
                          <TableHead className="w-24 text-center">วันที่ใบกำกับ</TableHead>
                          <TableHead className="w-32 text-right">ยอดเงินใบกำกับ</TableHead>
                          <TableHead className="w-32 text-right font-bold text-slate-900 dark:text-slate-100">ยอดคงเหลือ</TableHead>
                          <TableHead className="w-24 text-right">ภาษีหัก ณ ที่จ่าย</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800">
                        {subfileInvoices.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={10} className="h-32 text-center text-slate-400">
                              ยังไม่มีรายการใบอนุมัติจ่าย (กรุณาระบุเลขที่อนุมัติในช่องด้านบน หรือกด F4 ค้นหา)
                            </TableCell>
                          </TableRow>
                        ) : (
                          subfileInvoices.map((inv, idx) => (
                            <TableRow key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 font-mono">
                              <TableCell className="text-center text-slate-400 py-1.5">{idx + 1}</TableCell>
                              <TableCell className="text-center py-1.5">{inv.dept_code || "01"}</TableCell>
                              <TableCell className="text-center py-1.5">{inv.fiscal_year || 26}</TableCell>
                              <TableCell className="text-center font-bold text-blue-600 dark:text-blue-400 py-1.5">{inv.reserved_no}</TableCell>
                              <TableCell className="text-center text-slate-600 dark:text-slate-300 py-1.5">{inv.reserved_date}</TableCell>
                              <TableCell className="font-bold text-slate-800 dark:text-slate-200 py-1.5">{inv.invoice_no}</TableCell>
                              <TableCell className="text-center text-slate-600 dark:text-slate-300 py-1.5">{inv.invoice_date}</TableCell>
                              <TableCell className="text-right py-1.5">{formatCurrency(inv.invoice_amount)}</TableCell>
                              <TableCell className="text-right font-bold text-emerald-600 dark:text-emerald-400 py-1.5">{formatCurrency(inv.balance_amount)}</TableCell>
                              <TableCell className="text-right text-amber-600 py-1.5">{formatCurrency(inv.wht_amount || 0)}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {/* TAB 2: GL Distribution Table */}
              {formTab === "gl" && (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[11px] font-mono border-b border-slate-200 dark:border-slate-700">
                        <TableRow>
                          <TableHead className="w-12 text-center">Rc No</TableHead>
                          <TableHead className="w-12 text-center">Sq No</TableHead>
                          <TableHead className="w-20 text-center">Prefix</TableHead>
                          <TableHead className="w-32 font-bold">Account Code</TableHead>
                          <TableHead className="min-w-[180px]">Description</TableHead>
                          <TableHead className="w-28 text-center">Cheque No.</TableHead>
                          <TableHead className="w-32 text-right text-blue-700 dark:text-blue-300 font-bold">Debit (เดบิต)</TableHead>
                          <TableHead className="w-32 text-right text-purple-700 dark:text-purple-300 font-bold">Credit (เครดิต)</TableHead>
                          <TableHead className="w-12 text-center">ST</TableHead>
                          <TableHead className="w-14 text-center">ลบ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                        {glLines.map((g, idx) => {
                          const isDebit = g.debit_credit === "D"
                          return (
                            <TableRow key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <TableCell className="text-center text-slate-400 py-1.5">{idx + 1}</TableCell>
                              <TableCell className="text-center text-slate-400 py-1.5">{idx + 1}</TableCell>
                              <TableCell className="text-center py-1.5">
                                <Input
                                  value={g.prefix_code}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, prefix_code: val } : item))
                                  }}
                                  className="h-7 text-xs font-mono text-center px-1"
                                />
                              </TableCell>
                              <TableCell className="py-1.5 font-bold text-slate-900 dark:text-slate-100">
                                <div className="flex items-center gap-1">
                                  <Input
                                    value={g.account_code}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, account_code: val } : item))
                                    }}
                                    className="h-7 text-xs font-mono font-bold"
                                  />
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      setLookupItems(accounts.length > 0 ? accounts : [
                                        { code: "5-3-01-00", name: "เจ้าหนี้การค้า" },
                                        { code: "0-2-13-10", name: "C/A-ไทยพาณิชย์" },
                                        { code: "0-2-11-10", name: "C/A-กรุงเทพ" },
                                        { code: "2-1-03-00", name: "ภาษีเงินได้หัก ณ ที่จ่ายค้างจ่าย" },
                                        { code: "1-1-01-00", name: "เงินสดในมือ" }
                                      ])
                                      setLookupTitle("ค้นหาผังบัญชี (Chart of Accounts)")
                                      setLookupTargetField("gl_account")
                                      setTargetGLIndex(idx)
                                      setLookupOpen(true)
                                    }}
                                    className="h-7 w-7 text-slate-400 hover:text-blue-600 shrink-0"
                                  >
                                    <Search className="h-3 w-3" />
                                  </Button>
                                </div>
                              </TableCell>
                              <TableCell className="py-1.5 font-sans">
                                <Input
                                  value={g.account_name}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, account_name: val } : item))
                                  }}
                                  className="h-7 text-xs font-medium"
                                />
                              </TableCell>
                              <TableCell className="text-center py-1.5">
                                <Input
                                  value={g.cheque_no || ""}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, cheque_no: val } : item))
                                  }}
                                  className="h-7 text-xs font-mono text-center"
                                />
                              </TableCell>
                              <TableCell className="text-right py-1.5">
                                {isDebit ? (
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={g.amount}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, amount: val } : item))
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    className="h-7 text-xs font-mono font-bold text-right text-blue-700 dark:text-blue-300"
                                  />
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right py-1.5">
                                {!isDebit ? (
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={g.amount}
                                    onChange={(e) => {
                                      const val = parseFloat(e.target.value) || 0
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, amount: val } : item))
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    className="h-7 text-xs font-mono font-bold text-right text-purple-700 dark:text-purple-300"
                                  />
                                ) : (
                                  <span className="text-slate-300">-</span>
                                )}
                              </TableCell>
                              <TableCell className="text-center py-1.5 font-bold text-emerald-600">A</TableCell>
                              <TableCell className="text-center py-1.5">
                                {glLines.length > 2 && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => {
                                      setGlLines(prev => prev.filter((_, i) => i !== idx))
                                    }}
                                    className="h-7 w-7 text-rose-500 hover:text-rose-700"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          )
                        })}

                        {/* GL Summary Row */}
                        <TableRow className="bg-slate-50 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                          <TableCell colSpan={6} className="text-right py-2 font-sans">
                            <div className="flex items-center justify-between px-2">
                              <span className="text-slate-500 font-normal text-[11px]">
                                จำนวนเงินตัวอักษร: <strong className="text-blue-700 dark:text-blue-300 font-bold font-sans">({thaiBahtText(glDebitTotal)})</strong>
                              </span>
                              <span>รวมยอดเดบิต / เครดิต:</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-sm text-blue-700 dark:text-blue-300 py-2">
                            {formatCurrency(glDebitTotal)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-sm text-purple-700 dark:text-purple-300 py-2">
                            {formatCurrency(glCreditTotal)}
                          </TableCell>
                          <TableCell colSpan={2}></TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              PINNED FOOTER BAR FOR FORM MODE (shrink-0)
          ───────────────────────────────────────────────────────────── */}
          <div className="border-t bg-muted/5 px-4 py-2 shrink-0 flex items-center justify-between">
            <div className="flex items-center gap-4 text-xs">
              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-7 text-xs gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้าเดิม
              </Button>
              <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
                Entry User : Admin : {formPaymentDate || getTodayAS400Date()} | Edit User : - - : -
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={handleF5Reset}
                className="h-7 text-xs gap-1.5 text-slate-700 border-slate-300 hover:bg-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                F5 คืนค่าใบจ่ายเงิน
              </Button>

              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => handleOpenPrintPreview({
                  payment_no: formPaymentNo,
                  payment_date: formPaymentDate,
                  payment_date_formatted: formPaymentDate,
                  company_code: formCompany,
                  branch_code: formBranch,
                  ref_approval_no: formRefApprovalNo,
                  ref_voucher_no: formRefApprovalNo,
                  vendor_code: formVendorCode,
                  vendor_name: formVendorName,
                  payee_name: formVendorName,
                  tax_id: formTaxId,
                  address1: formAddress1,
                  address2: formAddress2,
                  bank_code: formBankCode,
                  bank_name: formBankName,
                  cheque_no: formChequeNo,
                  cheque_date: formChequeDate,
                  payment_type: formPaymentType,
                  total_amount: formPaymentAmount,
                  total_tax: 0,
                  net_amount: formPaymentAmount,
                  narrative: formNarrative
                })}
                className="h-7 text-xs gap-1.5 text-indigo-700 border-indigo-300 hover:bg-indigo-50 shrink-0"
              >
                <Printer className="h-3.5 w-3.5 text-indigo-600" />
                พิมพ์ใบสำคัญ (F8)
              </Button>

              <Button
                size="sm"
                disabled={submitting}
                onClick={handleSavePayment}
                className="h-7 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "กำลังบันทึก..." : "F1 Write ลงบัญชี / บันทึก (Enter)"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-7 text-xs gap-1.5"
              >
                ยกเลิก
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/disbursement")}
                className="h-7 text-xs shrink-0 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 font-medium"
              >
                <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SEARCH LOOKUP MODAL (F4)
      ───────────────────────────────────────────────────────────── */}
      <SearchLookupDialog
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        onSelect={(item) => {
          if (lookupTargetField === "ref_approval_no") {
            handleSelectApprovedVoucher(item.code)
          } else if (lookupTargetField === "vendor_code") {
            setFormVendorCode(item.code)
            setFormVendorName(item.name)
          } else if (lookupTargetField === "gl_account" && targetGLIndex !== null) {
            setGlLines(prev => prev.map((g, idx) => {
              if (idx === targetGLIndex) {
                return { ...g, account_code: item.code, account_name: item.name }
              }
              return g
            }))
          }
        }}
      />

      {/* ─────────────────────────────────────────────────────────────
          VOUCHER PRINT MODAL (APR270PT)
      ───────────────────────────────────────────────────────────── */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
