"use client"

import { useState, useEffect, useCallback } from "react"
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
  Plus,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Coins,
  Eye,
  Edit3,
  Printer,
  XCircle,
  Save,
  ArrowLeft,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import {
  DepositDetail,
  DepositGlEntry,
  DepositLineItem,
  DepositListItem,
  InitLookups,
  SalesTaxState,
  WhtState,
  createEmptySalesTax,
  createEmptyWht,
  getDefaultDateRange,
  getTodayDDMMYY,
} from "./types"
import { Crm220FilterBar } from "./Crm220FilterBar"
import { Crm220HeaderCard, HeaderFormState } from "./Crm220HeaderCard"
import { Crm220DetailTabs } from "./Crm220DetailTabs"
import {
  Crm220CancelModal,
  Crm220CustomerModal,
  Crm220DetailViewModal,
  Crm220ReceivableModal,
} from "./Crm220Modals"
import { Crm220GlAccountModal } from "./Crm220GlAccountModal"
import { Crm220PrintModal } from "./Crm220PrintModal"

const PAGE_SIZE = 10

function createEmptyForm(companyCode = "99", branchCode = "00"): HeaderFormState {
  const today = getTodayDDMMYY()
  return {
    doc_no: 0,
    doc_year: Number(today.slice(-2)),
    status: "A",
    company_code: companyCode === "ALL" ? "99" : companyCode,
    branch_code: branchCode === "ALL" ? "00" : branchCode,
    department_code: "01",
    period: `${today.slice(3, 5)}/${today.slice(6, 8)}`,
    doc_date: today,
    customer_type: "1",
    customer_code: "",
    customer_name: "",
    voucher_type: "1",
    payment_type: "1",
    cheque_in_type: "L",
    bank_code: "SSR",
    cheque_no: "",
    due_date: today,
    ref_no: "",
    amount: "",
    narration: "",
  }
}

