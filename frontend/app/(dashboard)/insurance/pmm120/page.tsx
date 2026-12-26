"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useNavigationGuard } from "@/lib/navigation-guard"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { AS400DatePicker } from "@/components/ui/as400-date-picker"
import { AS400AmountInput } from "@/components/ui/as400-amount-input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Plus,
  RefreshCw,
  LogOut,
  Search,
  Check,
  ArrowLeft,
  XCircle,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import { formatCurrency, thaiBahtText } from "@/lib/utils"

interface ReceiptListItem {
  status: string
  status_name: string
  doc_year: number
  company_code: string
  branch_code: string
  doc_no: number
  doc_date: string
  customer_code: string
  customer_name: string
  payment_type: string
  bank_code: string
  cheque_no: string
  due_date: string
  amount: number
  narration: string
  is_cancellable: boolean
}

interface OpenReceivable {
  key: string
  ref_year: number
  ref_company: string
  ref_branch: string
  ref_doc_code: string
  ref_doc_no: number
  ref_seq: number
  ref_date: string
  dept_code: string
  original_amount: number
  balance_amount: number
  order_no: number
  chassis_no: string
  ins_code: string
  selected: boolean
  amount_paid: number
}

function getMonthDates() {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const dd = String(now.getDate()).padStart(2, "0")
  return { from: `01/${mm}/${yy}`, to: `${dd}/${mm}/${yy}`, today: `${dd}/${mm}/${yy}`, period: `${mm}/${yy}` }
}

