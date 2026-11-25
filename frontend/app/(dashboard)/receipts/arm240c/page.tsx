"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { exportReportToExcel } from "@/lib/report-exporter"
import { Arm240ListView, getChequeKey, getDocKey } from "./Arm240ListView"
import { Arm240FormView } from "./Arm240FormView"
import {
  Arm240CancelConfirmModal,
  Arm240LookupItem,
  Arm240LookupModal,
  Arm240SaveConfirmModal,
  Arm240SelectChequeModal,
} from "./Arm240Modals"
import { Arm240PrintModal } from "./Arm240PrintModal"
import {
  Arm240ChequeRow,
  Arm240CustomerItem,
  Arm240DocumentDetail,
  Arm240DocumentRow,
  Arm240FormMode,
  Arm240FormState,
  Arm240ListTab,
  Arm240Lookups,
  extractApiError,
  formatDocNo6,
  getFirstDayOfMonthDMY,
  getTodayDateDMY,
  safeJson,
} from "./types"

const API_ROOT = `${process.env.NEXT_PUBLIC_API_URL || ""}/api/v1/receipts/arm240c`

function createEmptyForm(companyCode = "99", branchCode = "00"): Arm240FormState {
  return {
    company_code: companyCode,
    branch_code: branchCode,
    dn_no: "",
    activity: "A",
    return_date: getTodayDateDMY(),
    customer_code: "",
    customer_name: "",
    customer_eng_name: "",
    customer_address1: "",
    customer_address2: "",
    department_code: "01",
    department_name: "",
    pay_in_type: "L",
    cheque_no: "",
    bank_code: "",
    bank_name: "",
    cheque_due_date: getTodayDateDMY(),
    amount: 0,
    link_original_cheque: true,
    ref_cheque: null,
  }
}

