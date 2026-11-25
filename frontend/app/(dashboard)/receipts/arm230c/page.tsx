"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Arm230ListView, getArm230RowKey } from "./Arm230ListView"
import { Arm230FormView } from "./Arm230FormView"
import {
  Arm230CustomerSearchModal,
  Arm230DetailModal,
  Arm230SaveConfirmModal,
} from "./Arm230Modals"
import { Arm230PrintModal } from "./Arm230PrintModal"
import {
  Arm230AdvanceItem,
  Arm230CustomerItem,
  Arm230Detail,
  Arm230FormHeader,
  Arm230InvoiceItem,
  Arm230Lookups,
  Arm230SettlementMode,
  getMonthStartDateDMY,
  getTodayDateDMY,
  parseJsonSafe,
} from "./types"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

const createInitialHeader = (): Arm230FormHeader => ({
  company_code: "99",
  branch_code: "00",
  product_car: "Y",
  sales_type: "ALL",
  customer_code: "",
  customer_name: "",
  address1: "",
  address2: "",
  settle_date: getTodayDateDMY(),
  remark: "",
})

export default function ARM230CPage() {
  const router = useRouter()

  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [lookups, setLookups] = useState<Arm230Lookups>({
    companies: [],
    branches: [],
    departments: [],
    banks: [],
    advance_doc_types: [],
    invoice_doc_types: [],
  })
  const [customers, setCustomers] = useState<Arm230CustomerItem[]>([])

  // List state
  const [listItems, setListItems] = useState<Arm230AdvanceItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [totalSettled, setTotalSettled] = useState(0)
  const [totalBalance, setTotalBalance] = useState(0)
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [selectedRow, setSelectedRow] = useState<Arm230AdvanceItem | null>(null)

  // Filters
  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [docCodeFilter, setDocCodeFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(() => getMonthStartDateDMY())
  const [dateTo, setDateTo] = useState(() => getTodayDateDMY())
  const [customerFilter, setCustomerFilter] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Form state
  const [header, setHeader] = useState<Arm230FormHeader>(createInitialHeader)
  const [activeTab, setActiveTab] = useState<"advances" | "invoices">("advances")
  const [advances, setAdvances] = useState<Arm230AdvanceItem[]>([])
  const [selectedAdvance, setSelectedAdvance] = useState<Arm230AdvanceItem | null>(null)
  const [invoices, setInvoices] = useState<Arm230InvoiceItem[]>([])
  const [settlementMode, setSettlementMode] = useState<Arm230SettlementMode>("NORMAL")
  const [loadingAdvances, setLoadingAdvances] = useState(false)
  const [loadingInvoices, setLoadingInvoices] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  // Modals state
  const [custModalOpen, setCustModalOpen] = useState(false)
  const [custModalTarget, setCustModalTarget] = useState<"filter" | "form">("form")
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailData, setDetailData] = useState<Arm230Detail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Arm230Detail | null>(null)

  const clearFormError = useCallback((field?: string) => {
    if (!field || errorField === field) {
      setFormError(null)
      setErrorField(null)
    }
  }, [errorField])

  const fetchLookupsAndCustomers = useCallback(async () => {
    try {
      const [lkRes, cusRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/receipts/arm230c/lookups`),
        fetch(`${API_BASE}/api/v1/receipts/arm230c/customers?limit=1500`),
      ])
      if (lkRes.ok) {
        const lk = await parseJsonSafe(lkRes)
        setLookups({
          companies: lk.companies || [],
          branches: lk.branches || [],
          departments: lk.departments || [],
          banks: lk.banks || [],
          advance_doc_types: lk.advance_doc_types || [],
          invoice_doc_types: lk.invoice_doc_types || [],
        })
      }
      if (cusRes.ok) {
        const cus = await parseJsonSafe(cusRes)
        setCustomers(cus.items || [])
      }
    } catch (err) {
      console.error("Failed loading lookups:", err)
    }
  }, [])

  const fetchList = useCallback(async () => {
    setLoadingList(true)
    setListError(null)
    try {
      const p = new URLSearchParams()
      p.set("company_code", companyFilter)
      p.set("branch_code", branchFilter)
      p.set("doc_code", docCodeFilter)
      p.set("status", statusFilter)
      if (dateFrom.trim()) p.set("date_from", dateFrom.trim())
      if (dateTo.trim()) p.set("date_to", dateTo.trim())
      if (customerFilter.trim()) p.set("customer_code", customerFilter.trim())
      if (searchQuery.trim()) p.set("search", searchQuery.trim())
      p.set("limit", "500")

      const res = await fetch(`${API_BASE}/api/v1/receipts/arm230c/list?${p.toString()}`)
      const data = await parseJsonSafe(res)
      if (!res.ok) {
        setListError(data.detail || "ไม่สามารถโหลดรายการใบรับเงินล่วงหน้าได้")
        setListItems([])
        return
      }
      const rows: Arm230AdvanceItem[] = data.items || []
      setListItems(rows)
      setTotalCount(data.total || rows.length)
      setTotalAmount(data.total_amount || 0)
      setTotalSettled(data.total_settled || 0)
      setTotalBalance(data.total_balance || 0)
      if (rows.length > 0) {
        setSelectedKey((prev) => prev || getArm230RowKey(rows[0]))
        setSelectedRow((prev) => prev || rows[0])
      } else {
        setSelectedKey(null)
        setSelectedRow(null)
      }
    } catch {
      setListError("เกิดข้อผิดพลาดในการเชื่อมต่อระบบเพื่อดึงข้อมูล")
    } finally {
      setLoadingList(false)
    }
  }, [companyFilter, branchFilter, docCodeFilter, statusFilter, dateFrom, dateTo, customerFilter, searchQuery])

  useEffect(() => {
    fetchLookupsAndCustomers()
  }, [fetchLookupsAndCustomers])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const customerFilterName = useMemo(() => {
    const c = customerFilter.replace(/-/g, "").trim()
    if (!c) return ""
    return customers.find((x) => x.customer_code === c)?.customer_name || ""
  }, [customerFilter, customers])

  const loadCustomerAdvancesAndInvoices = useCallback(
    async (
      cmp: string,
      brn: string,
      cno: string,
      salesType: string,
      preselectAdv?: Arm230AdvanceItem | null
    ) => {
      const cleanCno = (cno || "").replace(/-/g, "").trim()
      if (!cleanCno) {
        setAdvances([])
        setInvoices([])
        setSelectedAdvance(null)
        return
      }
      setLoadingAdvances(true)
      setLoadingInvoices(true)
      try {
        const [advRes, invRes] = await Promise.all([
          fetch(
            `${API_BASE}/api/v1/receipts/arm230c/customer-advances?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&customer_code=${encodeURIComponent(cleanCno)}`
          ),
          fetch(
            `${API_BASE}/api/v1/receipts/arm230c/customer-invoices?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&customer_code=${encodeURIComponent(cleanCno)}&sales_type=${encodeURIComponent(salesType)}`
          ),
        ])
        const advJson = await parseJsonSafe(advRes)
        const invJson = await parseJsonSafe(invRes)

        if (advRes.ok) {
          const advRows: Arm230AdvanceItem[] = advJson.items || []
          setAdvances(advRows)
          if (advJson.customer) {
            setHeader((p) => ({
              ...p,
              customer_code: advJson.customer.customer_code,
              customer_name: advJson.customer.customer_name,
              address1: advJson.customer.address1 || "",
              address2: advJson.customer.address2 || "",
            }))
          }
          if (preselectAdv) {
            const matched = advRows.find(
              (a) =>
                a.year_2d === preselectAdv.year_2d &&
                a.doc_code === preselectAdv.doc_code &&
                a.advance_no === preselectAdv.advance_no &&
                a.seq_no === preselectAdv.seq_no
            )
            setSelectedAdvance(matched || null)
          } else {
            setSelectedAdvance((prev) => {
              if (!prev) return advRows[0] || null
              return (
                advRows.find(
                  (a) =>
                    a.year_2d === prev.year_2d &&
                    a.doc_code === prev.doc_code &&
                    a.advance_no === prev.advance_no &&
                    a.seq_no === prev.seq_no
                ) || advRows[0] || null
              )
            })
          }
        } else {
          setAdvances([])
          setSelectedAdvance(null)
          setFormError(advJson.detail || "ไม่พบข้อมูลลูกหนี้ที่ระบุในระบบ")
          setErrorField("customer_code")
        }

        if (invRes.ok) {
          const invRows: Arm230InvoiceItem[] = (invJson.items || []).map((x: Arm230InvoiceItem) => ({
            ...x,
            selected: false,
            apply_amount: 0,
          }))
          setInvoices(invRows)
        } else {
          setInvoices([])
        }
      } catch {
        setFormError("เกิดข้อผิดพลาดในการโหลดรายการใบรับล่วงหน้าและใบกำกับภาษี")
      } finally {
        setLoadingAdvances(false)
        setLoadingInvoices(false)
      }
    },
    []
  )

  useEffect(() => {
    if (viewMode === "form" && header.customer_code.trim()) {
      loadCustomerAdvancesAndInvoices(
        header.company_code,
        header.branch_code,
        header.customer_code,
        header.sales_type
      )
    }
  }, [viewMode, header.company_code, header.branch_code, header.sales_type, loadCustomerAdvancesAndInvoices])

  const handleCustomerBlur = async (rawCode: string) => {
    const clean = rawCode.replace(/-/g, "").trim()
    if (!clean) {
      setHeader((p) => ({ ...p, customer_name: "", address1: "", address2: "" }))
      setAdvances([])
      setInvoices([])
      setSelectedAdvance(null)
      return
    }
    try {
      const res = await fetch(`${API_BASE}/api/v1/receipts/arm230c/customers/${encodeURIComponent(clean)}`)
      const data = await parseJsonSafe(res)
      if (!res.ok) {
        setFormError(data.detail || "ไม่พบข้อมูลลูกหนี้ที่ระบุในระบบ")
        setErrorField("customer_code")
        setHeader((p) => ({ ...p, customer_name: "", address1: "", address2: "" }))
        setAdvances([])
        setInvoices([])
        setSelectedAdvance(null)
        return
      }
      setFormError(null)
      setErrorField(null)
      setHeader((p) => ({
        ...p,
        customer_code: data.customer_code,
        customer_name: data.customer_name,
        address1: data.address1 || "",
        address2: data.address2 || "",
      }))
      await loadCustomerAdvancesAndInvoices(
        header.company_code,
        header.branch_code,
        data.customer_code,
        header.sales_type
      )
    } catch {
      setFormError("ไม่สามารถตรวจสอบข้อมูลลูกหนี้ได้")
      setErrorField("customer_code")
    }
  }

  const handleOpenFormNew = useCallback(() => {
    const cmp = companyFilter !== "ALL" ? companyFilter : "99"
    const brn =
      branchFilter !== "ALL"
        ? branchFilter
        : lookups.branches.find((b) => b.company_code === cmp)?.code || "00"
    setHeader({
      ...createInitialHeader(),
      company_code: cmp,
      branch_code: brn,
    })
    setAdvances([])
    setInvoices([])
    setSelectedAdvance(null)
    setSettlementMode("NORMAL")
    setActiveTab("advances")
    setFormError(null)
    setErrorField(null)
    setViewMode("form")
  }, [companyFilter, branchFilter, lookups.branches])

  const handleOpenFormForAdvance = useCallback(
    async (adv: Arm230AdvanceItem) => {
      const nextHeader: Arm230FormHeader = {
        ...createInitialHeader(),
        company_code: adv.company_code,
        branch_code: adv.branch_code,
        customer_code: adv.customer_code,
        customer_name: adv.customer_name,
      }
      setHeader(nextHeader)
      setSettlementMode("NORMAL")
      setFormError(null)
      setErrorField(null)
      setViewMode("form")
      setActiveTab("invoices")
      await loadCustomerAdvancesAndInvoices(
        adv.company_code,
        adv.branch_code,
        adv.customer_code,
        "ALL",
        adv
      )
    },
    [loadCustomerAdvancesAndInvoices]
  )

  const fetchDetailForRow = useCallback(async (row: Arm230AdvanceItem): Promise<Arm230Detail | null> => {
    setLoadingDetail(true)
    try {
      const p = new URLSearchParams({
        year_2d: String(row.year_2d),
        company_code: row.company_code,
        branch_code: row.branch_code,
        doc_code: row.doc_code,
        advance_no: row.advance_no,
        seq_no: String(row.seq_no),
      })
      const res = await fetch(`${API_BASE}/api/v1/receipts/arm230c/detail?${p.toString()}`)
      const data = await parseJsonSafe(res)
      if (!res.ok) {
        setListError(data.detail || "ไม่สามารถโหลดรายละเอียดเอกสารได้")
        return null
      }
      return data as Arm230Detail
    } catch {
      setListError("เกิดข้อผิดพลาดในการโหลดรายละเอียดเอกสาร")
      return null
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  const handleViewDetail = async (row: Arm230AdvanceItem) => {
    setDetailModalOpen(true)
    setDetailData(null)
    const d = await fetchDetailForRow(row)
    if (d) setDetailData(d)
    else setDetailModalOpen(false)
  }

  const handlePrintRow = async (row: Arm230AdvanceItem) => {
    const d = await fetchDetailForRow(row)
    if (d) {
      setPrintData(d)
      setPrintOpen(true)
    }
  }

  const handleToggleInvoice = (idx: number) => {
    if (!selectedAdvance) return
    setFormError(null)
    setErrorField(null)
    setInvoices((prev) => {
      const target = prev[idx]
      if (!target) return prev
      const nextSelected = !target.selected
      if (!nextSelected) {
        return prev.map((x, i) => (i === idx ? { ...x, selected: false, apply_amount: 0 } : x))
      }
      const alreadyUsed = prev.reduce(
        (s, x, i) => (i !== idx && x.selected ? s + Number(x.apply_amount || 0) : s),
        0
      )
      const remainAdv = Math.max(0, Math.round((selectedAdvance.balance - alreadyUsed) * 100) / 100)
      const autoAmt = Math.min(target.balance, remainAdv)
      return prev.map((x, i) =>
        i === idx
          ? { ...x, selected: true, apply_amount: Math.round(autoAmt * 100) / 100 }
          : x
      )
    })
  }

  const handleUpdateApplyAmount = (idx: number, amount: number) => {
    setFormError(null)
    setErrorField(null)
    const rounded = Math.max(0, Math.round(amount * 100) / 100)
    setInvoices((prev) =>
      prev.map((x, i) =>
        i === idx ? { ...x, selected: rounded > 0 || x.selected, apply_amount: rounded } : x
      )
    )
  }

  const handleAutoAllocate = () => {
    if (!selectedAdvance) return
    setFormError(null)
    setErrorField(null)
    let remain = Math.round(selectedAdvance.balance * 100) / 100
    setInvoices((prev) =>
      prev.map((inv) => {
        if (remain <= 0) return { ...inv, selected: false, apply_amount: 0 }
        const amt = Math.min(inv.balance, remain)
        const rounded = Math.round(amt * 100) / 100
        remain = Math.round((remain - rounded) * 100) / 100
        return { ...inv, selected: rounded > 0, apply_amount: rounded }
      })
    )
  }

  const handleClearAllocations = () => {
    setInvoices((prev) => prev.map((inv) => ({ ...inv, selected: false, apply_amount: 0 })))
    setFormError(null)
    setErrorField(null)
  }

  const handleRequestSaveConfirm = useCallback(() => {
    setFormError(null)
    setErrorField(null)
    if (!header.company_code) {
      setFormError("กรุณาเลือกบริษัท")
      setErrorField("company_code")
      return
    }
    if (!header.branch_code) {
      setFormError("กรุณาเลือกสาขา")
      setErrorField("branch_code")
      return
    }
    if (!header.customer_code.trim()) {
      setFormError("กรุณาระบุรหัสลูกหนี้ให้ถูกต้อง")
      setErrorField("customer_code")
      return
    }
    if (!header.settle_date.trim()) {
      setFormError("กรุณาระบุวันที่ตัดยอดให้ถูกต้อง")
      setErrorField("settle_date")
      return
    }
    if (!selectedAdvance || selectedAdvance.balance <= 0) {
      setFormError("กรุณาเลือกใบรับเงินล่วงหน้าหรือเครดิตโน๊ตที่มียอดคงเหลือ")
      setActiveTab("advances")
      return
    }
    const picked = invoices.filter((x) => x.selected && x.apply_amount > 0)
    if (picked.length === 0) {
      setFormError("กรุณาเลือกใบกำกับภาษีและระบุจำนวนเงินตัดยอดอย่างน้อย 1 รายการ")
      setActiveTab("invoices")
      return
    }
    const totalApply = picked.reduce((s, x) => s + Number(x.apply_amount || 0), 0)
    if (totalApply > selectedAdvance.balance + 0.001) {
      setFormError("จำนวนเงินที่ตัดยอดรวมเกินยอดคงเหลือของใบรับเงินล่วงหน้า/เครดิตโน๊ต")
      setActiveTab("invoices")
      return
    }
    if (settlementMode !== "NORMAL" && picked.length !== 1) {
      setFormError("รูปแบบปิดยอดส่วนต่างพิเศษใช้ได้ครั้งละ 1 ใบกำกับภาษีเท่านั้น")
      return
    }
    for (const line of picked) {
      if (settlementMode === "NORMAL" && line.apply_amount > line.balance + 0.001) {
        setFormError(`จำนวนเงินตัดยอดใบกำกับ ${line.invoice_no} เกินยอดค้างชำระ`)
        return
      }
      if (settlementMode === "F1_ADV_OVER" && line.apply_amount <= line.balance + 0.001) {
        setFormError("การปรับยอดรับล่วงหน้าเกิน ใช้ได้เมื่อยอดตัดมากกว่ายอดค้างใบกำกับเท่านั้น")
        return
      }
      if (
        (settlementMode === "F2_CN_BAL" || settlementMode === "F3_CN_DISC") &&
        line.apply_amount >= line.balance - 0.001
      ) {
        setFormError("การออกลดหนี้หรือส่วนลดปิดยอด ใช้ได้เมื่อยอดตัดน้อยกว่ายอดค้างใบกำกับเท่านั้น")
        return
      }
    }
    setConfirmError(null)
    setConfirmModalOpen(true)
  }, [header, selectedAdvance, invoices, settlementMode])

  const handleConfirmSave = async () => {
    if (!selectedAdvance) return
    const picked = invoices.filter((x) => x.selected && x.apply_amount > 0)
    if (picked.length === 0) return

    setSaving(true)
    setConfirmError(null)
    try {
      const payload = {
        company_code: header.company_code,
        branch_code: header.branch_code,
        customer_code: header.customer_code,
        settle_date: header.settle_date,
        product_car: header.product_car,
        receipt_type: header.sales_type === "CASH" ? "Y" : "N",
        settlement_mode: settlementMode,
        advance: {
          year_2d: selectedAdvance.year_2d,
          doc_code: selectedAdvance.doc_code,
          advance_no: selectedAdvance.advance_no,
          seq_no: selectedAdvance.seq_no,
        },
        allocations: picked.map((inv) => ({
          year_2d: inv.year_2d,
          doc_code: inv.doc_code,
          invoice_no: inv.invoice_no,
          seq_no: inv.seq_no,
          dept_code: inv.dept_code,
          apply_amount: inv.apply_amount,
        })),
        remark: header.remark.trim(),
      }

      const res = await fetch(`${API_BASE}/api/v1/receipts/arm230c/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await parseJsonSafe(res)
      if (!res.ok) {
        setConfirmError(data.detail || "ไม่สามารถบันทึกการตัดยอดได้")
        return
      }

      setConfirmModalOpen(false)
      setSettlementMode("NORMAL")
      setHeader((p) => ({ ...p, remark: "" }))
      await Promise.all([
        fetchList(),
        loadCustomerAdvancesAndInvoices(
          header.company_code,
          header.branch_code,
          header.customer_code,
          header.sales_type
        ),
      ])
      if (data.detail) {
        setPrintData(data.detail as Arm230Detail)
        setPrintOpen(true)
      }
    } catch {
      setConfirmError("เกิดข้อผิดพลาดในการเชื่อมต่อเพื่อบันทึกข้อมูล")
    } finally {
      setSaving(false)
    }
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "รายงานรับล่วงหน้า",
      reportTitle: "บันทึกรับเงิน โดยใบรับเงิน/เครดิตโน๊ต ล่วงหน้า",
      params: {
        "บริษัท": companyFilter === "ALL" ? "ทุกบริษัท" : companyFilter,
        "สาขา": branchFilter === "ALL" ? "ทุกสาขา" : branchFilter,
        "ช่วงวันที่": `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
      },
      headers: ["สถานะ", "ประเภทเอกสาร", "เลขที่เอกสาร", "วันที่", "แผนก", "รหัสลูกหนี้", "ชื่อลูกหนี้", "ยอดรับเต็ม", "ตัดยอดแล้ว", "ยอดคงเหลือ"],
      rows: listItems.map((r) => [
        r.status_label || "",
        `${r.doc_code} ${r.doc_name}`,
        `${r.year_2d}/${r.advance_no}`,
        r.receipt_date || "",
        `${r.dept_code} ${r.dept_name}`,
        r.customer_code_formatted,
        r.customer_name,
        r.amount,
        r.settled_amount || 0,
        r.balance,
      ]),
      summary: {
        "จำนวนรายการ": `${listItems.length} รายการ`,
        "ยอดรับรวม": totalAmount,
        "ตัดยอดแล้ว": totalSettled,
        "คงเหลือรอตัด": totalBalance,
      },
    })
  }

  // Keyboard shortcuts matching AS/400 (F1, F2, F3, F4, F5, F10, F12)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (custModalOpen || detailModalOpen || confirmModalOpen || printOpen) return
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleOpenFormNew()
      } else if (e.key === "F2") {
        e.preventDefault()
        setCustModalTarget(viewMode === "list" ? "filter" : "form")
        setCustModalOpen(true)
      } else if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      } else if (e.key === "F4" && viewMode === "form") {
        e.preventDefault()
        setHeader((p) => ({ ...p, customer_code: "", customer_name: "", address1: "", address2: "" }))
        setAdvances([])
        setInvoices([])
        setSelectedAdvance(null)
        setActiveTab("advances")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") fetchList()
        else if (header.customer_code.trim()) {
          loadCustomerAdvancesAndInvoices(header.company_code, header.branch_code, header.customer_code, header.sales_type)
        }
      } else if (e.key === "F10" && viewMode === "form") {
        e.preventDefault()
        handleRequestSaveConfirm()
      } else if (e.key === "F12" && viewMode === "form") {
        e.preventDefault()
        setViewMode("list")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    viewMode, custModalOpen, detailModalOpen, confirmModalOpen, printOpen,
    handleOpenFormNew, fetchList, loadCustomerAdvancesAndInvoices, handleRequestSaveConfirm,
    header.company_code, header.branch_code, header.customer_code, header.sales_type, router,
  ])

  return (
    <div className="h-[calc(100vh-4rem)] p-2 sm:p-3 overflow-hidden flex flex-col">
      {viewMode === "list" ? (
        <Arm230ListView
          lookups={lookups}
          items={listItems}
          totalCount={totalCount}
          totalAmount={totalAmount}
          totalSettled={totalSettled}
          totalBalance={totalBalance}
          loading={loadingList}
          listError={listError}
          onClearListError={() => setListError(null)}
          page={page}
          setPage={setPage}
          selectedKey={selectedKey}
          selectedRow={selectedRow}
          onSelectRow={(row) => {
            setSelectedKey(getArm230RowKey(row))
            setSelectedRow(row)
          }}
          onDoubleClickRow={(row) => {
            if (row.balance > 0 && row.status_code !== "CANCELLED") {
              handleOpenFormForAdvance(row)
            } else {
              handleViewDetail(row)
            }
          }}
          companyFilter={companyFilter}
          setCompanyFilter={setCompanyFilter}
          branchFilter={branchFilter}
          setBranchFilter={setBranchFilter}
          docCodeFilter={docCodeFilter}
          setDocCodeFilter={setDocCodeFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          dateFrom={dateFrom}
          setDateFrom={setDateFrom}
          dateTo={dateTo}
          setDateTo={setDateTo}
          customerFilter={customerFilter}
          setCustomerFilter={setCustomerFilter}
          customerFilterName={customerFilterName}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onOpenCustomerSearch={() => {
            setCustModalTarget("filter")
            setCustModalOpen(true)
          }}
          onCreateNew={handleOpenFormNew}
          onMatchSelected={handleOpenFormForAdvance}
          onViewDetail={handleViewDetail}
          onPrintSelected={handlePrintRow}
          onExportExcel={handleExportExcel}
          onRefresh={fetchList}
          onExit={() => router.push("/receipts")}
        />
      ) : (
        <Arm230FormView
          lookups={lookups}
          header={header}
          setHeader={setHeader}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          advances={advances}
          selectedAdvance={selectedAdvance}
          onSelectAdvance={(adv) => {
            setSelectedAdvance(adv)
            setFormError(null)
            setInvoices((prev) => prev.map((x) => ({ ...x, selected: false, apply_amount: 0 })))
          }}
          invoices={invoices}
          settlementMode={settlementMode}
          setSettlementMode={setSettlementMode}
          loadingAdvances={loadingAdvances}
          loadingInvoices={loadingInvoices}
          saving={saving}
          formError={formError}
          errorField={errorField}
          onClearError={clearFormError}
          onOpenCustomerSearch={() => {
            setCustModalTarget("form")
            setCustModalOpen(true)
          }}
          onCustomerBlur={handleCustomerBlur}
          onToggleInvoice={handleToggleInvoice}
          onUpdateApplyAmount={handleUpdateApplyAmount}
          onAutoAllocate={handleAutoAllocate}
          onClearAllocations={handleClearAllocations}
          onRefreshCustomerData={() =>
            loadCustomerAdvancesAndInvoices(header.company_code, header.branch_code, header.customer_code, header.sales_type)
          }
          onRetainAndChangeCustomer={() => {
            setHeader((p) => ({ ...p, customer_code: "", customer_name: "", address1: "", address2: "" }))
            setAdvances([])
            setInvoices([])
            setSelectedAdvance(null)
            setActiveTab("advances")
          }}
          onRequestSaveConfirm={handleRequestSaveConfirm}
          onPrintSelected={() => selectedAdvance && handlePrintRow(selectedAdvance)}
          onBackToList={() => setViewMode("list")}
          onExit={() => router.push("/receipts")}
        />
      )}

      <Arm230CustomerSearchModal
        open={custModalOpen}
        onOpenChange={setCustModalOpen}
        customers={customers}
        onSelect={(cust) => {
          if (custModalTarget === "filter") {
            setCustomerFilter(cust.customer_code)
            setPage(1)
          } else {
            setFormError(null)
            setErrorField(null)
            setHeader((p) => ({
              ...p,
              customer_code: cust.customer_code,
              customer_name: cust.customer_name,
              address1: cust.address1 || "",
              address2: cust.address2 || "",
            }))
            loadCustomerAdvancesAndInvoices(header.company_code, header.branch_code, cust.customer_code, header.sales_type)
          }
        }}
      />

      <Arm230DetailModal
        open={detailModalOpen}
        onOpenChange={setDetailModalOpen}
        detail={detailData}
        loading={loadingDetail}
        onPrint={() => {
          if (detailData) {
            setPrintData(detailData)
            setPrintOpen(true)
          }
        }}
        onMatchMore={(d) => {
          setDetailModalOpen(false)
          handleOpenFormForAdvance({
            year_2d: d.year_2d,
            company_code: d.company_code,
            branch_code: d.branch_code,
            customer_code: d.customer_code,
            customer_code_formatted: d.customer_code_formatted,
            customer_name: d.customer_name,
            dept_code: d.dept_code,
            dept_name: d.dept_name,
            doc_code: d.doc_code,
            doc_name: d.doc_name,
            advance_no: d.advance_no,
            advance_dno_int: d.advance_dno_int,
            seq_no: d.seq_no,
            receipt_date_num: 0,
            receipt_date: d.receipt_date,
            amount: d.amount,
            balance: d.balance,
            currency_code: "BHT",
            currency_rate: 1,
            chq_type: d.chq_type,
            chq_type_name: d.chq_type_name,
            bank_code: d.bank_code,
            cheque_no: d.cheque_no,
            cheque_date: d.cheque_date,
            pay_in_type: d.pay_in_type,
          })
        }}
      />

      <Arm230SaveConfirmModal
        open={confirmModalOpen}
        onOpenChange={setConfirmModalOpen}
        advance={selectedAdvance}
        invoices={invoices}
        settlementMode={settlementMode}
        settleDate={header.settle_date}
        remark={header.remark}
        setRemark={(v) => setHeader((p) => ({ ...p, remark: v }))}
        saving={saving}
        modalError={confirmError}
        onConfirm={handleConfirmSave}
      />

      <Arm230PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
      />
    </div>
  )
}