export default function PMM120Page() {
  const router = useRouter()
  const { clearGuard } = useNavigationGuard()
  const def = getMonthDates()
  const [screen, setScreen] = useState<1 | 2>(1)

  const [companies, setCompanies] = useState<{ code: string; name: string }[]>([])
  const [branches, setBranches] = useState<{ company_code: string; code: string; full_code: string; name: string }[]>([])
  const [banks, setBanks] = useState<{ code: string; name: string }[]>([])
  const [paymentTypes, setPaymentTypes] = useState<{ code: string; name: string }[]>([])

  // Screen 1 filters
  const [filterCmp, setFilterCmp] = useState("88")
  const [filterBrn, setFilterBrn] = useState("ALL")
  const [fromDate, setFromDate] = useState(def.from)
  const [toDate, setToDate] = useState(def.to)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<ReceiptListItem[]>([])
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)

  // Screen 2 form
  const [companyCode, setCompanyCode] = useState("88")
  const [branchCode, setBranchCode] = useState("00")
  const [period, setPeriod] = useState(def.period)
  const [docDate, setDocDate] = useState(def.today)
  const [customerCode, setCustomerCode] = useState("")
  const [paymentType, setPaymentType] = useState("1")
  const [bankCode, setBankCode] = useState("SCB")
  const [chequeNo, setChequeNo] = useState("")
  const [dueDate, setDueDate] = useState(def.today)
  const [amount, setAmount] = useState(0)
  const [narration, setNarration] = useState("")
  const [receivables, setReceivables] = useState<OpenReceivable[]>([])
  const [loadingRecv, setLoadingRecv] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<ReceiptListItem | null>(null)

  const showSuccess = (msg: string) => {
    setSuccessMsg(msg)
    setTimeout(() => setSuccessMsg(null), 4000)
  }

  useEffect(() => {
    fetch("/api/v1/insurance/pmm120/lookups")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return
        setCompanies(d.companies || [])
        setBranches(d.branches || [])
        setBanks(d.banks || [])
        setPaymentTypes(d.payment_types || [])
      })
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        company_code: filterCmp,
        branch_code: filterBrn,
        status: statusFilter,
        page: String(page),
        limit: "10",
      })
      if (fromDate) qs.set("from_date", fromDate)
      if (toDate) qs.set("to_date", toDate)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`/api/v1/insurance/pmm120/receipts?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setItems(json.items || [])
        setTotal(json.total || 0)
        setTotalAmount(json.total_amount || 0)
      }
    } finally {
      setLoading(false)
    }
  }, [filterCmp, filterBrn, fromDate, toDate, statusFilter, search, page])

  useEffect(() => {
    const t = setTimeout(fetchList, 180)
    return () => clearTimeout(t)
  }, [fetchList])

  const loadReceivables = useCallback(async (cno: string) => {
    if (!cno.trim()) { setReceivables([]); return }
    setLoadingRecv(true)
    try {
      const qs = new URLSearchParams({ customer_code: cno.trim(), company_code: companyCode, branch_code: branchCode })
      const res = await fetch(`/api/v1/insurance/pmm120/receivables?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const rows = (json.items || []).map((r: Omit<OpenReceivable, "key" | "selected" | "amount_paid">) => ({
          ...r,
          key: `${r.ref_year}-${r.ref_doc_code}-${r.ref_doc_no}-${r.ref_seq}`,
          selected: false,
          amount_paid: r.balance_amount,
        }))
        setReceivables(rows)
      }
    } finally {
      setLoadingRecv(false)
    }
  }, [companyCode, branchCode])

  const syncTotal = (rows: OpenReceivable[]) => {
    const sum = rows.filter((r) => r.selected).reduce((s, r) => s + Number(r.amount_paid || 0), 0)
    setAmount(Number(sum.toFixed(2)))
  }

  const handleOpenNew = () => {
    setFormError(null)
    setCompanyCode(filterCmp === "ALL" ? "88" : filterCmp)
    setBranchCode(filterBrn === "ALL" ? "00" : filterBrn)
    setPeriod(def.period)
    setDocDate(def.today)
    setCustomerCode("")
    setPaymentType("1")
    setBankCode("SCB")
    setChequeNo("")
    setDueDate(def.today)
    setAmount(0)
    setNarration("")
    setReceivables([])
    setScreen(2)
  }

  const handleSave = async () => {
    setFormError(null)
    if (!customerCode.trim()) { setFormError("กรุณาระบุรหัสลูกค้า"); return }
    if (amount <= 0) { setFormError("กรุณาระบุยอดรับเงินมากกว่า 0"); return }
    if ((paymentType === "2" || paymentType === "3") && !chequeNo.trim()) { setFormError("กรุณาระบุเลขที่เช็ค / อ้างอิง"); return }
    setSaving(true)
    try {
      const selectedItems = receivables
        .filter((r) => r.selected && r.amount_paid > 0)
        .map((r) => ({
          dept_code: r.dept_code,
          ref_year: r.ref_year,
          ref_doc_code: r.ref_doc_code,
          ref_doc_no: r.ref_doc_no,
          ref_seq: r.ref_seq,
          receipt_type: "23",
          amount: r.amount_paid,
        }))
      const res = await fetch("/api/v1/insurance/pmm120/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: companyCode,
          branch_code: branchCode,
          period,
          doc_date: docDate,
          customer_code: customerCode.trim(),
          payment_type: paymentType,
          bank_code: bankCode,
          cheque_no: chequeNo.trim(),
          due_date: dueDate,
          amount,
          narration: narration.trim(),
          items: selectedItems,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) { setFormError(json.detail || "ไม่สามารถบันทึกใบรับเงินได้"); return }
      showSuccess(json.message || "บันทึกใบรับเงินต่อประกันเรียบร้อยแล้ว")
      setScreen(1)
      fetchList()
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setSaving(true)
    try {
      const qs = new URLSearchParams({
        company_code: cancelTarget.company_code,
        branch_code: cancelTarget.branch_code,
        doc_year: String(cancelTarget.doc_year),
      })
      const res = await fetch(`/api/v1/insurance/pmm120/receipts/${cancelTarget.doc_no}/cancel?${qs}`, { method: "POST" })
      const json = await res.json().catch(() => ({}))
      setCancelTarget(null)
      if (!res.ok) { setFormError(json.detail || "ไม่สามารถยกเลิกเอกสารได้"); return }
      showSuccess(json.message || "ยกเลิกใบรับเงินเรียบร้อยแล้ว")
      fetchList()
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (cancelTarget) return
      if (e.key === "F1" && screen === 1) { e.preventDefault(); handleOpenNew() }
      else if (e.key === "F3") { e.preventDefault(); clearGuard(); router.push("/insurance") }
      else if (e.key === "F10" && screen === 2) { e.preventDefault(); handleSave() }
      else if (e.key === "F12" && screen === 2) { e.preventDefault(); setScreen(1) }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const totalPages = Math.max(1, Math.ceil(total / 10))
  const curBranches = branches.filter((b) => b.company_code === companyCode)

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="bg-white dark:bg-slate-900 border-b px-4 py-2 shrink-0 flex items-center justify-between">
        <div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {screen === 1 ? "รับเงินค่าต่อประกันปีถัดไป" : "เพิ่มใบรับเงินค่าต่อประกันปีถัดไป"}
          </h1>
          <p className="text-[11px] text-slate-500">ออกใบรับเงินแทน ตัดยอดลูกหนี้ต่อประกัน และอัปเดตสถานะเป็นชำระแล้วอัตโนมัติ</p>
        </div>
        {successMsg && (
          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {successMsg}
          </Badge>
        )}
      </div>

      {screen === 1 ? (
        <>
          <div className="bg-white dark:bg-slate-900 border-b px-4 py-2 shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center text-xs">
              <div className="md:col-span-3 flex items-center gap-1.5 min-w-0">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">บริษัท</label>
                <select value={filterCmp} onChange={(e) => { setFilterCmp(e.target.value); setPage(1) }} className="h-7 flex-1 min-w-0 rounded border border-slate-300 px-1.5 bg-white text-xs">
                  <option value="ALL">ทุกบริษัท</option>
                  {companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ตั้งแต่</label>
                <AS400DatePicker value={fromDate} onChange={(v) => { setFromDate(v); setPage(1) }} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ถึง</label>
                <AS400DatePicker value={toDate} onChange={(v) => { setToDate(v); setPage(1) }} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">สถานะ</label>
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} className="h-7 flex-1 rounded border border-slate-300 px-1.5 bg-white text-xs">
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
              <div className="md:col-span-3 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-2 top-1.5 text-slate-400" />
                  <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="เลขที่ / รหัสลูกค้า..." className="h-7 pl-7 text-xs" />
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-3">
            <div className="bg-white dark:bg-slate-900 border rounded-md overflow-hidden shadow-xs">
              <Table className="w-full text-xs">
                <TableHeader className="bg-slate-100 sticky top-0 z-10">
                  <TableRow className="h-8">
                    <TableHead className="w-16 text-center text-[11px] font-bold">สถานะ</TableHead>
                    <TableHead className="w-24 text-center text-[11px] font-bold">เลขที่เอกสาร</TableHead>
                    <TableHead className="w-20 text-center text-[11px] font-bold">วันที่รับ</TableHead>
                    <TableHead className="w-16 text-center text-[11px] font-bold">บ./สาขา</TableHead>
                    <TableHead className="text-[11px] font-bold">ลูกค้า</TableHead>
                    <TableHead className="w-28 text-center text-[11px] font-bold">ธนาคาร / เช็ค</TableHead>
                    <TableHead className="w-28 text-right text-[11px] font-bold">จำนวนเงิน</TableHead>
                    <TableHead className="w-16 text-center text-[11px] font-bold">ยกเลิก</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow><TableCell colSpan={8} className="h-32 text-center text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
                  ) : items.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="h-32 text-center text-slate-400">ไม่พบรายการใบรับเงินในช่วงวันที่ที่เลือก</TableCell></TableRow>
                  ) : (
                    items.map((r) => (
                      <TableRow key={`${r.company_code}-${r.branch_code}-${r.doc_year}-${r.doc_no}`} className="h-8 border-b hover:bg-slate-50">
                        <TableCell className="text-center">
                          <Badge className={`text-[10px] ${r.status === "A" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-700"}`}>{r.status_name}</Badge>
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700">{String(r.doc_no).padStart(6, "0")}</TableCell>
                        <TableCell className="text-center font-mono">{r.doc_date}</TableCell>
                        <TableCell className="text-center font-mono">{r.company_code}/{r.branch_code}</TableCell>
                        <TableCell><span className="font-mono text-slate-500 mr-1">{r.customer_code}</span>{r.customer_name}</TableCell>
                        <TableCell className="text-center font-mono text-[11px]">{r.bank_code} {r.cheque_no}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-700">{formatCurrency(r.amount)}</TableCell>
                        <TableCell className="text-center">
                          {r.is_cancellable && (
                            <Button type="button" size="sm" variant="ghost" onClick={() => setCancelTarget(r)} className="h-6 w-6 p-0 text-rose-600"><XCircle className="w-3.5 h-3.5" /></Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border-t px-3 py-1.5 flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={handleOpenNew} className="h-7 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
                <Plus className="w-3.5 h-3.5 mr-1" /> เพิ่มใบรับเงิน (F1)
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={fetchList} className="h-7 px-2.5 text-xs">
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> รีเฟรช
              </Button>
              <span className="text-[11px] text-slate-500">ทั้งหมด {total} รายการ · ยอดรวม <strong className="font-mono text-emerald-700">{formatCurrency(totalAmount)}</strong> บาท</span>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-7 w-7 p-0"><ChevronLeft className="w-3.5 h-3.5" /></Button>
              <span className="font-mono text-[11px]">หน้า {page} / {totalPages}</span>
              <Button type="button" size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="h-7 w-7 p-0"><ChevronRight className="w-3.5 h-3.5" /></Button>
              <Button type="button" size="sm" variant="outline" onClick={() => { clearGuard(); router.push("/insurance") }} className="h-7 px-3 text-xs font-semibold bg-rose-50 text-rose-700 border-rose-200">
                <LogOut className="w-3.5 h-3.5 mr-1" /> ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="bg-white dark:bg-slate-900 border-b px-4 py-2.5 space-y-2 text-xs shrink-0">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-x-3 gap-y-2 items-center">
              <div className="md:col-span-3 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">บริษัท</label>
                <select value={companyCode} onChange={(e) => setCompanyCode(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-1.5 bg-white font-bold text-red-700 text-xs">
                  {companies.map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-3 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">สาขา</label>
                <select value={branchCode} onChange={(e) => setBranchCode(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-1.5 bg-white text-xs">
                  {(curBranches.length ? curBranches : [{ full_code: "8800", code: "00", name: "สำนักงานใหญ่" }]).map((b) => (
                    <option key={b.full_code} value={b.code}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">งวด</label>
                <Input value={period} onChange={(e) => setPeriod(e.target.value)} maxLength={5} className="h-7 flex-1 font-mono text-center text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">วันที่รับ</label>
                <AS400DatePicker value={docDate} onChange={setDocDate} className="h-7 flex-1 text-xs" />
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ยอดรับจริง</label>
                <AS400AmountInput value={amount} onChange={setAmount} className="h-7 flex-1 text-right font-mono font-bold text-blue-700 text-xs" />
              </div>

              <div className="md:col-span-4 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">รหัสลูกค้า *</label>
                <Input value={customerCode} onChange={(e) => setCustomerCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && loadReceivables(customerCode)} placeholder="เช่น 1035207" className="h-7 flex-1 font-mono font-bold text-xs" />
                <Button type="button" size="sm" onClick={() => loadReceivables(customerCode)} className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Search className="w-3.5 h-3.5 mr-1" /> โหลดยอดค้าง
                </Button>
              </div>
              <div className="md:col-span-2 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">วิธีชำระ</label>
                <select value={paymentType} onChange={(e) => setPaymentType(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-1.5 bg-white text-xs">
                  {paymentTypes.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-3 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">ธนาคาร</label>
                <select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className="h-7 flex-1 rounded border border-slate-300 px-1.5 bg-white text-xs">
                  {banks.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
                </select>
              </div>
              <div className="md:col-span-3 flex items-center gap-1.5">
                <label className="text-[11px] font-semibold text-slate-600 shrink-0">เลขเช็ค/หมายเหตุ</label>
                <Input value={paymentType === "2" || paymentType === "3" ? chequeNo : narration} onChange={(e) => (paymentType === "2" || paymentType === "3" ? setChequeNo(e.target.value) : setNarration(e.target.value))} className="h-7 flex-1 text-xs" />
              </div>
            </div>
            {formError && (
              <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" /> <span>{formError}</span>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-auto p-3">
            <div className="bg-white dark:bg-slate-900 border rounded-md overflow-hidden shadow-xs">
              <Table className="w-full text-xs">
                <TableHeader className="bg-slate-100 sticky top-0 z-10">
                  <TableRow className="h-8">
                    <TableHead className="w-12 text-center text-[11px] font-bold">เลือก</TableHead>
                    <TableHead className="w-16 text-center text-[11px] font-bold">ประเภท</TableHead>
                    <TableHead className="w-24 text-center text-[11px] font-bold">เลขที่เอกสาร</TableHead>
                    <TableHead className="w-20 text-center text-[11px] font-bold">วันที่</TableHead>
                    <TableHead className="text-[11px] font-bold">เลขคัสซี / บริษัทประกัน</TableHead>
                    <TableHead className="w-28 text-right text-[11px] font-bold">ยอดคงเหลือ</TableHead>
                    <TableHead className="w-32 text-right text-[11px] font-bold text-blue-700">ยอดรับตัดหนี้</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingRecv ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center text-slate-400">กำลังโหลดรายการค้างชำระ...</TableCell></TableRow>
                  ) : receivables.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-28 text-center text-slate-400">กรอกรหัสลูกค้าแล้วกด &quot;โหลดยอดค้าง&quot; เพื่อเลือกรายการตัดรับ</TableCell></TableRow>
                  ) : (
                    receivables.map((r) => (
                      <TableRow key={r.key} className={`h-8 border-b ${r.selected ? "bg-blue-50/70" : "hover:bg-slate-50"}`}>
                        <TableCell className="text-center">
                          <input
                            type="checkbox"
                            checked={r.selected}
                            onChange={() => {
                              const next = receivables.map((x) => (x.key === r.key ? { ...x, selected: !x.selected } : x))
                              setReceivables(next)
                              syncTotal(next)
                            }}
                            className="w-3.5 h-3.5"
                          />
                        </TableCell>
                        <TableCell className="text-center font-mono">{r.ref_doc_code}</TableCell>
                        <TableCell className="text-center font-mono font-bold text-blue-700">{r.ref_doc_no}</TableCell>
                        <TableCell className="text-center font-mono">{r.ref_date}</TableCell>
                        <TableCell className="font-mono text-[11px]">{r.chassis_no || "-"} {r.ins_code ? `(${r.ins_code})` : ""}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(r.balance_amount)}</TableCell>
                        <TableCell>
                          <AS400AmountInput
                            value={r.selected ? r.amount_paid : 0}
                            disabled={!r.selected}
                            onChange={(v) => {
                              const next = receivables.map((x) => (x.key === r.key ? { ...x, amount_paid: v } : x))
                              setReceivables(next)
                              syncTotal(next)
                            }}
                            className="h-7 w-full text-right font-mono font-bold text-blue-700 text-xs"
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border-t px-4 py-2 flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setScreen(1)} className="h-7 px-3 text-xs">
                <ArrowLeft className="w-3.5 h-3.5 mr-1" /> กลับหน้ารายการ (F12)
              </Button>
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold">
                ({thaiBahtText(amount)})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" disabled={saving} onClick={handleSave} className="h-7 px-4 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white">
                <Check className="w-3.5 h-3.5 mr-1" /> {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
              </Button>
            </div>
          </div>
        </>
      )}

      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="text-sm font-bold text-rose-700">ยืนยันการยกเลิกใบรับเงิน</DialogTitle></DialogHeader>
          <p className="text-xs text-slate-600 py-2">
            ต้องการยกเลิกใบรับเงินเลขที่ <strong>{cancelTarget ? String(cancelTarget.doc_no).padStart(6, "0") : ""}</strong> จำนวน <strong>{formatCurrency(cancelTarget?.amount || 0)}</strong> บาท และคืนยอดค้างชำระใช่หรือไม่?
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setCancelTarget(null)} className="h-7 text-xs">ไม่ยกเลิก</Button>
            <Button type="button" size="sm" disabled={saving} onClick={handleConfirmCancel} className="h-7 text-xs bg-rose-600 text-white">ยืนยันการยกเลิก</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
