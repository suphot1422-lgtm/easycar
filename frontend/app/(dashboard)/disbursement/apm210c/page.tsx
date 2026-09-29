"use client"

import React, { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import {
  Search, RefreshCw, Plus, Banknote,
  ChevronLeft, ChevronRight, Eye, Printer, AlertCircle, CheckCircle2, Trash2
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
import { cn, formatCurrency, as400SortCompare, thaiBahtText } from "@/lib/utils"
import { SearchLookupDialog, LookupItem } from "../components/SearchLookupDialog"
import { VoucherPrintDialog, VoucherPrintData } from "../components/VoucherPrintDialog"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "https://opensoft.aimar.cloud"
const PAGE_SIZE = 10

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

  const [payments, setPayments] = useState<CashPaymentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // Lookups
  const [departments, setDepartments] = useState<LookupItem[]>([])
  const [accounts, setAccounts] = useState<LookupItem[]>([])

  // F4 Lookup Modal
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupItem[]>([])
  const [lookupTargetField, setLookupTargetField] = useState<string>("")
  const [targetGLIndex, setTargetGLIndex] = useState<number | null>(null)

  // Detail Modal
  const [selectedPayment, setSelectedPayment] = useState<CashPaymentItem | null>(null)
  const [paymentDetail, setPaymentDetail] = useState<{
    header: any
    invoices: any[]
    gl_entries: GLEntry[]
  } | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  // Print Dialog
  const [printData, setPrintData] = useState<VoucherPrintData | null>(null)
  const [printOpen, setPrintOpen] = useState(false)

  // Entry Modal (Step Wizard)
  const [entryModalOpen, setEntryModalOpen] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)
  const [saving, setSaving] = useState(false)

  const [formData, setFormData] = useState({
    payment_no: 0,
    payment_date: "29/09/26",
    payee_name: "",
    department: "11",
    amount: 0,
    vat_amount: 0,
    wht_amount: 0,
    net_amount: 0,
    narrative: "",
  })
  const [formGLEntries, setFormGLEntries] = useState<GLEntry[]>([])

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
      setPayments(data.items || [])
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchCashPayments()
    fetchLookups()
  }, [fetchCashPayments, fetchLookups])

  // ── Keyboard Shortcuts ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && !entryModalOpen) {
        e.preventDefault()
        handleOpenAdd()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (entryModalOpen) {
          setEntryModalOpen(false)
        } else if (detailModalOpen) {
          setDetailModalOpen(false)
        } else {
          router.push("/disbursement")
        }
      } else if (e.key === "F12" && !entryModalOpen) {
        e.preventDefault()
        fetchCashPayments()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [router, fetchCashPayments, entryModalOpen, detailModalOpen])

  // ── Open Add Mode ──
  const handleOpenAdd = () => {
    setCurrentStep(1)
    setFormData({
      payment_no: 0,
      payment_date: "29/09/26",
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
        prefix_code: "0000",
        account_code: "5-3-01-00",
        account_name: "ค่าใช้จ่ายทั่วไป",
        debit_credit: "D",
        amount: 0,
        narrative: "จ่ายเงินสด",
      },
      {
        seq_no: 2,
        prefix_code: "0000",
        account_code: "0-1-01-00",
        account_name: "เงินสดในมือ",
        debit_credit: "C",
        amount: 0,
        narrative: "จ่ายเงินสด",
      },
    ])
    setEntryModalOpen(true)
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
            prefix_code: "0000",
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

  // ── Step Navigation & Validation ──
  const validateStep = (step: number): boolean => {
    if (step === 1) {
      if (!formData.payee_name.trim()) {
        alert("กรุณาระบุชื่อผู้รับเงิน / พนักงาน / ร้านค้า")
        return false
      }
      const net = formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount)
      if (net <= 0) {
        alert("กรุณาระบุจำนวนเงินที่ต้องการจ่าย (ต้องมากกว่า 0)")
        return false
      }
      // Auto-populate GL entries if they are currently 0
      setFormGLEntries((prev) => {
        const next = [...prev]
        if (next.length >= 2) {
          if (!next[0].amount || next[0].amount === 0) {
            next[0].amount = formData.amount + formData.vat_amount
          }
          if (!next[1].amount || next[1].amount === 0) {
            next[1].amount = net
          }
        }
        return next
      })
    } else if (step === 2) {
      if (!isGLBalanced) {
        alert(`การลงบัญชี GL ยังไม่สมดุล! ยอดเดบิตและเครดิตต้องเท่ากัน`)
        return false
      }
      const totDr = formGLEntries.filter(g => g.debit_credit === "D").reduce((s, g) => s + (g.amount || 0), 0)
      if (totDr <= 0) {
        alert("ยอดเงินในการลงบัญชี GL ต้องมากกว่า 0")
        return false
      }
    }
    return true
  }

  const handleNextStep = () => {
    if (!validateStep(currentStep)) return
    setCurrentStep((s) => s + 1)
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

  // ── View Detail ──
  const handleViewDetail = async (item: CashPaymentItem) => {
    setSelectedPayment(item)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${item.payment_no}`)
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

  // ── Open Print ──
  const handleOpenPrint = (header: any, gl_entries: GLEntry[]) => {
    const net = header.net_amount || header.amount || header.total_amount || 0
    const printObj: VoucherPrintData = {
      voucher_title: "ใบสำคัญจ่ายเงินสด (Cash Payment Voucher)",
      doc_no: header.payment_no || header.doc_no,
      doc_date: header.payment_date || header.payment_date_formatted || "29/09/26",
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

  // ── Save Cash Payment ──
  const handleSavePayment = async () => {
    if (!formData.payee_name.trim()) {
      alert("กรุณากรอกชื่อผู้รับเงิน / พนักงาน / ร้านค้า")
      return
    }

    const net = formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount)
    if (net <= 0) {
      alert("ยอดเงินสุทธิต้องมากกว่า 0")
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
      setEntryModalOpen(false)
      fetchCashPayments()
    } catch (err: any) {
      alert(err.message || "เกิดข้อผิดพลาดในการบันทึก")
    } finally {
      setSaving(false)
    }
  }

  // ── Filtered & Paginated ──
  const filteredPayments = useMemo(() => {
    let result = [...payments]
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
  }, [payments, searchQuery])

  const totalPages = Math.ceil(filteredPayments.length / PAGE_SIZE) || 1
  const paginatedPayments = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredPayments.slice(start, start + PAGE_SIZE)
  }, [filteredPayments, page])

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
      {/* ── Top Header Bar (Rule 10: No top-left back button) ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-sm px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded text-xs">
                APM210C
              </span>
              <h1 className="text-base font-bold text-slate-800 dark:text-slate-100">
                จัดทำใบจ่ายเงินสด (Online Process Payment Cash R.V.)
              </h1>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={handleOpenAdd}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs h-8 px-3 flex items-center gap-1.5 shadow"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>จัดทำใบจ่ายเงินสด (F1)</span>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={fetchCashPayments}
            disabled={loading}
            className="h-8 px-2.5 text-xs bg-white dark:bg-slate-900 border-slate-300"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 mr-1", loading && "animate-spin")} />
            <span>รีเฟรช (F12)</span>
          </Button>
        </div>
      </div>

      {/* ── Search Toolbar (SCRN00 Parameters) ── */}
      <div className="bg-white dark:bg-slate-900 rounded border border-slate-300 dark:border-slate-800 p-3 shadow-sm flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 flex-1 min-w-[280px] max-w-md">
          <div className="relative w-full">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              placeholder="ค้นหาเลขที่ใบจ่ายเงินสด, ชื่อผู้รับเงิน, คำอธิบาย..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="pl-9 h-8 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 focus-visible:ring-emerald-500"
            />
          </div>
        </div>
        <div className="text-xs text-slate-500">
          พบทั้งหมด: <strong className="text-emerald-600">{filteredPayments.length} รายการ</strong>
        </div>
      </div>

      {/* ── Payments Master Table Card (Rule 12: Viewport Bounded & Inner Scroll) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
        <div className="overflow-auto max-h-[calc(100vh-390px)] min-h-[260px] relative scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
          <Table className="text-xs w-full border-collapse">
            <TableHeader className="bg-slate-100/90 dark:bg-slate-800/90 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10 shadow-sm text-xs">
              <TableRow>
                <TableHead className="w-14 text-center font-bold whitespace-nowrap">สถานะ</TableHead>
                <TableHead className="w-28 font-bold whitespace-nowrap">เลขที่ใบจ่ายสด</TableHead>
                <TableHead className="w-24 text-center font-bold whitespace-nowrap">วันที่</TableHead>
                <TableHead className="w-20 text-center font-bold whitespace-nowrap">แผนก</TableHead>
                <TableHead className="font-bold whitespace-nowrap">ชื่อผู้รับเงิน</TableHead>
                <TableHead className="font-bold whitespace-nowrap">คำอธิบายรายการ</TableHead>
                <TableHead className="w-32 text-right font-bold whitespace-nowrap">จำนวนเงิน</TableHead>
                <TableHead className="w-20 text-center font-bold whitespace-nowrap">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                    <RefreshCw className="h-5 w-5 animate-spin mx-auto mb-2 text-emerald-500" />
                    <span>กำลังโหลดข้อมูลใบจ่ายเงินสด...</span>
                  </TableCell>
                </TableRow>
              ) : paginatedPayments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-slate-400">
                    ไม่พบรายการใบจ่ายเงินสด
                  </TableCell>
                </TableRow>
              ) : (
                paginatedPayments.map((p) => (
                  <TableRow key={p.payment_no} className="hover:bg-slate-50 text-xs">
                    <TableCell className="text-center whitespace-nowrap">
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
                    <TableCell className="font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {p.payment_no}
                    </TableCell>
                    <TableCell className="text-center text-slate-600 whitespace-nowrap">
                      {p.payment_date || p.payment_date_formatted}
                    </TableCell>
                    <TableCell className="text-center font-mono whitespace-nowrap">
                      {p.department || "11"}
                    </TableCell>
                    <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                      {p.payee_name}
                    </TableCell>
                    <TableCell className="text-slate-600 truncate max-w-xs">
                      {p.narrative || "-"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCurrency(p.amount || p.total_amount)}
                    </TableCell>
                    <TableCell className="text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewDetail(p)}
                          className="h-7 w-7 p-0 text-slate-600 hover:text-emerald-600"
                          title="ดูรายละเอียด (F8)"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDirectPrint(p)}
                          className="h-7 w-7 p-0 text-slate-600 hover:text-emerald-600"
                          title="พิมพ์ใบสำคัญจ่ายสด"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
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

    {/* Fixed Bottom Footer Bar (APM130 Standard) */}
    <footer className="fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
        <span>
          แสดง <strong>{filteredPayments.length}</strong> รายการ จาก AS/400
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          onClick={handleOpenAdd}
          className="h-8 bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs gap-1.5 shadow-sm"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>+ จัดทำใบจ่ายเงินสด (F1)</span>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={fetchCashPayments}
          disabled={loading}
          className="h-8 text-xs gap-1 text-slate-600 border-slate-300"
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
          className="h-8 text-xs text-slate-600 dark:text-slate-300 border-slate-300 hover:bg-slate-100"
        >
          ออก (F3)
        </Button>
      </div>
    </footer>

      {/* ── 3-STEP ENTRY WIZARD (SCRN01 Header -> SCRN02 GL Distribution -> SCRN03 Summary) ── */}
      <Dialog open={entryModalOpen} onOpenChange={setEntryModalOpen}>
        <DialogContent showClose={false} className="max-w-3xl max-h-[88vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 shadow-2xl">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold text-slate-800 dark:text-slate-100">
                  จัดทำใบสำคัญจ่ายเงินสด (Cash Payment Voucher)
                </DialogTitle>
                <p className="text-xs text-slate-500 mt-0.5">
                  ขั้นตอนที่ {currentStep} จาก 3:{" "}
                  {currentStep === 1 && "หัวเอกสารและจำนวนเงิน (SCRN01)"}
                  {currentStep === 2 && "การลงบัญชี GL เดบิตค่าใช้จ่าย / เครดิตเงินสด (SCRN02)"}
                  {currentStep === 3 && "สรุปยอดเงินและยืนยัน (SCRN03)"}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[
                  { step: 1, title: "ขั้นตอนที่ 1: หัวเอกสารและจำนวนเงิน (SCRN01)" },
                  { step: 2, title: "ขั้นตอนที่ 2: การลงบัญชี GL เดบิตค่าใช้จ่าย / เครดิตเงินสด (SCRN02)" },
                  { step: 3, title: "ขั้นตอนที่ 3: สรุปยอดเงินและยืนยัน (SCRN03)" },
                ].map(({ step, title }) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => {
                      if (step > currentStep) {
                        if (!validateStep(currentStep)) return
                      }
                      setCurrentStep(step)
                    }}
                    title={title}
                    className={cn(
                      "w-7 h-7 rounded-full text-xs font-bold transition-all flex items-center justify-center cursor-pointer hover:scale-105",
                      currentStep === step
                        ? "bg-emerald-600 text-white shadow ring-2 ring-emerald-300 dark:ring-emerald-700"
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

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">เลขที่ใบจ่ายสด</label>
                    <Input disabled value="สร้างอัตโนมัติ (Auto)" className="h-8 text-xs bg-slate-100 font-mono text-slate-500" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">วันที่จ่ายเงิน</label>
                    <AS400DatePicker
                      value={formData.payment_date}
                      onChange={(val) => setFormData((prev) => ({ ...prev, payment_date: val }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">รหัสแผนก</label>
                    <div className="flex gap-1.5">
                      <Input
                        value={formData.department}
                        onChange={(e) => setFormData((prev) => ({ ...prev, department: e.target.value }))}
                        className="h-8 text-xs font-mono"
                      />
                      <Button size="sm" variant="outline" type="button" onClick={() => openLookup("dept")} className="h-8 px-2 text-xs">
                        F4
                      </Button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้รับเงิน / พนักงาน / ร้านค้า</label>
                  <Input
                    value={formData.payee_name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, payee_name: e.target.value }))}
                    className="h-8 text-xs font-medium"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">จำนวนเงิน</label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.amount}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const amt = parseFloat(e.target.value) || 0
                        handleAmountChange(amt, formData.vat_amount, formData.wht_amount)
                      }}
                      className="h-8 text-xs text-right font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">ภาษีมูลค่าเพิ่ม (VAT)</label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.vat_amount}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const vat = parseFloat(e.target.value) || 0
                        handleAmountChange(formData.amount, vat, formData.wht_amount)
                      }}
                      className="h-8 text-xs text-right font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">ยอดจ่ายเงินสดสุทธิ</label>
                    <Input
                      disabled
                      value={formatCurrency(formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount))}
                      className="h-8 text-xs text-right font-mono font-bold text-emerald-700 bg-emerald-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">คำอธิบายการจ่ายเงิน</label>
                  <Input
                    value={formData.narrative}
                    onChange={(e) => setFormData((prev) => ({ ...prev, narrative: e.target.value }))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-700">การบันทึกบัญชี GL</span>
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

                <div className="border border-slate-200 rounded overflow-hidden">
                  <Table>
                    <TableHeader className="bg-slate-100 text-xs">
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

                <div
                  className={cn(
                    "p-3 rounded border flex items-center justify-between text-xs",
                    isGLBalanced ? "bg-emerald-50 text-emerald-900 border-emerald-300" : "bg-red-50 text-red-900 border-red-300"
                  )}
                >
                  <div className="flex items-center gap-2">
                    {isGLBalanced ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertCircle className="h-4 w-4 text-red-600" />}
                    <span className="font-bold">
                      {isGLBalanced
                        ? "ผลรวมเดบิต = เครดิต สมดุลเรียบร้อย"
                        : `เดบิตและเครดิตไม่สมดุล (ต่างกัน ${formatCurrency(Math.abs(totalDr - totalCr))} บาท)`}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs">
                    <span>Dr: <strong>{formatCurrency(totalDr)}</strong></span>
                    <span>Cr: <strong>{formatCurrency(totalCr)}</strong></span>
                  </div>
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 rounded border border-slate-200 space-y-3">
                  <h3 className="font-bold text-sm text-slate-800 border-b pb-2">
                    สรุปการจัดทำใบสำคัญจ่ายเงินสด
                  </h3>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">ผู้รับเงิน: </span>
                      <strong>{formData.payee_name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">วันที่: </span>
                      <strong>{formData.payment_date}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">แผนก: </span>
                      <strong>{formData.department}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">คำอธิบาย: </span>
                      <span>{formData.narrative || "-"}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded border border-slate-200 flex justify-between items-center">
                    <div>
                      <span className="text-xs text-slate-500">จำนวนเงินตัวอักษร:</span>
                      <div className="font-bold text-slate-900 text-sm">
                        ( {thaiBahtText(formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount))} )
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-500">ยอดเงินสุทธิ:</span>
                      <div className="font-mono font-bold text-lg text-emerald-700">
                        {formatCurrency(formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount))} บาท
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex justify-between items-center sm:justify-between">
            <div>
              {currentStep > 1 && (
                <Button size="sm" variant="outline" onClick={() => setCurrentStep((s) => s - 1)} className="h-8 text-xs">
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" /> ย้อนกลับ
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setEntryModalOpen(false)} className="h-8 text-xs">
                ยกเลิก (Esc)
              </Button>
              {currentStep < 3 ? (
                <Button size="sm" onClick={handleNextStep} className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  ถัดไป <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  disabled={
                    saving ||
                    !isGLBalanced ||
                    (formData.net_amount || (formData.amount + formData.vat_amount - formData.wht_amount)) <= 0 ||
                    !formData.payee_name.trim()
                  }
                  onClick={handleSavePayment}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? "กำลังบันทึก..." : "ยืนยันและบันทึกใบจ่ายเงินสด (F9)"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── DETAIL MODAL ── */}
      <Dialog open={detailModalOpen} onOpenChange={setDetailModalOpen}>
        <DialogContent showClose={false} className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-white shadow-2xl">
          <DialogHeader className="px-6 py-3.5 bg-slate-100 border-b border-slate-200 flex justify-between items-center">
            <DialogTitle className="text-base font-bold text-slate-800">
              รายละเอียดใบสำคัญจ่ายเงินสด #{paymentDetail?.header?.payment_no}
            </DialogTitle>
          </DialogHeader>

          <div className="p-6 space-y-4 text-xs overflow-y-auto">
            {paymentDetail && (
              <>
                <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded border border-slate-200">
                  <div>
                    <span className="text-slate-500">ผู้รับเงิน: </span>
                    <strong>{paymentDetail.header.payee_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">วันที่: </span>
                    <strong className="font-mono">{paymentDetail.header.payment_date}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">ยอดเงินสุทธิ: </span>
                    <strong className="font-mono font-bold text-emerald-700 text-sm">
                      {formatCurrency(paymentDetail.header.net_amount || paymentDetail.header.amount)} บาท
                    </strong>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-700 mb-1.5">การบันทึกบัญชี GL:</h4>
                  <table className="w-full text-xs border border-slate-200">
                    <thead className="bg-slate-100 font-bold">
                      <tr>
                        <th className="p-1.5 text-left">รหัสบัญชี</th>
                        <th className="p-1.5 text-left">ชื่อบัญชี</th>
                        <th className="p-1.5 text-right w-24">เดบิต (Dr)</th>
                        <th className="p-1.5 text-right w-24">เครดิต (Cr)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentDetail.gl_entries.map((gl, i) => (
                        <tr key={i} className="border-b">
                          <td className="p-1.5 font-mono font-bold">{gl.account_code}</td>
                          <td className="p-1.5">{gl.account_name}</td>
                          <td className="p-1.5 text-right font-mono">{gl.debit_credit === "D" ? formatCurrency(gl.amount) : ""}</td>
                          <td className="p-1.5 text-right font-mono">{gl.debit_credit === "C" ? formatCurrency(gl.amount) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="px-6 py-2.5 bg-slate-100 border-t border-slate-200 flex justify-between">
            <Button
              size="sm"
              onClick={() => {
                if (paymentDetail) {
                  handleOpenPrint(paymentDetail.header, paymentDetail.gl_entries)
                }
              }}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs h-7 px-3 flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> พิมพ์ใบสำคัญจ่ายสด (F8)
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDetailModalOpen(false)} className="h-7 text-xs">
              ปิด (Esc)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lookups & Print */}
      <SearchLookupDialog open={lookupOpen} onOpenChange={setLookupOpen} title={lookupTitle} items={lookupItems} onSelect={handleSelectLookup} />
      <VoucherPrintDialog open={printOpen} onOpenChange={setPrintOpen} data={printData} />
    </div>
  )
}
