"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Ban, Check, Edit3, LogOut, Printer, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  App210ChangeFormState,
  App210ChequeItem,
  App210FormState,
  App210GlLine,
  App210Lookups,
  App210SettledInvoice,
  LookupOption,
  formatDocNo6,
  formatMoney,
  getFirstOfMonthDmy,
  getTodayDmy,
} from "./types"
import { App210ListView, ListFilterState } from "./App210ListView"
import { App210HeaderCard } from "./App210HeaderCard"
import { App210DetailTabs, App210TabType } from "./App210DetailTabs"
import { App210ChequePickerModal, App210ConfirmModal, App210LookupModal } from "./App210Modals"
import { App210PrintModal } from "./App210PrintModal"

const API_BASE = "/api/v1/disbursement/app210c"
const PAGE_SIZE = 10

function createEmptyForm(clearDate: string, nextNo = 110001, period = "11/26"): App210FormState {
  return {
    company_code: "99",
    branch_code: "00",
    department: "00",
    fiscal_year: 26,
    period,
    cheque_no: "",
    cheque_date: "",
    cheque_date_num: 0,
    payin_type: "L",
    bank_code: "",
    bank_name: "",
    note_type: "3",
    cheque_status: "E",
    clear_status: "N",
    clear_date: clearDate,
    amount: 0,
    vendor_code: "",
    vendor_name: "",
    payment_voucher_no: null,
    payment_date: "",
    gl_voucher_no: null,
    next_gl_voucher_no: nextNo,
    narrative: "",
  }
}

