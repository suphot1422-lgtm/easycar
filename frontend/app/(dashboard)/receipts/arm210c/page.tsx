"use client"

import React, { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Arm210ListView } from "./Arm210ListView"
import { Arm210FormView } from "./Arm210FormView"
import {
  Arm210BillingModal,
  Arm210CancelDialog,
  Arm210LookupRow,
  Arm210ResetDialog,
  Arm210SearchDialog,
} from "./Arm210Modals"
import { Arm210PrintModal } from "./Arm210PrintModal"
import {
  Arm210AllocationRow,
  Arm210BillingNoteItem,
  Arm210GlLine,
  Arm210HeaderState,
  Arm210Lookups,
  Arm210PrintData,
  Arm210ReceiptListItem,
  Arm210VatRow,
  Arm210WhtRow,
  formatDocNo6,
  getFirstOfMonthDmy,
  getTodayDmy,
} from "./types"

const API_PREFIX = "/api/v1/receipts/arm210"

const INITIAL_LOOKUPS: Arm210Lookups = {
  companies: [], branches: [], departments: [], banks: [],
  accounts: [], wht_types: [], vat_types: [],
  cutoff: { cutoff_ddmmyy: 0, cutoff_yymmdd: 0, cutoff_formatted: "" },
  default_banks: {},
}

function makeDefaultHeader(lookups: Arm210Lookups): Arm210HeaderState {
  const now = new Date()
  const defBank = lookups.default_banks["00"] || lookups.banks[0]?.code || ""
  const defBankName = lookups.banks.find((b) => b.code === defBank)?.name || ""
  return {
    company_code: "99",
    branch_code: "00",
    fiscal_year: Number(String(now.getFullYear()).slice(-2)),
    period_month: now.getMonth() + 1,
    period_year: Number(String(now.getFullYear()).slice(-2)),
    receipt_no: "",
    receipt_no_num: 0,
    receipt_category: "C",
    ref_receipt_no: "",
    receipt_date: getTodayDmy(),
    customer_group: "2",
    customer_code: "",
    customer_name: "",
    customer_address1: "",
    customer_address2: "",
    withholding_tax_flag: "N",
    wht_income_type: "",
    wht_income_type_name: "",
    wht_rate: 0,
    display_from_year: 25,
    payment_type: "1",
    payment_amount: 0,
    payin_type: "",
    bank_code: defBank,
    bank_name: defBankName,
    cheque_no: "",
    cheque_date: "",
    gl_description: "",
    dept_code: "01",
    refer_sales_inv: "ALL",
    is_advance: false,
    status: "A",
    cheque_status: "",
    is_editable: true,
    is_cancellable: true,
    lock_reason: "",
  }
}