export default function CRM220CPage() {
  const router = useRouter()
  const defDates = getDefaultDateRange()

  const [screen, setScreen] = useState<1 | 2>(1)
  const [lookups, setLookups] = useState<InitLookups | null>(null)

  // Screen 1 state
  const [companyCode, setCompanyCode] = useState("99")
  const [branchCode, setBranchCode] = useState("ALL")
  const [departmentCode, setDepartmentCode] = useState("ALL")
  const [fromDate, setFromDate] = useState(defDates.from)
  const [toDate, setToDate] = useState(defDates.to)
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [actionMode, setActionMode] = useState("ALL")
  const [voucherTypeFilter, setVoucherTypeFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)

  const [items, setItems] = useState<DepositListItem[]>([])
  const [total, setTotal] = useState(0)
  const [totalAmount, setTotalAmount] = useState(0)
  const [loading, setLoading] = useState(true)

  // Screen 2 state
  const [isEditing, setIsEditing] = useState(false)
  const [isReadOnly, setIsReadOnly] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [form, setForm] = useState<HeaderFormState>(() => createEmptyForm())
  const [lineItems, setLineItems] = useState<DepositLineItem[]>([
    { seq: 1, dept_code: "01", ref_year: 0, ref_doc_code: "", ref_doc_no: 0, ref_seq: 0, receipt_type: "01", is_coupon: false, amount: 0 },
  ])
  const [glEntries, setGlEntries] = useState<DepositGlEntry[]>([])
  const [salesTax, setSalesTax] = useState<SalesTaxState>(() => createEmptySalesTax(getTodayDDMMYY()))
  const [wht, setWht] = useState<WhtState>(() => createEmptyWht(getTodayDDMMYY()))
  const [activeTab, setActiveTab] = useState<"items" | "gl" | "tax">("items")
  const [glAccountModalIdx, setGlAccountModalIdx] = useState<number | null>(null)
  const [formError, setFormError] = useState("")
  const [errorField, setErrorField] = useState("")

  // Modals
  const [custModalOpen, setCustModalOpen] = useState(false)
  const [recvModalOpen, setRecvModalOpen] = useState(false)
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [activeDetail, setActiveDetail] = useState<DepositDetail | null>(null)
  const [cancelTarget, setCancelTarget] = useState<{ doc_no: number; company_code: string; branch_code: string; doc_year: number; amount: number; customer_name: string } | null>(null)

  useEffect(() => {
    fetch("/api/car/crm220c/lookups/init")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setLookups(d))
      .catch(() => {})
  }, [])

  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        company_code: companyCode,
        branch_code: branchCode,
        department_code: departmentCode,
        status: statusFilter,
        action_mode: actionMode,
        receipt_type: voucherTypeFilter,
        page: String(page),
        limit: String(PAGE_SIZE),
      })
      if (fromDate) qs.set("from_date", fromDate)
      if (toDate) qs.set("to_date", toDate)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`/api/car/crm220c/deposits?${qs}`)
      if (res.ok) {
        const data = await res.json()
        setItems(data.items || [])
        setTotal(data.total || 0)
        setTotalAmount(data.total_amount || 0)
      }
    } finally {
      setLoading(false)
    }
  }, [companyCode, branchCode, departmentCode, fromDate, toDate, statusFilter, actionMode, voucherTypeFilter, search, page])

  useEffect(() => {
    const t = setTimeout(() => { fetchList() }, 180)
    return () => clearTimeout(t)
  }, [fetchList])

  useEffect(() => { setPage(1) }, [companyCode, branchCode, departmentCode, fromDate, toDate, statusFilter, actionMode, voucherTypeFilter, search])

  const loadDetail = async (row: DepositListItem): Promise<DepositDetail | null> => {
    const qs = new URLSearchParams({
      company_code: row.company_code,
      branch_code: row.branch_code,
      doc_year: String(row.doc_year),
    })
    const res = await fetch(`/api/car/crm220c/deposits/${row.doc_no}?${qs}`)
    if (!res.ok) return null
    return await res.json()
  }

  const handleOpenNew = useCallback(() => {
    setIsEditing(false)
    setIsReadOnly(false)
    setForm(createEmptyForm(companyCode, branchCode))
    setLineItems([
      { seq: 1, dept_code: "01", ref_year: 0, ref_doc_code: "", ref_doc_no: 0, ref_seq: 0, receipt_type: "01", is_coupon: false, amount: 0 },
    ])
    setGlEntries([])
    setSalesTax(createEmptySalesTax(getTodayDDMMYY()))
    setWht(createEmptyWht(getTodayDDMMYY()))
    setActiveTab("items")
    setFormError("")
    setErrorField("")
    setScreen(2)
  }, [companyCode, branchCode])

  const handleOpenEdit = async (row: DepositListItem, readOnly: boolean) => {
    const det = await loadDetail(row)
    if (!det) return
    setActiveDetail(det)
    setIsEditing(true)
    setIsReadOnly(readOnly || !det.is_editable)
    setForm({
      doc_no: det.doc_no,
      doc_year: det.doc_year,
      status: det.status,
      company_code: det.company_code,
      branch_code: det.branch_code,
      department_code: det.department_code || "01",
      period: det.period || `${(det.doc_date_formatted || getTodayDDMMYY()).slice(3, 5)}/${(det.doc_date_formatted || getTodayDDMMYY()).slice(6, 8)}`,
      doc_date: det.doc_date_formatted || getTodayDDMMYY(),
      customer_type: det.customer_type === "2" ? "2" : "1",
      customer_code: det.customer_code,
      customer_name: det.customer_name,
      voucher_type: det.voucher_type || "1",
      payment_type: det.payment_type || "1",
      cheque_in_type: det.cheque_in_type || "L",
      bank_code: det.bank_code || "",
      cheque_no: det.cheque_no || "",
      due_date: det.due_date_formatted || "",
      ref_no: det.ref_no || "",
      amount: String(det.amount || 0),
      narration: det.narration || "",
    })
    setLineItems(det.items.length > 0 ? det.items : [
      { seq: 1, dept_code: "01", ref_year: 0, ref_doc_code: "", ref_doc_no: 0, ref_seq: 0, receipt_type: det.receipt_type || "01", is_coupon: false, amount: det.amount },
    ])
    setGlEntries(det.gl_entries || [])
    setSalesTax(det.sales_tax || createEmptySalesTax(det.doc_date_formatted || getTodayDDMMYY()))
    setWht(det.wht || createEmptyWht(det.doc_date_formatted || getTodayDDMMYY()))
    setActiveTab("items")
    setFormError("")
    setErrorField("")
    setScreen(2)
  }

  const handleOpenViewOrPrint = async (row: DepositListItem, mode: "view" | "print") => {
    const det = await loadDetail(row)
    if (!det) return
    setActiveDetail(det)
    if (mode === "view") setViewModalOpen(true)
    else setPrintModalOpen(true)
  }

  const handleSave = useCallback(async () => {
    setFormError("")
    setErrorField("")
    if (!form.doc_date.trim()) {
      setErrorField("doc_date")
      setFormError("กรุณาระบุวันที่รับเงิน")
      return
    }
    if (!form.customer_code.trim()) {
      setErrorField("customer_code")
      setFormError("กรุณาเลือกลูกค้า")
      return
    }
    const amt = parseFloat(form.amount || "0")
    if (!amt || amt <= 0) {
      setErrorField("amount")
      setFormError("กรุณาระบุจำนวนเงินรับมากกว่า 0")
      return
    }
    if ((form.payment_type === "2" || form.payment_type === "3") && !form.cheque_no.trim()) {
      setErrorField("cheque_no")
      setFormError("กรุณาระบุเลขที่เช็ค / เลขที่อ้างอิง")
      return
    }
    if (form.payment_type === "2" && !form.ref_no.trim()) {
      setErrorField("ref_no")
      setFormError("กรุณาระบุเลขที่อ้างอิงเช็คโอน / ใบโอน")
      return
    }

    setIsSubmitting(true)
    try {
      const payload = {
        ...form,
        amount: amt,
        items: lineItems.map((it, idx) => ({
          seq: idx + 1,
          dept_code: it.dept_code,
          receipt_type: it.receipt_type,
          is_coupon: Boolean(it.is_coupon),
          amount: Number(it.amount || 0),
          ref_year: it.ref_year || 0,
          ref_doc_code: it.ref_doc_code || "",
          ref_doc_no: it.ref_doc_no || 0,
          ref_seq: it.ref_seq || 0,
        })),
        gl_entries: glEntries.length > 0 ? glEntries : null,
        sales_tax: salesTax,
        wht,
      }
      const url = isEditing ? `/api/car/crm220c/deposits/${form.doc_no}` : "/api/car/crm220c/deposits"
      const method = isEditing ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.detail || "ไม่สามารถบันทึกข้อมูลได้")
        return
      }
      setScreen(1)
      fetchList()
    } catch {
      setFormError("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์")
    } finally {
      setIsSubmitting(false)
    }
  }, [form, lineItems, glEntries, isEditing, fetchList])

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setIsSubmitting(true)
    try {
      const qs = new URLSearchParams({
        company_code: cancelTarget.company_code,
        branch_code: cancelTarget.branch_code,
        doc_year: String(cancelTarget.doc_year),
      })
      const res = await fetch(`/api/car/crm220c/deposits/${cancelTarget.doc_no}/cancel?${qs}`, {
        method: "POST",
      })
      if (res.ok) {
        setCancelModalOpen(false)
        setCancelTarget(null)
        setScreen(1)
        fetchList()
      } else {
        const data = await res.json()
        setFormError(data.detail || "ไม่สามารถยกเลิกเอกสารได้")
        setCancelModalOpen(false)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1" && screen === 1) {
        e.preventDefault()
        handleOpenNew()
      } else if (e.key === "F3" && screen === 1) {
        e.preventDefault()
        router.push("/car-sales")
      } else if (e.key === "F10" && screen === 2 && !isReadOnly) {
        e.preventDefault()
        handleSave()
      } else if (e.key === "F12" && screen === 2) {
        e.preventDefault()
        setScreen(1)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [screen, isReadOnly, handleOpenNew, handleSave, router])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="flex flex-col h-full overflow-hidden p-3 space-y-2.5 bg-slate-50 dark:bg-slate-950">
      {/* Header Title (Clean Thai-only) */}
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-600 text-white shadow-xs">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-800 dark:text-slate-100 leading-tight">
              {screen === 1
                ? "บันทึก / แก้ไข เงินรับแทนล่วงหน้า"
                : isEditing
                  ? isReadOnly
                    ? `ดูรายละเอียดใบรับเงินเลขที่ ${form.doc_no}`
                    : `แก้ไขใบรับเงินเลขที่ ${form.doc_no}`
                  : "เพิ่มใบรับเงินแทนล่วงหน้า"}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {screen === 1
                ? "รายการใบสำคัญรับเงินมัดจำ เงินดาวน์ และเงินรับแทนล่วงหน้า"
                : "กรอกข้อมูลหัวเอกสารและรายการตัดรับชำระให้ครบถ้วน"}
            </p>
          </div>
        </div>
      </div>

      {screen === 1 ? (
        <>
          <Crm220FilterBar
            lookups={lookups}
            companyCode={companyCode}
            setCompanyCode={setCompanyCode}
            branchCode={branchCode}
            setBranchCode={setBranchCode}
            departmentCode={departmentCode}
            setDepartmentCode={setDepartmentCode}
            fromDate={fromDate}
            setFromDate={setFromDate}
            toDate={toDate}
            setToDate={setToDate}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            actionMode={actionMode}
            setActionMode={setActionMode}
            voucherTypeFilter={voucherTypeFilter}
            setVoucherTypeFilter={setVoucherTypeFilter}
            search={search}
            setSearch={setSearch}
          />

          <div className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs">
            <Table className="w-full text-xs">
              <TableHeader className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-10 text-center py-2 font-bold">#</TableHead>
                  <TableHead className="w-20 text-center py-2 font-bold">สถานะ</TableHead>
                  <TableHead className="w-24 py-2 font-bold">เลขที่เอกสาร</TableHead>
                  <TableHead className="w-24 py-2 font-bold">วันที่รับ</TableHead>
                  <TableHead className="w-20 py-2 font-bold">สาขา</TableHead>
                  <TableHead className="py-2 font-bold">ลูกค้า</TableHead>
                  <TableHead className="w-36 py-2 font-bold">ประเภท</TableHead>
                  <TableHead className="w-36 py-2 font-bold">วิธีรับเงิน</TableHead>
                  <TableHead className="w-32 text-right py-2 font-bold">จำนวนเงิน (บาท)</TableHead>
                  <TableHead className="w-40 text-center py-2 font-bold">การจัดการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">กำลังโหลดข้อมูล...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-10 text-slate-400">ไม่พบรายการใบรับเงินในช่วงวันที่ที่เลือก</TableCell></TableRow>
                ) : (
                  items.map((row, idx) => (
                    <TableRow
                      key={`${row.company_code}-${row.branch_code}-${row.doc_year}-${row.doc_no}`}
                      onDoubleClick={() => handleOpenEdit(row, !row.is_editable)}
                      className={`cursor-pointer hover:bg-blue-50/70 dark:hover:bg-slate-800/60 ${row.status === "I" ? "opacity-65 bg-rose-50/30" : ""}`}
                    >
                      <TableCell className="py-1.5 text-center font-mono text-slate-500">
                        {(page - 1) * PAGE_SIZE + idx + 1}
                      </TableCell>
                      <TableCell className="py-1.5 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${row.status === "A" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                          {row.status_name}
                        </span>
                      </TableCell>
                      <TableCell className="py-1.5 font-mono font-bold text-blue-700">{row.doc_no}</TableCell>
                      <TableCell className="py-1.5 font-mono">{row.doc_date_formatted}</TableCell>
                      <TableCell className="py-1.5 font-mono">{row.company_code}/{row.branch_code}</TableCell>
                      <TableCell className="py-1.5">
                        <span className="font-mono text-slate-500 mr-1.5">{row.customer_code}</span>
                        <span className="font-medium">{row.customer_name}</span>
                      </TableCell>
                      <TableCell className="py-1.5">{row.voucher_type_name}</TableCell>
                      <TableCell className="py-1.5">{row.payment_type_name}</TableCell>
                      <TableCell className="py-1.5 text-right font-mono font-bold">{formatCurrency(row.amount)}</TableCell>
                      <TableCell className="py-1.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {row.is_editable ? (
                            <Button type="button" size="sm" variant="outline" onClick={() => handleOpenEdit(row, false)} className="h-6 px-2 text-[11px] text-amber-700 border-amber-300 hover:bg-amber-50">
                              <Edit3 className="w-3 h-3 mr-0.5" /> แก้ไข
                            </Button>
                          ) : (
                            <Button type="button" size="sm" variant="outline" onClick={() => handleOpenViewOrPrint(row, "view")} className="h-6 px-2 text-[11px]">
                              <Eye className="w-3 h-3 mr-0.5" /> ดูข้อมูล
                            </Button>
                          )}
                          <Button type="button" size="sm" variant="outline" onClick={() => handleOpenViewOrPrint(row, "print")} className="h-6 px-1.5 text-[11px] text-blue-700 border-blue-200 hover:bg-blue-50" title="พิมพ์เอกสาร">
                            <Printer className="w-3 h-3" />
                          </Button>
                          {row.is_cancellable && (
                            <Button type="button" size="sm" variant="outline" onClick={() => { setCancelTarget(row); setCancelModalOpen(true) }} className="h-6 px-1.5 text-[11px] text-rose-600 border-rose-200 hover:bg-rose-50" title="ยกเลิกเอกสาร">
                              <XCircle className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Screen 1 Footer 2 ชั้นตรึงขอบล่าง */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 space-y-1.5 shrink-0 shadow-xs">
            <div className="flex flex-wrap items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <div>ทั้งหมด <strong className="text-slate-900 dark:text-white">{total.toLocaleString()}</strong> รายการ (แสดงหน้าละ {PAGE_SIZE} แถว) · ยอดรวมสะสม <strong className="font-mono text-emerald-700">{formatCurrency(totalAmount)}</strong> บาท</div>
              <div className="flex items-center gap-1.5">
                <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="h-7 px-2 text-xs">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="px-2 font-mono">หน้า {page} / {totalPages}</span>
                <Button type="button" size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="h-7 px-2 text-xs">
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-1.5">
              <Button type="button" size="sm" onClick={handleOpenNew} className="h-8 px-3.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
                <Plus className="w-4 h-4 mr-1" /> เพิ่มใบรับเงิน (F1)
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => router.push("/car-sales")} className="h-8 px-3.5 text-xs font-bold">
                <LogOut className="w-4 h-4 mr-1" /> ออก (F3)
              </Button>
            </div>
          </div>
        </>
      ) : (
        <>
          <Crm220HeaderCard
            lookups={lookups}
            form={form}
            onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
            isEditing={isEditing}
            isReadOnly={isReadOnly}
            onOpenCustomerModal={() => setCustModalOpen(true)}
            formError={formError}
            errorField={errorField}
            clearError={() => { setFormError(""); setErrorField("") }}
          />

          <Crm220DetailTabs
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            lookups={lookups}
            items={lineItems}
            setItems={setLineItems}
            glEntries={glEntries}
            setGlEntries={setGlEntries}
            salesTax={salesTax}
            setSalesTax={setSalesTax}
            wht={wht}
            setWht={setWht}
            isReadOnly={isReadOnly}
            hasCustomer={Boolean(form.customer_code)}
            onOpenReceivableModal={() => setRecvModalOpen(true)}
            onOpenGlAccountModal={(idx) => setGlAccountModalIdx(idx)}
            headerAmount={parseFloat(form.amount || "0") || 0}
          />

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3.5 py-2 flex items-center justify-between shrink-0 shadow-xs">
            <div className="flex items-center gap-2">
              {isEditing && activeDetail && (
                <Button type="button" size="sm" variant="outline" onClick={() => setPrintModalOpen(true)} className="h-8 px-3 text-xs text-blue-700 border-blue-300">
                  <Printer className="w-4 h-4 mr-1" /> พิมพ์เอกสาร
                </Button>
              )}
              {isEditing && !isReadOnly && activeDetail?.is_cancellable && (
                <Button type="button" size="sm" variant="outline" onClick={() => { setCancelTarget({ doc_no: form.doc_no, company_code: form.company_code, branch_code: form.branch_code, doc_year: form.doc_year, amount: parseFloat(form.amount || "0"), customer_name: form.customer_name }); setCancelModalOpen(true) }} className="h-8 px-3 text-xs text-rose-600 border-rose-300">
                  <XCircle className="w-4 h-4 mr-1" /> ยกเลิกเอกสาร
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!isReadOnly && (
                <Button type="button" size="sm" disabled={isSubmitting} onClick={handleSave} className="h-8 px-4 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Save className="w-4 h-4 mr-1" /> {isSubmitting ? "กำลังบันทึก..." : "บันทึกเอกสาร (F10)"}
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={() => setScreen(1)} className="h-8 px-4 text-xs font-bold">
                <ArrowLeft className="w-4 h-4 mr-1" /> กลับหน้ารายการ (F12)
              </Button>
            </div>
          </div>
        </>
      )}

      <Crm220CustomerModal
        open={custModalOpen}
        customerType={form.customer_type}
        onClose={() => setCustModalOpen(false)}
        onSelect={(c) => setForm((p) => ({ ...p, customer_code: c.customer_code, customer_name: c.customer_name }))}
      />

      <Crm220GlAccountModal
        open={glAccountModalIdx !== null}
        companyCode={form.company_code}
        onClose={() => setGlAccountModalIdx(null)}
        onSelect={(acc) => {
          if (glAccountModalIdx === null) return
          setGlEntries((prev) =>
            prev.map((g, i) =>
              i === glAccountModalIdx
                ? { ...g, account_code: acc.account_code, account_name: acc.account_name, narration: g.narration || acc.account_name }
                : g
            )
          )
        }}
      />

      <Crm220ReceivableModal
        open={recvModalOpen}
        onClose={() => setRecvModalOpen(false)}
        customerCode={form.customer_code}
        companyCode={form.company_code}
        branchCode={form.branch_code}
        onSelect={(r) => {
          const rectp = lookups?.voucher_types.find((v) => v.code === form.voucher_type)?.rectp || "01"
          const nextItem: DepositLineItem = {
            seq: lineItems.length + 1,
            dept_code: r.dept_code || "01",
            ref_year: r.ref_year,
            ref_doc_code: r.ref_doc_code,
            ref_doc_no: r.ref_doc_no,
            ref_seq: r.ref_seq,
            receipt_type: rectp,
            is_coupon: false,
            amount: r.balance_amount,
            chassis_no: r.chassis_no,
          }
          const filtered = lineItems.length === 1 && lineItems[0].amount === 0 && lineItems[0].ref_doc_no === 0 ? [nextItem] : [...lineItems, nextItem]
          setLineItems(filtered.map((it, i) => ({ ...it, seq: i + 1 })))
          const newTotal = filtered.reduce((s, it) => s + (it.is_coupon ? -it.amount : it.amount), 0)
          setForm((p) => ({ ...p, amount: String(newTotal) }))
        }}
      />

      <Crm220DetailViewModal open={viewModalOpen} onClose={() => setViewModalOpen(false)} detail={activeDetail} onPrint={() => { setViewModalOpen(false); setPrintModalOpen(true) }} />
      <Crm220PrintModal open={printModalOpen} onClose={() => setPrintModalOpen(false)} detail={activeDetail} />
      <Crm220CancelModal open={cancelModalOpen} onClose={() => setCancelModalOpen(false)} docNo={cancelTarget?.doc_no || 0} amount={cancelTarget?.amount || 0} customerName={cancelTarget?.customer_name || ""} isSubmitting={isSubmitting} onConfirm={handleConfirmCancel} />
    </div>
  )
}