export default function App210Page() {
  const router = useRouter()
  const [viewMode, setViewMode] = useState<"list" | "form">("list")
  const [activeTab, setActiveTab] = useState<App210TabType>("invoices")

  const [lookups, setLookups] = useState<App210Lookups>({
    companies: [{ code: "99", name: "บ.ระยองอีซูซุเซลส์ จก." }],
    branches: [{ code: "00", name: "สำนักงานใหญ่" }],
    banks: [],
    vendors: [],
    accounts: [],
    next_gl_voucher_no: 110001,
    period: "11/26",
  })

  const [filters, setFilters] = useState<ListFilterState>(() => ({
    company: "99",
    branch: "ALL",
    clearDate: getTodayDmy(),
    payinType: "ALL",
    noteType: "ALL",
    vendorCode: "ALL",
    bankCode: "ALL",
    clearStatus: "ALL",
    dateFrom: getFirstOfMonthDmy(),
    dateTo: getTodayDmy(),
    search: "",
    page: 1,
  }))

  const [items, setItems] = useState<App210ChequeItem[]>([])
  const [pickerCheques, setPickerCheques] = useState<App210ChequeItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [unclearedCount, setUnclearedCount] = useState(0)
  const [clearedCount, setClearedCount] = useState(0)
  const [unclearedAmountSum, setUnclearedAmountSum] = useState(0)
  const [loadingList, setLoadingList] = useState(false)

  const [selectedKeys, setSelectedKeys] = useState<Record<string, App210ChequeItem>>({})
  const [focusedItem, setFocusedItem] = useState<App210ChequeItem | null>(null)
  const [listError, setListError] = useState("")
  const [listSuccess, setListSuccess] = useState("")

  const [form, setForm] = useState<App210FormState>(() => createEmptyForm(getTodayDmy()))
  const [invoices, setInvoices] = useState<App210SettledInvoice[]>([])
  const [glEntries, setGlEntries] = useState<App210GlLine[]>([])
  const [changeForm, setChangeForm] = useState<App210ChangeFormState>({
    cheque_status: "E",
    new_cheque_date: getTodayDmy(),
    new_payin_type: "L",
    new_bank_code: "",
    new_cheque_no: "",
  })

  const [formError, setFormError] = useState("")
  const [errorField, setErrorField] = useState("")
  const [successMsg, setSuccessMsg] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const [lookupModal, setLookupModal] = useState<{
    open: boolean
    title: string
    items: LookupOption[]
    onPick: (item: LookupOption) => void
  }>({ open: false, title: "", items: [], onPick: () => {} })

  const [chequePickerOpen, setChequePickerOpen] = useState(false)
  const [printState, setPrintState] = useState<{ open: boolean; mode: "voucher" | "report" }>({
    open: false,
    mode: "report",
  })

  const [confirmState, setConfirmState] = useState<{
    open: boolean
    action: "batch_clear" | "single_clear" | "change_cheque" | "unclear"
    title: string
    description: string
    details: Array<{ label: string; value: string }>
    confirmLabel: string
    variant: "emerald" | "amber" | "rose"
  }>({
    open: false,
    action: "single_clear",
    title: "",
    description: "",
    details: [],
    confirmLabel: "ยืนยัน",
    variant: "emerald",
  })


  const fetchLookups = useCallback(async (cmp: string, brn: string, clrDt: string) => {
    try {
      const b = brn === "ALL" ? "00" : brn
      const res = await fetch(
        `${API_BASE}/lookups?company=${encodeURIComponent(cmp)}&branch=${encodeURIComponent(b)}&clear_date=${encodeURIComponent(clrDt)}`
      )
      if (!res.ok) return
      const data: App210Lookups = await res.json()
      setLookups(data)
    } catch {
      // ignore network error on initial lookup
    }
  }, [])

  const fetchList = useCallback(async () => {
    setLoadingList(true)
    try {
      const qs = new URLSearchParams({
        page: String(filters.page),
        page_size: String(PAGE_SIZE),
        company: filters.company,
        branch: filters.branch,
        payin_type: filters.payinType,
        note_type: filters.noteType,
        vendor_code: filters.vendorCode,
        bank_code: filters.bankCode,
        clear_status: filters.clearStatus,
      })
      if (filters.dateFrom.trim()) qs.set("date_from", filters.dateFrom.trim())
      if (filters.dateTo.trim()) qs.set("date_to", filters.dateTo.trim())
      if (filters.search.trim()) qs.set("search", filters.search.trim())

      const res = await fetch(`${API_BASE}/cheques?${qs.toString()}`)
      if (!res.ok) throw new Error("ไม่สามารถโหลดรายการเช็คได้")
      const data = await res.json()
      const loaded: App210ChequeItem[] = data.items || []
      setItems(loaded)
      setTotalCount(Number(data.total || 0))
      setTotalPages(Number(data.total_pages || 1))
      setUnclearedCount(Number(data.uncleared_count || 0))
      setClearedCount(Number(data.cleared_count || 0))
      setUnclearedAmountSum(Number(data.uncleared_amount_sum || 0))
      if (loaded.length > 0) {
        setFocusedItem((prev) => loaded.find((x) => x.row_key === prev?.row_key) || loaded[0])
      } else {
        setFocusedItem(null)
      }
    } catch (err) {
      setListError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดรายการ")
    } finally {
      setLoadingList(false)
    }
  }, [filters])

  useEffect(() => {
    fetchLookups(filters.company, filters.branch, filters.clearDate)
  }, [fetchLookups, filters.company, filters.branch, filters.clearDate])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const loadChequeDetail = useCallback(
    async (
      chequeNo: string,
      paymentVoucherNo?: number | null,
      companyCode = "99",
      branchCode = "00",
      clearDateOverride?: string,
      fiscalYear?: number
    ) => {
      setFormError("")
      setErrorField("")
      const clrDt = clearDateOverride || filters.clearDate || getTodayDmy()
      const qs = new URLSearchParams({
        cheque_no: chequeNo.trim(),
        company: companyCode,
        branch: branchCode === "ALL" ? "00" : branchCode,
        clear_date: clrDt,
      })
      if (paymentVoucherNo && paymentVoucherNo > 0) {
        qs.set("payment_voucher_no", String(paymentVoucherNo))
      }
      if (fiscalYear && fiscalYear > 0) {
        qs.set("fiscal_year", String(fiscalYear))
      }
      const res = await fetch(`${API_BASE}/cheques/detail?${qs.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || `ไม่พบข้อมูลเช็คเลขที่ ${chequeNo}`)
        setErrorField("cheque_no")
        return false
      }
      const hdr: App210FormState = data.header
      setForm(hdr)
      setInvoices(data.invoices || [])
      setGlEntries(data.gl_entries || [])
      setChangeForm({
        cheque_status: hdr.cheque_status === "P" ? "E" : (hdr.cheque_status || "E"),
        new_cheque_date: hdr.cheque_date || getTodayDmy(),
        new_payin_type: hdr.payin_type || "L",
        new_bank_code: hdr.bank_code || "",
        new_cheque_no: hdr.cheque_no || "",
      })
      return true
    },
    [filters.clearDate]
  )

  const handleOpenChequePicker = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: "1",
        page_size: "300",
        company: form.company_code || filters.company || "99",
      })
      const res = await fetch(`${API_BASE}/cheques?${qs.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setPickerCheques(data.items || [])
      }
    } catch {
      setPickerCheques(items)
    }
    setChequePickerOpen(true)
  }, [form.company_code, filters.company, items])

  const handleOpenFormDetail = useCallback(
    async (item?: App210ChequeItem, initialTab: App210TabType = "invoices") => {
      setListError("")
      setFormError("")
      setErrorField("")
      setSuccessMsg("")
      setActiveTab(initialTab)
      setViewMode("form")
      const target = item || focusedItem
      if (target) {
        await loadChequeDetail(
          target.cheque_no,
          target.payment_voucher_no,
          target.company_code,
          target.branch_code,
          filters.clearDate,
          target.fiscal_year
        )
      } else {
        setForm(createEmptyForm(filters.clearDate, lookups.next_gl_voucher_no, lookups.period))
        setInvoices([])
        setGlEntries([])
      }
    },
    [focusedItem, filters.clearDate, loadChequeDetail, lookups.next_gl_voucher_no, lookups.period]
  )


  const handleAutoGenerateGl = useCallback(
    async (bankOverride?: string, clearDateOverride?: string) => {
      if (!form.cheque_no) return
      try {
        const res = await fetch(`${API_BASE}/preview-gl`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [
              {
                cheque_no: form.cheque_no,
                payment_voucher_no: form.payment_voucher_no,
                fiscal_year: form.fiscal_year,
                company_code: form.company_code,
                branch_code: form.branch_code,
                bank_code: bankOverride || form.bank_code,
                payin_type: form.payin_type,
              },
            ],
            clear_date: clearDateOverride || form.clear_date,
            company_code: form.company_code,
            branch_code: form.branch_code,
            narrative: form.narrative,
          }),
        })
        if (!res.ok) return
        const data = await res.json()
        if (data.gl_entries) setGlEntries(data.gl_entries)
        if (data.next_gl_voucher_no) {
          setForm((prev) => ({ ...prev, next_gl_voucher_no: data.next_gl_voucher_no }))
        }
      } catch {
        // ignore preview error
      }
    },
    [form]
  )

  const handleRequestBatchClear = useCallback(() => {
    setListError("")
    setListSuccess("")
    const chosen = Object.values(selectedKeys).filter((c) => c.clear_status !== "Y")
    if (chosen.length === 0) {
      setListError("กรุณาเลือกเช็คที่ยังไม่ขึ้นเงินอย่างน้อย 1 ฉบับก่อนกดบันทึกตัดเช็ค")
      return
    }
    if (!filters.clearDate.trim()) {
      setListError("กรุณาระบุวันที่ตัดเช็คขึ้นเงินให้ครบถ้วน")
      setErrorField("clearDate")
      return
    }
    const sumAmt = chosen.reduce((s, r) => s + Number(r.amount || 0), 0)
    setConfirmState({
      open: true,
      action: "batch_clear",
      title: "ยืนยันการบันทึกตัดเช็คขึ้นเงิน",
      description: "ระบบจะบันทึกสถานะขึ้นเงินและออกใบสำคัญลงบัญชีแยกประเภทตามรายเดือน",
      details: [
        { label: "จำนวนเช็คที่เลือก", value: `${chosen.length} ฉบับ` },
        { label: "วันที่ตัดเช็คขึ้นเงิน", value: filters.clearDate },
        { label: "ยอดเงินรวมทั้งสิ้น", value: `${formatMoney(sumAmt)} บาท` },
      ],
      confirmLabel: "ยืนยันบันทึกตัดเช็ค",
      variant: "emerald",
    })
  }, [selectedKeys, filters.clearDate])

  const handleRequestSingleClear = useCallback(() => {
    setFormError("")
    setErrorField("")
    setSuccessMsg("")
    if (!form.cheque_no.trim()) {
      setFormError("กรุณาระบุหรือค้นหาเลขที่เช็คที่ต้องการตัดขึ้นเงิน")
      setErrorField("cheque_no")
      return
    }
    if (form.clear_status === "Y") {
      setFormError(`เช็คเลขที่ ${form.cheque_no} ถูกตัดขึ้นเงินไปแล้ว ไม่สามารถตัดซ้ำได้`)
      return
    }
    if (!form.clear_date.trim()) {
      setFormError("กรุณาระบุวันที่ตัดเช็คขึ้นเงิน")
      setErrorField("clear_date")
      return
    }
    if (!form.bank_code.trim()) {
      setFormError("กรุณาเลือกธนาคารตัดจ่าย")
      setErrorField("bank_code")
      return
    }
    const totDr = glEntries.reduce((s, g) => s + Number(g.debit_amount || 0), 0)
    const totCr = glEntries.reduce((s, g) => s + Number(g.credit_amount || 0), 0)
    if (glEntries.length === 0 || Math.abs(totDr - totCr) > 0.01 || totDr <= 0) {
      setFormError("ยอดเดบิตและเครดิตในแท็บการลงบัญชีแยกประเภทไม่สมดุลกัน กรุณาตรวจสอบ")
      setActiveTab("gl")
      return
    }
    setConfirmState({
      open: true,
      action: "single_clear",
      title: "ยืนยันการตัดเช็คขึ้นเงินและลงบัญชี",
      description: "กรุณาตรวจสอบรายละเอียดก่อนยืนยันบันทึกข้อมูล",
      details: [
        { label: "เลขที่เช็ค", value: form.cheque_no },
        { label: "ผู้รับเงิน / เจ้าหนี้", value: `${form.vendor_code} — ${form.vendor_name}` },
        { label: "วันที่หน้าเช็ค / วันที่ขึ้นเงิน", value: `${form.cheque_date} -> ${form.clear_date}` },
        { label: "เลขที่ใบสำคัญบัญชีที่จะออก", value: formatDocNo6(form.next_gl_voucher_no) },
        { label: "ยอดเงินตามเช็ค", value: `${formatMoney(form.amount)} บาท` },
      ],
      confirmLabel: "ยืนยันตัดเช็คขึ้นเงิน",
      variant: "emerald",
    })
  }, [form, glEntries])

  const handleRequestChangeCheque = useCallback(() => {
    setFormError("")
    setErrorField("")
    setSuccessMsg("")
    if (!form.cheque_no.trim()) {
      setFormError("กรุณาเลือกเช็คที่ต้องการแก้ไขก่อน")
      setErrorField("cheque_no")
      return
    }
    if (form.clear_status === "Y") {
      setFormError("เช็คที่ขึ้นเงินแล้วไม่สามารถแก้ไขข้อมูลได้")
      return
    }
    if (!changeForm.new_cheque_no.trim() || changeForm.new_cheque_no.trim().length > 8) {
      setFormError("กรุณาระบุเลขที่เช็คใหม่ให้ถูกต้อง (ไม่เกิน 8 ตัวอักษร)")
      setErrorField("new_cheque_no")
      return
    }
    if (!changeForm.new_cheque_date.trim()) {
      setFormError("กรุณาระบุวันที่เช็คใหม่")
      setErrorField("new_cheque_date")
      return
    }
    if (!changeForm.new_bank_code.trim()) {
      setFormError("กรุณาเลือกธนาคารใหม่")
      setErrorField("new_bank_code")
      return
    }
    setConfirmState({
      open: true,
      action: "change_cheque",
      title: "ยืนยันการแก้ไขข้อมูลเช็ค",
      description: "ระบบจะปรับปรุงข้อมูลเช็คในทะเบียนเจ้าหนี้และใบสำคัญจ่ายที่อ้างอิง",
      details: [
        { label: "เลขที่เช็คเดิม -> ใหม่", value: `${form.cheque_no} -> ${changeForm.new_cheque_no.trim()}` },
        { label: "วันที่เช็คเดิม -> ใหม่", value: `${form.cheque_date} -> ${changeForm.new_cheque_date}` },
        { label: "ธนาคารเดิม -> ใหม่", value: `${form.bank_code} -> ${changeForm.new_bank_code}` },
      ],
      confirmLabel: "ยืนยันบันทึกการแก้ไข",
      variant: "amber",
    })
  }, [form, changeForm])


  const handleRequestUnclear = useCallback(() => {
    if (!form.cheque_no || form.clear_status !== "Y") return
    setConfirmState({
      open: true,
      action: "unclear",
      title: "ยืนยันการยกเลิกสถานะขึ้นเงิน",
      description: "ระบบจะคืนสถานะเช็คเป็นยังไม่ขึ้นเงิน และยกเลิกใบสำคัญลงบัญชีตัดเช็ค",
      details: [
        { label: "เลขที่เช็ค", value: form.cheque_no },
        { label: "เลขที่ใบสำคัญบัญชีที่ยกเลิก", value: form.gl_voucher_no ? formatDocNo6(form.gl_voucher_no) : "-" },
        { label: "ยอดเงินตามเช็ค", value: `${formatMoney(form.amount)} บาท` },
      ],
      confirmLabel: "ยืนยันยกเลิกสถานะขึ้นเงิน",
      variant: "rose",
    })
  }, [form])

  const executeConfirmedAction = async () => {
    setSubmitting(true)
    try {
      if (confirmState.action === "batch_clear") {
        const chosen = Object.values(selectedKeys).filter((c) => c.clear_status !== "Y")
        const res = await fetch(`${API_BASE}/clear`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: chosen.map((c) => ({
              cheque_no: c.cheque_no,
              payment_voucher_no: c.payment_voucher_no,
              fiscal_year: c.fiscal_year,
              company_code: c.company_code,
              branch_code: c.branch_code,
              bank_code: c.bank_code,
              payin_type: c.payin_type,
            })),
            clear_date: filters.clearDate,
            clear_status: "Y",
            company_code: filters.company,
            branch_code: filters.branch === "ALL" ? "00" : filters.branch,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setListError(data.detail || "ไม่สามารถบันทึกตัดเช็คขึ้นเงินได้")
        } else {
          setListSuccess(data.message || "บันทึกตัดเช็คขึ้นเงินเรียบร้อยแล้ว")
          setSelectedKeys({})
          await fetchList()
          await fetchLookups(filters.company, filters.branch, filters.clearDate)
        }
      } else if (confirmState.action === "single_clear") {
        const res = await fetch(`${API_BASE}/clear`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [
              {
                cheque_no: form.cheque_no,
                payment_voucher_no: form.payment_voucher_no,
                fiscal_year: form.fiscal_year,
                company_code: form.company_code,
                branch_code: form.branch_code,
                bank_code: form.bank_code,
                payin_type: form.payin_type,
              },
            ],
            clear_date: form.clear_date,
            clear_status: "Y",
            company_code: form.company_code,
            branch_code: form.branch_code,
            payin_type: form.payin_type,
            bank_code: form.bank_code,
            narrative: form.narrative,
            gl_entries: glEntries,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setFormError(data.detail || "ไม่สามารถบันทึกตัดเช็คขึ้นเงินได้")
        } else {
          setSuccessMsg(data.message || "บันทึกตัดเช็คขึ้นเงินเรียบร้อยแล้ว")
          await loadChequeDetail(form.cheque_no, form.payment_voucher_no, form.company_code, form.branch_code, form.clear_date, form.fiscal_year)
          await fetchList()
          await fetchLookups(form.company_code, form.branch_code, form.clear_date)
        }
      } else if (confirmState.action === "change_cheque") {
        const res = await fetch(`${API_BASE}/change-cheque`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fiscal_year: form.fiscal_year,
            company_code: form.company_code,
            branch_code: form.branch_code,
            payment_voucher_no: form.payment_voucher_no,
            old_cheque_no: form.cheque_no,
            old_bank_code: form.bank_code,
            cheque_status: changeForm.cheque_status,
            new_cheque_date: changeForm.new_cheque_date,
            new_payin_type: changeForm.new_payin_type,
            new_bank_code: changeForm.new_bank_code,
            new_cheque_no: changeForm.new_cheque_no.trim(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setFormError(data.detail || "ไม่สามารถแก้ไขข้อมูลเช็คได้")
        } else {
          setSuccessMsg(data.message || "แก้ไขข้อมูลเช็คเรียบร้อยแล้ว")
          await loadChequeDetail(
            changeForm.new_cheque_no.trim(),
            form.payment_voucher_no,
            form.company_code,
            form.branch_code,
            form.clear_date,
            form.fiscal_year
          )
          await fetchList()
        }
      } else if (confirmState.action === "unclear") {
        const res = await fetch(`${API_BASE}/clear`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: [
              {
                cheque_no: form.cheque_no,
                payment_voucher_no: form.payment_voucher_no,
                fiscal_year: form.fiscal_year,
                company_code: form.company_code,
                branch_code: form.branch_code,
              },
            ],
            clear_date: form.clear_date,
            clear_status: "N",
            company_code: form.company_code,
            branch_code: form.branch_code,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          setFormError(data.detail || "ไม่สามารถยกเลิกสถานะขึ้นเงินได้")
        } else {
          setSuccessMsg(data.message || "ยกเลิกสถานะขึ้นเงินเรียบร้อยแล้ว")
          await loadChequeDetail(form.cheque_no, form.payment_voucher_no, form.company_code, form.branch_code, filters.clearDate, form.fiscal_year)
          await fetchList()
        }
      }
    } finally {
      setSubmitting(false)
      setConfirmState((prev) => ({ ...prev, open: false }))
    }
  }


  const handleExportCsv = useCallback(() => {
    const headers = [
      "ลำดับ",
      "สถานะ",
      "เลขที่เช็ค",
      "วันที่เช็ค",
      "รหัสธนาคาร",
      "ชื่อธนาคาร",
      "ชนิดนำฝาก",
      "ใบสำคัญจ่าย",
      "วันที่ใบจ่าย",
      "รหัสผู้ขาย",
      "ชื่อผู้รับเงิน",
      "ยอดเงินตามเช็ค",
      "วันที่ขึ้นเงิน",
      "ใบสำคัญบัญชี",
    ]
    const csvRows = [
      headers.join(","),
      ...items.map((it, idx) =>
        [
          idx + 1,
          `"${it.status_label}"`,
          `"${it.cheque_no}"`,
          `"${it.cheque_date}"`,
          `"${it.bank_code}"`,
          `"${it.bank_name.replace(/"/g, '""')}"`,
          `"${it.payin_type === "U" ? "ข้ามเขต" : "ในเขต"}"`,
          `"${it.payment_voucher_no ? formatDocNo6(it.payment_voucher_no) : ""}"`,
          `"${it.payment_date}"`,
          `"${it.vendor_code}"`,
          `"${it.vendor_name.replace(/"/g, '""')}"`,
          it.amount.toFixed(2),
          `"${it.clear_date}"`,
          `"${it.gl_voucher_no ? formatDocNo6(it.gl_voucher_no) : ""}"`,
        ].join(",")
      ),
    ]
    const blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `รายงานเช็คตัดจ่าย_${getTodayDmy().replace(/\//g, "")}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }, [items])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lookupModal.open || chequePickerOpen || confirmState.open || printState.open) return
      if (e.key === "F1") {
        e.preventDefault()
        if (viewMode === "list") handleRequestBatchClear()
        else if (activeTab === "change") handleRequestChangeCheque()
        else handleRequestSingleClear()
      } else if (e.key === "F2") {
        e.preventDefault()
        if (viewMode === "list") handleOpenFormDetail(focusedItem || undefined, "change")
        else setActiveTab("change")
      } else if (e.key === "F3") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else router.push("/disbursement")
      } else if (e.key === "F4") {
        e.preventDefault()
        if (viewMode === "form") handleOpenChequePicker()
      } else if (e.key === "F5") {
        e.preventDefault()
        if (viewMode === "list") handleOpenFormDetail(focusedItem || undefined, "invoices")
      } else if (e.key === "F8") {
        e.preventDefault()
        setPrintState({ open: true, mode: viewMode === "form" && form.cheque_no ? "voucher" : "report" })
      } else if (e.key === "F12") {
        e.preventDefault()
        if (viewMode === "form") setViewMode("list")
        else fetchList()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    viewMode,
    activeTab,
    lookupModal.open,
    chequePickerOpen,
    confirmState.open,
    printState.open,
    focusedItem,
    form.cheque_no,
    handleRequestBatchClear,
    handleRequestSingleClear,
    handleRequestChangeCheque,
    handleOpenFormDetail,
    handleOpenChequePicker,
    fetchList,
    router,
  ])

  const companyLabel = useMemo(() => {
    const code = viewMode === "form" ? form.company_code : filters.company
    const found = lookups.companies.find((c) => c.code === code)
    return found ? `${found.code} — ${found.name}` : `${code} — บ.ระยองอีซูซุเซลส์ จก.`
  }, [viewMode, form.company_code, filters.company, lookups.companies])

  const branchLabel = useMemo(() => {
    const code = viewMode === "form" ? form.branch_code : filters.branch
    if (code === "ALL") return "ทุกสาขา"
    const found = lookups.branches.find((b) => b.code === code)
    return found ? `${found.code} — ${found.name}` : `${code} — สำนักงานใหญ่`
  }, [viewMode, form.branch_code, filters.branch, lookups.branches])

  const printReportItems = useMemo(() => {
    const sel = Object.values(selectedKeys)
    return sel.length > 0 ? sel : items
  }, [selectedKeys, items])

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)] bg-slate-50 dark:bg-slate-950">
      {viewMode === "list" ? (
        <App210ListView
          items={items}
          totalCount={totalCount}
          totalPages={totalPages}
          pageSize={PAGE_SIZE}
          unclearedCount={unclearedCount}
          clearedCount={clearedCount}
          unclearedAmountSum={unclearedAmountSum}
          loading={loadingList}
          lookups={lookups}
          filters={filters}
          selectedKeys={selectedKeys}
          focusedItem={focusedItem}
          listError={listError}
          errorField={errorField}
          listSuccess={listSuccess}
          onFilterChange={(patch) => {
            setListError("")
            setErrorField("")
            setFilters((prev) => ({ ...prev, ...patch }))
          }}
          onToggleSelect={(item) => {
            if (item.clear_status === "Y") return
            setSelectedKeys((prev) => {
              const next = { ...prev }
              if (next[item.row_key]) delete next[item.row_key]
              else next[item.row_key] = item
              return next
            })
          }}
          onSelectAllPageUncleared={() => {
            setSelectedKeys((prev) => {
              const next = { ...prev }
              items.forEach((it) => {
                if (it.clear_status !== "Y") next[it.row_key] = it
              })
              return next
            })
          }}
          onClearSelection={() => setSelectedKeys({})}
          onFocusItem={setFocusedItem}
          onOpenVendorLookup={() =>
            setLookupModal({
              open: true,
              title: "ค้นหารหัสผู้จำหน่าย / เจ้าหนี้",
              items: lookups.vendors,
              onPick: (it) => setFilters((prev) => ({ ...prev, vendorCode: it.code, page: 1 })),
            })
          }
          onOpenBankLookup={() =>
            setLookupModal({
              open: true,
              title: "ค้นหารหัสธนาคาร",
              items: lookups.banks,
              onPick: (it) => setFilters((prev) => ({ ...prev, bankCode: it.code, page: 1 })),
            })
          }
          onBatchClear={handleRequestBatchClear}
          onOpenFormDetail={handleOpenFormDetail}
          onOpenPrintReport={() => setPrintState({ open: true, mode: "report" })}
          onExportCsv={handleExportCsv}
          onRefresh={fetchList}
          onExit={() => router.push("/disbursement")}
        />
      ) : (
        <div className="flex flex-col flex-1 min-h-[calc(100vh-3.5rem)]">
          {/* แถบหัวหน้าจอโหมดรายละเอียด (ไม่มีปุ่มคำสั่งบนหัวหน้าจอ) */}
          <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
                ตัดเช็คที่ถึงกำหนดขึ้นเงิน — รายละเอียดและการลงบัญชี
              </h1>
              <p className="text-xs text-slate-500">
                ตรวจสอบใบกำกับภาษีอ้างอิง บันทึกตัดเช็คขึ้นเงิน ออกใบสำคัญลงบัญชีแยกประเภท และแก้ไขข้อมูลเช็ค
              </p>
            </div>
            <Badge
              variant="outline"
              className={
                form.clear_status === "Y"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 font-semibold"
                  : "bg-amber-50 text-amber-700 border-amber-200 font-semibold"
              }
            >
              {form.clear_status === "Y"
                ? `สถานะ: ขึ้นเงินแล้ว${form.gl_voucher_no ? ` (ใบสำคัญบัญชี #${formatDocNo6(form.gl_voucher_no)})` : ""}`
                : "สถานะ: รอตัดเช็คขึ้นเงิน"}
            </Badge>
          </div>


          <div className="flex-1 p-3 space-y-3 overflow-auto">
            <App210HeaderCard
              form={form}
              lookups={lookups}
              formError={formError}
              errorField={errorField}
              successMsg={successMsg}
              onChange={(patch) => {
                setFormError("")
                setErrorField("")
                setForm((prev) => ({ ...prev, ...patch }))
                if (patch.bank_code && form.clear_status !== "Y") {
                  handleAutoGenerateGl(patch.bank_code, form.clear_date)
                }
              }}
              onClearDateChange={async (val) => {
                setFormError("")
                setErrorField("")
                setForm((prev) => ({ ...prev, clear_date: val }))
                try {
                  const res = await fetch(
                    `${API_BASE}/next-voucher-no?company=${encodeURIComponent(form.company_code)}&branch=${encodeURIComponent(form.branch_code)}&clear_date=${encodeURIComponent(val)}`
                  )
                  if (res.ok) {
                    const d = await res.json()
                    setForm((prev) => ({
                      ...prev,
                      clear_date: val,
                      next_gl_voucher_no: d.next_gl_voucher_no || prev.next_gl_voucher_no,
                      period: d.period || prev.period,
                    }))
                  }
                } catch {
                  // ignore
                }
              }}
              onChequeLookupSubmit={(cno) =>
                loadChequeDetail(cno, undefined, form.company_code, form.branch_code, form.clear_date)
              }
              onOpenChequePicker={handleOpenChequePicker}
              onOpenBankLookup={() =>
                setLookupModal({
                  open: true,
                  title: "เลือกธนาคารตัดจ่าย",
                  items: lookups.banks,
                  onPick: (it) => {
                    setForm((prev) => ({ ...prev, bank_code: it.code, bank_name: it.name }))
                    handleAutoGenerateGl(it.code, form.clear_date)
                  },
                })
              }
              onOpenBranchLookup={() =>
                setLookupModal({
                  open: true,
                  title: "เลือกสาขา",
                  items: lookups.branches,
                  onPick: (it) => setForm((prev) => ({ ...prev, branch_code: it.code })),
                })
              }
            />

            <App210DetailTabs
              activeTab={activeTab}
              onTabChange={setActiveTab}
              form={form}
              lookups={lookups}
              invoices={invoices}
              glEntries={glEntries}
              changeForm={changeForm}
              errorField={errorField}
              onUpdateGlLine={(idx, patch) =>
                setGlEntries((prev) => prev.map((g, i) => (i === idx ? { ...g, ...patch } : g)))
              }
              onAddGlLine={() =>
                setGlEntries((prev) => [
                  ...prev,
                  {
                    seq_no: prev.length + 1,
                    prefix_code: prev[0]?.prefix_code || `${form.branch_code}${form.department || "00"}`,
                    account_code: "",
                    account_name: "",
                    cheque_no: form.cheque_no,
                    debit_amount: 0,
                    credit_amount: 0,
                    narrative: form.narrative,
                  },
                ])
              }
              onRemoveGlLine={(idx) =>
                setGlEntries((prev) => prev.filter((_, i) => i !== idx).map((g, i) => ({ ...g, seq_no: i + 1 })))
              }
              onAutoGenerateGl={() => handleAutoGenerateGl(form.bank_code, form.clear_date)}
              onOpenAccountLookup={(idx) =>
                setLookupModal({
                  open: true,
                  title: "ค้นหารหัสบัญชีแยกประเภท",
                  items: lookups.accounts,
                  onPick: (it) =>
                    setGlEntries((prev) =>
                      prev.map((g, i) => (i === idx ? { ...g, account_code: it.code, account_name: it.name } : g))
                    ),
                })
              }
              onChangeFormUpdate={(patch) => {
                setFormError("")
                setErrorField("")
                setChangeForm((prev) => ({ ...prev, ...patch }))
              }}
              onOpenChangeBankLookup={() =>
                setLookupModal({
                  open: true,
                  title: "เลือกธนาคารใหม่ของเช็ค",
                  items: lookups.banks,
                  onPick: (it) => setChangeForm((prev) => ({ ...prev, new_bank_code: it.code })),
                })
              }
            />
          </div>

          {/* แถบปุ่มคำสั่งด้านล่างโหมดรายละเอียด (บรรทัดเดียว ปุ่ม ออก (F3) อยู่ขวาสุดเสมอ) */}
          <div className="sticky bottom-0 z-10 px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              {form.clear_status !== "Y" && activeTab !== "change" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleRequestSingleClear}
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" /> ยืนยันตัดเช็คขึ้นเงิน (F1)
                </Button>
              )}

              {form.clear_status !== "Y" && activeTab === "change" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleRequestChangeCheque}
                  className="h-8 text-xs bg-amber-600 hover:bg-amber-700 text-white font-semibold gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" /> บันทึกแก้ไขข้อมูลเช็ค (F1)
                </Button>
              )}

              {form.clear_status === "Y" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRequestUnclear}
                  className="h-8 text-xs gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50"
                >
                  <Ban className="w-3.5 h-3.5" /> ยกเลิกสถานะขึ้นเงิน
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenChequePicker}
                className="h-8 text-xs gap-1.5 text-blue-700 border-blue-200 hover:bg-blue-50"
              >
                <Search className="w-3.5 h-3.5" /> เลือกเช็คใบอื่น (F4)
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrintState({ open: true, mode: form.cheque_no ? "voucher" : "report" })}
                className="h-8 text-xs gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> พิมพ์ใบสำคัญตัดเช็ค (F8)
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode("list")}
                className="h-8 text-xs gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> ย้อนกลับหน้ารายการ (F12)
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setViewMode("list")}
              className="h-8 text-xs gap-1.5 text-rose-700 border-rose-200 hover:bg-rose-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" /> ออก (F3)
            </Button>
          </div>
        </div>
      )}

      <App210LookupModal
        open={lookupModal.open}
        title={lookupModal.title}
        items={lookupModal.items}
        onClose={() => setLookupModal((prev) => ({ ...prev, open: false }))}
        onPick={lookupModal.onPick}
      />

      <App210ChequePickerModal
        open={chequePickerOpen}
        items={pickerCheques}
        onClose={() => setChequePickerOpen(false)}
        onPick={(it) => {
          loadChequeDetail(it.cheque_no, it.payment_voucher_no, it.company_code, it.branch_code, form.clear_date, it.fiscal_year)
        }}
      />

      <App210ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        details={confirmState.details}
        confirmLabel={confirmState.confirmLabel}
        variant={confirmState.variant}
        submitting={submitting}
        onClose={() => setConfirmState((prev) => ({ ...prev, open: false }))}
        onConfirm={executeConfirmedAction}
      />

      <App210PrintModal
        open={printState.open}
        mode={printState.mode}
        companyLabel={companyLabel}
        branchLabel={branchLabel}
        form={form}
        invoices={invoices}
        glEntries={glEntries}
        reportItems={printReportItems}
        dateFrom={filters.dateFrom}
        dateTo={filters.dateTo}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  )
}
