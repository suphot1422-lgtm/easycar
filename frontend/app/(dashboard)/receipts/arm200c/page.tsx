"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { formatCurrency } from "@/lib/utils"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Arm200ListView, getRowKey } from "./Arm200ListView"
import { Arm200FormView } from "./Arm200FormView"
import {
  Arm200AddPendingModal,
  Arm200CancelConfirmModal,
  Arm200LookupModal,
  Arm200ReprintLookupModal,
  Arm200SaveConfirmModal,
  LookupDialogItem,
} from "./Arm200Modals"
import { Arm200PrintModal } from "./Arm200PrintModal"
import {
  Arm200BillingLine,
  Arm200BillingNoteDetail,
  Arm200BillingNoteSummary,
  Arm200CustomerItem,
  Arm200FormHeader,
  Arm200FormMode,
  Arm200Lookups,
  getMonthStartDateDMY,
  getTodayDateDMY,
} from "./types"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""

const INITIAL_HEADER: Arm200FormHeader = {
  year_2d: Number(String(new Date().getFullYear()).slice(-2)),
  company_code: "99",
  branch_code: "00",
  billing_no: 0,
  display_no: "",
  billing_date: getTodayDateDMY(),
  customer_code: "",
  customer_name: "",
  address1: "",
  address2: "",
  enable_transfer_customer: false,
  to_customer_code: "",
  to_customer_name: "",
  status: "A",
  payment_status: "ACTIVE",
  is_editable: true,
  is_cancellable: false,
}

