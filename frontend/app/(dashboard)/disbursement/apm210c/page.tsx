"use client"

import React, { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  RotateCcw,
  Printer,
  Check,
  LogOut,
  ShoppingCart,
  Layers,
  Banknote,
  Plus,
  Sparkles,
  Ban,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Apm210Lookups,
  Apm210CashPaymentListItem,
  Apm210DetailResponse,
  InvoiceAllocation,
  GlEntryLine,
  LookupOption,
  formatMoney,
  thaiBahtText,
} from "./types"
import { Apm210ListView } from "./Apm210ListView"
import { Apm210HeaderCard, Apm210HeaderFormState, formatPeriodDisplay } from "./Apm210HeaderCard"
import { Apm210InvoiceStep } from "./Apm210InvoiceStep"
import { Apm210GlStep } from "./Apm210GlStep"
import { Apm210LookupModal, Apm210CancelConfirmModal } from "./Apm210Modals"
import { Apm210PrintModal } from "./Apm210PrintModal"

const API_BASE = "/api/v1/disbursement/apm210c"

function getTodayDmy(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear() % 100).padStart(2, "0")
  return `${dd}/${mm}/${yy}`
}

function getMonthStartDmy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear() % 100).padStart(2, "0")
  return `01/${mm}/${yy}`
}

function dmyToPeriod(dmy: string): string {
  const parts = dmy.split("/")
  if (parts.length === 3) {
    return `${parts[1].padStart(2, "0")}${parts[2].slice(-2).padStart(2, "0")}`
  }
  const d = new Date()
  return `${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getFullYear() % 100).padStart(2, "0")}`
}

function makeEmptyForm(): Apm210HeaderFormState {
  const today = getTodayDmy()
  return {
    status: "A",
    fiscal_year: Number(today.slice(-2) || 26),
    pv_type: "S",
    company_code: "99",
    branch_code: "00",
    payment_no: 0,
    period: dmyToPeriod(today),
    cash_receipt_no: "",
    payment_date: today,
    department: "00",
    vendor_code: "",
    payee_name: "",
    address1: "",
    address2: "",
    credit_days: 0,
    wht_flag: "N",
    wht_income_type: "",
    wht_rate: 0,
    payment_type: "1",
    amount: 0,
    bank_code: "000",
    payin_type: "",
    cheque_no: "",
    cheque_date: "",
    narrative: "",
  }
}

