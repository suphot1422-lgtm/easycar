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
  DollarSign
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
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
interface CashPaymentItem {
  payment_no: number
  payment_date: string
  payment_date_num?: number
  payment_date_formatted: string
  company_code: string
  branch_code?: string
  ref_invoice_no?: string
  vendor_code?: string
  payee_name: string
  department?: string
  amount: number
  total_amount: number
  total_tax?: number
  net_amount?: number
  narrative?: string
  status?: string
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

export default function APM210CPage() {
  const router = useRouter()

  // ── Mode: "list" vs "form" (APM260 Gold Standard) ──
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formTab, setFormTab] = useState<"details" | "gl">("details")
  const [isEditMode, setIsEditMode] = useState<boolean>(false)

  // ── List View States ──
  const [payments, setPayments] = useState<CashPaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "A" | "I">("all")
  const [page, setPage] = useState(1)
  const [focusedPaymentNo, setFocusedPaymentNo] = useState<number | null>(null)

  // Lookups data
  const [departments, setDepartments] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])

  // F4 Lookup Modals state
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<string>("")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // Print Dialog
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // Form State (APM210 Cash Payment Entry)
  const [formData, setFormData] = useState({
    payment_no: 0,
    payment_date: getTodayAS400Date(),
    payee_name: "",
    department: "11",
    amount: 0,
    vat_amount: 0,
    wht_amount: 0,
    net_amount: 0,
    narrative: "",
  })
  const [formGLEntries, setFormGLEntries] = useState<GLEntry[]>([])
  const [saving, setSaving] = useState(false)

  // ── Fetch Master Data & Lookups ──
  const fetchLookups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/lookups`)
      if (res.ok) {
        const d = await res.json()
        setDepartments((d.departments || []).map((dp: any) => ({ code: dp.code, name: dp.name })))
        setAccounts((d.accounts || []).map((a: any) => ({ code: a.code, name: a.name })))
      }
    } catch (e) {
      console.error(e)
    }
  }, [])

  const fetchCashPayments = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments?page_size=500`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบจ่ายเงินสดได้")
      const data = await res.json()
      const items = data.items || []
      setPayments(items)
      if (items.length > 0 && !focusedPaymentNo) {
        setFocusedPaymentNo(items[0].payment_no)
      }
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [focusedPaymentNo])

  useEffect(() => {
    fetchCashPayments()
    fetchLookups()
  }, [fetchCashPayments, fetchLookups])

  // ── Open Create Mode ──
  const handleOpenAdd = () => {
    setIsEditMode(false)
    setFormData({
      payment_no: 0,
      payment_date: getTodayAS400Date(),
      payee_name: "",
      department: "11",
      amount: 0,
      vat_amount: 0,
      wht_amount: 0,
      net_amount: 0,
      narrative: "",
    })
    setFormGLEntries([
      {
        seq_no: 1,
        prefix_code: "00-00",
        account_code: "5-3-01-00",
        account_name: "ค่าใช้จ่ายทั่วไป",
        debit_credit: "D",
        amount: 0,
        narrative: "จ่ายเงินสด",
      },
      {
        seq_no: 2,
        prefix_code: "00-00",
        account_code: "0-1-01-00",
        account_name: "เงินสดในมือ",
        debit_credit: "C",
        amount: 0,
        narrative: "จ่ายเงินสด",
      },
    ])
    setFormTab("details")
    setViewMode("form")
  }

  // ── Open Detail / View Mode ──
  const handleViewDetail = async (item: CashPaymentItem) => {
    setFocusedPaymentNo(item.payment_no)
    setIsEditMode(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${item.payment_no}`)
      if (res.ok) {
        const d = await res.json()
        const h = d.header || {}
        setFormData({
          payment_no: h.payment_no || item.payment_no,
          payment_date: h.payment_date || item.payment_date || item.payment_date_formatted || getTodayAS400Date(),
          payee_name: h.payee_name || item.payee_name || "",
          department: h.department || item.department || "11",
          amount: h.amount || item.amount || 0,
          vat_amount: h.vat_amount || 0,
          wht_amount: h.wht_amount || 0,
          net_amount: h.net_amount || item.net_amount || item.total_amount || item.amount || 0,
          narrative: h.narrative || item.narrative || "",
        })
        if (d.gl_entries && d.gl_entries.length > 0) {
          setFormGLEntries(d.gl_entries)
        } else {
          setFormGLEntries([
            {
              seq_no: 1,
              prefix_code: "00-00",
              account_code: "5-3-01-00",
              account_name: "ค่าใช้จ่ายทั่วไป",
              debit_credit: "D",
              amount: item.amount || 0,
              narrative: item.narrative || `จ่ายชำระ ${item.payee_name}`,
            },
            {
              seq_no: 2,
              prefix_code: "00-00",
              account_code: "0-1-01-00",
              account_name: "เงินสดในมือ",
              debit_credit: "C",
              amount: item.net_amount || item.amount || 0,
              narrative: item.narrative || `จ่ายชำระ ${item.payee_name}`,
            },
          ])
        }
        setFormTab("details")
        setViewMode("form")
      } else {
        alert("ไม่พบรายละเอียดใบสำคัญจ่าย")
      }
    } catch (e) {
      alert("เกิดข้อผิดพลาดในการโหลดรายละเอียด")
    }
  }

  // ── Direct Print from Row ──
  const handleDirectPrint = async (item: CashPaymentItem) => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${item.payment_no}`)
      if (res.ok) {
        const d = await res.json()
        handleOpenPrint(d.header, d.gl_entries)
      } else {
        alert("ไม่พบรายละเอียดสำหรับพิมพ์ใบสำคัญจ่าย")
      }
    } catch {
      alert("เกิดข้อผิดพลาดในการโหลดข้อมูลสำหรับพิมพ์")
    }
  }

  // ── Open Print Dialog ──
  const handleOpenPrint = (header: any, gl_entries: GLEntry[]) => {
    const net = header.net_amount || header.amount || header.total_amount || 0
    const printObj: VoucherPrintData = {
      voucher_title: "ใบสำคัญจ่ายเงินสด (Cash Payment Voucher)",
      doc_no: String(header.payment_no || header.doc_no || ""),
      doc_date: header.payment_date || header.payment_date_formatted || getTodayAS400Date(),
      ref_doc_no: header.ref_invoice_no,
      payment_method: "เงินสดในมือ (Cash)",
      payee_name: header.payee_name || header.vendor_name || "",
      gl_entries: gl_entries.map((g) => ({
        seq_no: g.seq_no,
        account_code: g.account_code,
        account_name: g.account_name,
        debit_credit: g.debit_credit,
        amount: g.amount,
        narrative: g.narrative,
      })),
      total_gross: header.amount || header.total_amount || net,
      total_wht: header.wht_amount || 0,
      net_amount: net,
      narrative: header.narrative,
    }
    setPrintData(printObj)
    setPrintOpen(true)
  }

  // ── Auto-update GL amounts when amount changes ──
  const handleAmountChange = (amt: number, vat: number, wht: number) => {
    const net = amt + vat - wht
    setFormData((prev) => ({
      ...prev,
      amount: amt,
      vat_amount: vat,
      wht_amount: wht,
      net_amount: net,
    }))
    setFormGLEntries((prev) => {
      const next = [...prev]
      if (next.length >= 2) {
        next[0].amount = amt + vat
        next[1].amount = net
        if (wht > 0 && next.length < 3) {
          next.push({
            seq_no: 3,
            prefix_code: "00-00",
            account_code: "2-1-04-00",
            account_name: "ภาษีเงินได้หัก ณ ที่จ่ายค้างจ่าย",
            debit_credit: "C",
            amount: wht,
            narrative: "ภาษีหัก ณ ที่จ่าย",
          })
        }
      }
      return next
    })
  }

  // ── Return to List Mode ──
  const handleReturnToList = () => {
    setViewMode("list")
    fetchCashPayments()
  }

  // ── F5 Restore / Reset Form Action ──
  const handleF5Reset = () => {
    if (confirm("ต้องการคืนค่าเริ่มต้นของแบบฟอร์มใบจ่ายเงินสดใช่หรือไม่? (F5 คืนค่า)")) {
      handleOpenAdd()
    }
  }

  // ── Save Cash Payment (F1 / Enter) ──
  const handleSavePayment = async () => {
    if (!formData.payee_name.trim()) {
      alert("กรุณากรอกชื่อผู้รับเงิน / พนักงาน / ร้านค้า")
      return
    }

    const net = formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount)
    if (net <= 0) {
      alert("ยอดเงินสุทธิต้องมากกว่า 0.00 บาท")
      return
    }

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

    if (totDr <= 0) {
      alert("ยอดเงินในการลงบัญชี GL ต้องมากกว่า 0")
      return
    }

    try {
      setSaving(true)
      const payload = {
        fiscal_year: 26,
        company_code: "99",
        branch_code: "00",
        payment_date: formData.payment_date,
        payee_name: formData.payee_name,
        department: formData.department,
        amount: formData.amount,
        vat_amount: formData.vat_amount,
        wht_amount: formData.wht_amount,
        net_amount: formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount),
        narrative: formData.narrative,
        gl_entries: formGLEntries,
      }

      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "เกิดข้อผิดพลาดในการบันทึก")

      alert(data.message || "บันทึกใบสำคัญจ่ายเงินสดเรียบร้อยแล้ว")
      setViewMode("list")
      fetchCashPayments()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Open F4 Lookups ──
  const openLookup = (type: "dept" | "account", glIndex: number | null = null) => {
    setTargetGLIndex(glIndex)
    if (type === "dept") {
      setLookupTitle("ค้นหารหัสแผนก (F4 Lookups - SFLDEP)")
      setLookupItems(departments)
      setLookupTargetField("dept")
    } else if (type === "account") {
      setLookupTitle("ค้นหาผังบัญชีแยกประเภท (F4 Lookups - SFLACC)")
      setLookupItems(accounts)
      setLookupTargetField("account")
    }
    setLookupOpen(true)
  }

  const handleSelectLookup = (item: LookupItem) => {
    if (lookupTargetField === "dept") {
      setFormData((prev) => ({ ...prev, department: item.code }))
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

  // ── Filtered & Paginated ──
  const filteredPayments = useMemo(() => {
    let result = [...payments]
    if (statusFilter !== "all") {
      result = result.filter(p => (statusFilter === "A" ? p.status !== "I" : p.status === "I"))
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      result = result.filter(
        (p) =>
          p.payment_no.toString().includes(q) ||
          p.payee_name?.toLowerCase().includes(q) ||
          p.narrative?.toLowerCase().includes(q)
      )
    }
    return result.sort((a, b) => as400SortCompare(String(b.payment_no), String(a.payment_no)))
  }, [payments, statusFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE))
  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPayments.slice(start, start + PAGE_SIZE)
  }, [filteredPayments, page])

  const totalSumAmount = useMemo(() => {
    return payments.reduce((sum, p) => sum + (p.net_amount || p.amount || p.total_amount || 0), 0)
  }, [payments])

  const focusedPayment = useMemo(() => {
    return payments.find(p => p.payment_no === focusedPaymentNo) || paginatedPayments[0] || null
  }, [payments, focusedPaymentNo, paginatedPayments])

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

  // ── Keyboard Shortcuts (AS/400 Standard) ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lookupOpen || printOpen) return

      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") {
          handleOpenAdd()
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
        } else if (focusedPayment) {
          handleViewDetail(focusedPayment)
        }
      } else if (e.key === "F6") {
        if (viewMode === "list" && focusedPayment) {
          e.preventDefault()
          handleViewDetail(focusedPayment)
        }
      } else if (e.key === "F8") {
        if (viewMode === "list" && focusedPayment) {
          e.preventDefault()
          handleDirectPrint(focusedPayment)
        } else if (viewMode === "form") {
          e.preventDefault()
          handleOpenPrint(formData, formGLEntries)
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
  }, [viewMode, focusedPayment, formData, formGLEntries, lookupOpen, printOpen, router, fetchCashPayments])

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs rounded-lg border border-border shadow-xs font-sans">
      
      {/* ─────────────────────────────────────────────────────────────
          SCREEN 1: รายการใบจ่ายเงินสด (List Mode matching APM260 / APM110)
      ───────────────────────────────────────────────────────────── */}
      {viewMode === "list" && (
        <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
          {/* Header Action Bar (shrink-0) */}
          <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="p-1.5 bg-emerald-600/10 text-emerald-600 rounded">
                <Banknote className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-foreground tracking-tight">
                    จัดทำใบจ่ายเงินสด (Online Process Payment Cash R.V.)
                  </span>
                  <Badge variant="outline" className="font-mono text-[10px] text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                    APM210C
                  </Badge>
                  <Badge variant="secondary" className="text-[11px] font-normal text-slate-600 bg-slate-100 dark:bg-slate-800">
                    บริษัท 99 | สาขา 00
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  ทั้งหมด <strong className="font-mono text-foreground">{filteredPayments.length}</strong> รายการ · ยอดจ่ายสดรวม <strong className="font-mono text-emerald-600 dark:text-emerald-400">{formatCurrency(totalSumAmount)}</strong> บาท
                </div>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={fetchCashPayments}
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
              <div className="relative flex-1 min-w-[280px]">
                <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="ค้นหาเลขที่ใบจ่ายเงินสด, ชื่อผู้รับเงิน, คำอธิบาย..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setPage(1)
                  }}
                  className="pl-8 h-7 text-xs bg-background border-border"
                />
              </div>

              <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-md border border-border/50">
                <button
                  type="button"
                  onClick={() => { setStatusFilter("all"); setPage(1); }}
                  className={cn(
                    "px-2.5 py-0.5 rounded text-[11px] font-medium transition-colors",
                    statusFilter === "all" ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground"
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
                  <TableHead className="w-28 text-center font-semibold text-[11px] font-mono">เลขที่ใบจ่ายสด</TableHead>
                  <TableHead className="w-24 text-center font-semibold text-[11px] font-mono">วันที่</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px] font-mono">แผนก</TableHead>
                  <TableHead className="min-w-[200px] font-semibold text-[11px]">ชื่อผู้รับเงิน</TableHead>
                  <TableHead className="min-w-[250px] font-semibold text-[11px]">คำอธิบายรายการ</TableHead>
                  <TableHead className="w-32 text-right font-semibold text-[11px] font-mono">จำนวนเงิน</TableHead>
                  <TableHead className="w-20 text-center font-semibold text-[11px]">จัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-64 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
                        <span>กำลังโหลดข้อมูลใบจ่ายเงินสด...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : paginatedPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="h-64 text-center text-xs text-muted-foreground">
                      ไม่พบข้อมูลใบจ่ายเงินสดตามเงื่อนไขที่ระบุ
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedPayments.map((p, idx) => {
                    const globalIdx = (page - 1) * PAGE_SIZE + idx
                    const isFocused = focusedPaymentNo === p.payment_no
                    const isCancelled = p.status === "I"
                    const rowAmt = p.amount || p.total_amount || 0

                    return (
                      <TableRow
                        key={p.payment_no}
                        onClick={() => setFocusedPaymentNo(p.payment_no)}
                        onDoubleClick={() => handleViewDetail(p)}
                        className={cn(
                          "h-8 py-1 px-2.5 cursor-pointer text-xs transition-colors border-b border-border/50",
                          isFocused
                            ? "bg-emerald-500/10 hover:bg-emerald-500/15 font-medium border-l-4 border-l-emerald-600"
                            : "hover:bg-muted/40",
                          idx % 2 === 1 && !isFocused && "bg-muted/15"
                        )}
                        title="ดับเบิลคลิกเพื่อดูหรือแก้ไขข้อมูล (F6)"
                      >
                        {/* 1. Seq */}
                        <TableCell className="text-center font-mono text-muted-foreground text-[10px] py-1 px-2">
                          {isFocused ? (
                            <span className="text-emerald-600 font-bold">►</span>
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
                        <TableCell className="text-center font-mono font-bold text-emerald-600 dark:text-emerald-400 py-1">
                          {p.payment_no}
                        </TableCell>

                        {/* 4. Date */}
                        <TableCell className="text-center font-mono text-muted-foreground py-1">
                          {p.payment_date_formatted || p.payment_date}
                        </TableCell>

                        {/* 5. Dept */}
                        <TableCell className="text-center font-mono text-foreground py-1">
                          {p.department || "11"}
                        </TableCell>

                        {/* 6. Payee Name */}
                        <TableCell className="font-medium text-foreground py-1 truncate max-w-[200px]">
                          {p.payee_name}
                        </TableCell>

                        {/* 7. Narrative */}
                        <TableCell className="text-muted-foreground py-1 truncate max-w-[250px]">
                          {p.narrative || "-"}
                        </TableCell>

                        {/* 8. Amount */}
                        <TableCell className="text-right font-mono font-bold text-foreground py-1">
                          {formatCurrency(rowAmt)}
                        </TableCell>

                        {/* 9. Actions */}
                        <TableCell className="text-center py-1">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleViewDetail(p)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-emerald-600"
                              title="ดูรายละเอียด (F6)"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDirectPrint(p)
                              }}
                              className="h-6 w-6 p-0 text-muted-foreground hover:text-indigo-600"
                              title="พิมพ์ใบสำคัญจ่ายสด (F8)"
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
                  {totalSumAmount > 0 && (
                    <span className="ml-2 text-slate-500 font-mono">
                      · ยอดจ่ายสดรวมทั้งสิ้น <strong className="text-slate-800 dark:text-slate-200">{formatCurrency(totalSumAmount)}</strong> บาท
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
                  onClick={handleOpenAdd}
                  className="h-7 text-[11px] px-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium shadow-xs shrink-0"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> จัดทำใบจ่ายเงินสด (F1)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleViewDetail(focusedPayment)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Eye className="mr-1 h-3 w-3 text-emerald-600" /> ดูรายละเอียด (F6)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!focusedPayment}
                  onClick={() => focusedPayment && handleDirectPrint(focusedPayment)}
                  className="h-7 text-[11px] px-2.5 shrink-0"
                >
                  <Printer className="mr-1 h-3 w-3 text-slate-600" /> พิมพ์ใบสำคัญ (F8)
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchCashPayments}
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
          SCREEN 2: หน้าบันทึกใบจ่ายเงินสด (Form Mode matching APM260)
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
                  {isEditMode ? `ดู/แก้ไขใบสำคัญจ่ายเงินสดเลขที่ #${formData.payment_no}` : "จัดทำใบจ่ายเงินสด (Online Process Payment Cash R.V.)"}
                </h2>
                <Badge variant="outline" className="text-[10px] font-mono text-emerald-600 bg-emerald-500/10 border-emerald-500/30">
                  APM210C
                </Badge>
                {isEditMode ? (
                  <Badge variant="outline" className="text-[10px] font-semibold text-amber-700 bg-amber-50 border-amber-300 dark:bg-amber-950/40 dark:text-amber-400">
                    โหมดดูเอกสารเดิม #{formData.payment_no}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-400">
                    โหมดสร้างใบจ่ายเงินสดใหม่
                  </Badge>
                )}
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleF5Reset}
              className="h-7 text-xs gap-1 text-slate-600 hover:text-emerald-600 border-slate-300"
              title="ล้างค่าและคืนค่าเริ่มต้น"
            >
              <RotateCcw className="h-3 w-3" />
              F5 คืนค่าใบจ่ายสด
            </Button>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              CARD 1: ข้อมูลหัวเอกสารใบจ่ายเงินสด (SCRN01 - Fix ด้านบน ไม่เลื่อน)
          ───────────────────────────────────────────────────────────── */}
          <div className="px-3 sm:px-4 pt-3 pb-1 shrink-0">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-3 sm:p-3.5 shadow-xs space-y-2.5">
              <div className="font-semibold text-slate-800 dark:text-slate-200 border-b pb-1.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-emerald-600" />
                  <span>1. ข้อมูลหัวเอกสารใบจ่ายเงินสด (SCRN01 - Cash Payment Header)</span>
                </div>
                <span className="text-slate-500 font-normal text-[11px]">
                  * การจ่ายเงินสดในมือ (0-1-01-00) สำหรับรายจ่ายเบ็ดเตล็ดและค่าใช้จ่ายทั่วไป
                </span>
              </div>

              {/* Row 1: บริษัท, สาขา, เลขที่ใบจ่ายสด, วันที่ทำรายการ */}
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
                    เลขที่ใบจ่ายสด (Cash Voucher No.)
                  </label>
                  <Input
                    value={formData.payment_no || "(ระบบรันอัตโนมัติ)"}
                    disabled
                    className={cn(
                      "h-7 text-xs font-mono font-bold",
                      isEditMode
                        ? "text-red-700 dark:text-red-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                        : "text-emerald-700 dark:text-emerald-400 bg-slate-50 dark:bg-slate-800 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                    )}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    วันที่ทำรายการ (Payment Date)
                  </label>
                  <AS400DatePicker
                    value={formData.payment_date}
                    onChange={(v) => setFormData(p => ({ ...p, payment_date: v }))}
                  />
                </div>
              </div>

              {/* Row 2: แผนก, ชื่อผู้รับเงิน, คำอธิบายรายการ */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    แผนก (Department - SFLDEP)
                  </label>
                  <div className="flex gap-1">
                    <Input
                      value={formData.department}
                      onChange={(e) => setFormData(p => ({ ...p, department: e.target.value }))}
                      className="h-7 text-xs font-mono font-bold"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openLookup("dept")}
                      className="h-7 px-2 text-xs text-emerald-700 border-emerald-300 hover:bg-emerald-50"
                      title="ค้นหาแผนก (F4)"
                    >
                      <Search className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ชื่อผู้รับเงิน / พนักงาน / ร้านค้า <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    value={formData.payee_name}
                    onChange={(e) => setFormData(p => ({ ...p, payee_name: e.target.value }))}
                    className="h-7 text-xs font-medium"
                    placeholder="ระบุชื่อผู้รับเงิน"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    คำอธิบายรายการ (G/L Narrative)
                  </label>
                  <Input
                    value={formData.narrative}
                    onChange={(e) => setFormData(p => ({ ...p, narrative: e.target.value }))}
                    placeholder="คำอธิบาย เช่น ค่าจัดซื้อวัสดุสำนักงาน, ค่าพาหนะ..."
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              {/* Row 3: จำนวนเงิน, VAT 7%, WHT, Net Amount */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    จำนวนเงินฐาน (Base Amount)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.amount}
                    onChange={(e) => {
                      const amt = parseFloat(e.target.value) || 0
                      handleAmountChange(amt, formData.vat_amount, formData.wht_amount)
                    }}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono font-bold text-right pr-2"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    ภาษีมูลค่าเพิ่ม (VAT 7%)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.vat_amount}
                    onChange={(e) => {
                      const vat = parseFloat(e.target.value) || 0
                      handleAmountChange(formData.amount, vat, formData.wht_amount)
                    }}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono font-bold text-right pr-2 text-blue-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1 block">
                    หัก ณ ที่จ่าย (WHT)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.wht_amount}
                    onChange={(e) => {
                      const wht = parseFloat(e.target.value) || 0
                      handleAmountChange(formData.amount, formData.vat_amount, wht)
                    }}
                    onFocus={(e) => e.target.select()}
                    className="h-7 text-xs font-mono font-bold text-right pr-2 text-amber-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 mb-1 block">
                    ยอดเงินจ่ายสดสุทธิ (Net Cash Amount)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    value={formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount)}
                    disabled
                    className="h-7 text-xs font-mono font-black text-right pr-2 text-emerald-700 dark:text-emerald-400 bg-emerald-50/40 border-emerald-300 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              ส่วนที่ 2: แท็บข้อมูลรายการ (แท็บ 1: สรุปการจ่ายเงินสด / แท็บ 2: ลงบัญชี GL)
              (มี Scrollbar เฉพาะส่วนตาราง Flex-1 ตามมาตรฐาน APM260 ภาพที่ 3-4)
          ───────────────────────────────────────────────────────────── */}
          <div className="flex-1 min-h-0 px-3 sm:px-4 pb-2 pt-1 flex flex-col">
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col h-full">
              {/* Tab Navigation Header (shrink-0) */}
              <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/60 px-4 pt-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFormTab("details")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "details"
                        ? "border-emerald-600 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>1. สรุปรายละเอียดการจ่ายเงินสด (Summary)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormTab("gl")}
                    className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer ${
                      formTab === "gl"
                        ? "border-blue-600 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t-md shadow-xs -mb-[1px]"
                        : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>2. การลงบัญชีแยกประเภททั่วไป (G/L - SCRN02)</span>
                    {formGLEntries.length > 0 && (
                      <span className="ml-1 px-2 py-0.5 text-[11px] rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-mono font-semibold">
                        {formGLEntries.length}
                      </span>
                    )}
                  </button>
                </div>

                {/* Right Tab Bar Info & Actions */}
                <div className="flex items-center gap-3 pb-1.5">
                  {formTab === "details" ? (
                    <div className="flex items-center gap-2 px-2.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-md">
                      <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        ยอดจ่ายสดสุทธิ:
                      </span>
                      <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount))} บาท
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      {isGLBalanced ? (
                        <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500 text-[11px] gap-1 py-0.5">
                          <CheckCircle2 className="h-3 w-3" />
                          เดบิต = เครดิต ({formatCurrency(totalDr)} บาท)
                        </Badge>
                      ) : (
                        <Badge className="bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500 text-[11px] gap-1 py-0.5">
                          <AlertCircle className="h-3 w-3" />
                          ไม่สมดุล! ผลต่าง: {formatCurrency(Math.abs(totalDr - totalCr))} บาท
                        </Badge>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFormGLEntries(prev => [
                            ...prev,
                            {
                              seq_no: prev.length + 1,
                              prefix_code: "00-00",
                              account_code: "",
                              account_name: "",
                              debit_credit: "D",
                              amount: 0.0,
                              narrative: formData.narrative || `จ่ายชำระ ${formData.payee_name}`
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

              {/* TAB 1: Cash Voucher Details & Breakdown */}
              {formTab === "details" && (
                <div className="flex-1 min-h-0 overflow-auto bg-card shadow-inner p-4 space-y-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 space-y-3">
                    <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200 border-b pb-2 flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-emerald-600" />
                      <span>สรุปข้อมูลใบสำคัญจ่ายเงินสด</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <span className="text-slate-500 block mb-0.5">ผู้รับเงิน / พนักงาน / ร้านค้า: </span>
                        <strong className="text-slate-900 dark:text-slate-100 text-sm">{formData.payee_name || "-"}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block mb-0.5">วันที่ทำรายการ: </span>
                        <strong className="font-mono text-slate-900 dark:text-slate-100">{formData.payment_date}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block mb-0.5">แผนก: </span>
                        <strong className="font-mono text-slate-900 dark:text-slate-100">{formData.department}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block mb-0.5">วิธีจ่ายเงิน: </span>
                        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300">
                          เงินสดในมือ (0-1-01-00)
                        </Badge>
                      </div>
                      <div className="md:col-span-2">
                        <span className="text-slate-500 block mb-0.5">คำอธิบายรายการ: </span>
                        <span className="text-slate-700 dark:text-slate-300">{formData.narrative || "-"}</span>
                      </div>
                    </div>

                    <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <span className="text-xs text-slate-500">จำนวนเงินตัวอักษร:</span>
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                          ( {thaiBahtText(formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount))} )
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-slate-500">ยอดเงินจ่ายสดสุทธิ:</span>
                        <div className="font-mono font-bold text-xl text-emerald-700 dark:text-emerald-400">
                          {formatCurrency(formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount))} บาท
                        </div>
                      </div>
                    </div>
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
                          <TableHead className="w-12 text-center">Sq No</TableHead>
                          <TableHead className="w-20 text-center">Prefix</TableHead>
                          <TableHead className="w-32 font-bold">Account Code</TableHead>
                          <TableHead className="min-w-[180px]">Description</TableHead>
                          <TableHead className="w-24 text-center">Type (Dr/Cr)</TableHead>
                          <TableHead className="w-32 text-right text-blue-700 dark:text-blue-300 font-bold">Amount (จำนวนเงิน)</TableHead>
                          <TableHead className="w-14 text-center">ลบ</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="text-xs divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                        {formGLEntries.map((gl, idx) => (
                          <TableRow key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <TableCell className="text-center text-slate-400 py-1.5">{idx + 1}</TableCell>
                            <TableCell className="text-center py-1.5">
                              <Input
                                value={gl.prefix_code}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormGLEntries(prev => prev.map((item, i) => i === idx ? { ...item, prefix_code: val } : item))
                                }}
                                className="h-7 text-xs font-mono text-center px-1"
                              />
                            </TableCell>
                            <TableCell className="py-1.5 font-bold text-slate-900 dark:text-slate-100">
                              <div className="flex items-center gap-1">
                                <Input
                                  value={gl.account_code}
                                  onChange={(e) => {
                                    const val = e.target.value
                                    setFormGLEntries(prev => prev.map((item, i) => i === idx ? { ...item, account_code: val } : item))
                                  }}
                                  className="h-7 text-xs font-mono font-bold"
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openLookup("account", idx)}
                                  className="h-7 w-7 text-slate-400 hover:text-emerald-600 shrink-0"
                                >
                                  <Search className="h-3 w-3" />
                                </Button>
                              </div>
                            </TableCell>
                            <TableCell className="py-1.5 font-sans">
                              <Input
                                value={gl.account_name}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormGLEntries(prev => prev.map((item, i) => i === idx ? { ...item, account_name: val } : item))
                                }}
                                className="h-7 text-xs font-medium"
                              />
                            </TableCell>
                            <TableCell className="text-center py-1.5">
                              <select
                                value={gl.debit_credit}
                                onChange={(e) => {
                                  const val = e.target.value
                                  setFormGLEntries(prev => prev.map((item, i) => i === idx ? { ...item, debit_credit: val } : item))
                                }}
                                className={cn(
                                  "h-7 text-xs font-bold rounded border px-2 py-0.5",
                                  gl.debit_credit === "D"
                                    ? "bg-blue-50 text-blue-700 border-blue-300"
                                    : "bg-purple-50 text-purple-700 border-purple-300"
                                )}
                              >
                                <option value="D">Dr (เดบิต)</option>
                                <option value="C">Cr (เครดิต)</option>
                              </select>
                            </TableCell>
                            <TableCell className="text-right py-1.5">
                              <Input
                                type="number"
                                step="0.01"
                                value={gl.amount}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0
                                  setFormGLEntries(prev => prev.map((item, i) => i === idx ? { ...item, amount: val } : item))
                                }}
                                onFocus={(e) => e.target.select()}
                                className="h-7 text-xs font-mono font-bold text-right"
                              />
                            </TableCell>
                            <TableCell className="text-center py-1.5">
                              {formGLEntries.length > 2 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setFormGLEntries(prev => prev.filter((_, i) => i !== idx))}
                                  className="h-7 w-7 text-rose-500 hover:text-rose-700"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}

                        {/* GL Summary Row */}
                        <TableRow className="bg-slate-50 dark:bg-slate-800 font-bold border-t-2 border-slate-300 dark:border-slate-700">
                          <TableCell colSpan={4} className="text-right py-2 font-sans">
                            <div className="flex items-center justify-between px-2">
                              <span className="text-slate-500 font-normal text-[11px]">
                                จำนวนเงินตัวอักษร: <strong className="text-emerald-700 dark:text-emerald-300 font-bold font-sans">({thaiBahtText(totalDr)})</strong>
                              </span>
                              <span>รวมยอดเดบิต / เครดิต:</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center font-mono font-bold text-xs py-2">
                            Dr: {formatCurrency(totalDr)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-sm text-emerald-700 dark:text-emerald-300 py-2">
                            Cr: {formatCurrency(totalCr)}
                          </TableCell>
                          <TableCell></TableCell>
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
                Entry User : Admin : {formData.payment_date || getTodayAS400Date()} | Status: ปกติ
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
                F5 คืนค่าใบจ่ายสด
              </Button>

              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => handleOpenPrint(formData, formGLEntries)}
                className="h-7 text-xs gap-1.5 text-indigo-700 border-indigo-300 hover:bg-indigo-50 shrink-0"
              >
                <Printer className="h-3.5 w-3.5 text-indigo-600" />
                พิมพ์ใบสำคัญ (F8)
              </Button>

              <Button
                size="sm"
                disabled={saving || !isGLBalanced}
                onClick={handleSavePayment}
                className="h-7 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1.5 shadow-sm"
              >
                <Check className="h-3.5 w-3.5" />
                {saving ? "กำลังบันทึก..." : "F1 Write ลงบัญชี / บันทึก (Enter)"}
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
        onSelect={handleSelectLookup}
      />

      {/* ─────────────────────────────────────────────────────────────
          VOUCHER PRINT MODAL
      ───────────────────────────────────────────────────────────── */}
      <VoucherPrintDialog
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