export default function ARM210CPage() {
  const router = useRouter()
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formTab, setFormTab] = useState<"invoices" | "gl" | "tax">("invoices")
  const [isEditMode, setIsEditMode] = useState(false)

  const [lookups, setLookups] = useState<Arm210Lookups>(INITIAL_LOOKUPS)
  const [items, setItems] = useState<Arm210ReceiptListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [selectedItem, setSelectedItem] = useState<Arm210ReceiptListItem | null>(null)

  // ตัวกรองหน้ารายการ
  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getFirstOfMonthDmy)
  const [dateTo, setDateTo] = useState(getTodayDmy)
  const [customerFilter, setCustomerFilter] = useState("")
  const [customerFilterName, setCustomerFilterName] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // ฟอร์มรับชำระเงิน
  const [header, setHeader] = useState<Arm210HeaderState>(() => makeDefaultHeader(INITIAL_LOOKUPS))
  const [allocations, setAllocations] = useState<Arm210AllocationRow[]>([])
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [glLines, setGlLines] = useState<Arm210GlLine[]>([])
  const [isGlCustomized, setIsGlCustomized] = useState(false)
  const [vatRecords, setVatRecords] = useState<Arm210VatRow[]>([])
  const [whtRecords, setWhtRecords] = useState<Arm210WhtRow[]>([])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  // Modal ค้นหา
  const [searchDialogOpen, setSearchDialogOpen] = useState(false)
  const [searchDialogTitle, setSearchDialogTitle] = useState("")
  const [searchDialogItems, setSearchDialogItems] = useState<Arm210LookupRow[]>([])
  const [searchDialogLoading, setSearchDialogLoading] = useState(false)
  const [searchTarget, setSearchTarget] = useState<"filterCustomer" | "customer" | "bank" | "branch" | "account" | "whtType">("customer")
  const [custGroupFilter, setCustGroupFilter] = useState<"ALL" | "1" | "2">("ALL")
  const [activeGlLineId, setActiveGlLineId] = useState<string | null>(null)
  const [activeWhtId, setActiveWhtId] = useState<string | null>(null)

  // Modal ใบวางบิล / ยกเลิก / คืนค่า / พิมพ์
  const [billingOpen, setBillingOpen] = useState(false)
  const [billingItems, setBillingItems] = useState<Arm210BillingNoteItem[]>([])
  const [billingLoading, setBillingLoading] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<{ receiptNo: string; companyCode: string; branchCode: string; fiscalYear: number; customerCode: string; customerName: string; netAmount: number } | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [resetOpen, setResetOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Arm210PrintData | null>(null)

  const clearError = useCallback((field?: string) => {
    if (!field || errorField === field) {
      setFormError(null)
      setErrorField(null)
    }
  }, [errorField])

  // โหลด Lookups
  useEffect(() => {
    fetch(`${API_PREFIX}/lookups?company_code=${encodeURIComponent(companyFilter)}`)
      .then((res) => res.json().catch(() => ({})))
      .then((data) => {
        if (data && Array.isArray(data.banks)) setLookups(data)
      })
      .catch(() => {})
  }, [companyFilter])

  // โหลดหน้ารายการ
  const fetchReceipts = useCallback(async () => {
    setLoading(true)
    setListError(null)
    try {
      const p = new URLSearchParams()
      if (companyFilter) p.append("company_code", companyFilter)
      if (branchFilter !== "ALL") p.append("branch_code", branchFilter)
      if (deptFilter !== "ALL") p.append("dept_code", deptFilter)
      if (statusFilter !== "ALL") p.append("status", statusFilter)
      if (dateFrom.trim()) p.append("from_date", dateFrom.trim())
      if (dateTo.trim()) p.append("to_date", dateTo.trim())
      if (customerFilter.trim()) p.append("customer_code", customerFilter.trim())
      if (searchQuery.trim()) p.append("search", searchQuery.trim())
      const res = await fetch(`${API_PREFIX}/receipts?${p.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setListError(data.detail || "ไม่สามารถโหลดรายการใบเสร็จรับเงินได้")
        return
      }
      const list = data.items || []
      setItems(list)
      setSelectedItem((prev) => (prev ? list.find((x: Arm210ReceiptListItem) => x.receipt_no === prev.receipt_no && x.branch_code === prev.branch_code) || list[0] || null : list[0] || null))
    } catch {
      setListError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setLoading(false)
    }
  }, [companyFilter, branchFilter, deptFilter, statusFilter, dateFrom, dateTo, customerFilter, searchQuery])

  useEffect(() => {
    fetchReceipts()
  }, [fetchReceipts])

  // โหลดใบกำกับภาษีค้างชำระของลูกหนี้
  const loadUnpaidInvoices = useCallback(async (
    cno: string,
    brn: string,
    cmp: string,
    fromYr: number,
    refSales: string,
    defWht?: { code?: string; name?: string; rate?: number },
  ) => {
    const clean = cno.replace(/-/g, "").trim()
    if (!clean) {
      setAllocations([])
      return
    }
    setLoadingInvoices(true)
    try {
      const p = new URLSearchParams({
        company_code: cmp || "99",
        branch_code: brn || "00",
        customer_code: clean,
        display_from_year: String(fromYr || 25),
        refer_sales_inv: refSales || "ALL",
      })
      const res = await fetch(`${API_PREFIX}/unpaid-invoices?${p.toString()}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.items)) {
        const dCode = (defWht?.code || "").trim()
        const dName = (defWht?.name || "").trim()
        const dRate = Number(defWht?.rate || 0)
        setAllocations(
          data.items.map((it: any) => ({
            ...it,
            amount_paid: 0,
            before_vat: 0,
            vat_amount: 0,
            discount_amount: 0,
            vat_flag: it.has_vat === false ? "N" : "Y",
            vat_rate: it.has_vat === false ? 0 : (it.vat_rate ?? 7),
            wht_type_code: dCode,
            wht_type_name: dName,
            wht_rate: dRate,
            wht_amount: 0,
            selected: false,
          }))
        )
      }
    } catch {
      // ignore
    } finally {
      setLoadingInvoices(false)
    }
  }, [])

  // คำนวณคู่บัญชีอัตโนมัติ
  const triggerAutoGl = useCallback(async (hdr: Arm210HeaderState, allocs: Arm210AllocationRow[]) => {
    const selected = allocs.filter((a) => a.selected && a.amount_paid > 0)
    if (!hdr.customer_code.trim() || (!hdr.is_advance && selected.length === 0)) {
      if (!isEditMode) {
        setGlLines([])
      }
      return
    }
    try {
      const res = await fetch(`${API_PREFIX}/preview-gl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: hdr.company_code,
          branch_code: hdr.branch_code,
          period_month: hdr.period_month,
          period_year: hdr.period_year,
          receipt_no: hdr.receipt_no_num || null,
          receipt_category: hdr.receipt_category,
          ref_receipt_no: hdr.ref_receipt_no,
          receipt_date: hdr.receipt_date,
          customer_group: hdr.customer_group,
          customer_code: hdr.customer_code,
          display_from_year: hdr.display_from_year,
          payment_type: hdr.payment_type,
          payment_amount: hdr.payment_amount,
          payin_type: hdr.payin_type,
          bank_code: hdr.bank_code,
          cheque_no: hdr.cheque_no,
          cheque_date: hdr.cheque_date,
          gl_description: hdr.gl_description,
          withholding_tax_flag: hdr.withholding_tax_flag || "N",
          is_advance: hdr.is_advance,
          dept_code: hdr.dept_code,
          refer_sales_inv: hdr.refer_sales_inv,
          allocations: selected,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        setGlLines((data.gl_lines || []).map((g: any, idx: number) => ({ ...g, id: `gl-${idx}-${Date.now()}` })))
        setVatRecords((data.vat_records || []).map((v: any, idx: number) => ({ ...v, id: `vat-${idx}-${Date.now()}` })))
        setWhtRecords((data.wht_records || []).map((w: any, idx: number) => ({ ...w, id: `wht-${idx}-${Date.now()}` })))
      }
    } catch {
      // ignore preview error
    }
  }, [isEditMode])

  const handleHeaderChange = (patch: Partial<Arm210HeaderState>) => {
    setHeader((prev) => {
      const next = { ...prev, ...patch }
      if (!isGlCustomized && viewMode === "form" && (!isEditMode || next.is_editable)) {
        if (
          patch.payment_type !== undefined ||
          patch.bank_code !== undefined ||
          patch.payment_amount !== undefined ||
          patch.cheque_no !== undefined ||
          patch.is_advance !== undefined ||
          patch.dept_code !== undefined
        ) {
          setTimeout(() => triggerAutoGl(next, allocations), 0)
        }
      }
      if (patch.refer_sales_inv !== undefined || patch.display_from_year !== undefined) {
        loadUnpaidInvoices(next.customer_code, next.branch_code, next.company_code, next.display_from_year, next.refer_sales_inv)
      }
      return next
    })
  }

  const handleCustomerCodeBlur = async (rawCode: string) => {
    const clean = rawCode.replace(/-/g, "").trim()
    if (!clean) return
    try {
      const res = await fetch(`${API_PREFIX}/customers?search=${encodeURIComponent(clean)}&customer_group=ALL&company_code=${encodeURIComponent(header.company_code)}&limit=20`)
      const data = await res.json().catch(() => ({}))
      const match = (data.items || []).find((c: any) => c.customer_code === clean || c.customer_code_formatted === rawCode.trim())
      if (match) {
        const defRate = Number(match.wht_rate || 0)
        const defCode = (match.income_type || "").trim()
        const defName = (match.income_type_name || "").trim()
        const nextHdr: Arm210HeaderState = {
          ...header,
          customer_code: match.customer_code,
          customer_group: match.customer_group === "1" ? "1" : "2",
          customer_name: match.customer_name,
          customer_address1: match.address1 || "",
          customer_address2: match.address2 || "",
          withholding_tax_flag: defCode || defRate > 0 ? "Y" : "N",
          wht_income_type: defCode,
          wht_income_type_name: defName,
          wht_rate: defRate,
        }
        setHeader(nextHdr)
        clearError("customer_code")
        loadUnpaidInvoices(match.customer_code, nextHdr.branch_code, nextHdr.company_code, nextHdr.display_from_year, nextHdr.refer_sales_inv, { code: defCode, name: defName, rate: defRate })
      } else {
        setFormError("ไม่พบรหัสลูกหนี้ในทะเบียน กรุณากดปุ่มค้นหาเพื่อเลือกลูกหนี้")
        setErrorField("customer_code")
      }
    } catch {
      // ignore
    }
  }

  const handleOpenNew = async () => {
    const h = makeDefaultHeader(lookups)
    setIsEditMode(false)
    setIsGlCustomized(false)
    setFormTab("invoices")
    setFormError(null)
    setErrorField(null)
    setAllocations([])
    setGlLines([])
    setVatRecords([])
    setWhtRecords([])
    try {
      const res = await fetch(`${API_PREFIX}/next-number?company_code=${h.company_code}&branch_code=${h.branch_code}&period_year=${h.period_year}&period_month=${h.period_month}`)
      const data = await res.json().catch(() => ({}))
      if (data.receipt_no) h.receipt_no = data.receipt_no
    } catch {
      // ignore
    }
    setHeader(h)
    setViewMode("form")
  }

  const handleOpenEdit = async (item: Arm210ReceiptListItem) => {
    setFormError(null)
    setErrorField(null)
    try {
      const res = await fetch(`${API_PREFIX}/receipts/${encodeURIComponent(item.receipt_no)}?company_code=${encodeURIComponent(item.company_code)}&branch_code=${encodeURIComponent(item.branch_code)}&fiscal_year=${item.fiscal_year}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setListError(data.detail || "ไม่สามารถดึงรายละเอียดใบเสร็จรับเงินได้")
        return
      }
      const hdr: Arm210HeaderState = {
        ...makeDefaultHeader(lookups),
        ...data.header,
        display_from_year: 25,
        refer_sales_inv: "ALL",
      }
      const savedAllocs: Arm210AllocationRow[] = (data.allocations || []).map((a: any) => ({ ...a, selected: true }))
      setHeader(hdr)
      setAllocations(savedAllocs)
      setGlLines((data.gl_lines || []).map((g: any, idx: number) => ({ ...g, id: `gl-${idx}-${Date.now()}` })))
      setVatRecords((data.vat_records || []).map((v: any, idx: number) => ({ ...v, id: `vat-${idx}-${Date.now()}` })))
      setWhtRecords((data.wht_records || []).map((w: any, idx: number) => ({ ...w, id: `wht-${idx}-${Date.now()}` })))
      setIsEditMode(true)
      setIsGlCustomized(false)
      setFormTab("invoices")
      setViewMode("form")
    } catch {
      setListError("เกิดข้อผิดพลาดในการโหลดรายละเอียดใบเสร็จรับเงิน")
    }
  }

  const openLookup = async (target: "filterCustomer" | "customer" | "bank" | "branch" | "account" | "whtType" | "billing", lineId?: string) => {
    if (target === "billing") {
      if (!header.customer_code.trim()) return
      setBillingLoading(true)
      setBillingOpen(true)
      try {
        const res = await fetch(`${API_PREFIX}/billing-notes?company_code=${encodeURIComponent(header.company_code)}&branch_code=${encodeURIComponent(header.branch_code)}&customer_code=${encodeURIComponent(header.customer_code)}`)
        const data = await res.json().catch(() => ({}))
        setBillingItems(data.items || [])
      } catch {
        setBillingItems([])
      } finally {
        setBillingLoading(false)
      }
      return
    }

    setSearchTarget(target)
    setActiveGlLineId(target === "account" ? lineId || null : null)
    setActiveWhtId(target === "whtType" ? lineId || null : null)

    if (target === "filterCustomer" || target === "customer") {
      setSearchDialogTitle("ค้นหารหัสลูกหนี้ / ลูกค้า")
      setCustGroupFilter(target === "customer" ? header.customer_group : "ALL")
      setSearchDialogLoading(true)
      setSearchDialogOpen(true)
      try {
        const res = await fetch(`${API_PREFIX}/customers?customer_group=ALL&company_code=${encodeURIComponent(header.company_code)}&limit=500`)
        const data = await res.json().catch(() => ({}))
        setSearchDialogItems(
          (data.items || []).map((c: any) => ({
            code: c.customer_code,
            name: c.customer_name,
            extra: c.customer_group_label,
            group: c.customer_group,
            address1: c.address1,
            address2: c.address2,
            income_type: c.income_type || "",
            income_type_name: c.income_type_name || "",
            wht_rate: Number(c.wht_rate || 0),
          }))
        )
      } catch {
        setSearchDialogItems([])
      } finally {
        setSearchDialogLoading(false)
      }
      return
    }

    if (target === "bank") {
      setSearchDialogTitle("ค้นหารหัสธนาคาร / บัญชีรับเงิน")
      setSearchDialogItems(lookups.banks.map((b) => ({ code: b.code, name: b.name, extra: b.account_code })))
    } else if (target === "branch") {
      setSearchDialogTitle("ค้นหารหัสสาขา")
      setSearchDialogItems(lookups.branches.map((b) => ({ code: b.code, name: b.name })))
    } else if (target === "account") {
      setSearchDialogTitle("ค้นหารหัสผังบัญชีแยกประเภท")
      setSearchDialogItems(lookups.accounts.map((a) => ({ code: a.code, name: a.name, extra: a.formatted_code })))
    } else if (target === "whtType") {
      setSearchDialogTitle("ค้นหาประเภทเงินได้หัก ณ ที่จ่าย")
      setSearchDialogItems(lookups.wht_types.map((t) => ({ code: t.code, name: t.name, extra: `${t.rate}%`, rate: t.rate })))
    }
    setSearchDialogOpen(true)
  }

  const handleLookupSelect = (item: Arm210LookupRow) => {
    if (searchTarget === "filterCustomer") {
      setCustomerFilter(item.code)
      setCustomerFilterName(item.name)
      setPage(1)
    } else if (searchTarget === "customer") {
      clearError("customer_code")
      const grp = item.group === "1" ? "1" : "2"
      const defRate = Number(item.wht_rate || 0)
      const defCode = (item.income_type || "").trim()
      const defName = (item.income_type_name || "").trim()
      const nextHdr: Arm210HeaderState = {
        ...header,
        customer_code: item.code,
        customer_group: grp,
        customer_name: item.name,
        customer_address1: item.address1 || "",
        customer_address2: item.address2 || "",
        withholding_tax_flag: defCode || defRate > 0 ? "Y" : "N",
        wht_income_type: defCode,
        wht_income_type_name: defName,
        wht_rate: defRate,
      }
      setHeader(nextHdr)
      loadUnpaidInvoices(item.code, nextHdr.branch_code, nextHdr.company_code, nextHdr.display_from_year, nextHdr.refer_sales_inv, { code: defCode, name: defName, rate: defRate })
    } else if (searchTarget === "bank") {
      clearError("bank_code")
      handleHeaderChange({ bank_code: item.code, bank_name: item.name })
    } else if (searchTarget === "branch") {
      clearError("branch_code")
      handleHeaderChange({ branch_code: item.code })
    } else if (searchTarget === "account") {
      setIsGlCustomized(true)
      if (activeGlLineId) {
        setGlLines((prev) => prev.map((g) => (g.id === activeGlLineId ? { ...g, account_code: item.code, account_name: item.name } : g)))
      } else {
        setGlLines((prev) => [
          ...prev,
          {
            id: `gl-new-${Date.now()}`,
            seq_no: prev.length + 1,
            prefix_code: `${header.branch_code}${header.dept_code}`,
            account_code: item.code,
            account_name: item.name,
            description: header.gl_description || "",
            cheque_no: header.cheque_no || "",
            debit: 0,
            credit: 0,
            link_code: "N",
            status: "A",
          },
        ])
      }
    } else if (searchTarget === "whtType" && activeWhtId) {
      const rate = item.rate ?? 0
      setWhtRecords((prev) =>
        prev.map((w) =>
          w.id === activeWhtId
            ? {
                ...w,
                income_type: item.code,
                income_type_name: item.name,
                wht_rate: rate,
                wht_amount: Number(((w.base_amount * rate) / 100).toFixed(2)),
              }
            : w
        )
      )
    }
  }

  const calcRowWht = (
    amountPaid: number,
    vatFlag: "Y" | "N" | undefined,
    vatRate: number | undefined,
    whtRate: number | undefined,
    isWht: boolean,
  ): number => {
    if (!isWht || !amountPaid || amountPaid <= 0 || !whtRate || whtRate <= 0) return 0
    const isVat = vatFlag !== "N"
    const vRate = isVat ? (vatRate && vatRate > 0 ? vatRate : 7) : 0
    const base = vRate > 0 ? Math.round((amountPaid / (1 + vRate / 100)) * 100) / 100 : Math.round(amountPaid * 100) / 100
    return Math.round(((base * whtRate) / 100) * 100) / 100
  }

  const syncPaymentAndGl = (nextAllocs: Arm210AllocationRow[], nextHdr?: Arm210HeaderState) => {
    const baseHdr = nextHdr || header
    const isWht = (baseHdr.withholding_tax_flag || "N") === "Y"
    const sumPaid = Number(nextAllocs.filter((a) => a.selected).reduce((s, a) => s + (a.amount_paid || 0), 0).toFixed(2))
    const totalWht = isWht
      ? Number(nextAllocs.filter((a) => a.selected).reduce((s, a) => s + (a.wht_amount || 0), 0).toFixed(2))
      : 0
    const netPayment = sumPaid > 0 ? Number(Math.max(0, sumPaid - totalWht).toFixed(2)) : (baseHdr.is_advance ? baseHdr.payment_amount : 0)
    const updatedHdr = { ...baseHdr, payment_amount: netPayment }
    setHeader(updatedHdr)
    if (!isGlCustomized) {
      triggerAutoGl(updatedHdr, nextAllocs)
    }
  }

  const handleWithholdingTaxFlagChange = (flag: "Y" | "N") => {
    clearError()
    const isWht = flag === "Y"
    const defCode = (header.wht_income_type || "").trim()
    const defName = (header.wht_income_type_name || "").trim()
    const defRate = Number(header.wht_rate || 0)
    const nextHdr: Arm210HeaderState = { ...header, withholding_tax_flag: flag }
    const nextAllocs = allocations.map((inv) => {
      const code = inv.wht_type_code || (isWht ? defCode : "")
      const matched = lookups.wht_types?.find((t) => t.code === code)
      const name = inv.wht_type_name || (matched ? matched.name : (isWht ? defName : ""))
      const rate = isWht ? (code ? (matched ? matched.rate : (inv.wht_rate || defRate)) : 0) : 0
      const wht = inv.selected ? calcRowWht(inv.amount_paid, inv.vat_flag, inv.vat_rate, rate, isWht) : 0
      return {
        ...inv,
        wht_type_code: isWht ? code : inv.wht_type_code,
        wht_type_name: isWht ? name : inv.wht_type_name,
        wht_rate: rate,
        wht_amount: wht,
      }
    })
    setAllocations(nextAllocs)
    syncPaymentAndGl(nextAllocs, nextHdr)
  }

  const handleUpdateInvoiceVat = (invNo: string, vatFlag: "Y" | "N") => {
    clearError()
    const isWht = (header.withholding_tax_flag || "N") === "Y"
    const next = allocations.map((inv) => {
      if (inv.invoice_no !== invNo) return inv
      const vRate = vatFlag === "Y" ? 7 : 0
      const wht = inv.selected ? calcRowWht(inv.amount_paid, vatFlag, vRate, inv.wht_rate, isWht) : 0
      return { ...inv, vat_flag: vatFlag, has_vat: vatFlag === "Y", vat_rate: vRate, wht_amount: wht }
    })
    setAllocations(next)
    syncPaymentAndGl(next)
  }

  const handleUpdateInvoiceWhtType = (invNo: string, typeCode: string) => {
    clearError()
    const isWht = (header.withholding_tax_flag || "N") === "Y"
    const matched = lookups.wht_types?.find((t) => t.code === typeCode)
    const rate = !typeCode || typeCode === "99" ? 0 : (matched ? matched.rate : 0)
    const name = matched ? matched.name : ""
    const next = allocations.map((inv) => {
      if (inv.invoice_no !== invNo) return inv
      const wht = inv.selected ? calcRowWht(inv.amount_paid, inv.vat_flag, inv.vat_rate, rate, isWht) : 0
      return { ...inv, wht_type_code: typeCode, wht_type_name: name, wht_rate: rate, wht_amount: wht }
    })
    setAllocations(next)
    syncPaymentAndGl(next)
  }

  const handleToggleInvoiceRow = (invNo: string) => {
    clearError()
    const isWht = (header.withholding_tax_flag || "N") === "Y"
    const next = allocations.map((inv) => {
      if (inv.invoice_no !== invNo) return inv
      const nextSel = !inv.selected
      const amt = nextSel ? (inv.amount_paid > 0 ? inv.amount_paid : inv.balance_amount) : 0
      const sfx = inv.invoice_no.length >= 8 ? inv.invoice_no.slice(6, 8) : ""
      const bvat = nextSel && (sfx === "/1" || sfx === "/5") ? Number((amt / 1.07).toFixed(2)) : 0
      const wht = nextSel ? calcRowWht(amt, inv.vat_flag, inv.vat_rate, inv.wht_rate, isWht) : 0
      return { ...inv, selected: nextSel, amount_paid: amt, before_vat: bvat, vat_amount: bvat > 0 ? Number((amt - bvat).toFixed(2)) : 0, wht_amount: wht }
    })
    setAllocations(next)
    syncPaymentAndGl(next)
  }

  const handleUpdateInvoiceAmount = (invNo: string, amountPaid: number, beforeVat?: number) => {
    clearError()
    const isWht = (header.withholding_tax_flag || "N") === "Y"
    const next = allocations.map((inv) => {
      if (inv.invoice_no !== invNo) return inv
      const sfx = inv.invoice_no.length >= 8 ? inv.invoice_no.slice(6, 8) : ""
      const bvat = beforeVat !== undefined && beforeVat > 0 ? beforeVat : (sfx === "/1" || sfx === "/5" ? Number((amountPaid / 1.07).toFixed(2)) : 0)
      const wht = inv.selected ? calcRowWht(amountPaid, inv.vat_flag, inv.vat_rate, inv.wht_rate, isWht) : 0
      return {
        ...inv,
        amount_paid: amountPaid,
        before_vat: bvat,
        vat_amount: bvat > 0 ? Number((amountPaid - bvat).toFixed(2)) : 0,
        wht_amount: wht,
      }
    })
    setAllocations(next)
    syncPaymentAndGl(next)
  }

  const handleSelectBillingNote = (bn: Arm210BillingNoteItem) => {
    const isWht = (header.withholding_tax_flag || "N") === "Y"
    const invSet = new Set(bn.invoice_nos.map((s) => s.trim()))
    const next = allocations.map((inv) => {
      if (!invSet.has(inv.invoice_no.trim())) return inv
      const amt = inv.amount_paid > 0 ? inv.amount_paid : inv.balance_amount
      const wht = calcRowWht(amt, inv.vat_flag, inv.vat_rate, inv.wht_rate, isWht)
      return { ...inv, selected: true, amount_paid: amt, wht_amount: wht }
    })
    setAllocations(next)
    syncPaymentAndGl(next)
  }

  const handleSave = async () => {
    setFormError(null)
    setErrorField(null)

    if (!header.customer_code.trim()) {
      setFormError("กรุณาระบุรหัสลูกหนี้ / ลูกค้า")
      setErrorField("customer_code")
      return
    }
    if (!header.receipt_date.trim()) {
      setFormError("กรุณาระบุวันที่รับเงิน")
      setErrorField("receipt_date")
      return
    }
    if ((header.payment_amount || 0) <= 0) {
      setFormError("ยอดเงินที่รับจริงต้องมากกว่า 0.00 บาท")
      setErrorField("payment_amount")
      return
    }
    if (!header.bank_code.trim()) {
      setFormError("กรุณาเลือกรหัสธนาคาร / บัญชีรับเงิน")
      setErrorField("bank_code")
      return
    }
    if (header.payment_type === "2" || header.payment_type === "3") {
      if (!header.payin_type) {
        setFormError("กรุณาเลือกประเภทเช็ค/โอน (ในเขต หรือ ต่างจังหวัด)")
        setErrorField("payin_type")
        return
      }
      if (!header.cheque_no.trim()) {
        setFormError("กรุณาระบุเลขที่เช็ค หรือเลขอ้างอิงการโอน")
        setErrorField("cheque_no")
        return
      }
      if (!header.cheque_date.trim()) {
        setFormError("กรุณาระบุวันที่เช็ค / วันที่โอน")
        setErrorField("cheque_date")
        return
      }
    }

    const selectedAllocs = allocations.filter((a) => a.selected && a.amount_paid > 0)
    if (!header.is_advance && selectedAllocs.length === 0) {
      setFormError("กรุณาเลือกรายการใบกำกับภาษีที่ต้องการรับชำระอย่างน้อย 1 รายการ หรือเลือกโหมดรับเงินล่วงหน้า")
      setFormTab("invoices")
      return
    }

    setSaving(true)
    try {
      const payload = {
        ...header,
        receipt_no: header.receipt_no_num || null,
        allocations: selectedAllocs,
        gl_lines: glLines.map((g, idx) => ({ ...g, seq_no: idx + 1 })),
        vat_records: vatRecords.map((v, idx) => ({ ...v, seq_no: idx + 1 })),
        wht_records: whtRecords.map((w, idx) => ({ ...w, seq_no: idx + 1 })),
        user_id: "ADMIN",
      }
      const url = isEditMode && header.receipt_no ? `${API_PREFIX}/receipts/${encodeURIComponent(header.receipt_no)}` : `${API_PREFIX}/receipts`
      const method = isEditMode ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกข้อมูลใบเสร็จรับเงินได้")
        return
      }
      await fetchReceipts()
      const savedNo = data.receipt_no || header.receipt_no
      const detRes = await fetch(`${API_PREFIX}/receipts/${encodeURIComponent(savedNo)}?company_code=${encodeURIComponent(header.company_code)}&branch_code=${encodeURIComponent(header.branch_code)}&fiscal_year=${data.fiscal_year || header.period_year}`)
      const detData = await detRes.json().catch(() => ({}))
      if (detRes.ok && detData.print_data) {
        setPrintData(detData.print_data)
        setPrintOpen(true)
      }
      setViewMode("list")
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const handleOpenPrint = async (receiptNo: string, companyCode: string, branchCode: string, fiscalYear: number) => {
    try {
      const res = await fetch(`${API_PREFIX}/receipts/${encodeURIComponent(receiptNo)}?company_code=${encodeURIComponent(companyCode)}&branch_code=${encodeURIComponent(branchCode)}&fiscal_year=${fiscalYear}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setListError(data.detail || "ไม่พบข้อมูลสำหรับพิมพ์เอกสาร")
        return
      }
      setPrintData(data.print_data)
      setPrintOpen(true)
    } catch {
      setListError("เกิดข้อผิดพลาดในการดึงข้อมูลพิมพ์")
    }
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setSaving(true)
    setCancelError(null)
    try {
      const res = await fetch(`${API_PREFIX}/receipts/${encodeURIComponent(cancelTarget.receiptNo)}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_code: cancelTarget.companyCode,
          branch_code: cancelTarget.branchCode,
          fiscal_year: cancelTarget.fiscalYear,
          user_id: "ADMIN",
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกใบเสร็จรับเงินได้")
        return
      }
      setCancelOpen(false)
      setCancelTarget(null)
      await fetchReceipts()
      if (viewMode === "form") setViewMode("list")
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการยกเลิกเอกสาร")
    } finally {
      setSaving(false)
    }
  }

  const handleExportExcel = () => {
    if (items.length === 0) return
    exportReportToExcel({
      reportCode: "ใบเสร็จรับเงิน",
      reportTitle: "รายงานสรุปการออกใบเสร็จรับเงิน อ้างอิงใบกำกับภาษี",
      params: {
        บริษัท: companyFilter,
        สาขา: branchFilter === "ALL" ? "ทุกสาขา" : branchFilter,
        ช่วงวันที่: dateFrom || dateTo ? `${dateFrom} ถึง ${dateTo}` : "ทั้งหมด",
      },
      headers: ["สถานะ", "เลขที่ใบเสร็จ", "วันที่รับเงิน", "รหัสลูกค้า", "ชื่อลูกค้า", "วิธีชำระเงิน", "ธนาคาร", "เลขที่เช็ค", "ยอดเงินรวม", "หัก ณ ที่จ่าย", "ยอดรับสุทธิ"],
      rows: items.map((r) => [
        r.status_label, formatDocNo6(r.receipt_no), r.receipt_date, r.customer_code, r.customer_name,
        r.payment_type_name, r.bank_code, r.cheque_no, r.gross_amount, r.wht_amount, r.net_amount,
      ]),
    })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchDialogOpen || billingOpen || cancelOpen || resetOpen || printOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleOpenNew()
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "list") openLookup("filterCustomer")
        else openLookup("customer")
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else router.push("/receipts")
      } else if (e.key === "F4") {
        if (viewMode === "list" && selectedItem && selectedItem.status === "A") {
          e.preventDefault()
          setCancelTarget({
            receiptNo: selectedItem.receipt_no, companyCode: selectedItem.company_code,
            branchCode: selectedItem.branch_code, fiscalYear: selectedItem.fiscal_year,
            customerCode: selectedItem.customer_code, customerName: selectedItem.customer_name,
            netAmount: selectedItem.net_amount,
          })
          setCancelError(null)
          setCancelOpen(true)
        }
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list" && selectedItem) handleOpenEdit(selectedItem)
        else if (viewMode === "form" && header.is_editable) setResetOpen(true)
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "list" && selectedItem) {
          handleOpenPrint(selectedItem.receipt_no, selectedItem.company_code, selectedItem.branch_code, selectedItem.fiscal_year)
        } else if (viewMode === "form" && isEditMode && header.receipt_no) {
          handleOpenPrint(header.receipt_no, header.company_code, header.branch_code, header.fiscal_year)
        }
      } else if (e.key === "F10" && viewMode === "form" && (!isEditMode || header.is_editable)) {
        e.preventDefault()
        handleSave()
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else fetchReceipts()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  })

  return (
    <>
      {viewMode === "list" ? (
        <Arm210ListView
          lookups={lookups}
          items={items}
          loading={loading}
          listError={listError}
          companyFilter={companyFilter}
          onCompanyFilterChange={(v) => { setCompanyFilter(v); setPage(1) }}
          branchFilter={branchFilter}
          onBranchFilterChange={(v) => { setBranchFilter(v); setPage(1) }}
          deptFilter={deptFilter}
          onDeptFilterChange={(v) => { setDeptFilter(v); setPage(1) }}
          statusFilter={statusFilter}
          onStatusFilterChange={(v) => { setStatusFilter(v); setPage(1) }}
          dateFrom={dateFrom}
          onDateFromChange={(v) => { setDateFrom(v); setPage(1) }}
          dateTo={dateTo}
          onDateToChange={(v) => { setDateTo(v); setPage(1) }}
          customerFilter={customerFilter}
          onCustomerFilterChange={(v) => { setCustomerFilter(v); if (!v) setCustomerFilterName(""); setPage(1) }}
          customerFilterName={customerFilterName}
          searchQuery={searchQuery}
          onSearchQueryChange={(v) => { setSearchQuery(v); setPage(1) }}
          page={page}
          onPageChange={setPage}
          selectedItem={selectedItem}
          onSelectItem={setSelectedItem}
          onOpenCustomerSearch={() => openLookup("filterCustomer")}
          onOpenNew={handleOpenNew}
          onOpenEdit={handleOpenEdit}
          onOpenPrint={(row) => handleOpenPrint(row.receipt_no, row.company_code, row.branch_code, row.fiscal_year)}
          onRequestCancel={(row) => {
            setCancelTarget({
              receiptNo: row.receipt_no, companyCode: row.company_code, branchCode: row.branch_code,
              fiscalYear: row.fiscal_year, customerCode: row.customer_code, customerName: row.customer_name,
              netAmount: row.net_amount,
            })
            setCancelError(null)
            setCancelOpen(true)
          }}
          onExportExcel={handleExportExcel}
          onRefresh={fetchReceipts}
          onExit={() => router.push("/receipts")}
        />
      ) : (
        <Arm210FormView
          lookups={lookups}
          header={header}
          onHeaderChange={handleHeaderChange}
          onCustomerCodeBlur={handleCustomerCodeBlur}
          onOpenLookup={(t) => openLookup(t)}
          formTab={formTab}
          onFormTabChange={setFormTab}
          isEditMode={isEditMode}
          saving={saving}
          formError={formError}
          errorField={errorField}
          onClearError={clearError}
          allocations={allocations}
          loadingInvoices={loadingInvoices}
          onRefreshInvoices={() => loadUnpaidInvoices(header.customer_code, header.branch_code, header.company_code, header.display_from_year, header.refer_sales_inv, { code: header.wht_income_type, name: header.wht_income_type_name, rate: header.wht_rate })}
          onToggleInvoiceRow={handleToggleInvoiceRow}
          onUpdateInvoiceAmount={handleUpdateInvoiceAmount}
          onUpdateInvoiceVat={handleUpdateInvoiceVat}
          onUpdateInvoiceWhtType={handleUpdateInvoiceWhtType}
          onWithholdingTaxFlagChange={handleWithholdingTaxFlagChange}
          onSelectAllInvoices={() => {
            const isWht = (header.withholding_tax_flag || "N") === "Y"
            const next = allocations.map((a) => {
              const amt = a.amount_paid > 0 ? a.amount_paid : a.balance_amount
              const wht = calcRowWht(amt, a.vat_flag, a.vat_rate, a.wht_rate, isWht)
              return { ...a, selected: true, amount_paid: amt, wht_amount: wht }
            })
            setAllocations(next)
            syncPaymentAndGl(next)
          }}
          onDeselectAllInvoices={() => {
            const next = allocations.map((a) => ({ ...a, selected: false, amount_paid: 0, before_vat: 0, vat_amount: 0, wht_amount: 0 }))
            setAllocations(next)
            syncPaymentAndGl(next)
          }}
          glLines={glLines}
          isGlCustomized={isGlCustomized}
          onUpdateGlField={(id, field, val) => {
            setIsGlCustomized(true)
            setGlLines((prev) =>
              prev.map((g) => {
                if (g.id !== id) return g
                if (field === "account_code") {
                  const clean = String(val || "").replace(/-/g, "").trim()
                  const found = lookups.accounts.find(
                    (a) => a.code === clean || a.formatted_code === String(val || "").trim()
                  )
                  return { ...g, account_code: val, account_name: found ? found.name : "" }
                }
                return { ...g, [field]: val }
              })
            )
          }}
          onAccountBlur={(id, code) => {
            const clean = code.replace(/-/g, "").trim()
            const found = lookups.accounts.find(
              (a) => a.code === clean || a.code === clean.slice(0, 6) || a.formatted_code === code.trim()
            )
            setGlLines((prev) =>
              prev.map((g) =>
                g.id === id ? { ...g, account_code: found ? found.code : clean, account_name: found ? found.name : "" } : g
              )
            )
          }}
          onOpenAccountLookup={(lineId) => openLookup("account", lineId)}
          onDeleteGlLine={(id) => {
            setIsGlCustomized(true)
            setGlLines((prev) => prev.filter((g) => g.id !== id))
          }}
          onResetAutoGl={() => {
            setIsGlCustomized(false)
            triggerAutoGl(header, allocations)
          }}
          vatRecords={vatRecords}
          onAddVat={() =>
            setVatRecords((prev) => [
              ...prev,
              {
                id: `vat-${Date.now()}`, seq_no: prev.length + 1, status: "A", link_mode: "2", doc_type_opt: "1",
                doc_code: "112", branch_code: header.branch_code, dept_code: header.dept_code, tax_inv_no: "",
                tax_inv_date: header.receipt_date, customer_code: header.customer_code, account_code: "542000",
                account_name: "ภาษีขาย", currency_code: "BHT", exchange_rate: 1, currency_amount: 0, amount: 0,
                vat_flag: "Y", vat_type: "5", vat_rate: 7, vat_amount: 0, serial_no: "",
              },
            ])
          }
          onUpdateVat={(id, field, val) => setVatRecords((prev) => prev.map((v) => (v.id === id ? { ...v, [field]: val } : v)))}
          onDeleteVat={(id) => setVatRecords((prev) => prev.filter((v) => v.id !== id))}
          whtRecords={whtRecords}
          onAddWht={(mode) =>
            setWhtRecords((prev) => [
              ...prev,
              {
                id: `wht-${Date.now()}`, seq_no: prev.length + 1, status: "A", wht_mode: mode,
                branch_code: header.branch_code, dept_code: header.dept_code, pay_date: header.receipt_date,
                account_code: mode === "R" ? "091200" : "580300", account_name: "",
                payee_name: header.customer_name, address1: header.customer_address1, address2: header.customer_address2,
                tax_id: "", cert_date: header.receipt_date, income_type: "06", income_type_name: "ค่านายหน้า",
                wht_rate: 3, base_amount: 0, wht_amount: 0,
              },
            ])
          }
          onUpdateWht={(id, field, val) => setWhtRecords((prev) => prev.map((w) => (w.id === id ? { ...w, [field]: val } : w)))}
          onDeleteWht={(id) => setWhtRecords((prev) => prev.filter((w) => w.id !== id))}
          onOpenWhtTypeLookup={(whtId) => openLookup("whtType", whtId)}
          onBackToList={() => setViewMode("list")}
          onSave={handleSave}
          onPrint={() => handleOpenPrint(header.receipt_no, header.company_code, header.branch_code, header.fiscal_year)}
          onRequestCancel={() => {
            setCancelTarget({
              receiptNo: header.receipt_no, companyCode: header.company_code, branchCode: header.branch_code,
              fiscalYear: header.fiscal_year, customerCode: header.customer_code, customerName: header.customer_name,
              netAmount: header.payment_amount,
            })
            setCancelError(null)
            setCancelOpen(true)
          }}
          onRequestReset={() => setResetOpen(true)}
        />
      )}

      <Arm210SearchDialog
        open={searchDialogOpen}
        onOpenChange={setSearchDialogOpen}
        title={searchDialogTitle}
        items={searchDialogItems}
        loading={searchDialogLoading}
        isCustomerMode={searchTarget === "filterCustomer" || searchTarget === "customer"}
        customerGroupFilter={custGroupFilter}
        onCustomerGroupFilterChange={setCustGroupFilter}
        onRemoteSearch={
          searchTarget === "filterCustomer" || searchTarget === "customer"
            ? async (q: string) => {
                setSearchDialogLoading(true)
                try {
                  const qs = q ? `search=${encodeURIComponent(q)}&` : ""
                  const res = await fetch(`${API_PREFIX}/customers?${qs}customer_group=ALL&company_code=${encodeURIComponent(header.company_code)}&limit=300`)
                  const data = await res.json().catch(() => ({}))
                  setSearchDialogItems(
                    (data.items || []).map((c: any) => ({
                      code: c.customer_code,
                      name: c.customer_name,
                      extra: c.customer_group_label,
                      group: c.customer_group,
                      address1: c.address1,
                      address2: c.address2,
                      income_type: c.income_type || "",
                      income_type_name: c.income_type_name || "",
                      wht_rate: Number(c.wht_rate || 0),
                    }))
                  )
                } finally {
                  setSearchDialogLoading(false)
                }
              }
            : undefined
        }
        onSelect={handleLookupSelect}
      />

      <Arm210BillingModal
        open={billingOpen}
        onOpenChange={setBillingOpen}
        customerCode={header.customer_code}
        customerName={header.customer_name}
        items={billingItems}
        loading={billingLoading}
        onSelectBillingNote={handleSelectBillingNote}
      />

      {cancelTarget && (
        <Arm210CancelDialog
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          receiptNo={cancelTarget.receiptNo}
          customerCode={cancelTarget.customerCode}
          customerName={cancelTarget.customerName}
          netAmount={cancelTarget.netAmount}
          loading={saving}
          errorMsg={cancelError}
          onConfirm={handleConfirmCancel}
        />
      )}

      <Arm210ResetDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        isEditMode={isEditMode}
        receiptNo={header.receipt_no}
        onConfirm={() => {
          if (isEditMode && selectedItem) handleOpenEdit(selectedItem)
          else handleOpenNew()
        }}
      />

      <Arm210PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
        onPrinted={() => {
          if (printData?.receipt_no) {
            fetch(`${API_PREFIX}/receipts/${encodeURIComponent(printData.receipt_no)}/print-log`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ company_code: companyFilter, branch_code: header.branch_code || "00", is_reprint: true, user_id: "ADMIN" }),
            }).catch(() => {})
          }
        }}
      />
    </>
  )
}