export default function ARM200CPage() {
  const router = useRouter()

  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [formMode, setFormMode] = useState<Arm200FormMode>("create")
  const [lookups, setLookups] = useState<Arm200Lookups>({ companies: [], branches: [], departments: [] })
  const [customers, setCustomers] = useState<Arm200CustomerItem[]>([])

  // List state
  const [listItems, setListItems] = useState<Arm200BillingNoteSummary[]>([])
  const [listTotalCount, setListTotalCount] = useState(0)
  const [listTotalSum, setListTotalSum] = useState(0)
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [selectedRow, setSelectedRow] = useState<Arm200BillingNoteSummary | null>(null)

  // Filter state
  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [deptFilter, setDeptFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(() => getMonthStartDateDMY())
  const [dateTo, setDateTo] = useState(() => getTodayDateDMY())
  const [customerFilter, setCustomerFilter] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // Form state
  const [header, setHeader] = useState<Arm200FormHeader>(INITIAL_HEADER)
  const [lines, setLines] = useState<Arm200BillingLine[]>([])
  const [availablePending, setAvailablePending] = useState<Arm200BillingLine[]>([])
  const [loadingLines, setLoadingLines] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  // Modals state
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTitle, setLookupTitle] = useState("")
  const [lookupItems, setLookupItems] = useState<LookupDialogItem[]>([])
  const [lookupTarget, setLookupTarget] = useState<"filterCustomer" | "company" | "branch" | "customer" | "toCustomer">("customer")
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false)
  const [addPendingOpen, setAddPendingOpen] = useState(false)
  const [reprintOpen, setReprintOpen] = useState(false)
  const [reprintError, setReprintError] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<{ year_2d: number; company_code: string; branch_code: string; billing_no: number; display_no: string } | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Arm200BillingNoteDetail | null>(null)

  const fetchLookupsAndCustomers = useCallback(async () => {
    try {
      const [lkRes, cusRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/receipts/arm200c/lookups`),
        fetch(`${API_BASE}/api/v1/receipts/arm200c/customers?limit=2000`),
      ])
      if (lkRes.ok) {
        const lk = await lkRes.json().catch(() => ({}))
        setLookups({
          companies: lk.companies || [],
          branches: lk.branches || [],
          departments: lk.departments || [],
        })
      }
      if (cusRes.ok) {
        const cus = await cusRes.json().catch(() => ({}))
        setCustomers(cus.items || [])
      }
    } catch {
      // handled safely
    }
  }, [])

  const fetchBillingNotes = useCallback(async () => {
    setLoadingList(true)
    setListError(null)
    try {
      const params = new URLSearchParams()
      if (companyFilter !== "ALL") params.set("company_code", companyFilter)
      if (branchFilter !== "ALL") params.set("branch_code", branchFilter)
      if (deptFilter !== "ALL") params.set("department", deptFilter)
      if (statusFilter !== "ALL") params.set("status", statusFilter)
      if (dateFrom.trim()) params.set("from_date", dateFrom.trim())
      if (dateTo.trim()) params.set("to_date", dateTo.trim())
      if (customerFilter.trim()) params.set("customer_code", customerFilter.trim())
      if (searchQuery.trim()) params.set("search", searchQuery.trim())
      params.set("limit", "1000")

      const res = await fetch(`${API_BASE}/api/v1/receipts/arm200c/billing-notes?${params.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.detail || "ไม่สามารถโหลดรายการใบวางบิลได้")
      }
      const rows: Arm200BillingNoteSummary[] = json.items || []
      setListItems(rows)
      setListTotalCount(json.total ?? rows.length)
      setListTotalSum(json.total_amount ?? 0)
      if (rows.length > 0) {
        setSelectedKey(getRowKey(rows[0]))
        setSelectedRow(rows[0])
      } else {
        setSelectedKey(null)
        setSelectedRow(null)
      }
    } catch (e: any) {
      setListError(e.message || "เกิดข้อผิดพลาดในการโหลดรายการใบวางบิล")
      setListItems([])
    } finally {
      setLoadingList(false)
    }
  }, [companyFilter, branchFilter, deptFilter, statusFilter, dateFrom, dateTo, customerFilter, searchQuery])

  useEffect(() => {
    fetchLookupsAndCustomers()
  }, [fetchLookupsAndCustomers])

  useEffect(() => {
    fetchBillingNotes()
    setPage(1)
  }, [fetchBillingNotes])

  const customerFilterName = useMemo(() => {
    const clean = customerFilter.replace(/-/g, "").trim()
    if (!clean) return ""
    const m = customers.find((c) => c.customer_code === clean)
    return m ? m.customer_name : ""
  }, [customerFilter, customers])

  const loadNextDocNoPreview = useCallback(async (cmp: string, brn: string, bDate: string) => {
    if (!cmp || !brn || !bDate.trim()) return
    try {
      const params = new URLSearchParams({ company_code: cmp, branch_code: brn, billing_date: bDate })
      const res = await fetch(`${API_BASE}/api/v1/receipts/arm200c/next-doc-no?${params.toString()}`)
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setHeader((p) => ({
          ...p,
          year_2d: json.year_2d ?? p.year_2d,
          display_no: json.display_no || p.display_no,
        }))
        setFormError((prev) => (errorField === "billing_date" ? null : prev))
        if (errorField === "billing_date") setErrorField(null)
      } else if (json.detail) {
        setFormError(json.detail)
        setErrorField("billing_date")
      }
    } catch {
      // ignore transient
    }
  }, [errorField])

  const loadPendingInvoices = useCallback(
    async (cmp: string, brn: string, cusCode: string, forAvailablePool = false) => {
      const cleanCus = cusCode.replace(/-/g, "").trim()
      if (!cleanCus) {
        if (!forAvailablePool) setLines([])
        return
      }
      if (!forAvailablePool) setLoadingLines(true)
      try {
        const params = new URLSearchParams({ company_code: cmp, branch_code: brn, customer_code: cleanCus })
        const res = await fetch(`${API_BASE}/api/v1/receipts/arm200c/pending-invoices?${params.toString()}`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(json.detail || "ไม่พบข้อมูลลูกหนี้หรือใบกำกับภาษี")
        }
        const cus = json.customer || {}
        const invs: Arm200BillingLine[] = (json.invoices || []).map((i: any) => ({
          ...i,
          reg_no: i.reg_no || "",
          whrep_no: i.whrep_no || "",
          po_no: i.po_no || "",
          custm_ref: i.custm_ref || cus.customer_code || cleanCus,
          selected: false,
        }))
        if (forAvailablePool) {
          setAvailablePending(invs)
        } else {
          setHeader((p) => ({
            ...p,
            customer_code: cus.customer_code || cleanCus,
            customer_name: cus.customer_name || p.customer_name,
            address1: cus.address1 || "",
            address2: cus.address2 || "",
          }))
          setLines(invs)
          setFormError(null)
          setErrorField(null)
        }
      } catch (e: any) {
        if (!forAvailablePool) {
          setLines([])
          setFormError(e.message || "ไม่สามารถโหลดใบกำกับภาษีค้างวางบิลได้")
          setErrorField("customer_code")
        }
      } finally {
        if (!forAvailablePool) setLoadingLines(false)
      }
    },
    []
  )

  useEffect(() => {
    if (viewMode === "form" && formMode === "create" && header.billing_date.trim()) {
      loadNextDocNoPreview(header.company_code, header.branch_code, header.billing_date)
    }
  }, [viewMode, formMode, header.company_code, header.branch_code, header.billing_date, loadNextDocNoPreview])

  const handleOpenCreate = useCallback(() => {
    const defCmp = companyFilter !== "ALL" ? companyFilter : "99"
    const defBrn =
      branchFilter !== "ALL"
        ? branchFilter
        : lookups.branches.find((b) => b.company_code === defCmp)?.code || "00"
    setFormMode("create")
    setHeader({
      ...INITIAL_HEADER,
      company_code: defCmp,
      branch_code: defBrn,
      billing_date: getTodayDateDMY(),
    })
    setLines([])
    setAvailablePending([])
    setFormError(null)
    setErrorField(null)
    setViewMode("form")
  }, [companyFilter, branchFilter, lookups.branches])

  const openExistingDoc = useCallback(
    async (year2d: number, cmp: string, brn: string, dno: number, targetMode: "edit" | "append" | "view") => {
      setLoadingLines(true)
      setFormError(null)
      setErrorField(null)
      try {
        const res = await fetch(
          `${API_BASE}/api/v1/receipts/arm200c/billing-notes/${year2d}/${encodeURIComponent(cmp)}/${encodeURIComponent(brn)}/${dno}`
        )
        const json: Arm200BillingNoteDetail & { detail?: string } = await res.json().catch(() => ({} as any))
        if (!res.ok) {
          throw new Error(json.detail || "ไม่สามารถโหลดรายละเอียดใบวางบิลได้")
        }
        const effectiveMode: Arm200FormMode = !json.is_editable ? "view" : targetMode
        setFormMode(effectiveMode)
        setHeader({
          year_2d: json.year_2d,
          company_code: json.company_code,
          branch_code: json.branch_code,
          billing_no: json.billing_no,
          display_no: json.display_no,
          billing_date: json.billing_date,
          customer_code: json.customer_code,
          customer_name: json.customer_name,
          address1: json.address1 || "",
          address2: json.address2 || "",
          enable_transfer_customer: false,
          to_customer_code: "",
          to_customer_name: "",
          status: json.status,
          payment_status: json.payment_status,
          is_editable: json.is_editable,
          is_cancellable: json.is_cancellable,
        })
        if (effectiveMode === "append") {
          await loadPendingInvoices(json.company_code, json.branch_code, json.customer_code, false)
        } else {
          setLines((json.items || []).map((i) => ({ ...i, selected: true })))
          await loadPendingInvoices(json.company_code, json.branch_code, json.customer_code, true)
        }
        setViewMode("form")
      } catch (e: any) {
        setListError(e.message || "เกิดข้อผิดพลาดในการโหลดใบวางบิล")
      } finally {
        setLoadingLines(false)
      }
    },
    [loadPendingInvoices]
  )

  const handleOpenPrintByKeys = useCallback(async (year2d: number, cmp: string, brn: string, dno: number) => {
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/receipts/arm200c/billing-notes/${year2d}/${encodeURIComponent(cmp)}/${encodeURIComponent(brn)}/${dno}`
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.detail || "ไม่พบใบวางบิลที่ต้องการพิมพ์")
      }
      setPrintData(json)
      setReprintOpen(false)
      setReprintError(null)
      setPrintOpen(true)
    } catch (e: any) {
      if (reprintOpen) setReprintError(e.message || "ไม่พบใบวางบิล")
      else if (viewMode === "form") setFormError(e.message || "ไม่สามารถเปิดพิมพ์ใบวางบิลได้")
      else setListError(e.message || "ไม่สามารถเปิดพิมพ์ใบวางบิลได้")
    }
  }, [reprintOpen, viewMode])

  const handleMarkPrinted = useCallback(async (d: Arm200BillingNoteDetail) => {
    try {
      await fetch(
        `${API_BASE}/api/v1/receipts/arm200c/billing-notes/${d.year_2d}/${encodeURIComponent(d.company_code)}/${encodeURIComponent(d.branch_code)}/${d.billing_no}/mark-printed`,
        { method: "POST" }
      )
    } catch {
      // non-blocking
    }
  }, [])

  const handleOpenLookup = useCallback(
    (target: "filterCustomer" | "company" | "branch" | "customer" | "toCustomer") => {
      setLookupTarget(target)
      if (target === "company") {
        setLookupTitle("ค้นหารหัสบริษัท")
        setLookupItems(lookups.companies.map((c) => ({ code: c.code, name: c.name })))
      } else if (target === "branch") {
        setLookupTitle("ค้นหารหัสสาขา")
        setLookupItems(
          lookups.branches
            .filter((b) => b.company_code === header.company_code)
            .map((b) => ({ code: b.code, name: b.name }))
        )
      } else {
        setLookupTitle(target === "toCustomer" ? "ค้นหารหัสลูกหนี้ปลายทาง" : "ค้นหารหัสลูกหนี้")
        setLookupItems(
          customers.map((c) => ({
            code: c.customer_code,
            name: c.customer_name,
            extra: c.address ? `ที่อยู่: ${c.address}` : undefined,
            group: c.customer_group,
          }))
        )
      }
      setLookupOpen(true)
    },
    [lookups, customers, header.company_code]
  )

  const handleLookupSelect = (item: LookupDialogItem) => {
    if (lookupTarget === "filterCustomer") {
      setCustomerFilter(item.code)
      setPage(1)
    } else if (lookupTarget === "company") {
      const firstBrn = lookups.branches.find((b) => b.company_code === item.code)?.code || "00"
      setHeader((p) => ({ ...p, company_code: item.code, branch_code: firstBrn }))
      setErrorField(null)
      setFormError(null)
    } else if (lookupTarget === "branch") {
      setHeader((p) => ({ ...p, branch_code: item.code }))
      setErrorField(null)
      setFormError(null)
    } else if (lookupTarget === "customer") {
      setHeader((p) => ({ ...p, customer_code: item.code, customer_name: item.name }))
      loadPendingInvoices(header.company_code, header.branch_code, item.code, false)
    } else if (lookupTarget === "toCustomer") {
      setHeader((p) => ({ ...p, to_customer_code: item.code, to_customer_name: item.name }))
      setErrorField(null)
      setFormError(null)
    }
  }

  const handleToCustomerBlur = (code: string) => {
    const clean = code.replace(/-/g, "").trim()
    if (!clean) {
      setHeader((p) => ({ ...p, to_customer_name: "" }))
      return
    }
    const found = customers.find((c) => c.customer_code === clean)
    if (found) {
      setHeader((p) => ({ ...p, to_customer_code: found.customer_code, to_customer_name: found.customer_name }))
      setErrorField(null)
      setFormError(null)
    } else {
      setHeader((p) => ({ ...p, to_customer_name: "" }))
      setFormError(`ไม่พบรหัสลูกหนี้ปลายทาง ${clean} ในทะเบียนลูกหนี้`)
      setErrorField("to_customer_code")
    }
  }

  const handleRequestSaveConfirm = useCallback(() => {
    setFormError(null)
    setErrorField(null)
    if (!header.customer_code.trim()) {
      setFormError("กรุณาระบุรหัสลูกหนี้")
      setErrorField("customer_code")
      return
    }
    if (header.enable_transfer_customer && !header.to_customer_code.trim()) {
      setFormError("กรุณาระบุรหัสลูกหนี้ปลายทาง")
      setErrorField("to_customer_code")
      return
    }
    const selected = lines.filter((l) => l.selected)
    if (selected.length === 0) {
      setFormError("กรุณาเลือกรายการใบกำกับภาษีอย่างน้อย 1 รายการ")
      setErrorField("invoices")
      return
    }
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].selected && !lines[i].custm_ref.trim()) {
        setFormError(`กรุณาระบุรหัสอ้างอิงลูกค้าสำหรับใบกำกับภาษี ${lines[i].invoice_no}`)
        setErrorField(`custm_${i}`)
        return
      }
    }
    setSaveConfirmOpen(true)
  }, [header, lines])

  const handleConfirmSave = async () => {
    const selected = lines.filter((l) => l.selected)
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        company_code: header.company_code,
        branch_code: header.branch_code,
        customer_code: header.customer_code,
        to_customer_code: formMode === "create" && header.enable_transfer_customer ? header.to_customer_code : "",
        billing_date: header.billing_date,
        items: selected.map((l) => ({
          ref_doc_code: l.ref_doc_code,
          invoice_no: l.invoice_no,
          ref_seq: l.ref_seq,
          invoice_date_num: l.invoice_date_num,
          dept_code: l.dept_code,
          reg_no: l.reg_no,
          whrep_no: l.whrep_no,
          po_no: l.po_no,
          custm_ref: l.custm_ref,
        })),
      }
      let url = `${API_BASE}/api/v1/receipts/arm200c/billing-notes`
      let method: "POST" | "PUT" = "POST"
      if (formMode === "edit") {
        url = `${url}/${header.year_2d}/${encodeURIComponent(header.company_code)}/${encodeURIComponent(header.branch_code)}/${header.billing_no}`
        method = "PUT"
      } else if (formMode === "append") {
        url = `${url}/${header.year_2d}/${encodeURIComponent(header.company_code)}/${encodeURIComponent(header.branch_code)}/${header.billing_no}/append`
      }
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.detail || "ไม่สามารถบันทึกใบวางบิลได้")
      }
      setSaveConfirmOpen(false)
      const savedYear = json.year_2d ?? header.year_2d
      const savedNo = json.billing_no ?? header.billing_no
      setViewMode("list")
      await fetchBillingNotes()
      if (savedNo) {
        await handleOpenPrintByKeys(savedYear, header.company_code, header.branch_code, savedNo)
      }
    } catch (e: any) {
      setSaveConfirmOpen(false)
      setFormError(e.message || "เกิดข้อผิดพลาดในการบันทึกใบวางบิล")
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setSaving(true)
    setCancelError(null)
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/receipts/arm200c/billing-notes/${cancelTarget.year_2d}/${encodeURIComponent(cancelTarget.company_code)}/${encodeURIComponent(cancelTarget.branch_code)}/${cancelTarget.billing_no}/cancel`,
        { method: "POST" }
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.detail || "ไม่สามารถยกเลิกใบวางบิลได้")
      }
      setCancelOpen(false)
      setCancelTarget(null)
      if (viewMode === "form") setViewMode("list")
      await fetchBillingNotes()
    } catch (e: any) {
      setCancelError(e.message || "เกิดข้อผิดพลาดในการยกเลิกใบวางบิล")
    } finally {
      setSaving(false)
    }
  }

  const handleExportExcel = () => {
    exportReportToExcel({
      reportCode: "ใบวางบิล",
      reportTitle: "รายงานออกใบวางบิล อ้างอิงใบกำกับภาษี",
      params: {
        บริษัท: companyFilter === "ALL" ? "ทุกบริษัท" : companyFilter,
        สาขา: branchFilter === "ALL" ? "ทุกสาขา" : branchFilter,
        ช่วงวันที่: dateFrom || dateTo ? `${dateFrom} ถึง ${dateTo}` : "ทั้งหมด",
      },
      headers: [
        "เลขที่ใบวางบิล",
        "วันที่วางบิล",
        "สาขา",
        "รหัสลูกหนี้",
        "ชื่อลูกหนี้",
        "อ้างอิงใบกำกับ",
        "จำนวนฉบับ",
        "ยอดรวมวางบิล",
        "สถานะ",
      ],
      rows: listItems.map((r) => [
        r.display_no,
        r.billing_date,
        r.branch_code,
        r.customer_code_formatted,
        r.customer_name,
        r.ref_invoices,
        r.items_count,
        r.total_amount,
        r.payment_status === "CANCELLED" ? "ยกเลิก" : r.payment_status === "PAID" ? "รับชำระแล้ว" : "ปกติ",
      ]),
      summary: {
        ยอดวางบิลรวมทั้งสิ้น: `${formatCurrency(listTotalSum)} บาท`,
      },
    })
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupOpen || saveConfirmOpen || addPendingOpen || reprintOpen || cancelOpen || printOpen) {
        if (e.key === "F12") {
          e.preventDefault()
          setLookupOpen(false)
          setSaveConfirmOpen(false)
          setAddPendingOpen(false)
          setReprintOpen(false)
          setCancelOpen(false)
          setPrintOpen(false)
        }
        return
      }
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleOpenCreate()
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "list") handleOpenLookup("filterCustomer")
        else if (formMode === "create") handleOpenLookup("customer")
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else router.push("/receipts")
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list" && selectedRow) {
          openExistingDoc(selectedRow.year_2d, selectedRow.company_code, selectedRow.branch_code, selectedRow.billing_no, "edit")
        }
      } else if (e.key === "F6") {
        e.preventDefault()
        if (viewMode === "list" && selectedRow && selectedRow.is_editable) {
          openExistingDoc(selectedRow.year_2d, selectedRow.company_code, selectedRow.branch_code, selectedRow.billing_no, "append")
        }
      } else if (e.key === "F8") {
        e.preventDefault()
        if (viewMode === "list") {
          if (selectedRow) handleOpenPrintByKeys(selectedRow.year_2d, selectedRow.company_code, selectedRow.branch_code, selectedRow.billing_no)
          else setReprintOpen(true)
        } else if (header.billing_no > 0) {
          handleOpenPrintByKeys(header.year_2d, header.company_code, header.branch_code, header.billing_no)
        }
      } else if (e.key === "F9") {
        if (viewMode === "form" && formMode === "create") {
          e.preventDefault()
          setHeader((p) => ({ ...p, enable_transfer_customer: !p.enable_transfer_customer }))
        }
      } else if (e.key === "F10") {
        if (viewMode === "form" && formMode !== "view" && header.status !== "I" && header.payment_status !== "PAID") {
          e.preventDefault()
          handleRequestSaveConfirm()
        }
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else fetchBillingNotes()
      } else if (e.key === "F21") {
        e.preventDefault()
        if (viewMode === "list" && selectedRow && selectedRow.is_cancellable) {
          setCancelError(null)
          setCancelTarget(selectedRow)
          setCancelOpen(true)
        } else if (viewMode === "form" && formMode === "edit" && header.is_cancellable) {
          setCancelError(null)
          setCancelTarget({
            year_2d: header.year_2d,
            company_code: header.company_code,
            branch_code: header.branch_code,
            billing_no: header.billing_no,
            display_no: header.display_no,
          })
          setCancelOpen(true)
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    viewMode,
    formMode,
    selectedRow,
    header,
    lookupOpen,
    saveConfirmOpen,
    addPendingOpen,
    reprintOpen,
    cancelOpen,
    printOpen,
    handleOpenCreate,
    handleOpenLookup,
    openExistingDoc,
    handleOpenPrintByKeys,
    handleRequestSaveConfirm,
    fetchBillingNotes,
    router,
  ])

  const existingKeysSet = useMemo(
    () => new Set(lines.map((l) => `${l.fiscal_year}-${l.ref_doc_code}-${l.invoice_no}-${l.ref_seq}`)),
    [lines]
  )
  const addablePending = useMemo(
    () => availablePending.filter((p) => !existingKeysSet.has(`${p.fiscal_year}-${p.ref_doc_code}-${p.invoice_no}-${p.ref_seq}`)),
    [availablePending, existingKeysSet]
  )

  return (
    <>
      {viewMode === "list" ? (
        <Arm200ListView
          lookups={lookups}
          items={listItems}
          totalCount={listTotalCount}
          totalSumAmount={listTotalSum}
          loading={loadingList}
          listError={listError}
          onClearListError={() => setListError(null)}
          page={page}
          setPage={setPage}
          selectedKey={selectedKey}
          selectedRow={selectedRow}
          onSelectRow={(r) => {
            setSelectedKey(getRowKey(r))
            setSelectedRow(r)
          }}
          onDoubleClickRow={(r) =>
            openExistingDoc(r.year_2d, r.company_code, r.branch_code, r.billing_no, "edit")
          }
          companyFilter={companyFilter}
          setCompanyFilter={setCompanyFilter}
          branchFilter={branchFilter}
          setBranchFilter={setBranchFilter}
          deptFilter={deptFilter}
          setDeptFilter={setDeptFilter}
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
          onOpenCustomerSearch={() => handleOpenLookup("filterCustomer")}
          onCreateNew={handleOpenCreate}
          onEditSelected={(r) =>
            openExistingDoc(r.year_2d, r.company_code, r.branch_code, r.billing_no, "edit")
          }
          onAppendSelected={(r) =>
            openExistingDoc(r.year_2d, r.company_code, r.branch_code, r.billing_no, "append")
          }
          onPrintSelected={(r) =>
            handleOpenPrintByKeys(r.year_2d, r.company_code, r.branch_code, r.billing_no)
          }
          onOpenReprintLookup={() => {
            setReprintError(null)
            setReprintOpen(true)
          }}
          onCancelSelected={(r) => {
            setCancelError(null)
            setCancelTarget(r)
            setCancelOpen(true)
          }}
          onExportExcel={handleExportExcel}
          onRefresh={fetchBillingNotes}
          onExit={() => router.push("/receipts")}
        />
      ) : (
        <Arm200FormView
          mode={formMode}
          lookups={lookups}
          header={header}
          setHeader={setHeader}
          lines={lines}
          loadingLines={loadingLines}
          saving={saving}
          formError={formError}
          errorField={errorField}
          onClearError={(field) => {
            if (!field || field === errorField) {
              setErrorField(null)
              setFormError(null)
            }
          }}
          onOpenLookup={handleOpenLookup}
          onCustomerBlur={(code) => loadPendingInvoices(header.company_code, header.branch_code, code, false)}
          onToCustomerBlur={handleToCustomerBlur}
          onToggleLine={(idx) =>
            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, selected: !l.selected } : l)))
          }
          onSelectAll={() => setLines((prev) => prev.map((l) => ({ ...l, selected: true })))}
          onDeselectAll={() => setLines((prev) => prev.map((l) => ({ ...l, selected: false })))}
          onUpdateLineField={(idx, field, val) => {
            setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: val } : l)))
            if (field === "custm_ref" && errorField === `custm_${idx}`) {
              setErrorField(null)
              setFormError(null)
            }
          }}
          onDeleteLineInEdit={(idx) => {
            const target = lines[idx]
            setLines((prev) => prev.filter((_, i) => i !== idx))
            if (target) {
              setAvailablePending((prev) => [{ ...target, selected: false }, ...prev])
            }
          }}
          onOpenAddPendingModal={() => setAddPendingOpen(true)}
          onRefreshPending={() => loadPendingInvoices(header.company_code, header.branch_code, header.customer_code, false)}
          onRequestSaveConfirm={handleRequestSaveConfirm}
          onPrintCurrent={() =>
            handleOpenPrintByKeys(header.year_2d, header.company_code, header.branch_code, header.billing_no)
          }
          onCancelDocument={() => {
            setCancelError(null)
            setCancelTarget({
              year_2d: header.year_2d,
              company_code: header.company_code,
              branch_code: header.branch_code,
              billing_no: header.billing_no,
              display_no: header.display_no,
            })
            setCancelOpen(true)
          }}
          onBackToList={() => setViewMode("list")}
        />
      )}

      <Arm200LookupModal
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupTitle}
        items={lookupItems}
        showCustomerGroupFilter={
          lookupTarget === "filterCustomer" || lookupTarget === "customer" || lookupTarget === "toCustomer"
        }
        onSelect={handleLookupSelect}
      />

      <Arm200SaveConfirmModal
        open={saveConfirmOpen}
        onOpenChange={setSaveConfirmOpen}
        mode={formMode}
        header={header}
        selectedLines={lines.filter((l) => l.selected)}
        saving={saving}
        onConfirm={handleConfirmSave}
      />

      <Arm200AddPendingModal
        open={addPendingOpen}
        onOpenChange={setAddPendingOpen}
        customerCode={header.customer_code}
        customerName={header.customer_name}
        availableInvoices={addablePending}
        onConfirmAdd={(chosen) => setLines((prev) => [...prev, ...chosen])}
      />

      <Arm200CancelConfirmModal
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        displayNo={cancelTarget?.display_no || ""}
        saving={saving}
        errorMsg={cancelError}
        onConfirm={handleConfirmCancel}
      />

      <Arm200ReprintLookupModal
        open={reprintOpen}
        onOpenChange={setReprintOpen}
        companyCode={companyFilter === "ALL" ? "99" : companyFilter}
        branchCode={branchFilter === "ALL" ? "00" : branchFilter}
        errorMsg={reprintError}
        onSubmitLookup={(yr, dno) =>
          handleOpenPrintByKeys(
            yr,
            companyFilter === "ALL" ? "99" : companyFilter,
            branchFilter === "ALL" ? "00" : branchFilter,
            dno
          )
        }
      />

      <Arm200PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
        onPrinted={handleMarkPrinted}
      />
    </>
  )
}
