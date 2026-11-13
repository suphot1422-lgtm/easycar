"use client"

import React, { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Plus, LogOut, Edit3, Printer, Trash2, Search, RefreshCw, AlertCircle, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Apm210Lookups, CashPaymentListItem, FormHeaderState, GlEntryLine, LookupOption,
  PendingInvoiceItem, SelectedInvoiceLine, formatDocNo, formatMoney,
  getDefaultDateFrom, getDefaultDateTo, getDefaultPeriod,
} from "./types"
import { Apm210HeaderCard } from "./Apm210HeaderCard"
import { Apm210InvoiceStep } from "./Apm210InvoiceStep"
import { Apm210GlStep } from "./Apm210GlStep"
import { Apm210LookupModal, Apm210CancelModal } from "./Apm210Modals"
import { Apm210PrintModal } from "./Apm210PrintModal"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

const emptyLookups: Apm210Lookups = {
  companies: [], branches: [], departments: [], banks: [{ code: "000", name: "เงินสดในมือ" }],
  currencies: [{ code: "BHT", name: "บาท", rate: 1 }], vat_types: [], vat_rate: 7,
  cutoff_date: "", cutoff_yymmdd: 0, accounts: [], vendors: [],
}

export default function Apm210CashPaymentPage() {
  const router = useRouter()
  const [mode, setMode] = useState<"list" | "form">("list")
  const [step, setStep] = useState<1 | 2 | 3>(1)

  // List State
  const [items, setItems] = useState<CashPaymentListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [companyFilter, setCompanyFilter] = useState("ALL")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getDefaultDateFrom)
  const [dateTo, setDateTo] = useState(getDefaultDateTo)
  const [searchQuery, setSearchQuery] = useState("")
  const [listError, setListError] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  // Lookups & Form State
  const [lookups, setLookups] = useState<Apm210Lookups>(emptyLookups)
  const [formHeader, setFormHeader] = useState<FormHeaderState>({
    pv_type: "S", company_code: "99", company_name: "", branch_code: "00", branch_name: "",
    period: getDefaultPeriod(), payment_no: 0, cash_receipt_no: "", payment_date: getDefaultDateTo(),
    vendor_code: "", payee_name: "", vendor_addr1: "", vendor_addr2: "",
    payment_type: "1", amount: 0, bank_code: "000", bank_name: "เงินสดในมือ",
    payin_type: "", cheque_no: "", cheque_date: "", department: "00", narrative: "", is_edit: false,
  })
  const [pendingInvoices, setPendingInvoices] = useState<PendingInvoiceItem[]>([])
  const [loadingPending, setLoadingPending] = useState(false)
  const [selectedInvoices, setSelectedInvoices] = useState<SelectedInvoiceLine[]>([])
  const [glEntries, setGlEntries] = useState<GlEntryLine[]>([])
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Modals
  const [lookupModal, setLookupModal] = useState<{ open: boolean; title: string; items: LookupOption[]; target: string; rowIdx?: number }>({
    open: false, title: "", items: [], target: "",
  })
  const [cancelTarget, setCancelTarget] = useState<CashPaymentListItem | null>(null)
  const [printState, setPrintState] = useState<{ open: boolean; header: FormHeaderState | null; invoices: SelectedInvoiceLine[]; glEntries: GlEntryLine[] }>({
    open: false, header: null, invoices: [], glEntries: [],
  })

  const loadLookups = useCallback(async (cmp = "99") => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/lookups?company=${cmp}`)
      if (res.ok) setLookups(await res.json())
    } catch { /* ignore */ }
  }, [])

  const loadList = useCallback(async (targetPage = page) => {
    setLoading(true)
    setListError(null)
    try {
      const params = new URLSearchParams({
        page: String(targetPage), page_size: "20",
        company: companyFilter, branch: branchFilter, dept: deptFilter, status: statusFilter,
      })
      if (dateFrom) params.set("date_from", dateFrom)
      if (dateTo) params.set("date_to", dateTo)
      if (searchQuery.trim()) params.set("search", searchQuery.trim())
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments?${params.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการใบจ่ายเงินสดได้")
      const data = await res.json()
      setItems(data.items || [])
      setTotalPages(data.total_pages || 1)
      setTotalCount(data.total || 0)
      setTotalAmountSum(data.total_amount_sum || 0)
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล")
    } finally {
      setLoading(false)
    }
  }, [page, companyFilter, branchFilter, deptFilter, statusFilter, dateFrom, dateTo, searchQuery])

  useEffect(() => { loadLookups("99") }, [loadLookups])
  useEffect(() => { if (mode === "list") loadList(page) }, [mode, page, loadList])

  const openNewForm = async () => {
    setFormError(null)
    setErrorField(null)
    const todayDmy = getDefaultDateTo()
    let nextNo = 0
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/next-voucher-no?company=99&branch=00&pv_type=S&doc_date=${todayDmy}`)
      if (res.ok) { const d = await res.json(); nextNo = d.next_voucher_no || 0 }
    } catch { /* ignore */ }
    setFormHeader({
      pv_type: "S", company_code: "99", company_name: "", branch_code: "00", branch_name: "",
      period: getDefaultPeriod(), payment_no: nextNo, cash_receipt_no: "", payment_date: todayDmy,
      vendor_code: "", payee_name: "", vendor_addr1: "", vendor_addr2: "",
      payment_type: "1", amount: 0, bank_code: "000", bank_name: "เงินสดในมือ",
      payin_type: "", cheque_no: "", cheque_date: "", department: "00", narrative: "", is_edit: false,
    })
    setPendingInvoices([])
    setSelectedInvoices([])
    setGlEntries([])
    setStep(1)
    setMode("form")
  }

  const openEditOrPrint = async (item: CashPaymentListItem, openPrint = false) => {
    setListError(null)
    try {
      const qs = `company_code=${item.company_code}&branch_code=${item.branch_code}&fiscal_year=${item.fiscal_year}`
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${item.payment_no}?${qs}`)
      if (!res.ok) throw new Error("ไม่พบรายละเอียดใบจ่ายเงินสด")
      const data = await res.json()
      const h = data.header
      const hdrState: FormHeaderState = {
        pv_type: h.pv_type || "S", company_code: h.company_code, company_name: h.company_name || "",
        branch_code: h.branch_code, branch_name: "", period: h.period || getDefaultPeriod(),
        payment_no: h.payment_no, cash_receipt_no: h.cash_receipt_no || "", payment_date: h.payment_date,
        vendor_code: h.vendor_code, payee_name: h.payee_name, vendor_addr1: h.vendor_addr1 || "",
        vendor_addr2: h.vendor_addr2 || "", payment_type: h.payment_type || "1", amount: h.amount,
        bank_code: h.bank_code || "000", bank_name: "", payin_type: h.payin_type || "",
        cheque_no: h.cheque_no || "", cheque_date: h.cheque_date || "", department: h.department || "00",
        narrative: h.narrative || "", is_edit: true,
      }
      const invs: SelectedInvoiceLine[] = (data.invoices || []).map((x: Record<string, unknown>) => ({
        doc_year: h.fiscal_year || 26, doc_code: String(x.doc_code || "602"),
        invoice_no: String(x.invoice_no || ""), seq_no: Number(x.seq_no || 0),
        department: String(x.department || h.department || "00"),
        invoice_date: String(x.invoice_date || ""), due_date: String(x.due_date || ""),
        invoice_balance: Number(x.invoice_amount || 0), pay_amount: Number(x.pay_amount || 0),
        discount_amount: 0, wht1_amount: 0, wht2_amount: 0,
        currency_code: String(x.currency_code || "BHT"), currency_rate: Number(x.currency_rate || 1),
        is_advance: !x.invoice_no,
      }))
      const gls: GlEntryLine[] = (data.gl_entries || []).map((g: Record<string, unknown>) => ({
        seq_no: Number(g.seq_no || 0), prefix_code: String(g.prefix_code || ""),
        account_code: String(g.account_code || ""), account_name: String(g.account_name || ""),
        cheque_no: String(g.cheque_no || ""), debit_amount: Number(g.debit_amount || 0),
        credit_amount: Number(g.credit_amount || 0), status: String(g.status || "A"),
        narrative: String(g.narrative || ""), link_flag: String(g.link_flag || "N"),
      }))
      if (openPrint) {
        setPrintState({ open: true, header: hdrState, invoices: invs, glEntries: gls })
      } else {
        setFormHeader(hdrState)
        setSelectedInvoices(invs)
        setGlEntries(gls)
        setFormError(null)
        setErrorField(null)
        setStep(1)
        setMode("form")
      }
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด")
    }
  }

  const handleStep1Next = async () => {
    setFormError(null); setErrorField(null)
    if (!formHeader.vendor_code.trim()) {
      setErrorField("vendor_code"); setFormError("กรุณาระบุรหัสผู้จำหน่าย / ผู้รับเงิน"); return
    }
    if (!formHeader.payment_date.trim()) {
      setErrorField("payment_date"); setFormError("กรุณาระบุวันที่ใบจ่ายเงินสด"); return
    }
    if (Number(formHeader.amount || 0) <= 0) {
      setErrorField("amount"); setFormError("กรุณาระบุจำนวนเงินจ่ายมากกว่า 0"); return
    }
    setLoadingPending(true)
    try {
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm260c/vendors/${formHeader.vendor_code.trim()}/pending-invoices?company=${formHeader.company_code}&branch=${formHeader.branch_code}&include_reserved=true`)
      if (res.ok) { const d = await res.json(); setPendingInvoices(d.items || []) }
    } catch { /* ignore */ } finally { setLoadingPending(false) }
    setStep(2)
  }

  const handleStep2Next = async () => {
    setFormError(null)
    if (glEntries.length === 0) {
      const invTot = selectedInvoices.reduce((s, x) => s + Number(x.pay_amount || 0), 0) || Number(formHeader.amount || 0)
      try {
        const qs = new URLSearchParams({
          company_code: formHeader.company_code, branch_code: formHeader.branch_code,
          department: formHeader.department, vendor_code: formHeader.vendor_code,
          bank_code: formHeader.bank_code, cheque_no: formHeader.cheque_no,
          invoice_total: String(invTot), payment_amount: String(formHeader.amount),
          narrative: formHeader.narrative,
        })
        const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/preview-gl?${qs.toString()}`)
        if (res.ok) { const d = await res.json(); setGlEntries(d.gl_entries || []) }
      } catch { /* ignore */ }
    }
    setStep(3)
  }

  const handleSubmit = async () => {
    setFormError(null); setSubmitting(true)
    try {
      const payload = {
        ...formHeader,
        payment_no: formHeader.is_edit ? formHeader.payment_no : 0,
        invoices: selectedInvoices,
        gl_entries: glEntries,
      }
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถบันทึกใบจ่ายเงินสดได้")
      setToastMsg(data.message || "บันทึกใบจ่ายเงินสดเรียบร้อยแล้ว")
      setMode("list")
      loadList(1)
    } catch (e: unknown) {
      setFormError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการบันทึก")
    } finally { setSubmitting(false) }
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setSubmitting(true); setListError(null)
    try {
      const qs = `company_code=${cancelTarget.company_code}&branch_code=${cancelTarget.branch_code}&fiscal_year=${cancelTarget.fiscal_year}`
      const res = await fetch(`${API_BASE}/api/v1/disbursement/apm210c/cash-payments/${cancelTarget.payment_no}?${qs}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
      setToastMsg(data.message || "ยกเลิกใบจ่ายเงินสดเรียบร้อยแล้ว")
      setCancelTarget(null)
      loadList(page)
    } catch (e: unknown) {
      setListError(e instanceof Error ? e.message : "เกิดข้อผิดพลาดในการยกเลิก")
      setCancelTarget(null)
    } finally { setSubmitting(false) }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && mode === "list") { e.preventDefault(); openNewForm() }
      else if (e.key === "F3") { e.preventDefault(); router.push("/disbursement") }
      else if ((e.key === "F12" || e.key === "Escape") && mode === "form" && !lookupModal.open) {
        e.preventDefault()
        if (step > 1) setStep((s) => (s === 3 ? 2 : 1))
        else setMode("list")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  return (
    <div className="p-4 space-y-3 max-w-[1440px] mx-auto">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <div>
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">จัดทำใบจ่ายเงินสด</h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">บันทึกการจ่ายเงินสด ตัดยอดหนี้เจ้าหนี้ และลงบัญชีแยกประเภท</p>
        </div>
        {toastMsg && (
          <div className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{toastMsg}</span>
          </div>
        )}
      </div>

      {mode === "list" ? (
        <div className="space-y-3">
          {/* Filter Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
            <div className="grid grid-cols-12 gap-2 items-end text-xs">
              <div className="col-span-6 md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">บริษัท</label>
                <select value={companyFilter} onChange={(e) => { setCompanyFilter(e.target.value); setPage(1) }} className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs">
                  <option value="ALL">ทั้งหมด</option>
                  {lookups.companies.map((c) => <option key={c.code} value={c.code}>{c.code} - {c.name}</option>)}
                </select>
              </div>
              <div className="col-span-6 md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">สถานะ</label>
                <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} className="h-7 w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 text-xs">
                  <option value="ALL">ทั้งหมด</option>
                  <option value="A">ปกติ</option>
                  <option value="I">ยกเลิก</option>
                </select>
              </div>
              <div className="col-span-6 md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">ตั้งแต่วันที่</label>
                <Input value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-7 text-xs font-mono text-center" />
              </div>
              <div className="col-span-6 md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">ถึงวันที่</label>
                <Input value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-7 text-xs font-mono text-center" />
              </div>
              <div className="col-span-9 md:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-0.5">ค้นหา (เลขที่ / ผู้จำหน่าย / คำอธิบาย)</label>
                <Input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && loadList(1)} className="h-7 text-xs" />
              </div>
              <div className="col-span-3 md:col-span-1 flex gap-1">
                <Button type="button" size="sm" variant="outline" onClick={() => loadList(1)} className="h-7 w-full text-xs">
                  <Search className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            {listError && (
              <div className="mt-2 rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{listError}</span>
              </div>
            )}
          </div>

          {/* Data Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
            <div className="max-h-[58vh] overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 z-10">
                  <tr>
                    <th className="px-2.5 py-2 text-center w-12">#</th>
                    <th className="px-2.5 py-2 text-center w-20">สถานะ</th>
                    <th className="px-2.5 py-2 text-center w-24">เลขที่เอกสาร</th>
                    <th className="px-2.5 py-2 text-center w-20">วันที่</th>
                    <th className="px-2.5 py-2 text-center w-14">แผนก</th>
                    <th className="px-2.5 py-2 text-left">ผู้จำหน่าย / ผู้รับเงิน</th>
                    <th className="px-2.5 py-2 text-left">คำอธิบายรายการ</th>
                    <th className="px-2.5 py-2 text-right w-28">ยอดจ่ายสุทธิ</th>
                    <th className="px-2.5 py-2 text-center w-32">การจัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading ? (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-400"><RefreshCw className="h-4 w-4 animate-spin inline mr-2" />กำลังโหลดข้อมูล...</td></tr>
                  ) : items.length === 0 ? (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-400">ไม่พบข้อมูลใบจ่ายเงินสดตามเงื่อนไขที่ระบุ</td></tr>
                  ) : (
                    items.map((it, idx) => (
                      <tr key={`${it.company_code}-${it.branch_code}-${it.payment_no}-${idx}`} onDoubleClick={() => it.status === "A" && openEditOrPrint(it, false)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                        <td className="px-2.5 py-1.5 text-center font-mono text-slate-500">{(page - 1) * 20 + idx + 1}</td>
                        <td className="px-2.5 py-1.5 text-center">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${it.status === "A" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                            {it.status === "A" ? "ปกติ" : "ยกเลิก"}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-center font-mono font-bold text-blue-700 dark:text-blue-400">{formatDocNo(it.payment_no)}</td>
                        <td className="px-2.5 py-1.5 text-center font-mono">{it.payment_date}</td>
                        <td className="px-2.5 py-1.5 text-center font-mono">{it.department}</td>
                        <td className="px-2.5 py-1.5"><span className="font-mono text-slate-500 mr-1">{it.vendor_code}</span>{it.payee_name}</td>
                        <td className="px-2.5 py-1.5 text-slate-600 dark:text-slate-300 truncate max-w-[220px]">{it.narrative}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-bold">{formatMoney(it.net_amount)}</td>
                        <td className="px-2.5 py-1.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {it.status === "A" && (
                              <Button type="button" variant="outline" size="sm" onClick={() => openEditOrPrint(it, false)} className="h-6 px-1.5 text-[10px]" title="แก้ไข">
                                <Edit3 className="h-3 w-3" />
                              </Button>
                            )}
                            <Button type="button" variant="outline" size="sm" onClick={() => openEditOrPrint(it, true)} className="h-6 px-1.5 text-[10px]" title="พิมพ์">
                              <Printer className="h-3 w-3" />
                            </Button>
                            {it.status === "A" && (
                              <Button type="button" variant="outline" size="sm" onClick={() => setCancelTarget(it)} className="h-6 px-1.5 text-[10px] text-rose-600 hover:bg-rose-50" title="ยกเลิก">
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-2 text-xs">
              <div className="flex items-center gap-4">
                <span>ทั้งหมด <strong className="font-mono">{totalCount}</strong> รายการ</span>
                <span>รวมยอดสุทธิ <strong className="font-mono text-blue-700">{formatMoney(totalAmountSum)}</strong> บาท</span>
                <div className="flex items-center gap-1">
                  <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-6 px-2 text-[11px]">ก่อนหน้า</Button>
                  <span className="font-mono px-1">{page}/{totalPages}</span>
                  <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="h-6 px-2 text-[11px]">ถัดไป</Button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" onClick={openNewForm} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white">
                  <Plus className="h-3.5 w-3.5 mr-1" /> จัดทำใบจ่ายเงินสดใหม่ (F1)
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => router.push("/disbursement")} className="h-7 text-xs">
                  <LogOut className="h-3.5 w-3.5 mr-1" /> ออก (F3)
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* 3-Step Indicator */}
          <div className="flex items-center gap-2 text-xs font-semibold">
            {[{ n: 1, label: "1. หัวเอกสาร" }, { n: 2, label: "2. ตัดยอดหนี้เจ้าหนี้" }, { n: 3, label: "3. บัญชีแยกประเภทและภาษี" }].map((s) => (
              <div key={s.n} className={`rounded-lg px-3 py-1.5 border ${step === s.n ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300" : "border-slate-200 dark:border-slate-800 text-slate-500"}`}>
                {s.label}
              </div>
            ))}
          </div>

          {step === 1 && (
            <Apm210HeaderCard
              header={formHeader} lookups={lookups} errorField={errorField} formError={formError}
              onChange={(patch) => setFormHeader((h) => ({ ...h, ...patch }))}
              onOpenLookup={(t) => {
                if (t === "branch") setLookupModal({ open: true, title: "ค้นหารหัสสาขา", items: lookups.branches.filter((b) => !b.company_code || b.company_code === formHeader.company_code), target: "branch" })
                if (t === "vendor") setLookupModal({ open: true, title: "ค้นหารหัสผู้จำหน่าย / ผู้รับเงิน", items: lookups.vendors, target: "vendor" })
                if (t === "bank") setLookupModal({ open: true, title: "ค้นหารหัสธนาคาร / เงินสด", items: lookups.banks, target: "bank" })
              }}
              onNextStep={handleStep1Next} onCancelForm={() => setMode("list")}
            />
          )}

          {step === 2 && (
            <Apm210InvoiceStep
              paymentAmount={formHeader.amount} department={formHeader.department}
              pendingInvoices={pendingInvoices} selectedInvoices={selectedInvoices}
              lookups={lookups} loadingPending={loadingPending} formError={formError}
              onTogglePending={(inv) => {
                const exists = selectedInvoices.findIndex((s) => !s.is_advance && s.invoice_no === inv.doc_no && s.doc_code === inv.doc_code && s.seq_no === inv.seq_no)
                if (exists >= 0) setSelectedInvoices(selectedInvoices.filter((_, i) => i !== exists))
                else setSelectedInvoices([...selectedInvoices, { doc_year: inv.doc_year, doc_code: inv.doc_code, invoice_no: inv.doc_no, seq_no: inv.seq_no, department: inv.department || formHeader.department, invoice_date: inv.doc_date, due_date: inv.due_date, invoice_balance: inv.balance_amount, pay_amount: inv.balance_amount, discount_amount: 0, wht1_amount: 0, wht2_amount: 0, currency_code: inv.currency_code, currency_rate: inv.currency_rate, is_advance: false }])
              }}
              onUpdateSelected={(idx, patch) => setSelectedInvoices((prev) => prev.map((x, i) => (i === idx ? { ...x, ...patch } : x)))}
              onAddAdvance={() => setSelectedInvoices((prev) => [...prev, { doc_year: 26, doc_code: "", invoice_no: "", seq_no: 0, department: formHeader.department, invoice_balance: 0, pay_amount: formHeader.amount, discount_amount: 0, wht1_amount: 0, wht2_amount: 0, currency_code: "BHT", currency_rate: 1, is_advance: true }])}
              onRemoveSelected={(idx) => setSelectedInvoices((prev) => prev.filter((_, i) => i !== idx))}
              onBack={() => setStep(1)} onNext={handleStep2Next}
            />
          )}

          {step === 3 && (
            <Apm210GlStep
              glEntries={glEntries} lookups={lookups} defaultPrefix={`${formHeader.branch_code}${formHeader.department}`}
              defaultNarrative={formHeader.narrative} defaultVendor={formHeader.vendor_code} defaultDate={formHeader.payment_date}
              submitting={submitting} formError={formError} onChangeEntries={setGlEntries}
              onOpenAccountLookup={(rowIdx) => setLookupModal({ open: true, title: "ค้นหารหัสบัญชีแยกประเภท", items: lookups.accounts, target: "account", rowIdx })}
              onBack={() => setStep(2)} onSubmit={handleSubmit}
            />
          )}
        </div>
      )}

      <Apm210LookupModal
        open={lookupModal.open} title={lookupModal.title} items={lookupModal.items}
        onClose={() => setLookupModal((m) => ({ ...m, open: false }))}
        onSelect={(it) => {
          if (lookupModal.target === "branch") setFormHeader((h) => ({ ...h, branch_code: it.code, branch_name: it.name }))
          if (lookupModal.target === "vendor") setFormHeader((h) => ({ ...h, vendor_code: it.code, payee_name: it.name, vendor_addr1: it.addr1 || "", vendor_addr2: it.addr2 || "" }))
          if (lookupModal.target === "bank") setFormHeader((h) => ({ ...h, bank_code: it.code, bank_name: it.name }))
          if (lookupModal.target === "account" && lookupModal.rowIdx !== undefined) {
            setGlEntries((prev) => prev.map((g, i) => (i === lookupModal.rowIdx ? { ...g, account_code: it.code, account_name: it.name } : g)))
          }
          setLookupModal((m) => ({ ...m, open: false }))
        }}
      />

      <Apm210CancelModal
        open={!!cancelTarget} paymentNo={cancelTarget?.payment_no || 0} payeeName={cancelTarget?.payee_name || ""}
        submitting={submitting} onConfirm={handleConfirmCancel} onClose={() => setCancelTarget(null)}
      />

      <Apm210PrintModal
        open={printState.open} header={printState.header} invoices={printState.invoices} glEntries={printState.glEntries}
        onClose={() => setPrintState((p) => ({ ...p, open: false }))}
      />
    </div>
  )
}
