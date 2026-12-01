"use client"

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react"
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
  RotateCcw,
  Ban,
  XCircle,
  ArrowLeft,
  Check,
  CreditCard,
  Layers,
  ShoppingCart,
  LogOut,
  FileSpreadsheet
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
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { exportReportToExcel } from "@/lib/report-exporter"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { Apm270PrintModal } from "./Apm270PrintModal"
import { Apm270PrintPayload } from "./Apm270VoucherForm"
import { CancelPaymentDialog, ResetFormDialog } from "./Apm270Modals"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

function getTodayAS400Date(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

function formatDocNo6(num: number | string): string {
  if (!num) return ""
  return String(num).padStart(6, "0")
}

// ── Types ─────────────────────────────────────────────────────────────

interface PaymentItem {
  payment_no: number
  payment_date: string
  payment_date_num?: number
  payment_date_formatted: string
  company_code: string
  branch_code: string
  dept_code?: string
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
  cheque_date_formatted?: string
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
  selected: boolean
  status?: string
  seq_no: number
  dept_code: string
  fiscal_year: number
  reserved_no: number
  reserved_date: string
  invoice_no: string
  invoice_date: string
  invoice_amount: number
  balance_amount: number
  amount_to_pay: number
  discount: number
  prepaid: number
  wht_amount: number
  net_amount: number
}

interface GLEntry {
  seq_no: number
  line_no?: number
  prefix_code: string
  account_code: string
  account_name: string
  description?: string
  cheque_no?: string
  debit_credit: string // "D" or "C"
  amount: number
  debit?: number
  credit?: number
  narrative?: string
  status?: string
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

interface EditCodeAmountInputProps {
  value: number
  onChange: (val: number) => void
  className?: string
  disabled?: boolean
}

function EditCodeAmountInput({ value, onChange, className, disabled }: EditCodeAmountInputProps) {
  const [isFocused, setIsFocused] = useState(false)
  const [text, setText] = useState("")

  const formattedValue = typeof value === "number" && !isNaN(value)
    ? value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "0.00"

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true)
    setText(value === 0 ? "0.00" : (value ? value.toFixed(2) : "0.00"))
    e.target.select()
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setIsFocused(false)
    const cleaned = text.replace(/,/g, "")
    const parsed = parseFloat(cleaned)
    const num = isNaN(parsed) ? 0 : parsed
    onChange(num)
  }

  return (
    <Input
      type="text"
      disabled={disabled}
      value={isFocused ? text : formattedValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      className={cn(
        "h-6 text-xs font-mono font-bold text-right",
        disabled ? "bg-slate-50 dark:bg-slate-800 text-slate-400" : "bg-white dark:bg-slate-900",
        className
      )}
    />
  )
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
    const yy = parts[2].length === 2 ? `25${parts[2]}` : parts[2]
    return parseInt(`${yy}${mm}${dd}`, 10)
  }
  return 0
}