export default function Arm240cPage() {
  const router = useRouter()

  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [activeTab, setActiveTab] = useState<Arm240ListTab>("cheques")
  const [formMode, setFormMode] = useState<Arm240FormMode>("create")

  const [lookups, setLookups] = useState<Arm240Lookups>({
    companies: [],
    branches: [],
    departments: [],
    banks: [],
    doc_code: "135",
    doc_name: "เช็คคืน",
    payin_types: [
      { code: "L", name: "เช็คในเขต" },
      { code: "U", name: "เช็คต่างจังหวัด" },
    ],
  })
  const [customers, setCustomers] = useState<Arm240CustomerItem[]>([])

  // ── List States ──
  const [cheques, setCheques] = useState<Arm240ChequeRow[]>([])
  const [documents, setDocuments] = useState<Arm240DocumentRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalSumAmount, setTotalSumAmount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [selectedChequeKey, setSelectedChequeKey] = useState<string | null>(null)
  const [selectedCheque, setSelectedCheque] = useState<Arm240ChequeRow | null>(null)
  const [selectedDocKey, setSelectedDocKey] = useState<string | null>(null)
  const [selectedDoc, setSelectedDoc] = useState<Arm240DocumentRow | null>(null)

  // ── Filter States (วันที่เริ่มต้น 01/MM/YY ถึงวันนี้) ──
  const [companyFilter, setCompanyFilter] = useState("99")
  const [branchFilter, setBranchFilter] = useState("ALL")
  const [bankFilter, setBankFilter] = useState("ALL")
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [dateFrom, setDateFrom] = useState<string>(() => getFirstDayOfMonthDMY())
  const [dateTo, setDateTo] = useState<string>(() => getTodayDateDMY())
  const [customerFilter, setCustomerFilter] = useState("")
  const [searchQuery, setSearchQuery] = useState("")

  // ── Form States ──
  const [form, setForm] = useState<Arm240FormState>(() => createEmptyForm("99", "00"))
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<string | null>(null)

  // ── Modals ──
  const [lookupOpen, setLookupOpen] = useState(false)
  const [lookupTarget, setLookupTarget] = useState<"filterCustomer" | "customer" | "department" | "bank">("customer")
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [selectChequeOpen, setSelectChequeOpen] = useState(false)
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false)
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Arm240DocumentDetail | null>(null)

  const customerFilterName = useMemo(() => {
    const clean = customerFilter.replace(/-/g, "").trim()
    if (!clean) return ""
    const hit = customers.find((c) => c.customer_code === clean)
    return hit ? hit.customer_name : ""
  }, [customerFilter, customers])

  const loadLookupsAndCustomers = useCallback(async () => {
    try {
      const [lkRes, cusRes] = await Promise.all([
        fetch(`${API_ROOT}/lookups`),
        fetch(`${API_ROOT}/customers?limit=1000`),
      ])
      const lkData = await safeJson(lkRes)
      const cusData = await safeJson(cusRes)
      if (lkRes.ok && lkData.companies) {
        setLookups(lkData as Arm240Lookups)
      }
      if (cusRes.ok && Array.isArray(cusData.items)) {
        setCustomers(cusData.items)
      }
    } catch {
      setLookupError("ไม่สามารถโหลดข้อมูลตั้งต้นจากเซิร์ฟเวอร์ได้")
    }
  }, [])

  const fetchListData = useCallback(async () => {
    setLoading(true)
    setListError(null)
    try {
      const qs = new URLSearchParams()
      if (companyFilter !== "ALL") qs.set("company_code", companyFilter)
      if (branchFilter !== "ALL") qs.set("branch_code", branchFilter)
      if (bankFilter !== "ALL") qs.set("bank_code", bankFilter)
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (dateFrom.trim()) qs.set("from_date", dateFrom.trim())
      if (dateTo.trim()) qs.set("to_date", dateTo.trim())
      if (customerFilter.trim()) qs.set("customer_code", customerFilter.trim())
      if (searchQuery.trim()) qs.set("search", searchQuery.trim())

      const endpoint = activeTab === "cheques" ? "cheques" : "documents"
      const res = await fetch(`${API_ROOT}/${endpoint}?${qs.toString()}`)
      const data = await safeJson(res)
      if (!res.ok) {
        const err = extractApiError(data, "ไม่สามารถโหลดรายการข้อมูลได้")
        setListError(err.message)
        return
      }
      if (activeTab === "cheques") {
        setCheques(Array.isArray(data.items) ? data.items : [])
      } else {
        setDocuments(Array.isArray(data.items) ? data.items : [])
      }
      setTotalCount(Number(data.total || 0))
      setTotalSumAmount(Number(data.total_amount || 0))
    } catch {
      setListError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อดึงข้อมูลได้")
    } finally {
      setLoading(false)
    }
  }, [
    activeTab, companyFilter, branchFilter, bankFilter, statusFilter,
    dateFrom, dateTo, customerFilter, searchQuery,
  ])

  useEffect(() => {
    loadLookupsAndCustomers()
  }, [loadLookupsAndCustomers])

  useEffect(() => {
    fetchListData()
  }, [fetchListData])

  const applyCustomerRecord = useCallback((c: Arm240CustomerItem) => {
    setForm((p) => ({
      ...p,
      customer_code: c.customer_code,
      customer_name: c.customer_name,
      customer_eng_name: c.eng_name || "",
      customer_address1: c.address1 || "",
      customer_address2: c.address2 || "",
    }))
    setFormError(null)
    setErrorField((prev) => (prev === "customer_code" ? null : prev))
  }, [])

  const handleCustomerBlur = useCallback((rawCode: string) => {
    const clean = rawCode.replace(/-/g, "").trim()
    if (!clean) return
    const found = customers.find((c) => c.customer_code === clean)
    if (found) {
      applyCustomerRecord(found)
    } else {
      setForm((p) => ({
        ...p,
        customer_name: "",
        customer_eng_name: "",
        customer_address1: "",
        customer_address2: "",
      }))
      setFormError("ไม่พบรหัสลูกหนี้ที่ระบุในทะเบียนลูกหนี้")
      setErrorField("customer_code")
    }
  }, [customers, applyCustomerRecord])

  const handleDepartmentBlur = useCallback((rawCode: string) => {
    const clean = rawCode.trim()
    if (!clean) return
    const hit = lookups.departments.find((d) => d.code === clean)
    if (hit) {
      setForm((p) => ({ ...p, department_code: hit.code, department_name: hit.name }))
      setFormError(null)
      setErrorField((prev) => (prev === "department_code" ? null : prev))
    } else {
      setForm((p) => ({ ...p, department_name: "" }))
      setFormError("ไม่พบรหัสแผนกที่ระบุในข้อมูลตั้งต้นระบบ")
      setErrorField("department_code")
    }
  }, [lookups.departments])

  const handleBankBlur = useCallback((rawCode: string) => {
    const clean = rawCode.trim().toUpperCase()
    if (!clean) return
    const hit = lookups.banks.find((b) => b.code.toUpperCase() === clean)
    if (hit) {
      setForm((p) => ({ ...p, bank_code: hit.code, bank_name: hit.name }))
      setFormError(null)
      setErrorField((prev) => (prev === "bank_code" ? null : prev))
    } else {
      setForm((p) => ({ ...p, bank_name: "" }))
      setFormError("ไม่พบรหัสธนาคารที่ระบุในข้อมูลตั้งต้นระบบ")
      setErrorField("bank_code")
    }
  }, [lookups.banks])

  const handleStartNewExchange = useCallback(() => {
    const cmp = companyFilter === "ALL" ? "99" : companyFilter
    const brn =
      branchFilter !== "ALL"
        ? branchFilter
        : lookups.branches.find((b) => b.company_code === cmp)?.code || "00"
    const defDept = lookups.departments.find((d) => d.code === "01") || lookups.departments[0]
    const empty = createEmptyForm(cmp, brn)
    if (defDept) {
      empty.department_code = defDept.code
      empty.department_name = defDept.name
    }
    setForm(empty)
    setFormMode("create")
    setFormError(null)
    setSuccessMessage(null)
    setErrorField(null)
    setViewMode("form")
  }, [companyFilter, branchFilter, lookups.branches, lookups.departments])

  const populateFormFromCheque = useCallback((row: Arm240ChequeRow) => {
    const cus = customers.find((c) => c.customer_code === row.customer_code)
    const deptHit = lookups.departments.find((d) => d.code === (row.department_code || "01"))
    setForm({
      company_code: row.company_code || "99",
      branch_code: row.branch_code || "00",
      dn_no: "",
      activity: "A",
      return_date: getTodayDateDMY(),
      customer_code: row.customer_code,
      customer_name: cus?.customer_name || row.customer_name,
      customer_eng_name: cus?.eng_name || "",
      customer_address1: cus?.address1 || "",
      customer_address2: cus?.address2 || "",
      department_code: row.department_code || deptHit?.code || "01",
      department_name: row.department_name || deptHit?.name || "",
      pay_in_type: row.pay_in_type === "U" ? "U" : "L",
      cheque_no: row.cheque_no,
      bank_code: row.bank_code,
      bank_name: row.bank_name,
      cheque_due_date: row.cheque_due_date || getTodayDateDMY(),
      amount: row.amount,
      link_original_cheque: true,
      ref_cheque: row,
    })
  }, [customers, lookups.departments])

  const handleExchangeCheque = useCallback(async (row: Arm240ChequeRow) => {
    setListError(null)
    if (!row.can_exchange) {
      if (row.status_code === "EXCHANGED" && row.linked_dn_no) {
        try {
          const res = await fetch(
            `${API_ROOT}/documents/${encodeURIComponent(row.linked_dn_no)}?company_code=${encodeURIComponent(row.company_code)}`
          )
          const data = await safeJson(res)
          if (res.ok) {
            const detail = data as Arm240DocumentDetail
            setForm({
              company_code: detail.company_code,
              branch_code: detail.branch_code,
              dn_no: detail.dn_no,
              activity: detail.activity,
              return_date: detail.return_date,
              customer_code: detail.customer_code,
              customer_name: detail.customer_name,
              customer_eng_name: detail.customer_eng_name,
              customer_address1: detail.customer_address1,
              customer_address2: detail.customer_address2,
              department_code: detail.department_code,
              department_name: detail.department_name,
              pay_in_type: detail.pay_in_type,
              cheque_no: detail.cheque_no,
              bank_code: detail.bank_code,
              bank_name: detail.bank_name,
              cheque_due_date: detail.cheque_due_date,
              amount: detail.amount,
              link_original_cheque: false,
              ref_cheque: row,
            })
            setFormMode("edit")
            setFormError(null)
            setSuccessMessage(null)
            setErrorField(null)
            setViewMode("form")
            return
          }
        } catch {
          // fallback to inline banner
        }
      }
      setListError(`ไม่สามารถทำรายการได้ เนื่องจากเช็คเลขที่ ${row.cheque_no} มีสถานะ "${row.status_label}"`)
      return
    }
    populateFormFromCheque(row)
    setFormMode("create")
    setFormError(null)
    setSuccessMessage(null)
    setErrorField(null)
    setViewMode("form")
  }, [populateFormFromCheque])

  const handleOpenDocument = useCallback(async (row: Arm240DocumentRow) => {
    setListError(null)
    try {
      const res = await fetch(
        `${API_ROOT}/documents/${encodeURIComponent(row.dn_no)}?company_code=${encodeURIComponent(row.company_code)}`
      )
      const data = await safeJson(res)
      if (!res.ok) {
        const err = extractApiError(data, "ไม่สามารถโหลดรายละเอียดเอกสารได้")
        setListError(err.message)
        return
      }
      const d = data as Arm240DocumentDetail
      setForm({
        company_code: d.company_code,
        branch_code: d.branch_code,
        dn_no: d.dn_no,
        activity: d.activity,
        return_date: d.return_date,
        customer_code: d.customer_code,
        customer_name: d.customer_name,
        customer_eng_name: d.customer_eng_name,
        customer_address1: d.customer_address1,
        customer_address2: d.customer_address2,
        department_code: d.department_code,
        department_name: d.department_name,
        pay_in_type: d.pay_in_type,
        cheque_no: d.cheque_no,
        bank_code: d.bank_code,
        bank_name: d.bank_name,
        cheque_due_date: d.cheque_due_date,
        amount: d.amount,
        link_original_cheque: false,
        ref_cheque: null,
      })
      setFormMode(d.is_active ? "edit" : "view")
      setFormError(null)
      setSuccessMessage(null)
      setErrorField(null)
      setViewMode("form")
    } catch {
      setListError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อเปิดเอกสารได้")
    }
  }, [])

  const validateBeforeSave = useCallback((): boolean => {
    setFormError(null)
    setErrorField(null)
    if (!form.company_code.trim()) {
      setFormError("กรุณาเลือกบริษัท")
      setErrorField("company_code")
      return false
    }
    if (!form.return_date.trim()) {
      setFormError("กรุณาระบุวันที่เปลี่ยนเช็ค")
      setErrorField("return_date")
      return false
    }
    if (!form.customer_code.trim()) {
      setFormError("กรุณาระบุรหัสลูกหนี้")
      setErrorField("customer_code")
      return false
    }
    if (!form.department_code.trim()) {
      setFormError("กรุณาระบุรหัสแผนก")
      setErrorField("department_code")
      return false
    }
    if (form.activity === "A" && !form.cheque_no.trim()) {
      setFormError("กรุณาระบุเลขที่เช็คใหม่")
      setErrorField("cheque_no")
      return false
    }
    if (!form.bank_code.trim()) {
      setFormError("กรุณาระบุรหัสธนาคาร")
      setErrorField("bank_code")
      return false
    }
    if (!form.cheque_due_date.trim()) {
      setFormError("กรุณาระบุวันที่ครบกำหนดเช็ค")
      setErrorField("cheque_due_date")
      return false
    }
    if (form.activity === "A" && Number(form.amount || 0) <= 0) {
      setFormError("จำนวนเงินตามเช็คต้องมากกว่า 0.00 บาท")
      setErrorField("amount")
      return false
    }
    return true
  }, [form])

  const handleConfirmSave = useCallback(async () => {
    setSaving(true)
    setFormError(null)
    setSuccessMessage(null)
    try {
      const payload = {
        company_code: form.company_code,
        branch_code: form.branch_code,
        dn_no: form.dn_no.trim(),
        activity: form.activity,
        return_date: form.return_date,
        customer_code: form.customer_code.trim(),
        department_code: form.department_code.trim(),
        pay_in_type: form.pay_in_type,
        cheque_no: form.cheque_no.trim(),
        bank_code: form.bank_code.trim(),
        cheque_due_date: form.cheque_due_date,
        amount: Number(form.amount || 0),
        link_original_cheque: form.link_original_cheque,
        ref_cheque: form.ref_cheque
          ? {
              company_code: form.ref_cheque.company_code,
              doc_code: form.ref_cheque.doc_code,
              doc_no: form.ref_cheque.doc_no,
              seq_no: form.ref_cheque.seq_no,
              cheque_no: form.ref_cheque.cheque_no,
              bank_code: form.ref_cheque.bank_code,
              cheque_date: form.ref_cheque.cheque_date,
              cheque_due_date: form.ref_cheque.cheque_due_date,
              amount: form.ref_cheque.amount,
            }
          : null,
      }
      const res = await fetch(`${API_ROOT}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await safeJson(res)
      if (!res.ok) {
        const err = extractApiError(data, "ไม่สามารถบันทึกข้อมูลได้")
        setFormError(err.message)
        if (err.field) setErrorField(err.field)
        setSaveConfirmOpen(false)
        return
      }
      setSaveConfirmOpen(false)
      setForm((p) => ({
        ...p,
        dn_no: String(data.dn_no || p.dn_no),
        link_original_cheque: false,
      }))
      setFormMode(form.activity === "A" ? "edit" : "view")
      setSuccessMessage(String(data.message || "บันทึกข้อมูลเรียบร้อยแล้ว"))
      await fetchListData()
    } catch {
      setFormError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อบันทึกข้อมูลได้")
      setSaveConfirmOpen(false)
    } finally {
      setSaving(false)
    }
  }, [form, fetchListData])

  const handleConfirmCancelDoc = useCallback(async () => {
    if (!form.dn_no.trim()) return
    setSaving(true)
    setFormError(null)
    try {
      const res = await fetch(
        `${API_ROOT}/documents/${encodeURIComponent(form.dn_no.trim())}/cancel?company_code=${encodeURIComponent(form.company_code)}`,
        { method: "POST" }
      )
      const data = await safeJson(res)
      if (!res.ok) {
        const err = extractApiError(data, "ไม่สามารถยกเลิกเอกสารได้")
        setFormError(err.message)
        setCancelConfirmOpen(false)
        return
      }
      setCancelConfirmOpen(false)
      setForm((p) => ({ ...p, activity: "I" }))
      setFormMode("view")
      setSuccessMessage(String(data.message || "ยกเลิกเอกสารเรียบร้อยแล้ว"))
      await fetchListData()
    } catch {
      setFormError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์เพื่อยกเลิกเอกสารได้")
      setCancelConfirmOpen(false)
    } finally {
      setSaving(false)
    }
  }, [form.dn_no, form.company_code, fetchListData])

  const handleOpenPrint = useCallback(async (dnNo: string, cmpCode: string) => {
    try {
      const res = await fetch(
        `${API_ROOT}/documents/${encodeURIComponent(dnNo)}?company_code=${encodeURIComponent(cmpCode)}`
      )
      const data = await safeJson(res)
      if (!res.ok) {
        const err = extractApiError(data, "ไม่สามารถโหลดข้อมูลสำหรับพิมพ์เอกสารได้")
        if (viewMode === "list") setListError(err.message)
        else setFormError(err.message)
        return
      }
      setPrintData(data as Arm240DocumentDetail)
      setPrintOpen(true)
    } catch {
      if (viewMode === "list") setListError("ไม่สามารถโหลดข้อมูลสำหรับพิมพ์เอกสารได้")
      else setFormError("ไม่สามารถโหลดข้อมูลสำหรับพิมพ์เอกสารได้")
    }
  }, [viewMode])

  const handleExportSpreadsheet = useCallback(() => {
    if (activeTab === "cheques") {
      exportReportToExcel({
        reportCode: "รายงานเช็ครับ",
        reportTitle: "รายการเช็ครับรอเปลี่ยนหรือแลกเช็ค",
        params: {
          บริษัท: companyFilter === "ALL" ? "ทุกบริษัท" : companyFilter,
          ช่วงวันที่: `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
          จำนวนรายการ: String(cheques.length),
        },
        headers: [
          "สถานะ", "เลขที่เอกสาร", "วันที่เช็ค", "เลขที่เช็ค",
          "ธนาคาร", "วันครบกำหนด", "รหัสลูกหนี้", "ชื่อลูกหนี้", "ยอดเงิน",
        ],
        rows: cheques.map((c) => [
          c.status_label,
          formatDocNo6(c.doc_no),
          c.cheque_date,
          c.cheque_no,
          `${c.bank_code} — ${c.bank_name}`,
          c.cheque_due_date,
          c.customer_code_formatted,
          c.customer_name,
          c.amount,
        ]),
        summary: { ยอดเงินรวม: totalSumAmount },
      })
    } else {
      exportReportToExcel({
        reportCode: "รายงานเปลี่ยนเช็ค",
        reportTitle: "รายการเอกสารเปลี่ยนหรือแลกเช็ค",
        params: {
          บริษัท: companyFilter === "ALL" ? "ทุกบริษัท" : companyFilter,
          ช่วงวันที่: `${dateFrom || "-"} ถึง ${dateTo || "-"}`,
          จำนวนรายการ: String(documents.length),
        },
        headers: [
          "สถานะ", "เลขที่เอกสาร", "วันที่รายการ", "เลขที่เช็ค",
          "ธนาคาร", "วันครบกำหนด", "รหัสลูกหนี้", "ชื่อลูกหนี้", "ยอดเงิน",
        ],
        rows: documents.map((d) => [
          d.status_label,
          formatDocNo6(d.dn_no),
          d.return_date,
          d.cheque_no,
          `${d.bank_code} — ${d.bank_name}`,
          d.cheque_due_date,
          d.customer_code_formatted,
          d.customer_name,
          d.amount,
        ]),
        summary: { ยอดเงินรวม: totalSumAmount },
      })
    }
  }, [activeTab, cheques, documents, companyFilter, dateFrom, dateTo, totalSumAmount])

  // แป้นพิมพ์ลัด F1, F2, F3, F10, F12
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault()
        router.push("/receipts")
      } else if (e.key === "F12") {
        e.preventDefault()
        if (lookupOpen) setLookupOpen(false)
        else if (selectChequeOpen) setSelectChequeOpen(false)
        else if (saveConfirmOpen) setSaveConfirmOpen(false)
        else if (cancelConfirmOpen) setCancelConfirmOpen(false)
        else if (printOpen) setPrintOpen(false)
        else if (viewMode === "form") setViewMode("list")
      } else if (e.key === "F1" && viewMode === "list") {
        e.preventDefault()
        handleStartNewExchange()
      } else if (e.key === "F2" && viewMode === "list") {
        e.preventDefault()
        setLookupTarget("filterCustomer")
        setLookupOpen(true)
      } else if (e.key === "F10" && viewMode === "form" && formMode !== "view") {
        e.preventDefault()
        if (validateBeforeSave()) setSaveConfirmOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    router, viewMode, formMode, lookupOpen, selectChequeOpen,
    saveConfirmOpen, cancelConfirmOpen, printOpen,
    handleStartNewExchange, validateBeforeSave,
  ])

  const lookupModalConfig = useMemo((): {
    title: string
    items: Arm240LookupItem[]
    showGroup: boolean
  } => {
    if (lookupTarget === "department") {
      return {
        title: "ค้นหารหัสแผนก",
        items: lookups.departments.map((d) => ({ code: d.code, name: d.name })),
        showGroup: false,
      }
    }
    if (lookupTarget === "bank") {
      return {
        title: "ค้นหารหัสธนาคาร",
        items: lookups.banks.map((b) => ({ code: b.code, name: b.name })),
        showGroup: false,
      }
    }
    return {
      title: "ค้นหารหัสลูกหนี้",
      items: customers.map((c) => ({
        code: c.customer_code,
        name: c.customer_name,
        extra: c.address,
        group: c.customer_group,
      })),
      showGroup: true,
    }
  }, [lookupTarget, lookups.departments, lookups.banks, customers])

  return (
    <div className="h-[calc(100vh-4rem)] p-2 sm:p-3 overflow-hidden">
      {viewMode === "list" ? (
        <Arm240ListView
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          lookups={lookups}
          cheques={cheques}
          documents={documents}
          totalCount={totalCount}
          totalSumAmount={totalSumAmount}
          loading={loading}
          listError={listError}
          onClearListError={() => setListError(null)}
          page={page}
          setPage={setPage}
          selectedChequeKey={selectedChequeKey}
          selectedCheque={selectedCheque}
          selectedDocKey={selectedDocKey}
          selectedDoc={selectedDoc}
          onSelectCheque={(r) => {
            setSelectedChequeKey(getChequeKey(r))
            setSelectedCheque(r)
            setListError(null)
          }}
          onDoubleClickCheque={handleExchangeCheque}
          onSelectDoc={(r) => {
            setSelectedDocKey(getDocKey(r))
            setSelectedDoc(r)
            setListError(null)
          }}
          onDoubleClickDoc={handleOpenDocument}
          companyFilter={companyFilter}
          setCompanyFilter={setCompanyFilter}
          branchFilter={branchFilter}
          setBranchFilter={setBranchFilter}
          bankFilter={bankFilter}
          setBankFilter={setBankFilter}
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
            setLookupTarget("filterCustomer")
            setLookupOpen(true)
          }}
          onStartNewExchange={handleStartNewExchange}
          onExchangeSelectedCheque={handleExchangeCheque}
          onOpenSelectedDoc={handleOpenDocument}
          onPrintSelectedDoc={(r) => handleOpenPrint(r.dn_no, r.company_code)}
          onExportSpreadsheet={handleExportSpreadsheet}
          onRefresh={fetchListData}
          onExit={() => router.push("/receipts")}
        />
      ) : (
        <Arm240FormView
          mode={formMode}
          lookups={lookups}
          form={form}
          setForm={setForm}
          saving={saving}
          formError={formError}
          successMessage={successMessage}
          errorField={errorField}
          onClearError={(f) => {
            setFormError(null)
            if (!f || f === errorField) setErrorField(null)
          }}
          onOpenLookup={(t) => {
            if (t === "refCheque") {
              setSelectChequeOpen(true)
            } else {
              setLookupTarget(t)
              setLookupOpen(true)
            }
          }}
          onCustomerBlur={handleCustomerBlur}
          onDepartmentBlur={handleDepartmentBlur}
          onBankBlur={handleBankBlur}
          onRequestSave={() => {
            if (validateBeforeSave()) setSaveConfirmOpen(true)
          }}
          onRequestCancelDoc={() => setCancelConfirmOpen(true)}
          onPrintCurrent={() => {
            if (form.dn_no.trim()) handleOpenPrint(form.dn_no.trim(), form.company_code)
          }}
          onBackToList={() => {
            setViewMode("list")
            setFormError(null)
            setSuccessMessage(null)
          }}
          onExit={() => router.push("/receipts")}
        />
      )}

      <Arm240LookupModal
        open={lookupOpen}
        onOpenChange={setLookupOpen}
        title={lookupModalConfig.title}
        items={lookupModalConfig.items}
        showCustomerGroupFilter={lookupModalConfig.showGroup}
        errorMsg={lookupError}
        onSelect={(item) => {
          if (lookupTarget === "filterCustomer") {
            setCustomerFilter(item.code)
            setPage(1)
          } else if (lookupTarget === "customer") {
            const hit = customers.find((c) => c.customer_code === item.code)
            if (hit) applyCustomerRecord(hit)
          } else if (lookupTarget === "department") {
            setForm((p) => ({ ...p, department_code: item.code, department_name: item.name }))
            setFormError(null)
            setErrorField((prev) => (prev === "department_code" ? null : prev))
          } else if (lookupTarget === "bank") {
            setForm((p) => ({ ...p, bank_code: item.code, bank_name: item.name }))
            setFormError(null)
            setErrorField((prev) => (prev === "bank_code" ? null : prev))
          }
        }}
      />

      <Arm240SelectChequeModal
        open={selectChequeOpen}
        onOpenChange={setSelectChequeOpen}
        cheques={cheques}
        onSelectCheque={(row) => {
          populateFormFromCheque(row)
          setFormError(null)
          setErrorField(null)
        }}
      />

      <Arm240SaveConfirmModal
        open={saveConfirmOpen}
        onOpenChange={setSaveConfirmOpen}
        form={form}
        saving={saving}
        onConfirm={handleConfirmSave}
      />

      <Arm240CancelConfirmModal
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        dnNo={form.dn_no}
        saving={saving}
        onConfirm={handleConfirmCancelDoc}
      />

      <Arm240PrintModal
        open={printOpen}
        onOpenChange={setPrintOpen}
        data={printData}
        refCheque={form.ref_cheque}
      />
    </div>
  )
}
