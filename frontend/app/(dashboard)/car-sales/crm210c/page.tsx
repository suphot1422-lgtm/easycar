"use client"

import React, { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Car,
  Plus,
  LogOut,
  Printer,
  Edit3,
  Eye,
  XCircle,
  Save,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { useNavigationGuard } from "@/lib/navigation-guard"
import {
  CarOrderListItem,
  Crm210FormState,
  LookupOption,
  createEmptyAccessory,
  createInitialFormState,
  getFirstDayOfMonthDDMMYY,
  getTodayDDMMYY,
} from "./types"
import { Crm210FilterBar } from "./Crm210FilterBar"
import { Crm210HeaderCard } from "./Crm210HeaderCard"
import { Crm210DetailTabs } from "./Crm210DetailTabs"
import { Crm210LookupModal, Crm210CancelModal, LookupModalKind } from "./Crm210Modals"
import { Crm210PrintModal } from "./Crm210PrintModal"

const PAGE_SIZE = 10

export default function Crm210cPage() {
  const router = useRouter()
  const { setActiveProgram, clearGuard } = useNavigationGuard()

  // Screen mode: "list" (Screen 1) | "form" (Screen 2)
  const [screen, setScreen] = useState<"list" | "form">("list")
  const [formMode, setFormMode] = useState<"create" | "edit" | "view">("create")

  // Lookups
  const [companies, setCompanies] = useState<LookupOption[]>([])
  const [branches, setBranches] = useState<LookupOption[]>([])
  const [departments, setDepartments] = useState<LookupOption[]>([])

  // Screen 1 Filters & Data
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("00")
  const [departmentCode, setDepartmentCode] = useState("ALL")
  const [dateFrom, setDateFrom] = useState(getFirstDayOfMonthDDMMYY())
  const [dateTo, setDateTo] = useState(getTodayDDMMYY())
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionModeFilter, setActionModeFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [loadingList, setLoadingList] = useState(false)
  const [items, setItems] = useState<CarOrderListItem[]>([])
  const [total, setTotal] = useState(0)
  const [totalNetAmount, setTotalNetAmount] = useState(0)
  const [toastMsg, setToastMsg] = useState("")

  // Screen 2 Form State
  const [form, setForm] = useState<Crm210FormState>(() => createInitialFormState("99", "00", "00"))
  const [nextOrderNo, setNextOrderNo] = useState(0)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState("")
  const [invalidField, setInvalidField] = useState("")
  const [autoPrintAfterSave, setAutoPrintAfterSave] = useState(false)

  // Modals
  const [lookupKind, setLookupKind] = useState<LookupModalKind>(null)
  const [accRowIndex, setAccRowIndex] = useState(0)
  const [expRowIndex, setExpRowIndex] = useState(0)
  const [cancelTargetOrder, setCancelTargetOrder] = useState<{
    order_no: number
    year?: number
    company_code?: string
    branch_code?: string
  } | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const [printOpen, setPrintOpen] = useState(false)
  const [printData, setPrintData] = useState<Crm210FormState | null>(null)

  useEffect(() => {
    setActiveProgram({ code: "CRM210C", title: "บันทึก/แก้ไข ใบขอซื้อรถยนต์" })
    return () => clearGuard()
  }, [setActiveProgram, clearGuard])

  // Load initial dropdowns
  useEffect(() => {
    const loadLookups = async () => {
      try {
        const [mRes, dRes] = await Promise.all([
          fetch("/api/v1/car/master-lookups?company_code=ALL"),
          fetch("/api/car/lookups/departments"),
        ])
        if (mRes.ok) {
          const md = await mRes.json()
          if (Array.isArray(md?.CM)) {
            setCompanies(md.CM.map((c: { code: string; name: string }) => ({ code: c.code, name: c.name })))
          }
          if (Array.isArray(md?.BN)) {
            setBranches(md.BN.map((b: { code: string; name: string }) => ({ code: b.code, name: b.name })))
          }
        }
        if (dRes.ok) {
          const dd = await dRes.json()
          setDepartments(Array.isArray(dd) ? dd : [])
        }
      } catch {
        // ignore lookup load errors
      }
    }
    loadLookups()
  }, [])

  const fetchOrders = useCallback(async () => {
    setLoadingList(true)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        department_code: departmentCode,
        status: statusFilter,
        action_mode: actionModeFilter,
        date_from: dateFrom,
        date_to: dateTo,
        search: search.trim(),
        page: String(page),
        limit: String(PAGE_SIZE),
      })
      const res = await fetch(`/api/car/crm210c/orders?${qs.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
        setTotalNetAmount(data.total_net_amount || 0)
      }
    } finally {
      setLoadingList(false)
    }
  }, [companyCode, branchCode, departmentCode, statusFilter, actionModeFilter, dateFrom, dateTo, search, page])

  useEffect(() => {
    if (screen !== "list") return
    const timer = setTimeout(() => {
      fetchOrders()
    }, 180)
    return () => clearTimeout(timer)
  }, [screen, fetchOrders])

  const openCreateForm = useCallback(async () => {
    const cmp = companyCode === "ALL" ? "99" : companyCode
    const brn = branchCode === "ALL" ? "00" : branchCode
    const dep = departmentCode === "ALL" ? "00" : departmentCode
    const init = createInitialFormState(cmp, brn, dep)
    setForm(init)
    setFormError("")
    setInvalidField("")
    setFormMode("create")
    setScreen("form")
    try {
      const res = await fetch(
        `/api/car/crm210c/orders/next-no?company_code=${encodeURIComponent(cmp)}&branch_code=${encodeURIComponent(brn)}&order_date=${encodeURIComponent(init.order_date)}`
      )
      if (res.ok) {
        const data = await res.json()
        setNextOrderNo(data.next_order_no || 0)
      }
    } catch {
      setNextOrderNo(0)
    }
  }, [companyCode, branchCode, departmentCode])

  const buildKeyQuery = (ref?: { year?: number; company_code?: string; branch_code?: string }) => {
    const q = new URLSearchParams()
    if (ref?.year) q.set("year", String(ref.year))
    if (ref?.company_code) q.set("company_code", ref.company_code)
    if (ref?.branch_code) q.set("branch_code", ref.branch_code)
    const s = q.toString()
    return s ? `?${s}` : ""
  }

  const openOrderDetail = async (
    orderNo: number,
    mode: "edit" | "view",
    ref?: { year?: number; company_code?: string; branch_code?: string }
  ) => {
    setFormError("")
    setInvalidField("")
    const res = await fetch(`/api/car/crm210c/orders/${orderNo}${buildKeyQuery(ref)}`)
    if (!res.ok) return
    const d = await res.json()
    const mapped: Crm210FormState = {
      ...createInitialFormState(d.company_code, d.branch_code, d.department_code),
      ...d,
      customer_type: d.customer_type === "2" ? "2" : "1",
      sale_type: d.sale_type === "F" ? "F" : "S",
      vat_included: d.vat_included === "N" ? "N" : "Y",
      narration_lines:
        Array.isArray(d.narration_lines) && d.narration_lines.length === 6
          ? d.narration_lines
          : ["", "", "", "", "", ""],
      accessories:
        Array.isArray(d.accessories) && d.accessories.length > 0
          ? d.accessories
          : [createEmptyAccessory()],
      expenses: Array.isArray(d.expenses) ? d.expenses : [],
    }
    setForm(mapped)
    setFormMode(mode === "edit" && d.is_editable ? "edit" : "view")
    setScreen("form")
  }

  const openPrintPreview = async (
    orderNo: number,
    ref?: { year?: number; company_code?: string; branch_code?: string }
  ) => {
    const res = await fetch(`/api/car/crm210c/orders/${orderNo}${buildKeyQuery(ref)}`)
    if (!res.ok) return
    const d = await res.json()
    setPrintData(d)
    setPrintOpen(true)
  }

  const handleSave = useCallback(async () => {
    setFormError("")
    setInvalidField("")
    if (!form.order_date.trim()) {
      setFormError("กรุณาระบุวันที่เอกสาร")
      setInvalidField("order_date")
      return
    }
    if (!form.customer_code.trim()) {
      setFormError("กรุณาเลือกลูกค้าก่อนบันทึก")
      setInvalidField("customer_code")
      return
    }
    if (!form.model_code.trim()) {
      setFormError("กรุณาเลือกแบบรุ่นรถยนต์ก่อนบันทึก")
      setInvalidField("model_code")
      return
    }

    setSaving(true)
    try {
      const payload = {
        ...form,
        accessories: form.accessories.filter((a) => a.item_name.trim() || a.item_code.trim()),
        expenses: form.expenses.filter((e) => e.expense_code.trim()),
      }
      const isEdit = formMode === "edit" && form.order_no > 0
      const editRef = {
        year: form.order_year,
        company_code: form.company_code,
        branch_code: form.branch_code,
      }
      const url = isEdit
        ? `/api/car/crm210c/orders/${form.order_no}${buildKeyQuery(editRef)}`
        : "/api/car/crm210c/orders"
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบอีกครั้ง")
        return
      }
      const savedNo = data.order_no || form.order_no
      setToastMsg(data.message || `บันทึกใบขอซื้อรถยนต์เลขที่ ${String(savedNo).padStart(6, "0")} เรียบร้อยแล้ว`)
      setScreen("list")
      setPage(1)
      await fetchOrders()
      if (autoPrintAfterSave && savedNo) {
        await openPrintPreview(savedNo, {
          year: data.order_year || form.order_year,
          company_code: data.company_code || form.company_code,
          branch_code: data.branch_code || form.branch_code,
        })
      }
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setSaving(false)
    }
  }, [form, formMode, autoPrintAfterSave, fetchOrders])

  const handleConfirmCancel = async () => {
    if (cancelTargetOrder === null) return
    setCancelling(true)
    setCancelError("")
    try {
      const res = await fetch(
        `/api/car/crm210c/orders/${cancelTargetOrder.order_no}/cancel${buildKeyQuery(cancelTargetOrder)}`,
        {
          method: "POST",
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCancelError(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        return
      }
      setToastMsg(data.message || "ยกเลิกใบขอซื้อรถยนต์เรียบร้อยแล้ว")
      setCancelTargetOrder(null)
      await fetchOrders()
    } catch {
      setCancelError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setCancelling(false)
    }
  }

  // F-Keys: F1, F3, F10, F12
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault()
        if (screen === "list") openCreateForm()
      } else if (e.key === "F3") {
        e.preventDefault()
        clearGuard()
        router.push("/car-sales")
      } else if (e.key === "F10") {
        e.preventDefault()
        if (screen === "form" && formMode !== "view" && !saving) handleSave()
      } else if (e.key === "F12") {
        e.preventDefault()
        if (screen === "form") setScreen("list")
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [screen, formMode, saving, openCreateForm, handleSave, clearGuard, router])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full overflow-hidden px-3 py-1.5 gap-1.5 bg-slate-50/50 dark:bg-slate-950">
      {/* Top Clean Thai Header — Single Compact Line */}
      <div className="shrink-0 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Car className="w-3.5 h-3.5" />
          </div>
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap leading-none">
            บันทึก/แก้ไข ใบขอซื้อรถยนต์
          </h1>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
            ระบบขายรถยนต์ — บันทึกใบขอซื้อรถยนต์ การจองเลขตัวถัง และเงื่อนไขการเงิน
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {screen === "form" && (
            <span className="text-xs font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
              เลขที่ใบขอซื้อ:{" "}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formMode === "edit"
                  ? String(form.order_no).padStart(6, "0")
                  : nextOrderNo > 0
                    ? String(nextOrderNo).padStart(6, "0")
                    : "รันอัตโนมัติ"}
              </strong>
            </span>
          )}
          {toastMsg && (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-700 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{toastMsg}</span>
              <button type="button" onClick={() => setToastMsg("")} className="ml-1 text-emerald-500 hover:text-emerald-800">
                ×
              </button>
            </div>
          )}
        </div>
      </div>

      {screen === "list" ? (
        <>
          <Crm210FilterBar
            companies={companies}
            branches={branches}
            departments={departments}
            companyCode={companyCode}
            branchCode={branchCode}
            departmentCode={departmentCode}
            dateFrom={dateFrom}
            dateTo={dateTo}
            statusFilter={statusFilter}
            actionModeFilter={actionModeFilter}
            search={search}
            onCompanyChange={(v) => { setCompanyCode(v); setPage(1) }}
            onBranchChange={(v) => { setBranchCode(v); setPage(1) }}
            onDepartmentChange={(v) => { setDepartmentCode(v); setPage(1) }}
            onDateFromChange={(v) => { setDateFrom(v); setPage(1) }}
            onDateToChange={(v) => { setDateTo(v); setPage(1) }}
            onStatusChange={(v) => { setStatusFilter(v); setPage(1) }}
            onActionModeChange={(v) => { setActionModeFilter(v); setPage(1) }}
            onSearchChange={(v) => { setSearch(v); setPage(1) }}
          />

          {/* Screen 1 Table */}
          <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-10 text-center font-bold">#</TableHead>
                  <TableHead className="w-20 text-center font-bold">สถานะ</TableHead>
                  <TableHead className="w-24 font-bold">เลขที่ใบขอซื้อ</TableHead>
                  <TableHead className="w-20 text-center font-bold">วันที่</TableHead>
                  <TableHead className="font-bold">ลูกค้า</TableHead>
                  <TableHead className="font-bold">แบบรถ / สี / เลขตัวถัง</TableHead>
                  <TableHead className="w-20 text-center font-bold">ประเภท</TableHead>
                  <TableHead className="w-28 text-right font-bold">ยอดสุทธิ</TableHead>
                  <TableHead className="w-24 text-center font-bold">อนุมัติ</TableHead>
                  <TableHead className="w-40 text-center font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingList ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-8 text-slate-400">
                      กำลังโหลดข้อมูลใบขอซื้อรถยนต์...
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center py-8 text-slate-400">
                      ไม่พบข้อมูลใบขอซื้อรถยนต์ตามเงื่อนไขที่เลือก
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((it, idx) => {
                    const isCancelled = it.status === "I" || it.status === "C"
                    return (
                      <TableRow
                        key={`${it.order_year || 0}-${it.company_code}-${it.branch_code}-${it.order_no}`}
                        onDoubleClick={() =>
                          openOrderDetail(it.order_no, it.is_editable ? "edit" : "view", {
                            year: it.order_year,
                            company_code: it.company_code,
                            branch_code: it.branch_code,
                          })
                        }
                        className={`cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/70 ${
                          isCancelled ? "bg-rose-50/50 dark:bg-rose-950/20 text-slate-400" : ""
                        }`}
                      >
                        <TableCell className="text-center font-mono">
                          {(page - 1) * PAGE_SIZE + idx + 1}
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              isCancelled
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                            }`}
                          >
                            {isCancelled ? "ยกเลิก" : "ปกติ"}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono font-bold text-blue-700 dark:text-blue-400">
                          {String(it.order_no).padStart(6, "0")}
                        </TableCell>
                        <TableCell className="text-center font-mono">{it.order_date_formatted}</TableCell>
                        <TableCell>
                          <div className="font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[220px]">
                            {it.customer_name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">{it.customer_code}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold truncate max-w-[240px]">
                            {it.model_name || it.model_code}
                            {it.color_name ? ` · ${it.color_name}` : ""}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {it.chassis_no ? `คัสซี: ${it.chassis_no}` : "ยังไม่ระบุเลขตัวถัง"}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          {it.sale_type === "F" ? "ไฟแนนซ์" : "เงินสด"}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold">
                          {formatCurrency(it.net_amount)}
                        </TableCell>
                        <TableCell className="text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              it.is_approved
                                ? "bg-blue-100 text-blue-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {it.is_approved ? "อนุมัติแล้ว" : "รออนุมัติ"}
                          </span>
                        </TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-center gap-1">
                            {it.is_editable ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openOrderDetail(it.order_no, "edit", {
                                    year: it.order_year,
                                    company_code: it.company_code,
                                    branch_code: it.branch_code,
                                  })
                                }
                                className="h-6 px-2 text-[11px]"
                              >
                                <Edit3 className="w-3 h-3 mr-1" />
                                แก้ไข
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  openOrderDetail(it.order_no, "view", {
                                    year: it.order_year,
                                    company_code: it.company_code,
                                    branch_code: it.branch_code,
                                  })
                                }
                                className="h-6 px-2 text-[11px]"
                              >
                                <Eye className="w-3 h-3 mr-1" />
                                ดูข้อมูล
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                openPrintPreview(it.order_no, {
                                  year: it.order_year,
                                  company_code: it.company_code,
                                  branch_code: it.branch_code,
                                })
                              }
                              className="h-6 px-1.5 text-[11px]"
                              title="พิมพ์ใบขอซื้อ"
                            >
                              <Printer className="w-3 h-3" />
                            </Button>
                            {it.is_cancellable && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setCancelError("")
                                  setCancelTargetOrder({
                                    order_no: it.order_no,
                                    year: it.order_year,
                                    company_code: it.company_code,
                                    branch_code: it.branch_code,
                                  })
                                }}
                                className="h-6 px-1.5 text-[11px] text-rose-600 border-rose-200 hover:bg-rose-50"
                                title="ยกเลิกเอกสาร"
                              >
                                <XCircle className="w-3 h-3" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Screen 1: 2-Tier Pinned Footer */}
          <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-2 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <div className="flex items-center gap-4">
                <span className="text-slate-600 dark:text-slate-300">
                  ทั้งหมด <strong className="font-mono">{total}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว)
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  ยอดรวมสะสม{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(totalNetAmount)}
                  </strong>{" "}
                  บาท
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-6 px-2 text-xs"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="font-mono">
                  หน้า {page} / {totalPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-6 px-2 text-xs"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                onClick={openCreateForm}
                className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                + เพิ่มใบขอซื้อรถยนต์ (F1)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  clearGuard()
                  router.push("/car-sales")
                }}
                className="h-8 px-3 text-xs"
              >
                <LogOut className="w-3.5 h-3.5 mr-1" />
                ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Screen 2: Header Card + Detail Tabs + Pinned Footer */}
          <Crm210HeaderCard
            form={form}
            isEdit={formMode === "edit"}
            isReadOnly={formMode === "view"}
            nextOrderNo={nextOrderNo}
            companies={companies}
            branches={branches}
            departments={departments}
            formError={formError}
            invalidField={invalidField}
            onChange={(patch, clearField) => {
              setForm((prev) => ({ ...prev, ...patch }))
              if (clearField && invalidField === clearField) {
                setInvalidField("")
                setFormError("")
              }
            }}
            onOpenCustomerModal={() => setLookupKind("customer")}
            onOpenSalesmanModal={() => setLookupKind("salesman")}
            onOpenBrokerModal={() => setLookupKind("broker")}
            onOpenCoBuyer1Modal={() => setLookupKind("co_buyer_1")}
            onOpenCoBuyer2Modal={() => setLookupKind("co_buyer_2")}
          />

          <Crm210DetailTabs
            form={form}
            isReadOnly={formMode === "view"}
            invalidField={invalidField}
            autoPrintAfterSave={autoPrintAfterSave}
            onAutoPrintChange={setAutoPrintAfterSave}
            onChange={(patch, clearField) => {
              setForm((prev) => ({ ...prev, ...patch }))
              if (clearField && invalidField === clearField) {
                setInvalidField("")
                setFormError("")
              }
            }}
            onOpenChassisModal={() => setLookupKind("chassis")}
            onOpenModelModal={() => setLookupKind("model")}
            onOpenColorModal={() => setLookupKind("color")}
            onOpenFinanceModal={() => setLookupKind("finance")}
            onOpenAccessoryModal={(idx) => {
              setAccRowIndex(idx)
              setLookupKind("accessory")
            }}
            onOpenExpenseTypeModal={(idx) => {
              setExpRowIndex(idx)
              setLookupKind("expense_type")
            }}
            onOpenCompulsoryInsModal={() => setLookupKind("compulsory_ins")}
            onOpenVoluntaryInsModal={() => setLookupKind("voluntary_ins")}
          />

          {/* Screen 2 Footer */}
          <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 flex items-center justify-between shadow-xs">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              ราคาสุทธิทั้งสิ้น:{" "}
              <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                {formatCurrency(form.net_price)}
              </strong>{" "}
              บาท
            </div>
            <div className="flex items-center gap-2">
              {formMode !== "view" && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving}
                  onClick={handleSave}
                  className="h-7 px-3.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  <Save className="w-3.5 h-3.5 mr-1" />
                  {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล (F10)"}
                </Button>
              )}
              {form.order_no > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    openPrintPreview(form.order_no, {
                      year: form.order_year,
                      company_code: form.company_code,
                      branch_code: form.branch_code,
                    })
                  }
                  className="h-7 px-2.5 text-xs"
                >
                  <Printer className="w-3.5 h-3.5 mr-1" />
                  พิมพ์ใบขอซื้อ
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setScreen("list")}
                className="h-7 px-2.5 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                กลับหน้ารายการ (F12)
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Lookup, Cancel & Print Modals */}
      <Crm210LookupModal
        kind={lookupKind}
        companyCode={form.company_code}
        customerType={form.customer_type}
        onClose={() => setLookupKind(null)}
        onSelectCustomer={(c) => {
          setForm((prev) => ({
            ...prev,
            customer_code: c.code,
            customer_name: c.name,
            customer_address1: c.address1,
            customer_address2: c.address2,
            customer_phone: c.tel,
            customer_tax_id: c.tax_id,
            customer_type: c.customer_type === "2" ? "2" : "1",
          }))
          if (invalidField === "customer_code") {
            setInvalidField("")
            setFormError("")
          }
        }}
        onSelectSalesman={(s) =>
          setForm((prev) => ({ ...prev, salesman_code: s.code, salesman_name: s.name }))
        }
        onSelectBroker={(f) =>
          setForm((prev) => ({ ...prev, broker_code: f.code, broker_name: f.name }))
        }
        onSelectCoBuyer1={(g) =>
          setForm((prev) => ({
            ...prev,
            co_buyer_1: `${g.guarantor_code}${g.guarantor_name ? ` - ${g.guarantor_name}` : ""}`,
          }))
        }
        onSelectCoBuyer2={(g) =>
          setForm((prev) => ({
            ...prev,
            co_buyer_2: `${g.guarantor_code}${g.guarantor_name ? ` - ${g.guarantor_name}` : ""}`,
          }))
        }
        onSelectChassis={(ch) => {
          setForm((prev) => ({
            ...prev,
            chassis_no: ch.frame_no,
            engine_no: ch.engine_no || prev.engine_no,
            model_code: ch.item_code || prev.model_code,
            model_name: ch.item_name || prev.model_name,
            color_code: ch.color_code || prev.color_code,
            color_name: ch.color_name || prev.color_name,
            warehouse: ch.current_whs || prev.warehouse,
          }))
          if (invalidField === "model_code" && ch.item_code) {
            setInvalidField("")
            setFormError("")
          }
        }}
        onSelectModel={(m) => {
          setForm((prev) => ({ ...prev, model_code: m.code, model_name: m.name }))
          if (invalidField === "model_code") {
            setInvalidField("")
            setFormError("")
          }
        }}
        onSelectColor={(col) =>
          setForm((prev) => ({ ...prev, color_code: col.code, color_name: col.name }))
        }
        onSelectFinance={(f) =>
          setForm((prev) => ({ ...prev, finance_code: f.code, finance_name: f.name }))
        }
        onSelectAccessory={(a) => {
          setForm((prev) => {
            const list = [...prev.accessories]
            const curr = list[accRowIndex] || createEmptyAccessory()
            const q1 = Number(curr.quantity) || 1
            const u1 = a.unit_price || 0
            list[accRowIndex] = {
              ...curr,
              item_code: a.item_code,
              item_name: a.item_name_thai || a.item_name_eng || a.item_code,
              unit_price: u1,
              total_amount: Math.round(q1 * u1 * 100) / 100,
            }
            return { ...prev, accessories: list }
          })
        }}
        onSelectExpenseType={(e) => {
          setForm((prev) => {
            const list = [...prev.expenses]
            if (list[expRowIndex]) {
              list[expRowIndex] = {
                ...list[expRowIndex],
                expense_code: e.code,
                expense_name: e.name,
              }
            }
            return { ...prev, expenses: list }
          })
        }}
        onSelectCompulsoryIns={(f) =>
          setForm((prev) => ({ ...prev, compulsory_ins_code: f.code, compulsory_ins_name: f.name }))
        }
        onSelectVoluntaryIns={(f) =>
          setForm((prev) => ({ ...prev, voluntary_ins_code: f.code, voluntary_ins_name: f.name }))
        }
      />

      <Crm210CancelModal
        orderNo={cancelTargetOrder?.order_no ?? null}
        loading={cancelling}
        error={cancelError}
        onClose={() => setCancelTargetOrder(null)}
        onConfirm={handleConfirmCancel}
      />

      <Crm210PrintModal
        open={printOpen}
        data={printData}
        companyName={
          companies.find((c) => c.code === (printData?.company_code || companyCode))?.name || "—"
        }
        onClose={() => setPrintOpen(false)}
      />
    </div>
  )
}