export default function Apm210Page() {
  const router = useRouter()
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formTab, setFormTab] = useState<"invoices" | "gl">("invoices")
  const [lookups, setLookups] = useState<Apm210Lookups>({
    companies: [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [{ code: "00", name: "สำนักงานใหญ่" }],
    departments: [{ code: "00", name: "ส่วนกลาง" }],
    banks: [{ code: "000", name: "เงินสดในมือ" }],
    vendors: [],
    accounts: [],
    currencies: [{ code: "BHT", name: "บาท", rate: 1 }],
    vat_types: [],
    income_types: [],
  })

  // List filters
  const [items, setItems] = useState<Apm210CashPaymentListItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmountSum, setTotalAmountSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)
  const [page, setPage] = useState(1)
  const pageSize = 15
  const [companyFilter, setCompanyFilter] = useState("ALL")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getMonthStartDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [vendorFilter, setVendorFilter] = useState("")
  const [searchText, setSearchText] = useState("")
  const [focusedItem, setFocusedItem] = useState<Apm210CashPaymentListItem | null>(null)

  // Form state
  const [isEditMode, setIsEditMode] = useState(false)
  const [form, setForm] = useState<Apm210HeaderFormState>(makeEmptyForm)
  const [nextVoucherNo, setNextVoucherNo] = useState(0)
  const [invoices, setInvoices] = useState<InvoiceAllocation[]>([])
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [glEntries, setGlEntries] = useState<GlEntryLine[]>([])
  const [glSearchText, setGlSearchText] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState("")
  const [errorField, setErrorField] = useState("")

  // Modals
  const [lookupModal, setLookupModal] = useState<{
    open: boolean
    title: string
    items: LookupOption[]
    asyncSearchUrl?: string
    onPick: (item: LookupOption) => void
  }>({ open: false, title: "", items: [], onPick: () => {} })

  const [cancelTarget, setCancelTarget] = useState<Apm210CashPaymentListItem | null>(null)
  const [canceling, setCanceling] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [printDetail, setPrintDetail] = useState<Apm210DetailResponse | null>(null)

  const loadLookups = useCallback(async (cmp: string) => {
    try {
      const res = await fetch(`${API_BASE}/lookups?company=${encodeURIComponent(cmp)}`)
      if (res.ok) {
        const data = await res.json()
        setLookups(data)
      }
    } catch {
      // ignore network transient
    }
  }, [])

  const fetchList = useCallback(async () => {
    setLoadingList(true)
    try {
      const qs = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
        company: companyFilter,
        branch: branchFilter,
        status: statusFilter,
        date_from: dateFrom,
        date_to: dateTo,
        vendor: vendorFilter,
        search: searchText,
      })
      const res = await fetch(`${API_BASE}/cash-payments?${qs.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotalCount(data.total || 0)
        setTotalAmountSum(data.total_amount_sum || 0)
      }
    } finally {
      setLoadingList(false)
    }
  }, [page, companyFilter, branchFilter, statusFilter, dateFrom, dateTo, vendorFilter, searchText])

  useEffect(() => {
    loadLookups("99")
  }, [loadLookups])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const fetchNextVoucherNo = useCallback(
    async (cmp: string, brn: string, pvType: string, dt: string) => {
      try {
        const qs = new URLSearchParams({ company: cmp, branch: brn, pv_type: pvType, doc_date: dt })
        const res = await fetch(`${API_BASE}/next-voucher-no?${qs.toString()}`)
        if (res.ok) {
          const data = await res.json()
          setNextVoucherNo(Number(data.next_voucher_no || data.next_payment_no || 0))
        }
      } catch {
        // ignore
      }
    },
    []
  )

  const fetchPendingInvoices = useCallback(
    async (vno: string, cmp: string, brn: string, excludeNo?: number | null) => {
      const clean = vno.trim()
      if (!clean) {
        setInvoices([])
        return
      }
      setLoadingInvoices(true)
      try {
        const qs = new URLSearchParams({ vendor_code: clean, company: cmp, branch: brn })
        if (excludeNo) qs.set("exclude_payment_no", String(excludeNo))
        const res = await fetch(`${API_BASE}/pending-invoices?${qs.toString()}`)
        if (res.ok) {
          const data = await res.json()
          const pending = (data.items || []) as Array<Record<string, unknown>>
          setInvoices(
            pending.map((p) => ({
              company_code: String(p.company_code || cmp),
              branch_code: String(p.branch_code || brn),
              dept_code: String(p.dept_code || "00"),
              fiscal_year: Number(p.fiscal_year || 26),
              doc_code: String(p.doc_code || "602"),
              invoice_no: String(p.invoice_no || ""),
              po_no: Number(p.po_no || 0),
              tax_date: String(p.tax_date || ""),
              tax_date_raw: Number(p.tax_date_raw || 0),
              due_date: String(p.due_date || ""),
              credit_days: Number(p.credit_days || 0),
              currency: String(p.currency || "BHT"),
              exchange_rate: Number(p.exchange_rate || 1),
              amount: Number(p.amount || 0),
              balance: Number(p.balance || 0),
              vat_flag: String(p.vat_flag || "Y"),
              vat_rate: Number(p.vat_rate || 0),
              bank_code: String(p.bank_code || ""),
              selected: false,
              amount_paid: 0,
              discount: 0,
              wht1: 0,
              wht2: 0,
              seq_no: 0,
            }))
          )
        }
      } finally {
        setLoadingInvoices(false)
      }
    },
    []
  )

  const buildAutoGl = useCallback(
    async (
      f: Apm210HeaderFormState,
      netTotal: number,
      whtTotal: number,
      grossTotal?: number,
      discountTotal: number = 0
    ) => {
      const payAmt = netTotal > 0 ? netTotal : f.amount
      const invAmt = grossTotal && grossTotal > 0 ? grossTotal : payAmt + whtTotal + discountTotal
      const qs = new URLSearchParams({
        company_code: f.company_code,
        branch_code: f.branch_code,
        department: f.department,
        vendor_code: f.vendor_code,
        bank_code: f.bank_code,
        invoice_total: String(invAmt),
        payment_amount: String(payAmt),
        wht_amount: String(whtTotal || 0),
        discount_amount: String(discountTotal || 0),
        cheque_no: f.cheque_no || "",
        narrative: f.narrative || f.payee_name || "",
      })
      const res = await fetch(`${API_BASE}/preview-gl?${qs.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setGlEntries(data.gl_entries || data.lines || [])
      }
    },
    []
  )

  const totals = useMemo(() => {
    const chosen = invoices.filter((i) => i.selected)
    const gross = Math.round(chosen.reduce((s, i) => s + Number(i.amount_paid || 0), 0) * 100) / 100
    const discount = Math.round(chosen.reduce((s, i) => s + Number(i.discount || 0), 0) * 100) / 100
    const wht1 = Math.round(chosen.reduce((s, i) => s + Number(i.wht1 || 0), 0) * 100) / 100
    const wht2 = Math.round(chosen.reduce((s, i) => s + Number(i.wht2 || 0), 0) * 100) / 100
    const wht = Math.round((wht1 + wht2) * 100) / 100
    const net = Math.round((gross - discount - wht) * 100) / 100
    const targetAmt =
      chosen.length > 0
        ? net
        : Number(form.amount || 0) > 0
          ? Number(form.amount || 0)
          : net
    const diff = Math.round((targetAmt - net) * 100) / 100
    const glDr = Math.round(glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0) * 100) / 100
    const glCr = Math.round(glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0) * 100) / 100
    return { chosenCount: chosen.length, gross, discount, wht, net, targetAmt, diff, glDr, glCr }
  }, [invoices, form.amount, glEntries])

  const handleOpenCreate = useCallback(() => {
    const empty = makeEmptyForm()
    setIsEditMode(false)
    setForm(empty)
    setInvoices([])
    setGlEntries([])
    setFormError("")
    setErrorField("")
    setFormTab("invoices")
    setViewMode("form")
    fetchNextVoucherNo(empty.company_code, empty.branch_code, empty.pv_type, empty.payment_date)
  }, [fetchNextVoucherNo])

  const handleOpenEdit = useCallback(async (item: Apm210CashPaymentListItem) => {
    const qs = new URLSearchParams({
      company_code: item.company_code,
      branch_code: item.branch_code,
      fiscal_year: String(item.fiscal_year),
    })
    const res = await fetch(`${API_BASE}/cash-payments/${item.payment_no}?${qs.toString()}`)
    if (!res.ok) return
    const data = (await res.json()) as Apm210DetailResponse
    const h = data.header
    setIsEditMode(true)
    setFormError("")
    setErrorField("")
    setFormTab("invoices")
    setForm({
      status: h.status || "A",
      fiscal_year: h.fiscal_year,
      pv_type: h.pv_type,
      company_code: h.company_code,
      branch_code: h.branch_code,
      payment_no: h.payment_no,
      period: h.period || dmyToPeriod(h.payment_date),
      cash_receipt_no: h.cash_receipt_no || "",
      payment_date: h.payment_date,
      department: h.department || "00",
      vendor_code: h.vendor_code,
      payee_name: h.payee_name,
      address1: h.vendor_addr1 || "",
      address2: h.vendor_addr2 || "",
      credit_days: Number(h.credit_days || 0),
      wht_flag: (data.invoices || []).some((d) => ["158", "159", "172", "173"].includes(String(d.line_doc_code || "").trim()) && Number(d.pay_amount || 0) > 0) ? "Y" : "N",
      wht_income_type: "",
      wht_rate: 0,
      payment_type: "1",
      amount: Number(h.amount || 0),
      bank_code: h.bank_code || "000",
      payin_type: h.payin_type || "",
      cheque_no: h.cheque_no || "",
      cheque_date: h.cheque_date || "",
      narrative: h.narrative || "",
    })
    setNextVoucherNo(h.payment_no)
    setGlEntries(data.gl_entries || [])

    // Map settled invoices (170/171 + 172/173/132/136 discount + 158/159 wht1 & wht2)
    const invRes = await fetch(
      `${API_BASE}/pending-invoices?vendor_code=${encodeURIComponent(h.vendor_code)}&company=${encodeURIComponent(h.company_code)}&branch=${encodeURIComponent(h.branch_code)}&exclude_payment_no=${h.payment_no}&exclude_fiscal_year=${h.fiscal_year}`
    )
    const pendingList: InvoiceAllocation[] = invRes.ok
      ? ((await invRes.json()).items || []).map((p: Record<string, unknown>) => ({
          company_code: String(p.company_code || h.company_code),
          branch_code: String(p.branch_code || h.branch_code),
          dept_code: String(p.dept_code || "00"),
          fiscal_year: Number(p.fiscal_year || h.fiscal_year),
          doc_code: String(p.doc_code || "602"),
          invoice_no: String(p.invoice_no || ""),
          po_no: Number(p.po_no || 0),
          tax_date: String(p.tax_date || ""),
          due_date: String(p.due_date || ""),
          credit_days: Number(p.credit_days || 0),
          currency: String(p.currency || "BHT"),
          exchange_rate: Number(p.exchange_rate || 1),
          amount: Number(p.amount || 0),
          balance: Number(p.balance || 0),
          vat_flag: String(p.vat_flag || "Y"),
          vat_rate: Number(p.vat_rate ?? (String(p.vat_flag || "Y") === "N" ? 0 : 7)),
          selected: false,
          amount_paid: 0,
          discount: 0,
          wht1: 0,
          wht2: 0,
          seq_no: 0,
        }))
      : []

    const lineByInv = new Map<string, { netPaid: number; dsc: number; wht1: number; wht2: number }>()
    for (const d of data.invoices || []) {
      if (!d.invoice_no) continue
      const k = d.invoice_no.trim()
      const cur = lineByInv.get(k) || { netPaid: 0, dsc: 0, wht1: 0, wht2: 0 }
      const ldc = String(d.line_doc_code || "").trim()
      if (ldc === "170" || ldc === "171") cur.netPaid += Number(d.pay_amount || 0)
      else if (ldc === "172" || ldc === "173" || ldc === "132" || ldc === "136") cur.dsc += Number(d.pay_amount || 0)
      else if (ldc === "158" || ldc === "159") {
        if (Number(d.rgs_seq || 1) === 2) cur.wht2 += Number(d.pay_amount || 0)
        else cur.wht1 += Number(d.pay_amount || 0)
      }
      lineByInv.set(k, cur)
    }

    const merged = pendingList.map((row) => {
      const m = lineByInv.get(row.invoice_no.trim())
      if (!m) return row
      return {
        ...row,
        selected: true,
        amount_paid: Math.round((m.netPaid + m.dsc + m.wht1 + m.wht2) * 100) / 100,
        discount: m.dsc,
        wht1: m.wht1,
        wht2: m.wht2,
      }
    })
    if ((h.status || "A") === "I") {
      const matchedOnly = merged.filter((r) => r.selected)
      setInvoices(matchedOnly)
    } else {
      setInvoices(merged)
    }
    setViewMode("form")
  }, [])

  const handleOpenPrint = useCallback(async (item: Apm210CashPaymentListItem) => {
    const qs = new URLSearchParams({
      company_code: item.company_code,
      branch_code: item.branch_code,
      fiscal_year: String(item.fiscal_year),
    })
    const res = await fetch(`${API_BASE}/cash-payments/${item.payment_no}?${qs.toString()}`)
    if (res.ok) {
      const data = (await res.json()) as Apm210DetailResponse
      setPrintDetail(data)
      setPrintOpen(true)
    }
  }, [])

  const handleConfirmCancel = useCallback(async () => {
    if (!cancelTarget) return
    setCanceling(true)
    try {
      const qs = new URLSearchParams({
        company_code: cancelTarget.company_code,
        branch_code: cancelTarget.branch_code,
        fiscal_year: String(cancelTarget.fiscal_year),
      })
      const res = await fetch(`${API_BASE}/cash-payments/${cancelTarget.payment_no}?${qs.toString()}`, {
        method: "DELETE",
      })
      if (res.ok) {
        setCancelTarget(null)
        if (viewMode === "form") setViewMode("list")
        fetchList()
      } else {
        const err = await res.json().catch(() => ({}))
        setFormError(err.detail || "ไม่สามารถยกเลิกเอกสารได้")
        setCancelTarget(null)
      }
    } finally {
      setCanceling(false)
    }
  }, [cancelTarget, viewMode, fetchList])

  const isCanceledDoc = isEditMode && form.status === "I"

  const handleSave = useCallback(async () => {
    if (isCanceledDoc) {
      setFormError("เอกสารที่ถูกยกเลิกแล้วไม่สามารถบันทึกแก้ไขได้")
      return
    }
    setFormError("")
    setErrorField("")
    const chosen = invoices.filter((i) => i.selected)
    const effectiveAmt =
      chosen.length > 0
        ? totals.net
        : Number(form.amount || 0) > 0
          ? Number(form.amount)
          : totals.net

    if (!form.vendor_code.trim()) {
      setFormError("กรุณาระบุรหัสผู้จำหน่าย / ผู้รับเงิน")
      setErrorField("vendor_code")
      return
    }
    if (!form.payment_date.trim()) {
      setFormError("กรุณาระบุวันที่ใบจ่ายเงินสด")
      return
    }
    if (effectiveAmt <= 0) {
      setFormError("กรุณาระบุจำนวนเงินจ่ายมากกว่า 0")
      setErrorField("amount")
      return
    }
    if ((form.payment_type === "2" || form.payment_type === "3") && !form.cheque_no.trim()) {
      setFormError("กรุณาระบุเลขที่เช็ค / ดร๊าฟ")
      setErrorField("cheque_no")
      return
    }
    if ((form.payment_type === "2" || form.payment_type === "3") && !form.cheque_date.trim()) {
      setFormError("กรุณาระบุวันที่เช็ค / ดร๊าฟ")
      setErrorField("cheque_date")
      return
    }
    if ((form.payment_type === "2" || form.payment_type === "3") && !form.payin_type.trim()) {
      setFormError("กรุณาเลือกชนิดการนำฝาก")
      setErrorField("payin_type")
      return
    }
    if (chosen.length > 0 && Math.abs(effectiveAmt - totals.net) > 0.01) {
      setFormError(`ยอดจ่ายตามใบสำคัญ (${formatMoney(effectiveAmt)}) ไม่เท่ากับยอดรวมตัดจ่ายสุทธิ (${formatMoney(totals.net)})`)
      setErrorField("amount")
      return
    }
    if (glEntries.length > 0 && Math.abs(totals.glDr - totals.glCr) > 0.01) {
      setFormTab("gl")
      setFormError(`ยอดเดบิต (${formatMoney(totals.glDr)}) และเครดิต (${formatMoney(totals.glCr)}) ไม่สมดุลกัน`)
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        is_edit: isEditMode,
        pv_type: form.pv_type,
        company_code: form.company_code,
        branch_code: form.branch_code,
        payment_no: isEditMode ? form.payment_no : 0,
        cash_receipt_no: form.cash_receipt_no,
        payment_date: form.payment_date,
        period: dmyToPeriod(form.payment_date),
        vendor_code: form.vendor_code.trim(),
        payment_type: form.payment_type,
        amount: effectiveAmt,
        bank_code: form.bank_code || "000",
        payin_type: form.payin_type,
        cheque_no: form.cheque_no,
        cheque_date: form.cheque_date,
        narrative: form.narrative,
        department: form.department || "00",
        invoices: chosen.map((c) => ({
          doc_year: c.fiscal_year,
          doc_code: c.doc_code || "602",
          invoice_no: c.invoice_no,
          seq_no: c.seq_no || 0,
          department: c.dept_code || form.department || "00",
          invoice_balance: c.balance,
          pay_amount: c.amount_paid,
          discount_amount: c.discount,
          wht1_amount: c.wht1,
          wht2_amount: c.wht2,
          currency_code: c.currency || "BHT",
          currency_rate: c.exchange_rate || 1,
          is_advance: false,
        })),
        gl_entries: glEntries,
      }
      const res = await fetch(`${API_BASE}/cash-payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setFormError(err.detail || "บันทึกข้อมูลไม่สำเร็จ")
        return
      }
      setViewMode("list")
      fetchList()
    } finally {
      setSubmitting(false)
    }
  }, [form, totals, invoices, glEntries, isEditMode, fetchList])

  const handleHeaderChange = useCallback(
    (patch: Partial<Apm210HeaderFormState>) => {
      setFormError("")
      setErrorField("")
      setForm((prev) => {
        const next = { ...prev, ...patch }
        if (!isEditMode && (patch.company_code || patch.branch_code || patch.pv_type)) {
          fetchNextVoucherNo(next.company_code, next.branch_code, next.pv_type, next.payment_date)
        }
        return next
      })
    },
    [isEditMode, fetchNextVoucherNo]
  )

  const handleHeaderDateChange = useCallback(
    (dmy: string) => {
      const period = dmyToPeriod(dmy)
      setFormError("")
      setErrorField("")
      setForm((prev) => {
        const next = { ...prev, payment_date: dmy, period }
        if (!isEditMode && dmy.length === 8) {
          fetchNextVoucherNo(next.company_code, next.branch_code, next.pv_type, dmy)
        }
        return next
      })
    },
    [isEditMode, fetchNextVoucherNo]
  )

  const applyVendorSelection = useCallback(
    (vno: string) => {
      const clean = vno.trim()
      if (!clean) return
      const v = lookups.vendors.find((x) => x.code.trim() === clean)
      const incType = v?.income_type && v.income_type !== "99" ? v.income_type : ""
      const whtRate = Number(v?.wht_rate || 0)
      const hasWht = Boolean(incType || whtRate > 0)
      setForm((prev) => ({
        ...prev,
        vendor_code: clean,
        payee_name: v ? v.name : prev.payee_name,
        address1: v ? v.addr1 || "" : prev.address1,
        address2: v ? [v.addr2, v.addr3].filter(Boolean).join(" ") : prev.address2,
        credit_days: v ? Number(v.credit_days || 0) : prev.credit_days,
        wht_flag: hasWht ? "Y" : "N",
        wht_income_type: hasWht ? incType : "",
        wht_rate: hasWht ? whtRate : 0,
        narrative: prev.narrative || (v ? `จ่ายชำระหนี้ ${v.name}` : ""),
      }))
      fetchPendingInvoices(clean, form.company_code, form.branch_code, isEditMode ? form.payment_no : null)
    },
    [lookups.vendors, form.company_code, form.branch_code, form.payment_no, isEditMode, fetchPendingInvoices]
  )

  const handleWhtToggle = useCallback(
    (flag: string) => {
      setForm((prev) => ({ ...prev, wht_flag: flag }))
      if (flag === "N") {
        setInvoices((prev) =>
          prev.map((row) => ({ ...row, income_type: "", wht_rate: 0, wht1: 0, wht2: 0 }))
        )
      } else {
        setInvoices((prev) =>
          prev.map((row) => {
            if (!row.selected || row.amount_paid <= 0) return row
            const rate = Number(row.wht_rate || form.wht_rate || 0)
            if (rate <= 0) return row
            const vRate = (row.vat_flag || "Y") === "Y" ? Number(row.vat_rate || 7) : 0
            const base = vRate > 0 ? (row.amount_paid * 100) / (100 + vRate) : row.amount_paid
            return {
              ...row,
              income_type: row.income_type || form.wht_income_type,
              wht_rate: rate,
              wht1: Math.round(base * (rate / 100) * 100) / 100,
            }
          })
        )
      }
    },
    [form.wht_income_type, form.wht_rate]
  )

  const handleHeaderLookup = useCallback(
    (_kind: "vendor") => {
      setLookupModal({
        open: true,
        title: "เลือกผู้จำหน่าย / ผู้รับเงิน",
        items: lookups.vendors,
        onPick: (it) => applyVendorSelection(it.code),
      })
    },
    [lookups.vendors, applyVendorSelection]
  )

  const handleSwitchTab = useCallback(
    (tab: "invoices" | "gl") => {
      setFormTab(tab)
      if (tab === "gl" && glEntries.length === 0 && (totals.targetAmt > 0 || form.vendor_code.trim())) {
        buildAutoGl(form, totals.targetAmt, totals.wht, totals.gross, totals.discount)
      }
    },
    [glEntries.length, totals.targetAmt, totals.wht, totals.gross, totals.discount, form, buildAutoGl]
  )

  const handleExportCsv = useCallback(() => {
    const header = ["สถานะ", "เลขที่เอกสาร", "วันที่", "แผนก", "รหัสผู้จำหน่าย", "ผู้จำหน่าย / ผู้รับเงิน", "คำอธิบายรายการ", "ยอดจ่ายสุทธิ"]
    const rows = items.map((it) => [
      it.status === "I" ? "ยกเลิก" : "ปกติ",
      String(it.payment_no),
      it.payment_date,
      it.department,
      it.vendor_code,
      it.payee_name,
      it.narrative,
      it.net_amount.toFixed(2),
    ])
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map((c) => `"${String(c || "").replace(/"/g, '""')}"`).join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `ใบจ่ายเงินสด_${getTodayDmy().replace(/\//g, "")}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }, [items])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupModal.open || printOpen || cancelTarget) return
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleOpenCreate()
        else if (!isCanceledDoc) handleSave()
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else router.push("/disbursement")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "form") handleOpenCreate()
        else if (focusedItem) handleOpenEdit(focusedItem)
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "list" && focusedItem) handleOpenPrint(focusedItem)
        else if (viewMode === "form" && isEditMode) {
          handleOpenPrint({
            company_code: form.company_code,
            branch_code: form.branch_code,
            fiscal_year: form.fiscal_year || Number(form.payment_date.slice(-2) || 26),
            doc_code: form.pv_type === "C" ? "402" : "403",
            payment_no: form.payment_no,
            pv_type: form.pv_type,
            payment_date: form.payment_date,
            ref_invoice_no: form.cash_receipt_no,
            department: form.department,
            vendor_code: form.vendor_code,
            payee_name: form.payee_name,
            payment_type: form.payment_type,
            bank_code: form.bank_code,
            total_amount: form.amount,
            net_amount: form.amount,
            cheque_no: form.cheque_no,
            narrative: form.narrative,
            status: form.status || "A",
          })
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else fetchList()
      } else if (e.key === "F21" || (e.shiftKey && e.key === "F9")) {
        if (viewMode === "list" && focusedItem && focusedItem.status !== "I") {
          e.preventDefault()
          setCancelTarget(focusedItem)
        } else if (viewMode === "form" && isEditMode && !isCanceledDoc) {
          e.preventDefault()
          setCancelTarget({
            company_code: form.company_code,
            branch_code: form.branch_code,
            fiscal_year: form.fiscal_year || Number(form.payment_date.slice(-2) || 26),
            doc_code: form.pv_type === "C" ? "402" : "403",
            payment_no: form.payment_no,
            pv_type: form.pv_type,
            payment_date: form.payment_date,
            ref_invoice_no: form.cash_receipt_no,
            department: form.department,
            vendor_code: form.vendor_code,
            payee_name: form.payee_name,
            payment_type: form.payment_type,
            bank_code: form.bank_code,
            total_amount: form.amount,
            net_amount: form.amount,
            cheque_no: form.cheque_no,
            narrative: form.narrative,
            status: form.status || "A",
          })
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [viewMode, isEditMode, isCanceledDoc, form, lookupModal.open, printOpen, cancelTarget, focusedItem, handleOpenCreate, handleOpenEdit, handleOpenPrint, handleSave, fetchList, router])

  const selectAllInvoices = () => {
    setInvoices((prev) =>
      prev.map((row) => {
        const payAmt = row.amount_paid > 0 ? row.amount_paid : row.balance
        const rate = row.wht_rate ?? form.wht_rate ?? 0
        const vRate = (row.vat_flag || "Y") === "Y" ? Number(row.vat_rate || 7) : 0
        const base = vRate > 0 ? (payAmt * 100) / (100 + vRate) : payAmt
        const wht1 = form.wht_flag === "Y" && rate > 0 ? Math.round(base * (rate / 100) * 100) / 100 : row.wht1
        return { ...row, selected: true, amount_paid: payAmt, income_type: row.income_type || form.wht_income_type, wht_rate: rate, wht1 }
      })
    )
  }

  const clearAllInvoices = () => {
    setInvoices((prev) => prev.map((row) => ({ ...row, selected: false, amount_paid: 0, discount: 0, wht1: 0, wht2: 0 })))
  }

  const addBlankGlLine = () => {
    setGlEntries((prev) => [
      ...prev,
      {
        seq_no: prev.length + 1,
        prefix_code: `${form.branch_code}${form.department || "00"}`,
        account_code: "",
        account_name: "",
        cheque_no: form.cheque_no || "",
        debit_amount: 0,
        credit_amount: 0,
        status: "A",
        narrative: form.narrative || form.payee_name || "",
        link_flag: "N",
      },
    ])
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950">
      {viewMode === "list" ? (
        <Apm210ListView
          items={items}
          totalCount={totalCount}
          totalAmountSum={totalAmountSum}
          loading={loadingList}
          page={page}
          pageSize={pageSize}
          lookups={lookups}
          companyFilter={companyFilter}
          branchFilter={branchFilter}
          statusFilter={statusFilter}
          dateFrom={dateFrom}
          dateTo={dateTo}
          vendorFilter={vendorFilter}
          searchText={searchText}
          focusedItem={focusedItem}
          onFilterChange={(patch) => {
            setPage(patch.page !== undefined ? patch.page : 1)
            if (patch.companyFilter !== undefined) setCompanyFilter(patch.companyFilter)
            if (patch.branchFilter !== undefined) setBranchFilter(patch.branchFilter)
            if (patch.statusFilter !== undefined) setStatusFilter(patch.statusFilter)
            if (patch.dateFrom !== undefined) setDateFrom(patch.dateFrom)
            if (patch.dateTo !== undefined) setDateTo(patch.dateTo)
            if (patch.vendorFilter !== undefined) setVendorFilter(patch.vendorFilter)
            if (patch.searchText !== undefined) setSearchText(patch.searchText)
          }}
          onOpenVendorLookup={() =>
            setLookupModal({
              open: true,
              title: "เลือกผู้จำหน่ายเพื่อกรองรายการ",
              items: lookups.vendors,
              onPick: (it) => {
                setVendorFilter(it.code)
                setPage(1)
              },
            })
          }
          onRefresh={fetchList}
          onFocusItem={setFocusedItem}
          onCreateNew={handleOpenCreate}
          onOpenEdit={handleOpenEdit}
          onOpenPrint={handleOpenPrint}
          onRequestCancel={setCancelTarget}
          onExportCsv={handleExportCsv}
          onExit={() => router.push("/disbursement")}
        />
      ) : (
        <>
          <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">จัดทำใบจ่ายเงินสด</h1>
              <p className="text-xs text-slate-500">บันทึกการจ่ายเงินสด ตัดยอดหนี้เจ้าหนี้ และลงบัญชีแยกประเภท</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={
                  isCanceledDoc
                    ? "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300"
                    : isEditMode
                      ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300"
                }
              >
                {isCanceledDoc
                  ? `เอกสารยกเลิกแล้ว #${form.payment_no}`
                  : isEditMode
                    ? `แก้ไขใบจ่ายเงินสด #${form.payment_no}`
                    : "โหมดสร้างใบจ่ายเงินสดใหม่"}
              </Badge>
            </div>
          </div>

          <div className="flex-1 p-3 space-y-3 overflow-auto">
            <Apm210HeaderCard
              form={form}
              lookups={lookups}
              isEditMode={isEditMode}
              isCanceledDoc={isCanceledDoc}
              nextVoucherNo={nextVoucherNo}
              formError={formError}
              errorField={errorField}
              onChange={handleHeaderChange}
              onDateChange={handleHeaderDateChange}
              onVendorCommit={(codeOverride) => applyVendorSelection(codeOverride ?? form.vendor_code)}
              onWhtToggle={handleWhtToggle}
              onOpenLookup={handleHeaderLookup}
            />

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSwitchTab("invoices")}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                      formTab === "invoices"
                        ? "border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t"
                        : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    รายการตัดยอดหนี้เจ้าหนี้
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">{totals.chosenCount}</Badge>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchTab("gl")}
                    className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                      formTab === "gl"
                        ? "border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900 rounded-t"
                        : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    การลงบัญชีแยกประเภทและภาษี
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">{glEntries.length}</Badge>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pb-1.5">
                  {formTab === "invoices" ? (
                    !isCanceledDoc && (
                      <>
                        <Button type="button" variant="outline" size="sm" onClick={selectAllInvoices} className="h-7 text-xs">
                          เลือกทั้งหมด
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={clearAllInvoices} className="h-7 text-xs gap-1">
                          <Ban className="w-3 h-3" /> ยกเลิกเลือก
                        </Button>
                      </>
                    )
                  ) : (
                    <>
                      <Input
                        value={glSearchText}
                        onChange={(e) => setGlSearchText(e.target.value)}
                        aria-label="กรองบัญชี"
                        className="h-7 w-40 text-xs bg-white dark:bg-slate-950"
                      />
                      {!isCanceledDoc && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => buildAutoGl(form, totals.targetAmt, totals.wht, totals.gross, totals.discount)}
                            className="h-7 text-xs gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" /> สร้างบัญชีอัตโนมัติ
                          </Button>
                          <Button type="button" size="sm" onClick={addBlankGlLine} className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white">
                            <Plus className="w-3.5 h-3.5" /> เพิ่มแถวบัญชี
                          </Button>
                        </>
                      )}
                    </>
                  )}
                  <div className="px-2.5 py-1 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                    ยอดจ่ายสุทธิ: {formatMoney(totals.targetAmt)} บาท
                  </div>
                </div>
              </div>

              {formTab === "invoices" ? (
                <Apm210InvoiceStep
                  invoices={invoices}
                  loading={loadingInvoices}
                  vendorCode={form.vendor_code}
                  vendorName={form.payee_name}
                  voucherAmount={form.amount}
                  whtFlag={form.wht_flag}
                  defaultIncomeType={form.wht_income_type}
                  defaultWhtRate={form.wht_rate}
                  incomeTypes={lookups.income_types || []}
                  isCanceledDoc={isCanceledDoc}
                  onChangeInvoices={setInvoices}
                  onRefresh={() => fetchPendingInvoices(form.vendor_code, form.company_code, form.branch_code, isEditMode ? form.payment_no : null)}
                />
              ) : (
                <Apm210GlStep
                  glEntries={glEntries}
                  lookups={lookups}
                  defaultPrefix={`${form.branch_code}${form.department || "00"}`}
                  defaultNarrative={form.narrative || form.payee_name}
                  defaultVendor={form.vendor_code}
                  defaultDate={form.payment_date}
                  glSearchText={glSearchText}
                  isCanceledDoc={isCanceledDoc}
                  onChangeEntries={setGlEntries}
                  onRequestLookup={(title, items, onPick, asyncSearchUrl) =>
                    setLookupModal({ open: true, title, items, asyncSearchUrl, onPick })
                  }
                />
              )}

              <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-slate-600 dark:text-slate-300 font-medium">
                  ตัวอักษร: <span className="text-slate-900 dark:text-slate-100 font-semibold">{thaiBahtText(totals.targetAmt)}</span>
                </div>
                <div className="flex items-center gap-4 tabular-nums">
                  <span className="text-slate-600">ตัดยอดหนี้รวม: <strong className="text-slate-900 dark:text-slate-100">{formatMoney(totals.gross)}</strong></span>
                  <span className="text-slate-600">ส่วนลด: <strong className="text-emerald-700">{formatMoney(totals.discount)}</strong></span>
                  <span className="text-slate-600">หัก ณ ที่จ่าย: <strong className="text-amber-700">{formatMoney(totals.wht)}</strong></span>
                  <span className="text-blue-700 dark:text-blue-400 font-bold">ยอดสุทธิ: {formatMoney(totals.net)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 z-20 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {!isCanceledDoc && (
                <>
                  <Button type="button" size="sm" disabled={submitting} onClick={handleSave} className="h-8 text-xs gap-1 bg-blue-600 hover:bg-blue-700 text-white">
                    <Check className="w-3.5 h-3.5" /> {submitting ? "กำลังบันทึก..." : isEditMode ? "บันทึกการแก้ไข (F1)" : "บันทึกใบจ่ายเงินสด (F1)"}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleOpenCreate} className="h-8 text-xs gap-1">
                    <RotateCcw className="w-3.5 h-3.5" /> คืนค่าใหม่ (F5)
                  </Button>
                </>
              )}
              {isEditMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handleOpenPrint({
                      company_code: form.company_code,
                      branch_code: form.branch_code,
                      fiscal_year: form.fiscal_year || Number(form.payment_date.slice(-2) || 26),
                      doc_code: form.pv_type === "C" ? "402" : "403",
                      payment_no: form.payment_no,
                      pv_type: form.pv_type,
                      payment_date: form.payment_date,
                      ref_invoice_no: form.cash_receipt_no,
                      department: form.department,
                      vendor_code: form.vendor_code,
                      payee_name: form.payee_name,
                      payment_type: form.payment_type,
                      bank_code: form.bank_code,
                      total_amount: form.amount,
                      net_amount: form.amount,
                      cheque_no: form.cheque_no,
                      narrative: form.narrative,
                      status: form.status || "A",
                    })
                  }
                  className="h-8 text-xs gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> พิมพ์ใบจ่ายเงิน (F8)
                </Button>
              )}
              {isEditMode && !isCanceledDoc && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setCancelTarget({
                      company_code: form.company_code,
                      branch_code: form.branch_code,
                      fiscal_year: form.fiscal_year || Number(form.payment_date.slice(-2) || 26),
                      doc_code: form.pv_type === "C" ? "402" : "403",
                      payment_no: form.payment_no,
                      pv_type: form.pv_type,
                      payment_date: form.payment_date,
                      ref_invoice_no: form.cash_receipt_no,
                      department: form.department,
                      vendor_code: form.vendor_code,
                      payee_name: form.payee_name,
                      payment_type: form.payment_type,
                      bank_code: form.bank_code,
                      total_amount: form.amount,
                      net_amount: form.amount,
                      cheque_no: form.cheque_no,
                      narrative: form.narrative,
                      status: form.status || "A",
                    })
                  }
                  className="h-8 text-xs gap-1 text-rose-600 border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Ban className="w-3.5 h-3.5 text-rose-500" /> ยกเลิกเอกสาร (F21)
                </Button>
              )}
              <Button type="button" variant="outline" size="sm" onClick={() => setViewMode("list")} className="h-8 text-xs gap-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
              </Button>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-xs text-slate-500">
                งวดบัญชี: <strong className="text-red-700 dark:text-red-400">{formatPeriodDisplay(form.period)}</strong> |{" "}
                ผลต่างหัวเอกสารกับรายการ: <strong className={Math.abs(totals.diff) > 0.01 ? "text-rose-600" : "text-emerald-600"}>{formatMoney(totals.diff)}</strong>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setViewMode("list")} className="h-8 text-xs gap-1">
                <LogOut className="w-3.5 h-3.5" /> ออก (F3)
              </Button>
            </div>
          </div>
        </>
      )}

      <Apm210LookupModal
        open={lookupModal.open}
        title={lookupModal.title}
        items={lookupModal.items}
        asyncSearchUrl={lookupModal.asyncSearchUrl}
        onClose={() => setLookupModal((p) => ({ ...p, open: false }))}
        onSelect={lookupModal.onPick}
      />
      <Apm210CancelConfirmModal
        open={Boolean(cancelTarget)}
        paymentNo={cancelTarget ? cancelTarget.payment_no : null}
        canceling={canceling}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
      <Apm210PrintModal
        open={printOpen}
        detail={printDetail}
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