export default function APM270CPage() {
  const router = useRouter()

  // ── View Mode: "list" | "form" ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [isEditMode, setIsEditMode] = useState(false)
  const [formTab, setFormTab] = useState<"invoices" | "gl">("invoices")

  // ── List View States ──
  const [payments, setPayments] = useState<PaymentItem[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [loadingSubfile, setLoadingSubfile] = useState(false)
  const [page, setPage] = useState(1)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [vendorFilter, setVendorFilter] = useState("")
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
  const [focusedKey, setFocusedKey] = useState<string | null>(null)

  const focusedPayment = useMemo(() => {
    if (!focusedKey) return null
    return payments.find(p => getPaymentRowKey(p) === focusedKey) || null
  }, [payments, focusedKey])

  // ── Form Header State ──
  const [formCompany, setFormCompany] = useState("99")
  const [formBranch, setFormBranch] = useState("00")
  const [formPaymentNo, setFormPaymentNo] = useState<number>(0)
  const [formPaymentDate, setFormPaymentDate] = useState(getTodayAS400Date())
  const [formCashReceiptNo, setFormCashReceiptNo] = useState("")
  const [formRefApprovalNo, setFormRefApprovalNo] = useState("")
  const [formVendorCode, setFormVendorCode] = useState("")
  const [formVendorName, setFormVendorName] = useState("")
  const [formTaxId, setFormTaxId] = useState("")
  const [formAddress1, setFormAddress1] = useState("")
  const [formAddress2, setFormAddress2] = useState("")
  const [formPaymentType, setFormPaymentType] = useState("3") // 1=Cash, 2=Draft, 3=Cheque, 4=Other
  const [formPayinType, setFormPayinType] = useState("L") // L=Local, U=Upcountry
  const [formBankCode, setFormBankCode] = useState("SCB")
  const [formBankName, setFormBankName] = useState("CU-ไทยพาณิชย์ 523-3-03824-6")
  const [formChequeNo, setFormChequeNo] = useState("")
  const [formChequeDate, setFormChequeDate] = useState(getTodayAS400Date())
  const [formPaymentAmount, setFormPaymentAmount] = useState<number>(0)
  const [formNarrative, setFormNarrative] = useState("")
  const [formStatus, setFormStatus] = useState("A")
  const isCancelled = isEditMode && formStatus === "I"
  const [formError, setFormError] = useState("")
  const [listNotice, setListNotice] = useState("")
  const [dialogError, setDialogError] = useState("")
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [resetDialogOpen, setResetDialogOpen] = useState(false)
  const [errorField, setErrorField] = useState<"" | "payment_no" | "vendor_code" | "cheque_no">("")

  // ── Subfile Items & GL Entries ──
  const [subfileInvoices, setSubfileInvoices] = useState<InvoiceLine[]>([])
  // ── Available Pending Vouchers Pool (สำหรับคืนค่าและเพิ่มใหม่) ──
  const [availablePendingVouchers, setAvailablePendingVouchers] = useState<InvoiceLine[]>([])
  const [addVoucherDialogOpen, setAddVoucherDialogOpen] = useState(false)
  const [dialogSelectedVoucherKeys, setDialogSelectedVoucherKeys] = useState<Set<string>>(new Set())
  const [dialogSearchText, setDialogSearchText] = useState("")
  const [loadingPendingVouchers, setLoadingPendingVouchers] = useState(false)
  const [glLines, setGlLines] = useState<GLEntry[]>([])
  const [glSearchText, setGlSearchText] = useState("")
  const voucherGlTemplatesRef = useRef<Map<number, any[]>>(new Map())

  const glTotals = useMemo(() => {
    let debit = 0
    let credit = 0
    glLines.forEach(g => {
      if (g.status !== "I" && g.status !== "C") {
        if (g.debit_credit === "D") debit += (g.amount || 0)
        else if (g.debit_credit === "C") credit += (g.amount || 0)
      }
    })
    const diff = Math.abs(Math.round((debit - credit) * 100) / 100)
    return {
      debit: Math.round(debit * 100) / 100,
      credit: Math.round(credit * 100) / 100,
      diff,
      isBalanced: diff < 0.01
    }
  }, [glLines])

  const displayedGlLines = useMemo(() => {
    if (!glSearchText.trim()) return glLines
    const q = glSearchText.trim().toLowerCase()
    return glLines.filter(g =>
      (g.account_code || "").toLowerCase().includes(q) ||
      (g.account_name || "").toLowerCase().includes(q) ||
      (g.narrative || "").toLowerCase().includes(q) ||
      (g.description || "").toLowerCase().includes(q) ||
      (g.prefix_code || "").toLowerCase().includes(q)
    )
  }, [glLines, glSearchText])

  const handleAddGlLine = () => {
    const nextSeq = glLines.length + 1
    setGlLines(prev => [
      ...prev,
      {
        seq_no: nextSeq,
        line_no: nextSeq,
        prefix_code: `${formBranch || "00"}-00`,
        account_code: "",
        account_name: "",
        description: "",
        cheque_no: "",
        debit_credit: "D",
        amount: 0,
        narrative: "",
        status: "A"
      }
    ])
  }

  // ── Master Lookups ──
  const [vendors, setVendors] = useState<LookupItem[]>([])
  const [approvedVouchers, setApprovedVouchers] = useState<ApprovedVoucherOption[]>([])
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([])
  const [accounts, setAccounts] = useState<{ code: string; name: string }[]>([])

  // ── Search Lookup Modal ──
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<string>("")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // ── Print Voucher Modal (2 Forms: APR270PT + APR272PT / PND3 / PND53) ──
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Apm270PrintPayload | null>(null)

  // ── Calculate Totals (Cost Amount, Discount, Prepaid, WHT, Net Payment) ──
  const totals = useMemo(() => {
    let gross = 0
    let discount = 0
    let prepaid = 0
    let wht = 0
    let net = 0

    subfileInvoices.forEach(inv => {
      if (inv.selected) {
        const payAmt = Number(inv.amount_to_pay || 0)
        const disc = Number(inv.discount || 0)
        const prep = Number(inv.prepaid || 0)
        const w = Number(inv.wht_amount || 0)
        const n = Math.max(0, payAmt - disc - prep - w)

        gross += payAmt
        discount += disc
        prepaid += prep
        wht += w
        net += n
      }
    })

    return {
      gross: Math.round(gross * 100) / 100,
      discount: Math.round(discount * 100) / 100,
      prepaid: Math.round(prepaid * 100) / 100,
      wht: Math.round(wht * 100) / 100,
      net: Math.round(net * 100) / 100,
    }
  }, [subfileInvoices])

  // ── Multi-Voucher GL Builder & Synchronization (Rule 45) ──
  // Per user instruction & AS/400 APM270 standard:
  // When multiple approval vouchers (reserved_no) exist in subfileInvoices,
  // do NOT collapse them into 1 lump-sum debit line.
  // Instead, generate separate GL debit & WHT lines grouped by each approval voucher (reserved_no),
  // preserving approval voucher account codes/names from GSKGT2 templates or existing inputs,
  // followed by a single balancing Credit to Bank/Cheque.
  const buildMultiVoucherGL = useCallback((
    invoices: InvoiceLine[],
    bankCode: string,
    chequeNo: string,
    bankList?: { code: string; name: string; full_label?: string; account_code?: string }[],
    existingGlLines?: GLEntry[],
    voucherTemplates?: Map<number, any[]>
  ): GLEntry[] => {
    const activeInvoices = invoices.filter(inv => inv.selected && (inv.amount_to_pay || 0) > 0)
    if (activeInvoices.length === 0) {
      return []
    }

    const resolvedBanks = bankList && bankList.length > 0 ? bankList : banks
    const resolvedTemplates = voucherTemplates || voucherGlTemplatesRef.current

    // Group by reserved_no preserving original order in subfileInvoices
    const voucherOrder: number[] = []
    const groups = new Map<number, {
      reserved_no: number
      dept_code: string
      gross: number
      wht: number
      net: number
    }>()

    activeInvoices.forEach(inv => {
      const rNo = Number(inv.reserved_no) || 0
      if (!groups.has(rNo)) {
        voucherOrder.push(rNo)
        groups.set(rNo, {
          reserved_no: rNo,
          dept_code: inv.dept_code || "01",
          gross: 0,
          wht: 0,
          net: 0
        })
      }
      const g = groups.get(rNo)!
      g.gross += Number(inv.amount_to_pay || 0)
      g.wht += Number(inv.wht_amount || 0)
      g.net += Number(inv.net_amount || 0)
    })

    const matchedBank = resolvedBanks.find(b => b.code === bankCode)
    const bankDesc = matchedBank ? matchedBank.name : "CU-ไทยพาณิชย์ 523-3-03824-6"
    const bankAccount = (matchedBank as any)?.account_code || (bankCode === "SCB" ? "0-2-13-10" : "0-2-11-10")

    const newEntries: GLEntry[] = []
    const usedExistingIndices = new Set<number>()

    voucherOrder.forEach(rNo => {
      const g = groups.get(rNo)!
      const rNoStr = formatDocNo6(rNo)
      const grossAmt = Math.round(g.gross * 100) / 100
      const whtAmt = Math.round(g.wht * 100) / 100
      const netAmt = Math.max(0, Math.round((grossAmt - whtAmt) * 100) / 100)

      const templateList = resolvedTemplates.get(rNo) || []
      const templateDebits = templateList.filter(t => (t.debit_credit || "D").toUpperCase() === "D")
      const templateBank = templateList.find(t => (t.debit_credit || "C").toUpperCase() === "C" && !((t.account_code || "").includes("2-1-31") || (t.narrative || "").includes("ภาษี")))

      // 1. Debit Line(s) for this voucher (Dr. เจ้าหนี้การค้า)
      if (templateDebits.length > 0) {
        const tmplTot = templateDebits.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
        templateDebits.forEach(t => {
          const lineAmt = tmplTot > 0 && templateDebits.length > 1
            ? Math.round((Number(t.amount || 0) / tmplTot) * grossAmt * 100) / 100
            : grossAmt

          newEntries.push({
            seq_no: newEntries.length + 1,
            line_no: newEntries.length + 1,
            prefix_code: t.prefix_code || `00-${g.dept_code || "01"}`,
            account_code: t.account_code || "5-3-01-00",
            account_name: t.account_name || "เจ้าหนี้การค้า-รถยนต์",
            description: t.description || t.account_name || "เจ้าหนี้การค้า",
            cheque_no: "",
            debit_credit: "D",
            amount: lineAmt,
            narrative: `${t.account_name || "เจ้าหนี้การค้า"} (ใบอนุมัติ #${rNoStr})`,
            status: "A"
          })
        })
      } else {
        // Standard Debit line
        newEntries.push({
          seq_no: newEntries.length + 1,
          line_no: newEntries.length + 1,
          prefix_code: `00-${g.dept_code || "01"}`,
          account_code: "5-3-01-00",
          account_name: "เจ้าหนี้การค้า",
          description: "เจ้าหนี้การค้า",
          cheque_no: "",
          debit_credit: "D",
          amount: grossAmt,
          narrative: `เจ้าหนี้การค้า (ใบอนุมัติ #${rNoStr})`,
          status: "A"
        })
      }

      // 2. WHT Line for this voucher if whtAmt > 0
      if (whtAmt > 0) {
        const templateWht = templateList.find(t => (t.debit_credit || "C").toUpperCase() === "C" && ((t.account_code || "").includes("2-1-31") || (t.narrative || "").includes("ภาษี")))
        newEntries.push({
          seq_no: newEntries.length + 1,
          line_no: newEntries.length + 1,
          prefix_code: templateWht?.prefix_code || "00-00",
          account_code: templateWht?.account_code || "2-1-31-00",
          account_name: templateWht?.account_name || "ภาษีเงินได้หัก ณ ที่จ่ายรอนำส่ง",
          description: templateWht?.description || "ภาษีเงินได้หัก ณ ที่จ่ายรอนำส่ง",
          cheque_no: "",
          debit_credit: "C",
          amount: whtAmt,
          narrative: `ภาษีหัก ณ ที่จ่าย (ใบอนุมัติ #${rNoStr})`,
          status: "A"
        })
      }

      // 3. Bank Credit Line for this voucher (Cr. ธนาคาร per approval voucher)
      if (netAmt > 0) {
        const currentBankAccount = (matchedBank as any)?.account_code || templateBank?.account_code || bankAccount
        const finalBankDesc = matchedBank?.name || templateBank?.account_name || bankDesc
        newEntries.push({
          seq_no: newEntries.length + 1,
          line_no: newEntries.length + 1,
          prefix_code: templateBank?.prefix_code || "00-00",
          account_code: currentBankAccount,
          account_name: finalBankDesc,
          description: finalBankDesc,
          cheque_no: chequeNo || templateBank?.cheque_no || "",
          debit_credit: "C",
          amount: netAmt,
          narrative: `${finalBankDesc} (ใบอนุมัติ #${rNoStr})`,
          status: "A"
        })
      }
    })

    // Preserve any custom user-added lines (fees, adjustments)
    const customLines = (existingGlLines || []).filter(gl => {
      const isApDebit = gl.debit_credit === "D" && (
        (gl.account_code || "").startsWith("5-3-") ||
        (gl.account_name || "").includes("เจ้าหนี้") ||
        (gl.narrative || "").includes("เจ้าหนี้") ||
        (gl.narrative || "").includes("ใบอนุมัติ")
      )
      if (isApDebit) return false

      const isWht = (gl.account_code || "").includes("2-1-31") ||
        (gl.account_name || "").includes("ภาษี") ||
        (gl.narrative || "").includes("ภาษี")
      if (isWht) return false

      const isBankCredit = gl.debit_credit === "C" &&
        ((gl.account_code || "").includes("0-2-") || (gl.account_code || "").includes("1-1-") ||
         (gl.account_name || "").includes("SCB") || (gl.account_name || "").includes("C/A") ||
         (gl.account_name || "").includes("CU-") || (gl.account_name || "").includes("ธนาคาร") ||
         (gl.cheque_no || "").length > 0)
      if (isBankCredit) return false

      return true
    })

    customLines.forEach(cl => {
      newEntries.push({
        ...cl,
        seq_no: newEntries.length + 1,
        line_no: newEntries.length + 1
      })
    })

    return newEntries.map((entry, idx) => ({
      ...entry,
      seq_no: idx + 1,
      line_no: idx + 1
    }))
  }, [])

  // ── Auto-regenerate GL distribution when Bank, Payment Amount, or Cheque No changes ──
  const updateAutoGL = useCallback((netAmount?: number, bank?: string, cheque?: string, payee?: string, whtAmount?: number) => {
    const targetBank = bank || formBankCode
    const targetCheque = cheque !== undefined ? cheque : formChequeNo
    setGlLines(prev => buildMultiVoucherGL(
      subfileInvoices,
      targetBank,
      targetCheque,
      banks,
      prev,
      voucherGlTemplatesRef.current
    ))
  }, [subfileInvoices, formBankCode, formChequeNo, banks, buildMultiVoucherGL])

  // Sync formPaymentAmount with totals.net and keep GL in balance per approval voucher
  useEffect(() => {
    if (viewMode === "form" && formStatus !== "I") {
      setFormPaymentAmount(totals.net)
      const activeInvs = subfileInvoices.filter(i => i.selected && (i.amount_to_pay || 0) > 0)
      if (activeInvs.length > 0) {
        setGlLines(prev => buildMultiVoucherGL(
          subfileInvoices,
          formBankCode,
          formChequeNo,
          banks,
          prev,
          voucherGlTemplatesRef.current
        ))
      } else {
        setGlLines([])
      }
    }
  }, [subfileInvoices, totals.net, formBankCode, formChequeNo, banks, viewMode, formStatus, buildMultiVoucherGL])

  // ── Fetch Payments List ──
  const fetchPayments = useCallback(async () => {
    setLoading(true)
    try {
      let url = `${API_BASE}/api/v1/disbursement/apm270c/payments?page_size=200`
      if (formCompany) url += `&company=${formCompany}`
      if (branchFilter !== "ALL") url += `&branch=${branchFilter}`
      const res = await fetch(url)
      if (res.ok) {
        const json = await res.json()
        const items: PaymentItem[] = json.items || []
        setPayments(items)
        if (items.length > 0 && !focusedKey) {
          setFocusedKey(getPaymentRowKey(items[0]))
        }
      }
    } catch (err) {
      console.error("Error fetching payments:", err)
    } finally {
      setLoading(false)
    }
  }, [formCompany, branchFilter, focusedKey])

  // ── Fetch Next Voucher No (BIKNB1 DOC_CODE 402) ──
  const fetchNextVoucherNo = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/next-voucher-no?company=${formCompany}&branch=${formBranch}`)
      if (res.ok) {
        const json = await res.json()
        if (json.next_voucher_no) {
          setFormPaymentNo(json.next_voucher_no)
        }
      }
    } catch (err) {
      console.error("Error fetching next voucher no:", err)
    }
  }, [formCompany, formBranch])

  // ── Fetch Lookups (Common lookups + approved vouchers) ──
  const fetchLookups = useCallback(async () => {
    try {
      // 1. Common disbursement lookups (banks, vendors, accounts)
      const resLookups = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/lookups`)
      if (resLookups.ok) {
        const d = await resLookups.json()
        if (d.banks && Array.isArray(d.banks)) {
          setBanks(d.banks.map((b: any) => ({ code: b.code, name: b.name || b.code })))
        }
        if (d.vendors && Array.isArray(d.vendors)) {
          setVendors(d.vendors.map((v: any) => ({
            code: v.code,
            name: v.name,
            extra: v.tax_id ? `เลขประจำตัวผู้เสียภาษี: ${v.tax_id}` : undefined
          })))
        }
        if (d.accounts && Array.isArray(d.accounts)) {
          setAccounts(d.accounts.map((a: any) => ({ code: a.code, name: a.name || a.code })))
        }
      }

      // 2. Approved vouchers list for lookup
      const resAppr = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/approved-vouchers?page_size=200`)
      if (resAppr.ok) {
        const jsonAppr = await resAppr.json()
        setApprovedVouchers(jsonAppr.items || [])
      }
    } catch (err) {
      console.error("Error fetching lookups:", err)
    }
  }, [])

  useEffect(() => {
    fetchPayments()
    fetchLookups()
  }, [fetchPayments, fetchLookups])

  // ── Fetch Vendor Details & Pending Approved Vouchers ──
  const fetchVendorApprovedVouchers = useCallback(async (vNo: string, targetVoucherNo?: number) => {
    if (!vNo || !vNo.trim()) return
    setLoadingSubfile(true)
    try {
      let url = `${API_BASE}/api/v1/disbursement/apm270c/vendors/${vNo.trim()}/approved-vouchers?company=${formCompany}&branch=${formBranch}`
      if (targetVoucherNo) {
        url += `&voucher_no=${targetVoucherNo}`
      }
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setFormVendorCode(data.vendor_code || vNo)
        if (data.vendor_name) setFormVendorName(data.vendor_name)
        if (data.tax_id) setFormTaxId(data.tax_id)
        if (data.address1) setFormAddress1(data.address1)
        if (data.address2) setFormAddress2(data.address2)
        if (data.bank_code) setFormBankCode(data.bank_code)
        if (data.bank_name) setFormBankName(data.bank_name)
        if (data.payin_type) setFormPayinType(data.payin_type)

        if (Array.isArray(data.approved_vouchers) && data.approved_vouchers.length > 0) {
          setFormRefApprovalNo(String(data.approved_vouchers[0].voucher_no))
        }

        if (data.gl_templates && typeof data.gl_templates === "object") {
          Object.entries(data.gl_templates).forEach(([vNoStr, glEntries]) => {
            if (Array.isArray(glEntries)) {
              voucherGlTemplatesRef.current.set(Number(vNoStr), glEntries)
            }
          })
        }

        if (Array.isArray(data.invoices) && data.invoices.length > 0) {
          // ในโหมดแก้ไข หรือมี targetVoucherNo ให้ติ๊กถูกทั้งหมดและใส่ยอดเงินเต็มจำนวน
          const shouldSelectAll = isEditMode || Boolean(formPaymentNo) || Boolean(targetVoucherNo)
          const mapped = data.invoices.map((inv: any, idx: number) => {
            const grossAmt = Number(inv.invoice_amount || inv.balance_amount || 0)
            const w = Number(inv.wht_amount || 0)
            const pay = shouldSelectAll ? grossAmt : 0
            const net = shouldSelectAll ? Math.max(0, grossAmt - w) : 0
            return {
              selected: shouldSelectAll,
              status: "A",
              seq_no: idx + 1,
              dept_code: inv.dept_code || "01",
              fiscal_year: inv.fiscal_year || 26,
              reserved_no: inv.reserved_no,
              reserved_date: inv.reserved_date || getTodayAS400Date(),
              invoice_no: inv.invoice_no,
              invoice_date: inv.invoice_date || getTodayAS400Date(),
              invoice_amount: grossAmt,
              balance_amount: grossAmt,
              amount_to_pay: pay,
              discount: 0,
              prepaid: 0,
              wht_amount: w,
              net_amount: net
            }
          })
          setSubfileInvoices(mapped)
          if (shouldSelectAll) {
            setGlLines(buildMultiVoucherGL(mapped, data.bank_code || formBankCode, formChequeNo))
          }
        } else {
          setSubfileInvoices([])
        }
      }
    } catch (err) {
      console.error("Error fetching vendor approved vouchers:", err)
    } finally {
      setLoadingSubfile(false)
    }
  }, [formCompany, formBranch, isEditMode, formPaymentNo, formBankCode, formChequeNo, buildMultiVoucherGL])

  // ── Toggle Invoice Selection Linked by เลขที่อนุมัติ (reserved_no) ──
  const toggleSelectByReservedNo = (targetReservedNo: number | string, clickedInv: InvoiceLine) => {
    const nextSelected = !clickedInv.selected
    setSubfileInvoices(prev => prev.map(inv => {
      // รายการที่มีเลขที่อนุมัติเดียวกัน จะต้องติ๊กถูกหรือยกเลิกติ๊กถูกพร้อมกัน
      if (String(inv.reserved_no) === String(targetReservedNo)) {
        const nextPayAmt = nextSelected
          ? (inv.amount_to_pay > 0 ? inv.amount_to_pay : inv.balance_amount)
          : 0
        const gross = nextPayAmt - (inv.discount || 0) - (inv.prepaid || 0)
        const net = Math.max(0, gross - (inv.wht_amount || 0))
        return {
          ...inv,
          selected: nextSelected,
          amount_to_pay: nextPayAmt,
          net_amount: net
        }
      }
      return inv
    }))
  }

  // ── Select All Invoices ──
  const handleSelectAllInvoices = () => {
    setSubfileInvoices(prev => prev.map(inv => {
      const nextPayAmt = inv.amount_to_pay > 0 ? inv.amount_to_pay : inv.balance_amount
      const gross = nextPayAmt - (inv.discount || 0) - (inv.prepaid || 0)
      const net = Math.max(0, gross - (inv.wht_amount || 0))
      return {
        ...inv,
        selected: true,
        amount_to_pay: nextPayAmt,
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
      net_amount: 0
    })))
  }

  // ── Update Row Amount / Discount / Prepaid ──
  const handleUpdateRowAmount = (seqNo: number, payAmt: number, disc: number = 0, prep: number = 0) => {
    setSubfileInvoices(prev => prev.map(inv => {
      if (inv.seq_no === seqNo) {
        const gross = payAmt - disc - prep
        const net = Math.max(0, gross - (inv.wht_amount || 0))
        return {
          ...inv,
          selected: payAmt > 0,
          amount_to_pay: payAmt,
          discount: disc,
          prepaid: prep,
          net_amount: net
        }
      }
      return inv
    }))
  }

  // ── Delete Row (คืนค่ากลับไปยัง pool เพื่อให้กดเพิ่มใหม่ได้) ──
  const handleDeleteRow = (targetInv: InvoiceLine) => {
    if (!targetInv || isCancelled) return
    const grossAmt = Number(targetInv.invoice_amount || targetInv.balance_amount || 0)
    const whtAmt = Number(targetInv.wht_amount || 0)

    setSubfileInvoices(prev => {
      const remaining = prev.filter(inv =>
        !(inv.seq_no === targetInv.seq_no && inv.reserved_no === targetInv.reserved_no && inv.invoice_no === targetInv.invoice_no)
      )
      return remaining.map((item, idx) => ({ ...item, seq_no: idx + 1 }))
    })

    setAvailablePendingVouchers(prev => {
      const itemKey = `${targetInv.reserved_no}_${targetInv.invoice_no}`
      const filtered = prev.filter(p => `${p.reserved_no}_${p.invoice_no}` !== itemKey)
      const updated = [
        ...filtered,
        {
          ...targetInv,
          selected: false,
          invoice_amount: grossAmt,
          balance_amount: grossAmt,
          amount_to_pay: grossAmt,
          discount: 0,
          prepaid: 0,
          net_amount: Math.max(0, grossAmt - whtAmt)
        }
      ]
      return updated.sort((a, b) => a.reserved_no - b.reserved_no || a.seq_no - b.seq_no)
    })
  }

  // ── Filtered Available Vouchers for Add Dialog (ไม่รวมรายการที่อยู่ในตารางแล้ว) ──
  const filteredAvailableVouchers = useMemo(() => {
    const currentKeys = new Set(subfileInvoices.map(s => `${s.reserved_no}_${s.invoice_no}`))
    const eligible = availablePendingVouchers.filter(a => !currentKeys.has(`${a.reserved_no}_${a.invoice_no}`))
    const sorted = [...eligible].sort((a, b) => a.reserved_no - b.reserved_no || a.seq_no - b.seq_no)
    if (!dialogSearchText.trim()) return sorted
    const q = dialogSearchText.trim().toLowerCase()
    return sorted.filter(inv =>
      String(inv.reserved_no).toLowerCase().includes(q) ||
      inv.invoice_no.toLowerCase().includes(q) ||
      inv.dept_code.toLowerCase().includes(q) ||
      (inv.reserved_date || "").includes(q) ||
      (inv.invoice_date || "").includes(q)
    )
  }, [availablePendingVouchers, subfileInvoices, dialogSearchText])

  const handleOpenAddVouchersDialog = async () => {
    setDialogSelectedVoucherKeys(new Set())
    setDialogSearchText("")

    const vendorCode = formVendorCode.trim()
    if (vendorCode) {
      setLoadingPendingVouchers(true)
      try {
        const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/vendors/${vendorCode}/approved-vouchers?company=${formCompany}&branch=${formBranch}`)
        if (res.ok) {
          const data = await res.json()
          if (data && Array.isArray(data.invoices)) {
            const currentKeys = new Set(subfileInvoices.map(s => `${s.reserved_no}_${s.invoice_no}`))
            const unlinked = data.invoices.filter((i: any) => !currentKeys.has(`${i.reserved_no}_${i.invoice_no}`))
            const mapped: InvoiceLine[] = unlinked.map((i: any, idx: number) => {
              const grossAmt = Number(i.invoice_amount ?? i.balance_amount ?? 0)
              const w = Number(i.wht_amount || 0)
              return {
                selected: false,
                status: "A",
                seq_no: i.seq_no || idx + 1,
                dept_code: i.dept_code || "01",
                fiscal_year: i.fiscal_year || 26,
                reserved_no: Number(i.reserved_no),
                reserved_date: i.reserved_date || getTodayAS400Date(),
                invoice_no: i.invoice_no || `INV-${i.reserved_no}`,
                invoice_date: i.invoice_date || getTodayAS400Date(),
                invoice_amount: grossAmt,
                balance_amount: grossAmt,
                amount_to_pay: grossAmt,
                discount: 0,
                prepaid: 0,
                wht_amount: w,
                net_amount: Math.max(0, grossAmt - w)
              }
            })

            setAvailablePendingVouchers(prev => {
              const poolMap = new Map<string, InvoiceLine>()
              prev.forEach(p => poolMap.set(`${p.reserved_no}_${p.invoice_no}`, p))
              mapped.forEach(m => {
                const k = `${m.reserved_no}_${m.invoice_no}`
                if (!poolMap.has(k) && !currentKeys.has(k)) {
                  poolMap.set(k, m)
                }
              })
              return Array.from(poolMap.values()).sort((a, b) => a.reserved_no - b.reserved_no || a.seq_no - b.seq_no)
            })
          }
        }
      } catch (err) {
        console.error("Error refreshing approved vouchers for add dialog:", err)
      } finally {
        setLoadingPendingVouchers(false)
      }
    }
    setAddVoucherDialogOpen(true)
  }

  const handleToggleDialogVoucher = (key: string) => {
    setDialogSelectedVoucherKeys(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleSelectAllDialogVouchers = (list: InvoiceLine[]) => {
    setDialogSelectedVoucherKeys(new Set(list.map(e => `${e.reserved_no}_${e.invoice_no}`)))
  }

  const handleDeselectAllDialogVouchers = () => {
    setDialogSelectedVoucherKeys(new Set())
  }

  const handleConfirmAddVouchers = () => {
    setDialogError("")
    if (dialogSelectedVoucherKeys.size === 0) {
      setDialogError("กรุณาเลือกรายการใบอนุมัติจ่ายอย่างน้อย 1 รายการเพื่อเพิ่มในใบจ่ายเงิน")
      return
    }

    const newlyAdded: InvoiceLine[] = []
    availablePendingVouchers.forEach(v => {
      const key = `${v.reserved_no}_${v.invoice_no}`
      if (dialogSelectedVoucherKeys.has(key)) {
        const grossAmt = Number(v.invoice_amount || v.balance_amount || 0)
        const w = Number(v.wht_amount || 0)
        newlyAdded.push({
          ...v,
          selected: true,
          status: "A",
          invoice_amount: grossAmt,
          balance_amount: grossAmt,
          amount_to_pay: grossAmt,
          discount: 0,
          prepaid: 0,
          wht_amount: w,
          net_amount: Math.max(0, grossAmt - w)
        })
      }
    })

    setSubfileInvoices(prev => {
      const combined = [...prev, ...newlyAdded]
      return combined.map((item, idx) => ({ ...item, seq_no: idx + 1 }))
    })

    setAvailablePendingVouchers(prev => prev.filter(p => !dialogSelectedVoucherKeys.has(`${p.reserved_no}_${p.invoice_no}`)))
    setAddVoucherDialogOpen(false)

    // Pre-fetch GL template for any newly added voucher not yet cached
    const newlyAddedVNos = Array.from(new Set(newlyAdded.map(v => Number(v.reserved_no))))
    newlyAddedVNos.forEach(async (vNo) => {
      if (!voucherGlTemplatesRef.current.has(vNo)) {
        try {
          const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/approved-vouchers/${vNo}/detail`)
          if (res.ok) {
            const data = await res.json()
            if (Array.isArray(data.gl_entries) && data.gl_entries.length > 0) {
              voucherGlTemplatesRef.current.set(vNo, data.gl_entries)
              setGlLines(prev => buildMultiVoucherGL(
                [...subfileInvoices, ...newlyAdded],
                formBankCode,
                formChequeNo,
                banks,
                prev,
                voucherGlTemplatesRef.current
              ))
            }
          }
        } catch (e) {
          console.error("Error loading GL template for voucher", vNo, e)
        }
      }
    })
  }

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
        if (data.narrative) setFormNarrative(data.narrative)

        let targetInvoices: InvoiceLine[] = []
        if (Array.isArray(data.invoices) && data.invoices.length > 0) {
          targetInvoices = data.invoices.map((inv: any, idx: number) => {
            const grossAmt = Number(inv.invoice_amount || inv.balance_amount || 0)
            const w = Number(inv.wht_amount || 0)
            const net = Math.max(0, grossAmt - w)
            return {
              selected: true,
              status: "A",
              seq_no: idx + 1,
              dept_code: inv.dept_code || "01",
              fiscal_year: inv.fiscal_year || 26,
              reserved_no: inv.reserved_no,
              reserved_date: inv.reserved_date || getTodayAS400Date(),
              invoice_no: inv.invoice_no,
              invoice_date: inv.invoice_date || getTodayAS400Date(),
              invoice_amount: grossAmt,
              balance_amount: grossAmt,
              amount_to_pay: grossAmt,
              discount: 0,
              prepaid: 0,
              wht_amount: w,
              net_amount: net
            }
          })
          setSubfileInvoices(targetInvoices)
        } else {
          const amt = data.approved_amount || 0
          targetInvoices = [
            {
              selected: true,
              seq_no: 1,
              dept_code: "01",
              fiscal_year: 26,
              reserved_no: Number(vNo),
              reserved_date: data.voucher_date || getTodayAS400Date(),
              invoice_no: `INV-${vNo}`,
              invoice_date: data.voucher_date || getTodayAS400Date(),
              invoice_amount: amt,
              balance_amount: amt,
              amount_to_pay: amt,
              discount: 0,
              prepaid: 0,
              wht_amount: 0.0,
              net_amount: amt
            }
          ]
          setSubfileInvoices(targetInvoices)
        }

        // Cache GL template from approval voucher and build multi-voucher GL
        const glList = Array.isArray(data.gl_entries) && data.gl_entries.length > 0 ? data.gl_entries : []
        if (glList.length > 0) {
          voucherGlTemplatesRef.current.set(Number(vNo), glList)
        } else {
          try {
            const vRes = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vouchers/${vNo}`)
            if (vRes.ok) {
              const vData = await vRes.json()
              if (Array.isArray(vData.gl_entries) && vData.gl_entries.length > 0) {
                voucherGlTemplatesRef.current.set(Number(vNo), vData.gl_entries)
              }
            }
          } catch (err) {
            console.error("Fallback GL fetch failed:", err)
          }
        }

        setGlLines(prev => buildMultiVoucherGL(
          targetInvoices,
          data.bank_code || formBankCode,
          formChequeNo,
          banks,
          prev,
          voucherGlTemplatesRef.current
        ))
      } else {
        setFormError(`ไม่พบข้อมูลใบอนุมัติการจ่ายเงินเลขที่ ${vNo}`)
      }
    } catch (err) {
      console.error("Error loading approved voucher:", err)
      setFormError("เกิดข้อผิดพลาดในการดึงข้อมูลใบอนุมัติการจ่ายเงิน")
    }
  }, [formChequeNo, formBankCode, banks, buildMultiVoucherGL])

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
    setFormBankName(banks.length > 0 ? banks[0].name : "CU-ไทยพาณิชย์ 523-3-03824-6")
    setFormChequeNo("")
    setFormChequeDate(getTodayAS400Date())
    setFormPaymentAmount(0)
    setFormNarrative("")
    setFormStatus("A")
    setSubfileInvoices([])
    setAvailablePendingVouchers([])
    setGlLines([])
    setFormTab("invoices")
    setViewMode("form")
  }

  // ── Open Detail / View Mode ──
  const handleOpenDetail = async (p: PaymentItem) => {
    setIsEditMode(true)
    setAvailablePendingVouchers([])
    setFocusedKey(getPaymentRowKey(p))
    setFormCompany(p.company_code || "99")
    setFormBranch(p.branch_code || "00")
    setFormPaymentNo(p.payment_no)
    setFormPaymentDate(p.payment_date_formatted || p.payment_date || getTodayAS400Date())
    setFormCashReceiptNo(p.cash_receipt_no || "")
    setFormRefApprovalNo(p.ref_approval_no ? String(p.ref_approval_no) : (p.ref_voucher_no ? String(p.ref_voucher_no) : ""))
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
    setFormChequeDate(p.cheque_date || p.cheque_date_formatted || p.payment_date_formatted || getTodayAS400Date())
    setFormPaymentAmount(p.net_amount || p.amount || 0)
    setFormNarrative(p.narrative || "")
    setFormStatus(p.status || "A")

    setLoadingSubfile(true)
    setFormError("")
    setErrorField("")
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm270c/payments/${p.payment_no}?branch_code=${p.branch_code}&company_code=${p.company_code}`)
      if (res.ok) {
        const json = await res.json()
        const resolvedStatus = (json.header?.status || p.status || "A").toUpperCase()
        setFormStatus(resolvedStatus)
        const resolvedRefApp = json.header?.ref_approval_no || p.ref_approval_no || ""
        if (resolvedRefApp) {
          setFormRefApprovalNo(String(resolvedRefApp))
        }

        const headerChq = json.header?.cheque_no !== undefined && json.header?.cheque_no !== null
          ? String(json.header.cheque_no)
          : (p.cheque_no || "")
        setFormChequeNo(headerChq)

        if (json.header?.cheque_date) {
          setFormChequeDate(String(json.header.cheque_date))
        } else if (p.cheque_date || p.cheque_date_formatted) {
          setFormChequeDate(p.cheque_date || p.cheque_date_formatted || "")
        }

        let mappedInvoices: InvoiceLine[] = []
        if (json.invoices && json.invoices.length > 0) {
          mappedInvoices = json.invoices.map((inv: any, idx: number) => {
            const grossAmt = Number(inv.invoice_amount ?? inv.amount_to_pay ?? inv.amount ?? p.net_amount)
            const wAmt = Number(inv.wht_amount || 0)
            return {
              selected: true,
              status: resolvedStatus === "I" ? "I" : (inv.status || "A"),
              seq_no: inv.seq_no || idx + 1,
              dept_code: inv.department || inv.dept_code || "01",
              fiscal_year: inv.fiscal_year || 26,
              reserved_no: inv.reserved_no || Number(resolvedRefApp) || p.payment_no,
              reserved_date: inv.reserved_date || inv.invoice_date || p.payment_date,
              invoice_no: inv.invoice_no || (json.header?.ref_invoice_no) || `INV-${p.payment_no}`,
              invoice_date: inv.invoice_date || p.payment_date,
              invoice_amount: grossAmt,
              balance_amount: grossAmt,
              amount_to_pay: Number(inv.amount_to_pay ?? grossAmt),
              discount: 0,
              prepaid: 0,
              wht_amount: wAmt,
              net_amount: Number(inv.net_amount ?? Math.max(0, grossAmt - wAmt))
            }
          })
          setSubfileInvoices(mappedInvoices)
        } else {
          const resolvedAppNo = Number(resolvedRefApp) || p.payment_no
          mappedInvoices = [
            {
              selected: true,
              seq_no: 1,
              dept_code: "01",
              fiscal_year: 26,
              reserved_no: resolvedAppNo,
              reserved_date: p.payment_date,
              invoice_no: json.header?.ref_invoice_no || p.ref_invoice_no || `INV-${p.payment_no}`,
              invoice_date: p.payment_date,
              invoice_amount: Number(p.net_amount || p.amount || 0),
              balance_amount: Number(p.net_amount || p.amount || 0),
              amount_to_pay: Number(p.net_amount || p.amount || 0),
              discount: 0,
              prepaid: 0,
              wht_amount: Number(p.wht_amount || 0),
              net_amount: Number(p.net_amount || p.amount || 0)
            }
          ]
          setSubfileInvoices(mappedInvoices)
        }

        if (json.gl_entries && json.gl_entries.length > 0) {
          setGlLines(json.gl_entries.map((g: any, idx: number) => ({
            seq_no: g.seq_no || idx + 1,
            line_no: g.line_no || idx + 1,
            prefix_code: g.prefix_code || "00-00",
            account_code: g.account_code || "",
            account_name: g.account_name || g.narrative || "",
            description: g.description || g.narrative || g.account_name || "",
            cheque_no: g.cheque_no || (g.debit_credit === "C" ? headerChq : ""),
            debit_credit: (g.debit_credit || "D").toUpperCase(),
            amount: Number(g.amount || (g.debit_credit === "D" ? g.debit : g.credit) || 0),
            narrative: g.narrative || g.account_name || "",
            status: resolvedStatus === "I" ? "I" : (g.status || "A")
          })))
        } else {
          setGlLines(buildMultiVoucherGL(mappedInvoices, p.bank_code || formBankCode, headerChq))
        }
      }
    } catch (err) {
      console.error("Error fetching payment detail:", err)
    } finally {
      setLoadingSubfile(false)
    }

    setFormTab("invoices")
    setViewMode("form")
  }

  // ── Return to List Mode ──
  const handleReturnToList = () => {
    setViewMode("list")
    fetchPayments()
  }

  // ── F5 Restore / Reset Form Action ──
  const executeF5Reset = () => {
    if (isEditMode && formPaymentNo) {
      const found = payments.find(p => p.payment_no === formPaymentNo)
      if (found) {
        handleOpenDetail(found)
      } else {
        handleOpenDetail({
          payment_no: formPaymentNo,
          company_code: formCompany,
          branch_code: formBranch,
          payment_date: formPaymentDate,
          amount: 0,
          net_amount: 0,
          status: formStatus
        } as any)
      }
      setAvailablePendingVouchers([])
    } else {
      handleOpenCreate()
    }
  }

  const handleF5Reset = () => {
    if (isCancelled) return
    setResetDialogOpen(true)
  }

  // ── F1 Write ลงบัญชี / Save Payment (Enter) ──
  const handleSavePayment = async () => {
    if (isCancelled) return
    setFormError("")
    setErrorField("")
    if (!formPaymentNo) {
      setFormError("กรุณาระบุเลขที่ใบจ่ายเงิน")
      setErrorField("payment_no")
      return
    }
    if (!formVendorCode.trim()) {
      setFormError("กรุณาระบุผู้จำหน่าย / เจ้าหนี้")
      setErrorField("vendor_code")
      return
    }
    if (totals.net <= 0) {
      setFormError("ยอดจ่ายสุทธิต้องมากกว่า 0.00 บาท")
      return
    }
    if (formPaymentType === "3" && !formChequeNo.trim()) {
      setFormError("กรุณาระบุเลขที่เช็ค สำหรับการจ่ายเงินด้วยเช็ค")
      setErrorField("cheque_no")
      return
    }
    if (formChequeNo.trim().length > 8) {
      setFormError("เลขที่เช็คต้องไม่เกิน 8 ตัวอักษร")
      setErrorField("cheque_no")
      return
    }

    // Check GL balance
    const totalDebit = glLines.filter(g => g.debit_credit === "D").reduce((s, g) => s + g.amount, 0)
    const totalCredit = glLines.filter(g => g.debit_credit === "C").reduce((s, g) => s + g.amount, 0)
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      setFormError(`การลงบัญชีไม่สมดุล (เดบิต ${formatCurrency(totalDebit)} / เครดิต ${formatCurrency(totalCredit)} / ผลต่าง ${formatCurrency(Math.abs(totalDebit - totalCredit))})`)
      return
    }

    const selectedInvs = subfileInvoices.filter(i => i.selected)

    setSubmitting(true)
    try {
      const payload = {
        company_code: formCompany,
        branch_code: formBranch,
        payment_no: formPaymentNo,
        payment_date: formPaymentDate,
        ref_approval_no: formRefApprovalNo || undefined,
        voucher_no: formRefApprovalNo || (selectedInvs[0]?.reserved_no ? String(selectedInvs[0].reserved_no) : undefined),
        cash_receipt_no: formCashReceiptNo || "",
        payin_type: formPayinType,
        payment_type: formPaymentType,
        bank_code: formBankCode,
        cheque_no: formChequeNo || undefined,
        cheque_date: formChequeDate || undefined,
        vendor_code: formVendorCode,
        payee_name: formVendorName,
        payment_amount: totals.gross,
        wht_amount: totals.wht,
        net_amount: totals.net,
        narrative: formNarrative || `จ่ายชำระ ${formVendorName}`,
        invoices: selectedInvs.map((inv, idx) => ({
          seq_no: idx + 1,
          dept_code: inv.dept_code,
          fiscal_year: inv.fiscal_year,
          reserved_no: inv.reserved_no,
          reserved_date: inv.reserved_date,
          invoice_no: inv.invoice_no,
          invoice_date: inv.invoice_date,
          invoice_amount: inv.invoice_amount,
          balance_amount: inv.balance_amount,
          amount_to_pay: inv.amount_to_pay,
          discount: inv.discount || 0,
          prepaid: inv.prepaid || 0,
          wht_amount: inv.wht_amount,
          net_amount: inv.net_amount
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
        const resData = await res.json().catch(() => ({}))
        const savedNo = resData.payment_no || formPaymentNo
        setListNotice(`บันทึกใบจ่ายเงินเลขที่ #${formatDocNo6(savedNo)} เรียบร้อยแล้ว (ยอดจ่ายสุทธิ ${formatCurrency(totals.net)} บาท)`)
        handleOpenPrintPreview({
          payment_no: savedNo,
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
          total_amount: totals.gross,
          total_tax: totals.wht,
          net_amount: totals.net,
          narrative: formNarrative
        })
        handleReturnToList()
      } else {
        const errorText = await res.text().catch(() => "")
        let errorDetail = `ไม่สามารถบันทึกข้อมูลได้ (${res.status})`
        try {
          const errJson = JSON.parse(errorText)
          errorDetail = errJson.detail || errJson.message || errorDetail
        } catch {
          if (errorText) errorDetail = errorText
        }
        setFormError(errorDetail)
      }
    } catch (err: any) {
      console.error("Error saving payment:", err)
      setFormError(`เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์: ${err?.message || err}`)
    } finally {
      setSubmitting(false)
    }
  }

  // ── Open Print Preview Dialog (APR270PT + APR272PT / PND3 / PND53) ──
  const handleOpenPrintPreview = async (p: PaymentItem) => {
    let hdr: any = p
    let invList: any[] = subfileInvoices.filter(i => i.selected)
    let glList: any[] = glLines

    if (p.payment_no) {
      try {
        const res = await fetch(
          `${API_BASE}/api/v1/disbursement/apm270c/payments/${p.payment_no}?company=${p.company_code || formCompany || "99"}&branch=${p.branch_code || formBranch || "00"}`
        )
        if (res.ok) {
          const det = await res.json()
          if (det.header) hdr = { ...p, ...det.header }
          if (Array.isArray(det.invoices) && det.invoices.length > 0) invList = det.invoices
          if (Array.isArray(det.gl_entries) && det.gl_entries.length > 0) glList = det.gl_entries
        }
      } catch (e) {
        console.error("Failed to fetch payment print detail:", e)
      }
    }

    const ptCode = hdr.payment_type || "3"
    const ptName = ptCode === "1" ? "เงินสด" : ptCode === "2" ? "ดร๊าฟ" : ptCode === "3" ? "เช็ค" : "อื่นๆ"
    const grossAmt = Number(hdr.gross_amount || totals.gross || hdr.amount || hdr.net_amount || 0)
    const whtAmt = Number(hdr.wht_amount ?? totals.wht ?? 0)
    const netAmt = Number(hdr.net_amount || totals.net || Math.max(0, grossAmt - whtAmt))

    const payload: Apm270PrintPayload = {
      payment_no: Number(hdr.payment_no || 0),
      doc_no: `RY-${formatDocNo6(hdr.payment_no)}`,
      payment_date: hdr.payment_date_formatted || hdr.payment_date || "",
      payment_type: ptCode,
      payment_type_name: ptName,
      payin_type: hdr.payin_type || formPayinType || "L",
      bank_code: hdr.bank_code || "",
      bank_name: hdr.bank_name || "",
      cheque_no: hdr.cheque_no || "",
      cheque_date: hdr.cheque_date || hdr.payment_date || "",
      vendor_code: hdr.vendor_code || "",
      payee_name: hdr.payee_name || hdr.vendor_name || "",
      tax_id: hdr.tax_id || "",
      address: [hdr.address1, hdr.address2].filter(Boolean).join(" "),
      narrative: hdr.narrative || `จ่ายชำระ ${hdr.payee_name || hdr.vendor_name || ""}`,
      gross_amount: grossAmt,
      wht_amount: whtAmt,
      net_amount: netAmt,
      tax_model: (hdr.tax_model || "B").toUpperCase(),
      wht_type_code: hdr.wht_type_code || "",
      wht_type_name: hdr.wht_type_name || "ค่าบริการ / ค่าจ้าง",
      wht_rate: Number(hdr.wht_rate || 0),
      wht_base_amount: Number(hdr.wht_base_amount || grossAmt),
      invoices: invList.map((inv, idx) => ({
        seq_no: idx + 1,
        reserved_no: Number(inv.reserved_no || hdr.ref_approval_no || 0),
        reserved_date: inv.reserved_date || hdr.payment_date || "",
        invoice_no: inv.invoice_no || `INV-${inv.reserved_no || idx + 1}`,
        invoice_date: inv.invoice_date || "",
        department: inv.department || inv.dept_code || "01",
        amount: Number(inv.amount_to_pay ?? inv.invoice_amount ?? 0),
        wht_amount: Number(inv.wht_amount || 0),
        net_amount: Number(inv.net_amount ?? inv.balance_amount ?? 0),
      })),
      gl_entries: glList.map((g, idx) => ({
        seq_no: idx + 1,
        prefix_code: g.prefix_code || "00-00",
        account_code: g.account_code || "",
        account_name: g.account_name || "",
        debit_credit: g.debit_credit || (g.debit > 0 ? "D" : "C"),
        amount: Number(g.amount || g.debit || g.credit || 0),
        cheque_no: g.cheque_no || "",
        narrative: g.narrative || g.description || g.account_name || "",
      })),
    }
    setPrintData(payload)
    setPrintOpen(true)
  }

  // ── Cancel / Delete Payment (F4 — รองรับทั้งหน้ารายการและในหน้าฟอร์มแก้ไข) ──
  const handleDeletePayment = () => {
    if (viewMode === "form") {
      if (!isEditMode || !formPaymentNo || isCancelled) return
      setCancelDialogOpen(true)
    } else {
      if (!focusedPayment || focusedPayment.status === "I") return
      setCancelDialogOpen(true)
    }
  }

  const handleConfirmCancelPayment = async () => {
    const targetNo = viewMode === "form" ? formPaymentNo : focusedPayment?.payment_no
    const targetBranch = viewMode === "form" ? formBranch : (focusedPayment?.branch_code || "00")
    const targetCompany = viewMode === "form" ? formCompany : (focusedPayment?.company_code || "99")
    if (!targetNo) return

    setCancelling(true)
    setFormError("")
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/disbursement/apm270c/payments/${targetNo}?branch_code=${targetBranch}&company_code=${targetCompany}`,
        { method: "DELETE" }
      )
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.detail || "ไม่สามารถยกเลิกใบจ่ายเงินได้")
      }
      setCancelDialogOpen(false)
      setListNotice(`ยกเลิกใบจ่ายเงินเลขที่ #${formatDocNo6(targetNo)} และคืนค่าใบอนุมัติเรียบร้อยแล้ว`)
      await fetchPayments()
      if (viewMode === "form") {
        await handleOpenDetail({
          payment_no: targetNo,
          company_code: targetCompany,
          branch_code: targetBranch,
          payment_date: formPaymentDate,
          payment_date_formatted: formPaymentDate,
          ref_voucher_no: formRefApprovalNo,
          vendor_code: formVendorCode,
          vendor_name: formVendorName,
          payee_name: formVendorName,
          bank_code: formBankCode,
          bank_name: formBankName,
          cheque_no: formChequeNo,
          cheque_date: formChequeDate,
          total_amount: totals.gross,
          total_tax: totals.wht,
          net_amount: totals.net,
          status: "I"
        })
      }
    } catch (e: any) {
      setCancelDialogOpen(false)
      if (viewMode === "form") {
        setFormError(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
      } else {
        setListNotice(e.message || "เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
      }
    } finally {
      setCancelling(false)
    }
  }

  // ── Open Vendor Lookup Dialog (F2/F4) ──
  const openVendorLookup = () => {
    setLookupItems(vendors)
    setLookupTitle("ค้นหารหัสผู้จำหน่าย / เจ้าหนี้")
    setLookupTargetField("vendor_code")
    setLookupOpen(true)
  }

  // ── Open Bank Lookup Dialog ──
  const openBankLookup = () => {
    setLookupItems(banks.map(b => ({ code: b.code, name: b.name })))
    setLookupTitle("ค้นหารหัสธนาคาร (F4 Lookups — SFLBNK)")
    setLookupTargetField("bank_code")
    setLookupOpen(true)
  }

  // ── Filtered & Paginated Payments ──
  const filteredPayments = useMemo(() => {
    return payments.filter(p => {
      if (vendorFilter.trim()) {
        const vf = vendorFilter.trim().toLowerCase()
        const matchCode = (p.vendor_code || "").toLowerCase().includes(vf)
        const matchName = (p.payee_name || p.vendor_name || "").toLowerCase().includes(vf)
        const matchDoc = String(p.payment_no).includes(vf) || (p.ref_approval_no && String(p.ref_approval_no).includes(vf))
        const matchBank = (p.bank_code || "").toLowerCase().includes(vf)
        const matchCheque = (p.cheque_no || "").toLowerCase().includes(vf)
        if (!matchCode && !matchName && !matchDoc && !matchBank && !matchCheque) return false
      }
      if (dateFrom) {
        const dFrom = toDateComparable(dateFrom)
        const pDate = toDateComparable(p.payment_date_formatted || p.payment_date)
        if (pDate < dFrom) return false
      }
      if (dateTo) {
        const dTo = toDateComparable(dateTo)
        const pDate = toDateComparable(p.payment_date_formatted || p.payment_date)
        if (pDate > dTo) return false
      }
      if (searchQuery.trim()) {
        const sq = searchQuery.trim().toLowerCase()
        const matchAny =
          String(p.payment_no).includes(sq) ||
          formatDocNo6(p.payment_no).includes(sq) ||
          String(p.ref_approval_no || "").toLowerCase().includes(sq) ||
          (p.vendor_code || "").toLowerCase().includes(sq) ||
          (p.payee_name || p.vendor_name || "").toLowerCase().includes(sq) ||
          (p.bank_code || "").toLowerCase().includes(sq) ||
          (p.bank_name || "").toLowerCase().includes(sq) ||
          (p.cheque_no || "").toLowerCase().includes(sq)
        if (!matchAny) return false
      }
      const stMode = statusFilter.toUpperCase()
      if (stMode !== "ALL") {
        if (stMode === "A" && p.status === "I") return false
        if (stMode === "I" && p.status !== "I") return false
      }
      if (branchFilter !== "ALL" && p.branch_code !== branchFilter) return false
      return true
    })
  }, [payments, vendorFilter, searchQuery, dateFrom, dateTo, statusFilter, branchFilter])

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE))
  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPayments.slice(start, start + PAGE_SIZE)
  }, [filteredPayments, page])

  const totalSumNet = useMemo(() => {
    return filteredPayments
      .filter(cur => cur.status !== "I")
      .reduce((acc, cur) => acc + (cur.net_amount || cur.total_amount || 0), 0)
  }, [filteredPayments])

  // ── Export to Excel ──
  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "APM270C",
      reportTitle: "รายงานการจัดทำใบจ่ายเงินผ่านใบอนุมัติ (Payment Voucher Process)",
      params: {
        "สาขา": branchFilter === "ALL" ? "ทุกสาขา" : branchFilter,
        "ผู้รับเงิน/เจ้าหนี้": vendorFilter ? vendorFilter : "ทั้งหมด",
        "ช่วงวันที่": dateFrom || dateTo ? `${dateFrom} ถึง ${dateTo}` : "ทั้งหมด",
      },
      headers: [
        "เลขที่ใบจ่ายเงิน", "วันที่", "รหัสผู้รับเงิน", "ชื่อผู้รับเงิน", "อ้างอิงใบอนุมัติ", 
        "ธนาคาร", "เลขที่เช็ค", "ยอดรวม", "หัก ณ ที่จ่าย", "ยอดจ่ายสุทธิ", "สถานะ"
      ],
      rows: filteredPayments.map(v => [
        formatDocNo6(v.payment_no),
        v.payment_date_formatted || v.payment_date,
        v.vendor_code,
        v.payee_name || v.vendor_name,
        v.ref_approval_no || "-",
        v.bank_code,
        v.cheque_no || "-",
        v.total_amount,
        v.wht_amount || 0,
        v.net_amount,
        v.status === "A" ? "ปกติ" : "ยกเลิก"
      ]),
      summary: {
        "ยอดเงินจ่ายสุทธิรวมทั้งสิ้น": totalSumNet
      }
    })
  }

  // ── Keyboard Shortcuts ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenCreate()
        } else if (!isCancelled) {
          handleSavePayment()
        }
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") {
          handleReturnToList()
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F4") {
        if (viewMode === "list" || (viewMode === "form" && isEditMode && !isCancelled)) {
          e.preventDefault()
          handleDeletePayment()
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "form") {
          handleF5Reset()
        } else if (focusedPayment) {
          handleOpenDetail(focusedPayment)
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "form") {
          if (formPaymentNo) {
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
              total_amount: totals.gross,
              total_tax: totals.wht,
              net_amount: totals.net,
              narrative: formNarrative
            })
          }
        } else if (focusedPayment) {
          handleOpenPrintPreview(focusedPayment)
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") {
          handleReturnToList()
        } else {
          fetchPayments()
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [viewMode, formPaymentNo, formPaymentDate, totals, glLines, subfileInvoices, focusedPayment, router, fetchPayments])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: รายการใบสำคัญจ่าย (List Mode matching APM260 / APM110 Gold Standard)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Header Card (Matching APM260 Image 1) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    จัดทำใบจ่ายเงินผ่านใบอนุมัติ (APM270C — Process Payment Reserved P/V)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-blue-600 bg-blue-500/10 border-blue-500/30">
                    APM270C
                  </Badge>
                  <Badge variant="secondary" className="text-[11px] font-normal text-slate-600 bg-slate-100 dark:bg-slate-800">
                    บริษัท 99 | สาขา 00
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{filteredPayments.length}</strong> รายการ · ยอดเงินจ่ายสุทธิรวมทั้งสิ้น <strong className="font-mono text-blue-600 dark:text-blue-400">{formatCurrency(totalSumNet)}</strong> บาท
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

          {/* Filter Bar (2 Rows matching APM260 Image 1) */}
          <div className="bg-card border-b border-border p-3 shrink-0 space-y-2">
            {/* Filter Row 1 */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">บริษัท:</span>
                <select
                  value={formCompany}
                  onChange={(e) => setFormCompany(e.target.value)}
                  className="h-7 text-xs border border-border rounded px-2 bg-background font-medium"
                >
                  <option value="99">99 — บ.ระยองอีซูซุเซลส์ จก.</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">สาขา:</span>
                <select
                  value={branchFilter}
                  onChange={(e) => {
                    setBranchFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs border border-border rounded px-2 bg-background font-medium"
                >
                  <option value="ALL">-- ทุกสาขา --</option>
                  <option value="00">00 — สำนักงานใหญ่</option>
                  <option value="01">01 — สาขาเมืองระยอง</option>
                  <option value="02">02 — สาขาแกลง</option>
                  <option value="03">03 — สาขาบ้านฉาง</option>
                  <option value="04">04 — สาขาปลวกแดง</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">แผนก:</span>
                <select
                  value={deptFilter}
                  onChange={(e) => {
                    setDeptFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs border border-border rounded px-2 bg-background"
                >
                  <option value="ALL">ทุกแผนก (ALL)</option>
                  <option value="01">01 — บริหาร/สำนักงาน</option>
                  <option value="02">02 — การเงินและบัญชี</option>
                  <option value="11">11 — ขายรถยนต์</option>
                  <option value="12">12 — ศูนย์บริการ</option>
                  <option value="13">13 — คลังอะไหล่</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">สถานะ:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-7 text-xs border border-border rounded px-2 bg-background font-medium"
                >
                  <option value="all">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
            </div>

            {/* Filter Row 2 */}
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">ช่วงวันที่:</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={dateFrom}
                    onChange={(val) => {
                      setDateFrom(val)
                      setPage(1)
                    }}
                    placeholder="จาก วันที่"
                  />
                </div>
                <span className="text-muted-foreground text-xs">ถึง</span>
                <div className="w-28">
                  <AS400DatePicker
                    value={dateTo}
                    onChange={(val) => {
                      setDateTo(val)
                      setPage(1)
                    }}
                    placeholder="ถึง วันที่"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground shrink-0 text-xs">รหัสผู้รับ/เจ้าหนี้:</span>
                <Input
                  value={vendorFilter}
                  onChange={(e) => {
                    setVendorFilter(e.target.value)
                    setPage(1)
                  }}
                  placeholder="รหัส เช่น 30001"
                  className="h-7 w-28 text-xs font-mono font-bold"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLookupItems(vendors)
                    setLookupTitle("ค้นหารหัสผู้จำหน่าย / เจ้าหนี้")
                    setLookupTargetField("filter_vendor")
                    setLookupOpen(true)
                  }}
                  className="h-7 px-2 text-xs text-blue-600 gap-1"
                >
                  <Search className="h-3 w-3" /> F2 ค้นหา
                </Button>
              </div>

              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่ใบจ่าย, เลขที่อนุมัติ, ชื่อผู้รับเงิน, ธนาคาร, เช็ค..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  className="pl-8 h-7 text-xs bg-background border-border"
                />
              </div>
            </div>
          </div>

          {/* Table Container (flex-1 overflow-auto) Matching APM260 Image 1 */}
          <div className="flex-1 min-h-0 overflow-auto bg-card">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-[11px] font-mono border-b border-border shadow-xs">
                <TableRow className="divide-x divide-slate-200 dark:divide-slate-700">
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-16 text-center">สถานะ</TableHead>
                  <TableHead className="w-24 text-center font-bold">เลขที่ใบจ่ายเงิน</TableHead>
                  <TableHead className="w-24 text-center font-bold text-amber-700 dark:text-amber-400">ใบอนุมัติจ่าย</TableHead>
                  <TableHead className="w-20 text-center">วันที่</TableHead>
                  <TableHead className="w-20 text-center">รหัสผู้รับ</TableHead>
                  <TableHead className="min-w-[180px]">ชื่อผู้รับเงิน / เจ้าหนี้</TableHead>
                  <TableHead className="w-32">ธนาคาร / เช็ค</TableHead>
                  <TableHead className="w-24 text-right">ยอดเงินรวม</TableHead>
                  <TableHead className="w-20 text-right">หัก ณ ที่จ่าย</TableHead>
                  <TableHead className="w-24 text-right font-bold text-blue-700 dark:text-blue-300">ยอดจ่ายสุทธิ</TableHead>
                  <TableHead className="w-16 text-center">จัดการ</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody className="text-xs divide-y divide-border font-mono">
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
                      <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                      กำลังดึงข้อมูลใบจ่ายเงินจาก BIKRT1 / BIKRT3...
                    </TableCell>
                  </TableRow>
                ) : paginatedPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={12} className="h-32 text-center text-muted-foreground">
                      ไม่พบข้อมูลใบสำคัญจ่ายตามเงื่อนไขที่กำหนด
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedPayments.map((p, idx) => {
                    const rowKey = getPaymentRowKey(p)
                    const isFocused = rowKey === focusedKey
                    const isCancelled = p.status === "I"
                    const gross = p.total_amount || p.gross_amount || p.net_amount || 0
                    const wht = p.wht_amount || p.total_tax || 0
                    const net = p.net_amount || p.amount || (gross - wht)

                    return (
                      <TableRow
                        key={rowKey}
                        onClick={() => setFocusedKey(rowKey)}
                        onDoubleClick={() => handleOpenDetail(p)}
                        className={cn(
                          "cursor-pointer transition-colors divide-x divide-slate-100 dark:divide-slate-800",
                          isFocused ? "bg-blue-50/70 dark:bg-blue-950/40" : "hover:bg-muted/40",
                          isCancelled && "opacity-60 bg-slate-50/30"
                        )}
                        title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F5)"
                      >
                        {/* 1. Sequence */}
                        <TableCell className="text-center text-muted-foreground py-1.5">
                          {isFocused ? (
                            <span className="text-blue-600 font-bold">-</span>
                          ) : (
                            (page - 1) * PAGE_SIZE + idx + 1
                          )}
                        </TableCell>

                        {/* 2. Status Badge */}
                        <TableCell className="text-center py-1.5">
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
                        <TableCell className="text-center font-mono font-bold text-blue-600 dark:text-blue-400 py-1.5">
                          {formatDocNo6(p.payment_no)}
                        </TableCell>

                        {/* 4. Approval Voucher No */}
                        <TableCell className="text-center font-mono font-bold text-amber-600 dark:text-amber-400 py-1.5">
                          {p.ref_approval_no ? formatDocNo6(p.ref_approval_no) : (p.ref_voucher_no ? formatDocNo6(p.ref_voucher_no) : "-")}
                        </TableCell>

                        {/* 4. Date */}
                        <TableCell className="text-center font-mono text-slate-600 dark:text-slate-300 py-1.5">
                          {p.payment_date_formatted || p.payment_date}
                        </TableCell>

                        {/* 5. Vendor Code */}
                        <TableCell className="text-center font-mono font-medium text-slate-800 dark:text-slate-200 py-1.5">
                          {p.vendor_code}
                        </TableCell>

                        {/* 6. Vendor Name */}
                        <TableCell className="font-medium text-slate-800 dark:text-slate-200 py-1.5 truncate max-w-[220px]">
                          {p.payee_name || p.vendor_name}
                        </TableCell>

                        {/* 7. Bank / Cheque */}
                        <TableCell className="py-1.5 text-slate-600 dark:text-slate-300">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-800 dark:text-slate-200">{p.bank_name || p.bank_code || "-"}</span>
                            {p.cheque_no && (
                              <span className="font-mono text-[10px] text-slate-500">
                                เช็ค: {p.cheque_no} {p.cheque_date ? `(${p.cheque_date})` : ""}
                              </span>
                            )}
                          </div>
                        </TableCell>

                        {/* 8. Gross Amount */}
                        <TableCell className="text-right font-mono py-1.5 text-slate-700 dark:text-slate-300">
                          {formatCurrency(gross)}
                        </TableCell>

                        {/* 9. WHT Amount */}
                        <TableCell className="text-right font-mono py-1.5 text-amber-700 dark:text-amber-400">
                          {formatCurrency(wht)}
                        </TableCell>

                        {/* 10. Net Amount */}
                        <TableCell className="text-right font-mono font-bold text-blue-700 dark:text-blue-300 py-1.5">
                          {formatCurrency(net)}
                        </TableCell>

                        {/* 11. Actions */}
                        <TableCell className="text-center py-1.5">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenPrintPreview(p)
                              }}
                              className="h-6 w-6 p-0 text-slate-500 hover:text-indigo-600"
                              title="พิมพ์ใบสำคัญจ่าย (F8)"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleOpenDetail(p)
                              }}
                              className="h-6 w-6 p-0 text-slate-500 hover:text-blue-600"
                              title="แก้ไข / ดูรายละเอียด (F5)"
                            >
                              <Eye className="h-3.5 w-3.5" />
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

          {/* Footer Pagination & Action Bar (Matching APM260 Image 1) */}
          <div className="border-t bg-card shrink-0">
            {/* Pagination Row */}
            <div className="flex items-center justify-between px-4 py-1.5 border-b border-border/40 text-[11px]">
              <div className="flex items-center gap-4">
                <span className="text-muted-foreground">
                  ทั้งหมด: <strong className="text-foreground font-mono">{filteredPayments.length.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                  {totalSumNet > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดเงินจ่ายสุทธิรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumNet)}</strong> บาท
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

            {/* Pinned Action Buttons (Single-row invariant per Rule 39) */}
            <div className="shrink-0 flex items-center justify-between px-4 py-2 bg-slate-50/80 dark:bg-slate-900/50 border-t border-border overflow-x-auto whitespace-nowrap">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  onClick={handleOpenCreate}
                  className="h-7 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shadow-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  จัดทำใบจ่ายเงินใหม่ (F1)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleOpenPrintPreview(focusedPayment)}
                  className="h-7 text-xs gap-1 text-slate-700 dark:text-slate-300"
                >
                  <Printer className="h-3.5 w-3.5 text-indigo-500" />
                  พิมพ์เอกสาร (F8)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  className="h-7 text-xs gap-1 text-slate-700 dark:text-slate-300"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  ส่งออก Excel (.csv)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={fetchPayments}
                  className="h-7 text-xs gap-1 text-slate-700 dark:text-slate-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  รีเฟรช (F12)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/disbursement")}
                  className="h-7 text-xs gap-1 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  ออก (F3)
                </Button>
              </div>

              <div className="flex items-center gap-3 ml-4">
                <span className="text-[11px] text-muted-foreground hidden md:inline">
                  (ดับเบิลคลิกแถวในตารางเพื่อดูหรือแก้ไขข้อมูล)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SCREEN 2: ฟอร์มจัดทำ / แก้ไขใบจ่ายเงิน (Matching APM260 Image 2)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "form" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Header Action Bar (Top Navigation Bar) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="h-7 text-xs gap-1 text-slate-700 dark:text-slate-300"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                กลับหน้าเดิม
              </Button>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-foreground">
                  {!isEditMode
                    ? "จัดทำใบจ่ายเงินผ่านใบอนุมัติ"
                    : isCancelled
                    ? `รายละเอียดใบจ่ายเงิน #${formatDocNo6(formPaymentNo)}`
                    : `แก้ไขข้อมูลใบจ่ายเงิน #${formatDocNo6(formPaymentNo)}`}
                </span>
                {isCancelled ? (
                  <Badge variant="destructive" className="text-[10px] px-2 py-0.5 bg-rose-50 text-rose-700 border-rose-300 font-medium rounded-full border">
                    ยกเลิก
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] px-2 py-0.5 bg-emerald-50 text-emerald-700 border-emerald-300 font-medium rounded-full border">
                    ปกติ
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEditMode && formPaymentNo && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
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
                    total_amount: totals.gross,
                    total_tax: totals.wht,
                    net_amount: totals.net,
                    narrative: formNarrative
                  })}
                  className="text-xs h-7 px-3 flex items-center gap-1.5 border-blue-400 text-blue-700 hover:bg-blue-50 font-medium"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์เอกสาร</span>
                </Button>
              )}

              {isEditMode && formPaymentNo && !isCancelled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDeletePayment}
                  className="text-xs h-7 px-3 flex items-center gap-1.5 font-medium text-rose-600 border-rose-300 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>ขอยกเลิก (F4)</span>
                </Button>
              )}

              {!isCancelled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleF5Reset}
                  className="h-7 text-xs gap-1 text-slate-600 hover:text-blue-600 border-slate-300"
                  title="ล้างค่าและคืนค่าเริ่มต้น"
                >
                  <RotateCcw className="h-3 w-3" />
                  F5 คืนค่า
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="text-xs h-7 px-3 border-slate-300 text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ออก (F3)
              </Button>
            </div>
          </div>

          {/* Form Header Box — Inline Horizontal มาตรฐานกลาง (AGENTS.md #63/#64) */}
          <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 shadow-xs space-y-2 text-xs">
              
              {/* Row 1: บริษัท | สาขา | เลขที่ | วันที่ทำใบจ่าย */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    บริษัท
                  </label>
                  <Input
                    value="99 — บ.ระยองอีซูซุเซลส์ จก."
                    disabled
                    className="h-7 flex-1 min-w-0 text-xs font-bold text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    สาขา <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formBranch}
                    onChange={(e) => setFormBranch(e.target.value)}
                    disabled={isEditMode}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium disabled:bg-slate-50"
                  >
                    <option value="00">00 — สำนักงานใหญ่</option>
                    <option value="01">01 — สาขาเมืองระยอง</option>
                    <option value="02">02 — สาขาแกลง</option>
                    <option value="03">03 — สาขาบ้านฉาง</option>
                    <option value="04">04 — สาขาปลวกแดง</option>
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    เลขที่
                  </label>
                  <Input
                    value={isEditMode && formPaymentNo ? formatDocNo6(formPaymentNo) : "(อัตโนมัติ)"}
                    disabled
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800",
                      isEditMode
                        ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        : "text-blue-700 dark:text-blue-300"
                    )}
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    วันที่ทำใบจ่าย
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={formPaymentDate}
                      disabled={isCancelled}
                      onChange={setFormPaymentDate}
                    />
                  </div>
                </div>
              </div>

              {/* Row 2: ผู้จำหน่าย | ประเภทการจ่าย | คำอธิบายบัญชี */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-5 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ผู้จำหน่าย <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={formVendorCode}
                    disabled={isCancelled}
                    onChange={(e) => {
                      const val = e.target.value
                      setFormVendorCode(val)
                      if (!val.trim()) {
                        setFormVendorName("")
                        setSubfileInvoices([])
                      }
                    }}
                    onBlur={() => {
                      if (!isCancelled && formVendorCode.trim()) {
                        fetchVendorApprovedVouchers(formVendorCode.trim())
                      }
                    }}
                    onKeyDown={(e) => {
                      if (isCancelled) return
                      if (e.key === "Enter") {
                        e.preventDefault()
                        if (formVendorCode.trim()) {
                          fetchVendorApprovedVouchers(formVendorCode.trim())
                        }
                      } else if (e.key === "F2" || e.key === "F4") {
                        e.preventDefault()
                        openVendorLookup()
                      }
                    }}
                    className={cn(
                      "h-7 w-20 shrink-0 text-xs font-mono font-bold",
                      isEditMode ? "text-red-700 dark:text-red-400 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-900 dark:text-slate-100"
                    )}
                  />
                  <Input
                    value={formVendorName}
                    disabled
                    placeholder="ชื่อผู้จำหน่าย / เจ้าหนี้"
                    className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/60 font-medium text-slate-800 dark:text-slate-200 [&:disabled]:opacity-100"
                  />
                  {!isCancelled && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={openVendorLookup}
                      className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold shrink-0"
                      title="ค้นหาผู้จำหน่าย (F2/F4)"
                    >
                      <Search className="h-3 w-3" />
                      <span>ค้นหา</span>
                    </Button>
                  )}
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ประเภทการจ่าย
                  </label>
                  <select
                    value={formPaymentType}
                    disabled={isCancelled}
                    onChange={(e) => setFormPaymentType(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium disabled:bg-slate-50"
                  >
                    <option value="1">1 — เงินสด</option>
                    <option value="2">2 — ดร๊าฟ</option>
                    <option value="3">3 — เช็ค</option>
                    <option value="4">4 — อื่นๆ</option>
                  </select>
                </div>

                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    คำอธิบายบัญชี
                  </label>
                  <Input
                    value={formNarrative}
                    disabled={isCancelled}
                    onChange={(e) => setFormNarrative(e.target.value)}
                    placeholder="คำอธิบายการลงบัญชี"
                    className="h-7 flex-1 min-w-0 text-xs"
                  />
                </div>
              </div>

              {/* Row 3: ประเภทโอน | ธนาคารตัดจ่าย | เลขที่เช็ค | วันที่เช็ค */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ประเภทโอน
                  </label>
                  <select
                    value={formPayinType}
                    disabled={isCancelled}
                    onChange={(e) => setFormPayinType(e.target.value)}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium disabled:bg-slate-50"
                  >
                    <option value="L">L — โอนในเขต</option>
                    <option value="U">U — โอนข้ามเขต</option>
                  </select>
                </div>

                <div className="md:col-span-4 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    ธนาคารตัดจ่าย <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formBankCode}
                    disabled={isCancelled}
                    onChange={(e) => {
                      const nextBank = e.target.value
                      setFormBankCode(nextBank)
                      const bk = banks.find(b => b.code === nextBank)
                      if (bk) setFormBankName(bk.name)
                      updateAutoGL(totals.net, nextBank, formChequeNo, formVendorName, totals.wht)
                    }}
                    className="h-7 flex-1 min-w-0 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 px-2 font-medium disabled:bg-slate-50"
                  >
                    {banks.map(b => (
                      <option key={b.code} value={b.code}>{b.code} — {b.name}</option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    เลขที่เช็ค{formPaymentType === "3" && <span className="text-rose-500 font-bold ml-0.5">*</span>}
                  </label>
                  <Input
                    value={formChequeNo}
                    disabled={isCancelled || formPaymentType === "1"}
                    maxLength={15}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const nextChq = e.target.value
                      setFormChequeNo(nextChq)
                      if (nextChq.trim().length > 8) {
                        setFormError("เลขที่เช็คต้องไม่เกิน 8 ตัวอักษร")
                        setErrorField("cheque_no")
                      } else if (errorField === "cheque_no") {
                        setFormError("")
                        setErrorField("")
                      }
                      setGlLines(prev => prev.map(g => {
                        if (g.debit_credit === "C" && !((g.account_code || "").includes("2-1-31") || (g.account_code || "").startsWith("5-8-0") || (g.narrative || "").includes("ภาษี"))) {
                          return { ...g, cheque_no: nextChq }
                        }
                        return g
                      }))
                    }}
                    className={cn(
                      "h-7 flex-1 min-w-0 text-xs font-mono font-bold text-slate-800 dark:text-slate-200",
                      errorField === "cheque_no" && "!bg-rose-50 dark:!bg-rose-950/50 !border-rose-400 dark:!border-rose-700 ring-1 ring-rose-300 dark:ring-rose-800 text-rose-700 dark:text-rose-300"
                    )}
                  />
                </div>

                <div className="md:col-span-3 flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                    วันที่เช็ค{formPaymentType === "3" && <span className="text-rose-500 font-bold ml-0.5">*</span>}
                  </label>
                  <div className="flex-1 min-w-0">
                    <AS400DatePicker
                      value={formChequeDate}
                      onChange={setFormChequeDate}
                      disabled={isCancelled || formPaymentType === "1"}
                    />
                  </div>
                </div>
              </div>
              {formError && (
                <div className="mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 2: แท็บข้อมูลรายการ (แท็บ 1: ใบอนุมัติจ่าย & ใบกำกับ / แท็บ 2: G/L)
              (ส่วนตารางแบบ Flex-1 มี Scrollbar เฉพาะตาราง Matching APM260 Image 2)
          ───────────────────────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 px-3 sm:px-4 pb-2 pt-1 flex flex-col">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
              
              {/* Tab Navigation Header (Matching APM260 Image 2) */}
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
                    <span>รายการใบอนุมัติจ่ายและใบกำกับภาษี</span>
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

                {/* Subfile Toolbar & Quick totals badge */}
                <div className="flex items-center gap-2 pb-1.5">
                  {formTab === "invoices" && !isCancelled && (
                    <div className="flex items-center gap-1.5 mr-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleOpenAddVouchersDialog}
                        className="h-6 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1 shadow-xs"
                        title="เพิ่มรายการใบอนุมัติจ่าย / ใบกำกับภาษี"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        เพิ่มใหม่
                      </Button>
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
                      {formatCurrency(totals.net)} บาท
                    </span>
                  </div>
                </div>
              </div>

              {/* TAB 1: รายการใบอนุมัติจ่ายและใบกำกับภาษี (Matching APM260 Image 2) */}
              {formTab === "invoices" && (
                <div className="flex-1 min-h-0 flex flex-col">
                  <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 shadow-xs">
                        <TableRow className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold uppercase tracking-wider divide-x divide-slate-200 dark:divide-slate-700 bg-slate-100 dark:bg-slate-800">
                          {!isCancelled && (
                            <TableHead className="w-12 text-center px-1 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800">
                              เลือก
                            </TableHead>
                          )}
                          <TableHead className="w-12 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">แผนก</TableHead>
                          <TableHead className="w-10 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">ปี</TableHead>
                          <TableHead className="w-24 text-center px-1.5 py-1.5 text-[11px] font-bold text-blue-800 dark:text-blue-300 bg-slate-100 dark:bg-slate-800">เลขที่อนุมัติ</TableHead>
                          <TableHead className="w-20 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">วันที่อนุมัติ</TableHead>
                          <TableHead className="w-28 text-center px-1.5 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800">เลขที่ใบกำกับ</TableHead>
                          <TableHead className="w-20 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">วันที่ใบกำกับ</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">จำนวนเงิน</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">ยอดคงเหลือ</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px] font-bold text-blue-700 bg-slate-100 dark:bg-slate-800">ยอดตัดจ่าย</TableHead>
                          <TableHead className="w-20 text-right px-2 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">ส่วนลด</TableHead>
                          <TableHead className="w-20 text-right px-2 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">มัดจำ</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">หัก ณ ที่จ่าย</TableHead>
                          <TableHead className="w-24 text-right px-2 py-1.5 text-[11px] font-bold text-blue-700 bg-slate-100 dark:bg-slate-800">ยอดจ่ายสุทธิ</TableHead>
                          <TableHead className="w-16 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">สถานะ</TableHead>
                          {isEditMode && !isCancelled && (
                            <TableHead className="w-12 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800 text-rose-600">ลบ</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>

                      <TableBody className="text-xs divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                        {loadingSubfile ? (
                          <TableRow>
                            <TableCell colSpan={isEditMode ? 15 : 14} className="text-center py-12 text-slate-400">
                              <RefreshCw className="h-5 w-5 animate-spin mx-auto text-blue-500 mb-2" />
                              <span>กำลังดึงรายการใบอนุมัติการจ่ายเงินจาก BIKRT3...</span>
                            </TableCell>
                          </TableRow>
                        ) : subfileInvoices.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={isEditMode ? 15 : 14} className="text-center py-12 text-slate-400">
                              <div className="flex flex-col items-center justify-center gap-2">
                                <ShoppingCart className="w-7 h-7 text-slate-300 dark:text-slate-600" />
                                <span className="font-medium text-slate-500">
                                  {formVendorCode.trim()
                                    ? `ไม่พบรายการใบอนุมัติการจ่ายเงินค้างจ่ายสำหรับเจ้าหนี้ ${formVendorCode} (${formVendorName || ""})`
                                    : "ยังไม่มีรายการ — กรุณาเลือกผู้จำหน่าย / เจ้าหนี้ เพื่อโหลดรายการใบอนุมัติการจ่ายเงิน"}
                                </span>
                                {formVendorCode.trim() && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => fetchVendorApprovedVouchers(formVendorCode)}
                                    className="mt-1 h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1.5 font-medium"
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
                            const isRowCancelled = isCancelled || inv.status === "I"
                            const gross = (inv.amount_to_pay || 0) - (inv.discount || 0) - (inv.prepaid || 0)
                            const net = Math.max(0, gross - (inv.wht_amount || 0))
                            const remainingBalance = Math.max(0, (inv.balance_amount || inv.invoice_amount || 0) - (isSelected ? (inv.amount_to_pay || 0) : 0))

                            return (
                              <TableRow
                                key={`apm270-line-${inv.reserved_no}-${inv.invoice_no}-${idx}`}
                                className={cn(
                                  "transition-colors divide-x divide-slate-100 dark:divide-slate-800/60",
                                  isRowCancelled
                                    ? "bg-red-50/40 dark:bg-red-950/20 text-red-700 dark:text-red-400"
                                    : isSelected
                                    ? "bg-blue-50/60 dark:bg-blue-950/30"
                                    : "hover:bg-slate-50/70 opacity-60"
                                )}
                              >
                                {/* 1. Checkbox (เลือก) */}
                                {!isCancelled && (
                                  <TableCell className="text-center py-1">
                                    <input
                                      type="checkbox"
                                      checked={inv.selected}
                                      onChange={() => toggleSelectByReservedNo(inv.reserved_no, inv)}
                                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer align-middle"
                                    />
                                  </TableCell>
                                )}

                                {/* 2. แผนก */}
                                <TableCell className={cn("text-center font-mono py-1", isRowCancelled && "text-red-700 dark:text-red-400 font-bold")}>
                                  {inv.dept_code || "01"}
                                </TableCell>

                                {/* 3. ปี */}
                                <TableCell className={cn("text-center font-mono py-1", isRowCancelled && "text-red-700 dark:text-red-400")}>
                                  {inv.fiscal_year || 26}
                                </TableCell>

                                {/* 4. เลขที่อนุมัติ */}
                                <TableCell className={cn("text-center font-mono font-bold py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-blue-700 dark:text-blue-400")}>
                                  {formatDocNo6(inv.reserved_no)}
                                </TableCell>

                                {/* 5. วันที่อนุมัติ */}
                                <TableCell className={cn("text-center font-mono py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-300")}>
                                  {inv.reserved_date}
                                </TableCell>

                                {/* 6. เลขที่ใบกำกับ */}
                                <TableCell className={cn("font-mono font-bold py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-slate-800 dark:text-slate-200")}>
                                  {inv.invoice_no}
                                </TableCell>

                                {/* 7. วันที่ใบกำกับ */}
                                <TableCell className={cn("text-center font-mono py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-slate-600 dark:text-slate-300")}>
                                  {inv.invoice_date}
                                </TableCell>

                                {/* 8. จำนวนเงิน */}
                                <TableCell className={cn("text-right font-mono py-1", isRowCancelled ? "text-red-700 dark:text-red-400 font-bold" : "text-slate-700 dark:text-slate-300")}>
                                  {formatCurrency(inv.invoice_amount)}
                                </TableCell>

                                {/* 9. ยอดหนี้คงเหลือ */}
                                <TableCell className={cn(
                                  "text-right font-mono py-1",
                                  isRowCancelled
                                    ? "text-red-700 dark:text-red-400 font-bold"
                                    : remainingBalance === 0
                                    ? "text-emerald-700 dark:text-emerald-400 font-bold"
                                    : "text-slate-700 dark:text-slate-300"
                                )}>
                                  {formatCurrency(remainingBalance)}
                                </TableCell>

                                {/* 10. ยอดตัดจ่าย */}
                                <TableCell className={cn("text-right font-mono font-bold py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-blue-700 dark:text-blue-400")}>
                                  {formatCurrency(inv.amount_to_pay || 0)}
                                </TableCell>

                                {/* 11. ส่วนลด */}
                                <TableCell className={cn("text-right font-mono py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-slate-700 dark:text-slate-300")}>
                                  {formatCurrency(inv.discount || 0)}
                                </TableCell>

                                {/* 12. มัดจำ */}
                                <TableCell className={cn("text-right font-mono py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-slate-700 dark:text-slate-300")}>
                                  {formatCurrency(inv.prepaid || 0)}
                                </TableCell>

                                {/* 13. ภาษีหัก ณ ที่จ่าย */}
                                <TableCell className={cn("text-right font-mono py-1 font-semibold", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-amber-700")}>
                                  {inv.selected && (inv.wht_amount || 0) > 0 ? formatCurrency(inv.wht_amount) : "0.00"}
                                </TableCell>

                                {/* 14. ยอดจ่ายสุทธิ */}
                                <TableCell className={cn("text-right font-mono font-bold py-1", isRowCancelled ? "text-red-700 dark:text-red-400" : "text-blue-700 dark:text-blue-400")}>
                                  {formatCurrency(inv.selected ? net : 0)}
                                </TableCell>

                                {/* 15. สถานะ */}
                                <TableCell className="text-center py-1">
                                  {isRowCancelled ? (
                                    <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[10px]">
                                      ยกเลิก
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[10px]">
                                      ปกติ
                                    </Badge>
                                  )}
                                </TableCell>

                                {/* 16. ลบ (เฉพาะโหมดแก้ไขที่ยังไม่ยกเลิก) */}
                                {isEditMode && !isCancelled && (
                                  <TableCell className="text-center py-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleDeleteRow(inv)}
                                      className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                      title="ลบรายการนี้ (สามารถกดปุ่ม '+ เพิ่มใหม่' ด้านบนเพื่อเรียกคืนได้)"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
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
                </div>
              )}

              {/* TAB 2: GL Distribution Table (Matching APM260 Image 1) */}
              {formTab === "gl" && (
                <div className="flex-1 min-h-0 flex flex-col">
                  {/* GL Subheader / Toolbar (Matching Image 1) */}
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
                        <span className="font-bold text-blue-700 dark:text-blue-400">N</span>
                        <span className="text-[11px] text-slate-400">(N, 1-ขอ, 2-ขย)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-600 dark:text-slate-400 text-xs">ค้นหา:</span>
                        <Input
                          value={glSearchText}
                          onChange={(e) => setGlSearchText(e.target.value)}
                          placeholder="รหัส/ชื่อบัญชี..."
                          className="h-7 text-xs w-44 bg-white dark:bg-slate-900 border-slate-300"
                        />
                      </div>

                      {!isCancelled && (
                        <Button
                          size="sm"
                          type="button"
                          onClick={handleAddGlLine}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3 flex items-center gap-1 font-medium shadow-xs cursor-pointer"
                          title="เพิ่มรายการบัญชี"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>เพิ่มรายการบัญชี</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* GL Distribution Table Container */}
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
                          <TableHead className="w-20 text-center px-1 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">สถานะ</TableHead>
                          {!isCancelled && (
                            <TableHead className="w-10 text-center px-0.5 py-1.5 text-[11px] bg-slate-100 dark:bg-slate-800">ลบ</TableHead>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                        {displayedGlLines.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={isCancelled ? 8 : 9} className="text-center py-8 text-slate-400 font-sans">
                              {glLines.length === 0 ? "ยังไม่มีรายการลงบัญชี" : "ไม่พบรายการตามคำค้นหา"}
                            </TableCell>
                          </TableRow>
                        ) : (
                          displayedGlLines.map((g, idx) => {
                            const isDebit = g.debit_credit === "D"
                            const isGlCancelled = isCancelled || g.status === "I"
                            return (
                              <TableRow key={idx} className={cn("divide-x divide-slate-100 dark:divide-slate-800/60", isGlCancelled ? "bg-red-50/40 dark:bg-red-950/20 text-red-700 dark:text-red-400" : "hover:bg-slate-50/70")}>
                                <TableCell className={cn("text-center font-mono py-1 px-1 text-[11px]", isGlCancelled ? "text-red-700 dark:text-red-400 font-bold" : "text-slate-500")}>{idx + 1}</TableCell>
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    value={g.prefix_code}
                                    disabled={isCancelled}
                                    maxLength={5}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, prefix_code: val } : item))
                                    }}
                                    className={cn("h-7 text-xs font-mono font-semibold text-center px-1 w-full bg-white dark:bg-slate-800", isGlCancelled && "bg-red-50/40 border-red-200 text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                                  />
                                </TableCell>
                                <TableCell className="text-center px-1 py-1">
                                  <div className="relative flex items-center">
                                    <Input
                                      value={g.account_code}
                                      disabled={isCancelled}
                                      maxLength={12}
                                      onChange={(e) => {
                                        const val = e.target.value
                                        setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, account_code: val } : item))
                                      }}
                                      className={cn("h-7 text-xs font-mono font-bold text-center w-full bg-white dark:bg-slate-800", !isCancelled && "pr-7", isGlCancelled ? "bg-red-50/40 border-red-200 text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-blue-700 dark:text-blue-400")}
                                    />
                                    {!isCancelled && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTargetGLIndex(idx)
                                          setLookupItems(accounts.map(a => ({ code: a.code, name: a.name })))
                                          setLookupTitle("ค้นหาผังบัญชี")
                                          setLookupTargetField("gl_account")
                                          setLookupOpen(true)
                                        }}
                                        className="absolute right-1 text-blue-600 hover:text-blue-800 p-0.5 rounded cursor-pointer"
                                        title="ค้นหารหัสผังบัญชี"
                                      >
                                        <Search className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell className="text-left px-2 py-1 font-sans">
                                  <Input
                                    value={g.narrative || g.account_name}
                                    disabled={isCancelled}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, narrative: val, account_name: val } : item))
                                    }}
                                    className={cn("h-7 text-xs w-full bg-white dark:bg-slate-800 font-sans", isGlCancelled && "bg-red-50/40 border-red-200 text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                                  />
                                </TableCell>
                                <TableCell className="text-center px-1 py-1">
                                  <Input
                                    value={g.cheque_no || ""}
                                    disabled={isCancelled}
                                    onChange={(e) => {
                                      const val = e.target.value
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, cheque_no: val } : item))
                                    }}
                                    className={cn("h-7 text-xs font-mono text-center w-full bg-white dark:bg-slate-800", isGlCancelled && "bg-red-50/40 border-red-200 text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]")}
                                  />
                                </TableCell>
                                <TableCell className="text-right px-1 py-1 font-mono font-bold text-slate-900 dark:text-slate-100">
                                  <Input
                                    type="text"
                                    disabled={isCancelled}
                                    value={isDebit ? formatCurrency(g.amount) : ""}
                                    onChange={(e) => {
                                      const raw = e.target.value.replace(/,/g, "")
                                      const num = parseFloat(raw) || 0
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, amount: num, debit_credit: "D" } : item))
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    className={cn("h-7 text-xs text-right font-mono font-bold px-2 w-full bg-white dark:bg-slate-800", isGlCancelled ? "bg-red-50/40 border-red-200 text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-900 dark:text-slate-100")}
                                  />
                                </TableCell>
                                <TableCell className="text-right px-1 py-1 font-mono font-bold text-slate-900 dark:text-slate-100">
                                  <Input
                                    type="text"
                                    disabled={isCancelled}
                                    value={!isDebit ? formatCurrency(g.amount) : ""}
                                    onChange={(e) => {
                                      const raw = e.target.value.replace(/,/g, "")
                                      const num = parseFloat(raw) || 0
                                      setGlLines(prev => prev.map((item, i) => i === idx ? { ...item, amount: num, debit_credit: "C" } : item))
                                    }}
                                    onFocus={(e) => e.target.select()}
                                    className={cn("h-7 text-xs text-right font-mono font-bold px-2 w-full bg-white dark:bg-slate-800", isGlCancelled ? "bg-red-50/40 border-red-200 text-red-700 [&:disabled]:[-webkit-text-fill-color:currentColor]" : "text-slate-900 dark:text-slate-100")}
                                  />
                                </TableCell>
                                <TableCell className="text-center px-1 py-1 font-sans">
                                  {isGlCancelled ? (
                                    <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                      ยกเลิก
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400 font-medium px-2 py-0.5 rounded-full border text-[11px]">
                                      ปกติ
                                    </Badge>
                                  )}
                                </TableCell>
                                {!isCancelled && (
                                  <TableCell className="text-center px-0.5 py-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setGlLines(prev => prev.filter((_, i) => i !== idx))}
                                      className="h-6 w-6 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                      title="ลบรายการนี้"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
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

                  {/* GL Distribution Summary Footer (Matching Image 1) */}
                  <div className="shrink-0 p-2.5 px-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-2 text-xs">
                    <span className="text-slate-500 text-[11px]">
                      * ระบบผูกผังบัญชีอัตโนมัติ: เดบิตเจ้าหนี้การค้า (5-3-01-00) • เครดิตบัญชีกระแสรายวัน ({formBankCode || "014"})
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

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 3: สรุปยอดเงินและภาษี (Matching APM260 Image 2)
          ───────────────────────────────────────────────────────────── */}
          <div className="shrink-0 px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="text-[12px] font-medium text-slate-600 dark:text-slate-400">
                จำนวนเงินตัวอักษร: <strong className="text-blue-700 dark:text-blue-400 font-bold">{thaiBahtText(totals.net)}</strong>
              </div>
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-mono text-[11px]">
                <div>
                  <span className="text-slate-500 mr-1.5">ราคารวมตัดจ่าย (Cost Amount)</span>
                  <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totals.gross)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 mr-1.5">ส่วนลด (Discount)</span>
                  <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totals.discount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 mr-1.5">มัดจำ (Prepaid)</span>
                  <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totals.prepaid)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 mr-1.5">หัก ณ ที่จ่าย</span>
                  <strong className="text-amber-600">{formatCurrency(totals.wht)}</strong>
                </div>
                <div className="text-sm">
                  <span className="text-slate-600 dark:text-slate-400 mr-2 font-semibold">ยอดจ่ายสุทธิ (Net Payment)</span>
                  <strong className="text-blue-600 dark:text-blue-400 text-base font-bold">
                    {formatCurrency(totals.net)} บาท
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 4: แถบปุ่มคำสั่งด้านล่าง (Pinned Footer Buttons Matching APM260 Image 2)
          ───────────────────────────────────────────────────────────── */}
          <div className="shrink-0 px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReturnToList}
              className="text-xs gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              กลับหน้าเดิม
            </Button>

            <div className="text-[11px] font-mono text-slate-500">
              ผู้บันทึก : Admin : {formPaymentDate} | สถานะ : {isCancelled ? "ยกเลิก" : "ปกติ"}
            </div>

            <div className="flex items-center gap-2">
              {!isCancelled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleF5Reset}
                  className="text-xs gap-1 text-slate-600"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> F5 คืนค่า
                </Button>
              )}

              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => formPaymentNo && handleOpenPrintPreview({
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
                    total_amount: totals.gross,
                    total_tax: totals.wht,
                    net_amount: totals.net,
                    narrative: formNarrative
                  })}
                  className="text-xs gap-1 text-indigo-600 border-indigo-200 hover:bg-indigo-50"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์เอกสาร (F8)
                </Button>
              )}

              {!isCancelled && (
                <Button
                  type="button"
                  onClick={handleSavePayment}
                  disabled={submitting || totals.net <= 0 || !formVendorCode}
                  className="text-xs gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium px-4"
                >
                  <Check className="w-3.5 h-3.5" /> F1 บันทึก (Enter)
                </Button>
              )}

              {isEditMode && formPaymentNo && !isCancelled && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDeletePayment}
                  className="text-xs gap-1 text-rose-600 border-rose-300 hover:bg-rose-50"
                >
                  <XCircle className="w-3.5 h-3.5" /> ขอยกเลิก (F4)
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReturnToList}
                className="text-xs gap-1 text-slate-600 hover:text-slate-900"
              >
                <LogOut className="w-3.5 h-3.5" /> ออก (F3)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ADD APPROVED VOUCHERS / INVOICES DIALOG (ภาพที่ 2 & 3: คืนค่าและเพิ่มใหม่)
      ───────────────────────────────────────────────────────────── */}
      <Dialog open={addVoucherDialogOpen} onOpenChange={setAddVoucherDialogOpen}>
        <DialogContent className="max-w-4xl p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl">
          <DialogHeader className="px-6 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800">
            <DialogTitle className="text-base font-bold flex items-center gap-2 text-slate-800 dark:text-slate-100">
              <Plus className="w-5 h-5 text-emerald-600" />
              เลือกรายการใบอนุมัติจ่ายและใบกำกับภาษีเพื่อเพิ่มในใบจ่ายเงิน
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              รายการใบอนุมัติจ่ายที่ยังไม่ได้จ่ายของผู้จำหน่าย <span className="font-bold text-slate-700 dark:text-slate-200">{formVendorCode}</span> {formVendorName && `(${formVendorName})`}
            </DialogDescription>
          </DialogHeader>

          {/* Search & Actions bar */}
          <div className="px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                type="text"
                placeholder="ค้นหาเลขที่อนุมัติ, เลขที่ใบกำกับ หรือ แผนก..."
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
                onClick={() => handleSelectAllDialogVouchers(filteredAvailableVouchers)}
                className="h-7 text-xs"
              >
                เลือกทั้งหมด
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDeselectAllDialogVouchers}
                className="h-7 text-xs"
              >
                ยกเลิกการเลือก
              </Button>
            </div>
          </div>

          {/* Table Container */}
          <div className="flex-1 overflow-auto p-4 min-h-[250px] max-h-[420px]">
            {loadingPendingVouchers ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin text-blue-500 mb-2" />
                <span className="text-sm font-medium">กำลังโหลดรายการใบอนุมัติการจ่ายเงิน...</span>
              </div>
            ) : filteredAvailableVouchers.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                <ShoppingCart className="w-8 h-8 mb-2 text-slate-300 dark:text-slate-600" />
                <span className="text-sm font-medium">ไม่พบรายการใบอนุมัติจ่ายที่สามารถเพิ่มได้</span>
                <span className="text-xs text-slate-400 mt-0.5">รายการทั้งหมดอาจถูกเลือกอยู่ในใบจ่ายเงินนี้แล้ว หรือไม่มีใบอนุมัติค้างจ่ายเพิ่มเติม</span>
              </div>
            ) : (
              <Table>
                <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                  <TableRow className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <TableHead className="w-12 text-center py-1.5">เลือก</TableHead>
                    <TableHead className="w-16 text-center py-1.5">แผนก</TableHead>
                    <TableHead className="w-12 text-center py-1.5">ปี</TableHead>
                    <TableHead className="w-24 text-center py-1.5 text-blue-700 font-bold">เลขที่อนุมัติ</TableHead>
                    <TableHead className="w-20 text-center py-1.5">วันที่อนุมัติ</TableHead>
                    <TableHead className="w-28 text-center py-1.5 font-bold">เลขที่ใบกำกับ</TableHead>
                    <TableHead className="w-20 text-center py-1.5">วันที่ใบกำกับ</TableHead>
                    <TableHead className="w-24 text-right py-1.5">จำนวนเงิน</TableHead>
                    <TableHead className="w-24 text-right py-1.5 text-blue-700 font-bold">ยอดคงเหลือ</TableHead>
                    <TableHead className="w-20 text-right py-1.5 text-amber-700">หัก ณ ที่จ่าย</TableHead>
                    <TableHead className="w-24 text-right py-1.5 text-emerald-700 font-bold">ยอดสุทธิ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {filteredAvailableVouchers.map((v) => {
                    const key = `${v.reserved_no}_${v.invoice_no}`
                    const isChecked = dialogSelectedVoucherKeys.has(key)
                    const net = Math.max(0, (v.balance_amount || v.invoice_amount || 0) - (v.wht_amount || 0))
                    return (
                      <TableRow
                        key={`dlg-v-${key}`}
                        onClick={() => handleToggleDialogVoucher(key)}
                        className={`cursor-pointer transition-colors ${
                          isChecked ? "bg-emerald-50/70 dark:bg-emerald-950/30" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <TableCell className="text-center py-1.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleDialogVoucher(key)}
                            onClick={(e) => e.stopPropagation()}
                            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                          />
                        </TableCell>
                        <TableCell className="text-center py-1.5">{v.dept_code}</TableCell>
                        <TableCell className="text-center py-1.5">{v.fiscal_year}</TableCell>
                        <TableCell className="text-center font-bold text-blue-700 dark:text-blue-400 py-1.5">{v.reserved_no}</TableCell>
                        <TableCell className="text-center text-slate-500 py-1.5">{v.reserved_date}</TableCell>
                        <TableCell className="text-center font-bold text-slate-800 dark:text-slate-200 py-1.5">{v.invoice_no}</TableCell>
                        <TableCell className="text-center text-slate-500 py-1.5">{v.invoice_date}</TableCell>
                        <TableCell className="text-right py-1.5">{formatCurrency(v.invoice_amount)}</TableCell>
                        <TableCell className="text-right font-bold text-blue-700 dark:text-blue-400 py-1.5">{formatCurrency(v.balance_amount)}</TableCell>
                        <TableCell className="text-right text-amber-700 py-1.5">{formatCurrency(v.wht_amount)}</TableCell>
                        <TableCell className="text-right font-bold text-emerald-700 dark:text-emerald-400 py-1.5">{formatCurrency(net)}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              เลือกแล้ว <span className="font-bold text-emerald-600 dark:text-emerald-400">{dialogSelectedVoucherKeys.size}</span> รายการ
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddVoucherDialogOpen(false)}
                className="h-8 text-xs"
              >
                ยกเลิก
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmAddVouchers}
                disabled={dialogSelectedVoucherKeys.size === 0}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                + เพิ่มเข้ารายการ ({dialogSelectedVoucherKeys.size})
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ─────────────────────────────────────────────────────────────
          SEARCH LOOKUP MODAL (F2 / F4 Lookups)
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
            fetchVendorApprovedVouchers(item.code)
          } else if (lookupTargetField === "filter_vendor") {
            setVendorFilter(item.code)
          } else if (lookupTargetField === "bank_code") {
            setFormBankCode(item.code)
            setFormBankName(item.name)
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
          VOUCHER & WHT PRINT MODAL (APR270PT + APR272PT / PND3 / PND53)
      ───────────────────────────────────────────────────────────── */}
      <Apm270PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />

      <CancelPaymentDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        paymentNo={viewMode === "form" ? formPaymentNo : (focusedPayment?.payment_no || "")}
        vendorCode={viewMode === "form" ? formVendorCode : (focusedPayment?.vendor_code || "")}
        vendorName={viewMode === "form" ? formVendorName : (focusedPayment?.payee_name || focusedPayment?.vendor_name || "")}
        netAmount={viewMode === "form" ? totals.net : (focusedPayment?.net_amount || 0)}
        loading={cancelling}
        onConfirm={handleConfirmCancelPayment}
      />

      <ResetFormDialog
        open={resetDialogOpen}
        onOpenChange={setResetDialogOpen}
        isEditMode={isEditMode}
        paymentNo={formPaymentNo}
        onConfirm={executeF5Reset}
      />
    </div>
  )
}
